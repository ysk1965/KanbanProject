package com.kanban.domain.issuereport.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.kanban.domain.board.Board;
import com.kanban.domain.board.BoardRepository;
import com.kanban.domain.board.service.BoardPermissionService;
import com.kanban.domain.checklist.dto.ChecklistRequest;
import com.kanban.domain.checklist.service.ChecklistService;
import com.kanban.domain.comment.service.CommentService;
import com.kanban.domain.issuereport.BoardIssueReport;
import com.kanban.domain.issuereport.BoardIssueReportRepository;
import com.kanban.domain.issuereport.IssueReportKind;
import com.kanban.domain.issuereport.IssueReportSeverity;
import com.kanban.domain.issuereport.IssueReportSource;
import com.kanban.domain.issuereport.IssueReportStatus;
import com.kanban.domain.issuereport.dto.IssueReportRequest;
import com.kanban.domain.issuereport.dto.IssueReportResponse;
import com.kanban.domain.issuereport.event.IssueReportSlackCreatedEvent;
import com.kanban.domain.issuereport.event.IssueReportSlackReplyEvent;
import com.kanban.domain.sprint.Sprint;
import com.kanban.domain.sprint.SprintRepository;
import com.kanban.domain.sprint.SprintState;
import com.kanban.domain.sprint.service.SprintService;
import com.kanban.domain.task.Task;
import com.kanban.domain.task.TaskRepository;
import com.kanban.domain.task.dto.TaskRequest;
import com.kanban.domain.task.dto.TaskResponse;
import com.kanban.domain.task.service.TaskService;
import com.kanban.domain.user.User;
import com.kanban.domain.user.UserRepository;
import com.kanban.global.exception.BusinessException;
import com.kanban.global.exception.ErrorCode;
import com.kanban.global.service.FileUploadService;
import com.kanban.global.websocket.WebSocketEventService;
import com.kanban.global.websocket.dto.BoardEventType;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * 보드 제보함. 제보는 뷰어 이상 누구나(가볍게), 분류(전환·병합·보류·반려)는 관리자 이상만.
 *
 * <p>슬랙에서 온 제보는 처리 결과를 원 메시지 스레드에 답글로 돌려준다 — {@link IssueReportSlackReplyEvent}를
 * 커밋 후 비동기로 보내며, 트랜잭션 안에서는 슬랙 HTTP 를 호출하지 않는다.
 *
 * <p>활동 로그(activity_logs)에는 기록하지 않는다. 새 ActivityAction/TargetType 을 추가하면 CHECK 제약
 * 마이그레이션이 함께 필요하기 때문이다 — 전환 시 생기는 태스크는 TaskService 가 TASK_CREATED 로 남긴다.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class IssueReportService {

    private static final int MAX_COMMENT_LENGTH = 2000;

    private final BoardIssueReportRepository reportRepository;
    private final BoardRepository boardRepository;
    private final UserRepository userRepository;
    private final TaskRepository taskRepository;
    private final SprintRepository sprintRepository;
    private final BoardPermissionService boardPermissionService;
    private final TaskService taskService;
    private final ChecklistService checklistService;
    private final SprintService sprintService;
    private final CommentService commentService;
    private final FileUploadService fileUploadService;
    private final WebSocketEventService webSocketEventService;
    private final ApplicationEventPublisher eventPublisher;
    private final ObjectMapper objectMapper;

    @Value("${app.frontend-url}")
    private String frontendUrl;

    // ==================== 조회 ====================

    public IssueReportResponse.ListResponse list(String boardId, String userId) {
        boardPermissionService.checkViewerOrAbove(boardId, userId);
        LocalDateTime now = nowUtc();
        List<BoardIssueReport> reports = reportRepository.findByBoardIdWithUsers(boardId);

        List<String> taskIds = reports.stream()
                .map(BoardIssueReport::getTaskId)
                .filter(id -> id != null)
                .distinct()
                .toList();
        // soft delete 된 태스크는 @SQLRestriction 으로 빠진다 → 키/제목 없이 내려간다
        Map<String, Task> tasks = taskIds.isEmpty()
                ? Map.of()
                : taskRepository.findAllById(taskIds).stream()
                        .collect(Collectors.toMap(Task::getId, Function.identity()));

        List<IssueReportResponse.Item> items = reports.stream()
                .map(r -> toItem(r, now, r.getTaskId() != null ? tasks.get(r.getTaskId()) : null))
                .toList();
        int openCount = (int) reports.stream().filter(r -> r.isOpen(now)).count();
        return IssueReportResponse.ListResponse.builder()
                .reports(items)
                .openCount(openCount)
                .build();
    }

    // ==================== 제보 ====================

    @Transactional
    public IssueReportResponse.Item create(String boardId, String userId, IssueReportRequest.Create request) {
        boardPermissionService.checkViewerOrAbove(boardId, userId);
        User reporter = loadUser(userId);
        Board board = lockBoard(boardId);

        BoardIssueReport report = BoardIssueReport.builder()
                .board(board)
                .reportNumber(nextNumber(boardId))
                .title(request.getTitle().trim())
                .body(blankToNull(request.getBody()))
                .kind(request.getKind() != null ? request.getKind() : IssueReportKind.BUG)
                .severity(request.getSeverity() != null ? request.getSeverity() : IssueReportSeverity.NORMAL)
                .source(IssueReportSource.WEB)
                .reporter(reporter)
                .reporterName(reporter.getName())
                .build();
        reportRepository.save(report);

        if (request.getFileKeys() != null && !request.getFileKeys().isEmpty()) {
            report.attachFiles(moveAttachments(request.getFileKeys(), report.getId()));
        }

        broadcast(boardId, reporter);
        log.info("Issue report created: board={} #R-{} by user={}", boardId, report.getReportNumber(), userId);
        return toItem(report, nowUtc(), null);
    }

    /** 슬랙 출처 제보 — 이미 같은 메시지가 이 보드에 제보돼 있으면 기존 것을 돌려준다. */
    public Optional<BoardIssueReport> findSlackDuplicate(String boardId, String channelId, String messageTs) {
        return reportRepository.findByBoardIdAndSlackChannelIdAndSlackMessageTs(boardId, channelId, messageTs);
    }

    /**
     * 슬랙 메시지 단축키로 들어온 제보. 서명 검증을 통과한 요청이므로 보드 권한은 보지 않는다
     * (BRIDGE 계정이 없는 슬랙 사용자도 이름만으로 제보할 수 있다).
     */
    @Transactional
    public BoardIssueReport createFromSlack(
            String boardId,
            String reporterUserIdOrNull,
            String reporterName,
            String title,
            String body,
            IssueReportKind kind,
            IssueReportSeverity severity,
            String slackTeamId,
            String slackChannelId,
            String slackMessageTs,
            String permalink) {
        Board board = lockBoard(boardId);
        // 호출측(🎫 리액션)은 트랜잭션 밖 비동기 스레드라 User 엔티티를 넘기면 지연 로딩이 깨진다 — ID 로 받아 여기서 읽는다
        User reporterOrNull = reporterUserIdOrNull != null
                ? userRepository.findById(reporterUserIdOrNull).orElse(null)
                : null;
        BoardIssueReport report = BoardIssueReport.builder()
                .board(board)
                .reportNumber(nextNumber(boardId))
                .title(title)
                .body(blankToNull(body))
                .kind(kind != null ? kind : IssueReportKind.BUG)
                .severity(severity != null ? severity : IssueReportSeverity.NORMAL)
                .source(IssueReportSource.SLACK_SHORTCUT)
                .reporter(reporterOrNull)
                .reporterName(reporterOrNull != null ? reporterOrNull.getName() : reporterName)
                .slackTeamId(slackTeamId)
                .slackChannelId(slackChannelId)
                .slackMessageTs(slackMessageTs)
                .slackPermalink(permalink)
                .build();
        reportRepository.save(report);

        broadcast(boardId, reporterOrNull);
        eventPublisher.publishEvent(
                new IssueReportSlackCreatedEvent(report.getId(), slackTeamId, slackChannelId, slackMessageTs));
        publishSlackReply(
                report,
                ":inbox_tray: *" + escapeSlack(board.getName()) + "* 제보함에 담았어요 (#R-" + report.getReportNumber()
                        + ")\n> " + escapeSlack(report.getTitle()) + "\n<" + boardUrl(boardId, null)
                        + "|보드에서 보기>");
        log.info("Issue report created from Slack: board={} #R-{}", boardId, report.getReportNumber());
        return report;
    }

    // ==================== 분류 (관리자 이상) ====================

    @Transactional
    public IssueReportResponse.ConvertResult convert(
            String boardId, String reportId, String userId, IssueReportRequest.Convert request) {
        boardPermissionService.checkAdminOrAbove(boardId, userId);
        BoardIssueReport report = loadOpen(boardId, reportId);
        User actor = loadUser(userId);

        String title = request.getTitle() != null && !request.getTitle().isBlank()
                ? request.getTitle().trim()
                : report.getTitle();
        // 특정 스프린트에 담을 땐 마일스톤을 그 스프린트의 것으로 맞춘다 (담기는 같은 마일스톤만 허용)
        Sprint targetSprint = null;
        String milestoneId = request.getMilestoneId();
        if (request.getSprintId() != null && !request.getSprintId().isBlank()) {
            targetSprint = sprintRepository
                    .findById(request.getSprintId())
                    .filter(sp -> sp.getMilestone().getBoard().getId().equals(boardId))
                    .orElseThrow(() -> new BusinessException(ErrorCode.SPRINT_NOT_FOUND));
            milestoneId = targetSprint.getMilestone().getId();
        }
        TaskResponse.Detail created = taskService.createTask(
                boardId,
                request.getFeatureId(),
                userId,
                TaskRequest.Create.withDescription(title, buildTaskDescription(report), milestoneId));
        Task task = taskRepository
                .findById(created.getId())
                .orElseThrow(() -> new BusinessException(ErrorCode.TASK_NOT_FOUND));

        String assigneeName = null;
        if (request.getAssigneeId() != null && !request.getAssigneeId().isBlank()) {
            checklistService.createChecklistItem(
                    boardId,
                    task.getId(),
                    userId,
                    ChecklistRequest.Create.of(truncate(title, 200), request.getAssigneeId()),
                    null);
            assigneeName = userRepository
                    .findById(request.getAssigneeId())
                    .map(User::getName)
                    .orElse(null);
        }

        String sprintName = null;
        if (targetSprint != null) {
            sprintService.addTask(boardId, targetSprint.getId(), task.getId(), userId);
            sprintName = targetSprint.getName();
        } else if (request.isAddToCurrentSprint() && task.getMilestone() != null) {
            Sprint current = currentSprint(task.getMilestone().getId());
            if (current != null) {
                sprintService.addTask(boardId, current.getId(), task.getId(), userId);
                sprintName = current.getName();
            }
        }

        report.accept(task.getId(), actor);
        broadcast(boardId, actor);

        StringBuilder text = new StringBuilder(":white_check_mark: *")
                .append(task.getTaskKey())
                .append("* 태스크로 등록됐어요 · 피처 *")
                .append(escapeSlack(task.getFeature().getTitle()))
                .append('*');
        if (assigneeName != null)
            text.append(" · 담당 *").append(escapeSlack(assigneeName)).append('*');
        if (sprintName != null) text.append(" · ").append(escapeSlack(sprintName));
        text.append("\n<").append(boardUrl(boardId, task.getId())).append("|보드에서 보기>");
        publishSlackReply(report, text.toString());

        log.info(
                "Issue report #R-{} converted to task {} on board {}",
                report.getReportNumber(),
                task.getTaskKey(),
                boardId);
        return IssueReportResponse.ConvertResult.builder()
                .report(toItem(report, nowUtc(), task))
                .taskId(task.getId())
                .taskKey(task.getTaskKey())
                .sprintName(sprintName)
                .build();
    }

    @Transactional
    public IssueReportResponse.Item merge(
            String boardId, String reportId, String userId, IssueReportRequest.Merge request) {
        boardPermissionService.checkAdminOrAbove(boardId, userId);
        BoardIssueReport report = loadOpen(boardId, reportId);
        User actor = loadUser(userId);
        Task task = taskRepository
                .findById(request.getTaskId())
                .filter(t -> t.getBoard().getId().equals(boardId))
                .orElseThrow(() -> new BusinessException(ErrorCode.TASK_NOT_FOUND));

        // 병합 흔적은 태스크 댓글로 남긴다 — 태스크를 보는 사람이 제보 원문을 바로 볼 수 있게
        String comment = truncate(
                "제보 #R-" + report.getReportNumber() + " 병합 (" + displayReporter(report) + ")\n"
                        + report.getTitle()
                        + (report.getBody() != null ? "\n\n" + report.getBody() : "")
                        + (report.getSlackPermalink() != null ? "\n\n슬랙 원문: " + report.getSlackPermalink() : ""),
                MAX_COMMENT_LENGTH);
        commentService.createSystemComment(task.getBoard(), task, actor, comment);

        report.merge(task.getId(), actor);
        broadcast(boardId, actor);
        publishSlackReply(
                report,
                ":link: 기존 태스크 *" + task.getTaskKey() + " " + escapeSlack(task.getTitle()) + "*에 합쳐졌어요\n<"
                        + boardUrl(boardId, task.getId()) + "|보드에서 보기>");
        return toItem(report, nowUtc(), task);
    }

    @Transactional
    public IssueReportResponse.Item snooze(
            String boardId, String reportId, String userId, IssueReportRequest.Snooze request) {
        boardPermissionService.checkAdminOrAbove(boardId, userId);
        BoardIssueReport report = loadOpen(boardId, reportId);
        User actor = loadUser(userId);
        report.snooze(nowUtc().plusDays(request.getDays()), actor);
        broadcast(boardId, actor);
        publishSlackReply(report, ":zzz: " + request.getDays() + "일 뒤 다시 검토하기로 했어요");
        return toItem(report, nowUtc(), null);
    }

    @Transactional
    public IssueReportResponse.Item decline(
            String boardId, String reportId, String userId, IssueReportRequest.Decline request) {
        boardPermissionService.checkAdminOrAbove(boardId, userId);
        BoardIssueReport report = loadOpen(boardId, reportId);
        User actor = loadUser(userId);
        report.decline(request.getReason().trim(), actor);
        broadcast(boardId, actor);
        publishSlackReply(report, ":no_entry_sign: 이번엔 진행하지 않기로 했어요\n> " + escapeSlack(report.getDeclineReason()));
        return toItem(report, nowUtc(), null);
    }

    /** 보류·반려를 되돌린다. 전환·병합은 태스크가 이미 생겼으므로 되돌리지 않는다. */
    @Transactional
    public IssueReportResponse.Item reopen(String boardId, String reportId, String userId) {
        boardPermissionService.checkAdminOrAbove(boardId, userId);
        BoardIssueReport report = load(boardId, reportId);
        IssueReportStatus status = report.getStatus();
        if (status != IssueReportStatus.SNOOZED && status != IssueReportStatus.DECLINED) {
            throw new BusinessException(ErrorCode.ISSUE_REPORT_NOT_REOPENABLE);
        }
        report.reopen();
        broadcast(boardId, loadUser(userId));
        return toItem(report, nowUtc(), null);
    }

    // ==================== 후속 (슬랙 연동) ====================

    /**
     * 제보로 만든/병합한 태스크가 완료되면 원 슬랙 스레드에 한 번만 ✅ 회신한다.
     * {@code TaskCompletedEvent} 리스너가 커밋 뒤 별도 스레드에서 부른다.
     */
    @Transactional
    public void onTaskCompleted(String taskId) {
        List<BoardIssueReport> reports = reportRepository.findByTaskIdAndStatusIn(
                taskId, List.of(IssueReportStatus.ACCEPTED, IssueReportStatus.MERGED));
        if (reports.isEmpty()) return;
        Task task = taskRepository.findById(taskId).orElse(null);
        if (task == null) return;
        for (BoardIssueReport report : reports) {
            if (report.getSlackMessageTs() == null || !report.markDoneNotified()) continue;
            publishSlackReply(
                    report,
                    ":white_check_mark: *" + task.getTaskKey() + " " + escapeSlack(task.getTitle()) + "* 완료됐어요\n<"
                            + boardUrl(task.getBoard().getId(), task.getId()) + "|보드에서 보기>");
        }
    }

    /** 슬랙 원문에서 가져온 이미지를 제보 첨부에 덧붙인다 (s3_key/content_type 맵 목록). */
    @Transactional
    public void appendAttachments(String reportId, List<Map<String, Object>> entries) {
        if (entries.isEmpty()) return;
        BoardIssueReport report = reportRepository.findById(reportId).orElse(null);
        if (report == null) return;
        List<Map<String, Object>> all = new ArrayList<>();
        if (report.getAttachmentsJson() != null && !report.getAttachmentsJson().isBlank()) {
            try {
                all.addAll(objectMapper.readValue(
                        report.getAttachmentsJson(), new TypeReference<List<Map<String, Object>>>() {}));
            } catch (Exception e) {
                log.warn("Ignoring unreadable attachments of issue report {}", reportId);
            }
        }
        all.addAll(entries);
        try {
            report.attachFiles(objectMapper.writeValueAsString(all));
        } catch (Exception e) {
            throw new IllegalStateException("Failed to serialize issue report attachments", e);
        }
        broadcast(report.getBoard().getId(), null);
    }

    // ==================== 헬퍼 ====================

    private BoardIssueReport load(String boardId, String reportId) {
        return reportRepository
                .findById(reportId)
                .filter(r -> r.getBoard().getId().equals(boardId))
                .orElseThrow(() -> new BusinessException(ErrorCode.ISSUE_REPORT_NOT_FOUND));
    }

    private BoardIssueReport loadOpen(String boardId, String reportId) {
        BoardIssueReport report = load(boardId, reportId);
        if (!report.isOpen(nowUtc())) {
            throw new BusinessException(ErrorCode.ISSUE_REPORT_ALREADY_TRIAGED);
        }
        return report;
    }

    private User loadUser(String userId) {
        return userRepository.findById(userId).orElseThrow(() -> new BusinessException(ErrorCode.USER_NOT_FOUND));
    }

    /** 보드 행 잠금 — 보드별 일련번호를 동시 제보에서도 겹치지 않게 발급한다. */
    private Board lockBoard(String boardId) {
        return boardRepository
                .findByIdWithLock(boardId)
                .orElseThrow(() -> new BusinessException(ErrorCode.BOARD_NOT_FOUND));
    }

    private int nextNumber(String boardId) {
        return reportRepository.findMaxReportNumber(boardId) + 1;
    }

    private Sprint currentSprint(String milestoneId) {
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        return sprintRepository.findByMilestoneIdOrderBySequenceNoAsc(milestoneId).stream()
                .filter(s -> s.stateOn(today) == SprintState.CURRENT)
                .findFirst()
                .orElse(null);
    }

    private String buildTaskDescription(BoardIssueReport report) {
        StringBuilder sb = new StringBuilder();
        if (report.getBody() != null) sb.append(report.getBody()).append("\n\n");
        sb.append("제보 #R-").append(report.getReportNumber()).append(" · ").append(displayReporter(report));
        if (report.getSlackPermalink() != null) {
            sb.append("\n슬랙 원문: ").append(report.getSlackPermalink());
        }
        for (IssueReportResponse.Attachment a : readAttachments(report)) {
            sb.append("\n첨부: ").append(a.getUrl());
        }
        return sb.toString();
    }

    private String displayReporter(BoardIssueReport report) {
        if (report.getReporter() != null) return report.getReporter().getName();
        return report.getReporterName() != null ? report.getReporterName() : "알 수 없음";
    }

    private String moveAttachments(List<String> tempKeys, String reportId) {
        List<Map<String, Object>> stored = new ArrayList<>();
        for (String tempKey : tempKeys) {
            if (!fileUploadService.tempFileExists(tempKey)) {
                throw new BusinessException(ErrorCode.TEMP_FILE_NOT_FOUND);
            }
            FileUploadService.PermanentResult result =
                    fileUploadService.moveToPermanent(tempKey, "issue-reports", reportId);
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("s3_key", result.getS3Key());
            if (result.getThumbnailS3Key() != null) entry.put("thumbnail_s3_key", result.getThumbnailS3Key());
            entry.put("content_type", result.getContentType());
            stored.add(entry);
        }
        try {
            return objectMapper.writeValueAsString(stored);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to serialize issue report attachments", e);
        }
    }

    private List<IssueReportResponse.Attachment> readAttachments(BoardIssueReport report) {
        if (report.getAttachmentsJson() == null || report.getAttachmentsJson().isBlank()) return List.of();
        try {
            List<Map<String, Object>> raw =
                    objectMapper.readValue(report.getAttachmentsJson(), new TypeReference<>() {});
            List<IssueReportResponse.Attachment> out = new ArrayList<>();
            for (Map<String, Object> entry : raw) {
                Object key = entry.get("s3_key");
                if (key == null) continue;
                Object thumb = entry.get("thumbnail_s3_key");
                out.add(IssueReportResponse.Attachment.builder()
                        .url(fileUploadService.resolveUrl(String.valueOf(key)))
                        .thumbnailUrl(thumb != null ? fileUploadService.resolveUrl(String.valueOf(thumb)) : null)
                        .contentType(
                                entry.get("content_type") != null ? String.valueOf(entry.get("content_type")) : null)
                        .build());
            }
            return out;
        } catch (Exception e) {
            log.warn("Failed to read attachments of issue report {}: {}", report.getId(), e.getMessage());
            return List.of();
        }
    }

    private IssueReportResponse.Item toItem(BoardIssueReport report, LocalDateTime now, Task taskOrNull) {
        return IssueReportResponse.Item.of(
                report,
                now,
                readAttachments(report),
                taskOrNull != null ? taskOrNull.getTaskKey() : null,
                taskOrNull != null ? taskOrNull.getTitle() : null);
    }

    private void broadcast(String boardId, User actorOrNull) {
        LocalDateTime now = nowUtc();
        // 방금 저장한 엔티티도 포함되도록 같은 트랜잭션에서 센다
        int openCount = (int) reportRepository.findByBoardIdWithUsers(boardId).stream()
                .filter(r -> r.isOpen(now))
                .count();
        webSocketEventService.sendBoardEvent(
                boardId,
                BoardEventType.ISSUE_REPORT_CHANGED,
                actorOrNull != null ? actorOrNull.getId() : "slack",
                actorOrNull != null ? actorOrNull.getName() : "Slack",
                Map.of("open_count", openCount));
    }

    private void publishSlackReply(BoardIssueReport report, String mrkdwnText) {
        if (report.getSlackChannelId() == null
                || report.getSlackMessageTs() == null
                || report.getSlackTeamId() == null) {
            return;
        }
        eventPublisher.publishEvent(new IssueReportSlackReplyEvent(
                report.getSlackTeamId(), report.getSlackChannelId(), report.getSlackMessageTs(), mrkdwnText));
    }

    private String boardUrl(String boardId, String taskIdOrNull) {
        String base = frontendUrl.replaceAll("/+$", "") + "/boards/" + boardId;
        return taskIdOrNull != null ? base + "?task=" + taskIdOrNull : base;
    }

    private static LocalDateTime nowUtc() {
        return LocalDateTime.now(ZoneOffset.UTC);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private static String truncate(String s, int max) {
        return s.length() > max ? s.substring(0, max - 1) + "…" : s;
    }

    /** 슬랙 mrkdwn 제어 문자 이스케이프 */
    private static String escapeSlack(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }
}
