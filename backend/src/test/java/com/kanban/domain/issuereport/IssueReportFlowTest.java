package com.kanban.domain.issuereport;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kanban.domain.block.Block;
import com.kanban.domain.block.BlockRepository;
import com.kanban.domain.block.BlockType;
import com.kanban.domain.block.FixedBlockType;
import com.kanban.domain.board.Board;
import com.kanban.domain.board.BoardMember;
import com.kanban.domain.board.BoardMemberRepository;
import com.kanban.domain.board.BoardRepository;
import com.kanban.domain.board.BoardRole;
import com.kanban.domain.checklist.ChecklistItemRepository;
import com.kanban.domain.feature.Feature;
import com.kanban.domain.feature.FeatureRepository;
import com.kanban.domain.issuereport.dto.IssueReportRequest;
import com.kanban.domain.issuereport.dto.IssueReportResponse;
import com.kanban.domain.issuereport.event.IssueReportSlackReplyEvent;
import com.kanban.domain.issuereport.service.IssueReportService;
import com.kanban.domain.milestone.Milestone;
import com.kanban.domain.milestone.MilestoneRepository;
import com.kanban.domain.sprint.Sprint;
import com.kanban.domain.sprint.SprintRepository;
import com.kanban.domain.task.TaskRepository;
import com.kanban.domain.user.User;
import com.kanban.domain.user.UserRepository;
import com.kanban.global.exception.BusinessException;
import com.kanban.global.exception.ErrorCode;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.event.ApplicationEvents;
import org.springframework.test.context.event.RecordApplicationEvents;
import org.springframework.transaction.support.TransactionTemplate;

/** 보드 제보함 흐름 — test 프로파일(H2)에서 서비스를 실제 저장소로 끝까지 돌린다. */
@SpringBootTest
@ActiveProfiles("test")
@DisplayName("보드 제보함 흐름")
@RecordApplicationEvents
class IssueReportFlowTest {

    @Autowired
    ApplicationEvents events;

    @Autowired
    IssueReportService service;

    @Autowired
    TransactionTemplate tx;

    @Autowired
    UserRepository userRepository;

    @Autowired
    BoardRepository boardRepository;

    @Autowired
    BoardMemberRepository boardMemberRepository;

    @Autowired
    BlockRepository blockRepository;

    @Autowired
    FeatureRepository featureRepository;

    @Autowired
    TaskRepository taskRepository;

    @Autowired
    ChecklistItemRepository checklistItemRepository;

    @Autowired
    MilestoneRepository milestoneRepository;

    @Autowired
    SprintRepository sprintRepository;

    @Autowired
    BoardIssueReportRepository reportRepository;

    @Autowired
    com.kanban.domain.comment.CommentRepository commentRepository;

    record Fixture(String boardId, String featureId, String ownerId, String memberId, String viewerId) {}

    private Fixture setup() {
        return tx.execute(s -> {
            User owner = newUser("오너");
            User member = newUser("멤버");
            User viewer = newUser("뷰어");
            Board board = boardRepository.save(
                    Board.builder().name("오토배틀러").owner(owner).build());
            boardMemberRepository.save(BoardMember.builder()
                    .board(board)
                    .user(owner)
                    .role(BoardRole.OWNER)
                    .build());
            boardMemberRepository.save(BoardMember.builder()
                    .board(board)
                    .user(member)
                    .role(BoardRole.MEMBER)
                    .build());
            boardMemberRepository.save(BoardMember.builder()
                    .board(board)
                    .user(viewer)
                    .role(BoardRole.VIEWER)
                    .build());
            blockRepository.save(Block.builder()
                    .board(board)
                    .name("Task")
                    .type(BlockType.FIXED)
                    .fixedType(FixedBlockType.TASK)
                    .position(0)
                    .build());
            Feature feature = featureRepository.save(
                    Feature.builder().board(board).title("스토리 모드").build());
            return new Fixture(board.getId(), feature.getId(), owner.getId(), member.getId(), viewer.getId());
        });
    }

    private User newUser(String name) {
        return userRepository.save(User.builder()
                .email(UUID.randomUUID() + "@test.local")
                .name(name)
                .build());
    }

    private IssueReportRequest.Create create(String title) {
        return new IssueReportRequest.Create(title, "iOS 에서만 재현", IssueReportKind.BUG, IssueReportSeverity.HIGH, null);
    }

    @Test
    @DisplayName("뷰어도 제보 가능, 번호는 보드별 1부터, 대기 수에 잡힌다")
    void viewerCanReportAndNumbersIncrement() {
        Fixture f = setup();
        IssueReportResponse.Item first = service.create(f.boardId(), f.viewerId(), create("보상 팝업 중복"));
        IssueReportResponse.Item second = service.create(f.boardId(), f.memberId(), create("덱 저장 버튼 위치"));

        assertThat(first.getReportNumber()).isEqualTo(1);
        assertThat(second.getReportNumber()).isEqualTo(2);
        assertThat(first.getStatus()).isEqualTo(IssueReportStatus.NEW);
        assertThat(first.getReporterName()).isEqualTo("뷰어");

        IssueReportResponse.ListResponse list = service.list(f.boardId(), f.viewerId());
        assertThat(list.getOpenCount()).isEqualTo(2);
        assertThat(list.getReports())
                .extracting(IssueReportResponse.Item::getReportNumber)
                .containsExactly(2, 1);
    }

    @Test
    @DisplayName("받아들이기: '이슈' 피처 › '미지정_이슈' 태스크에 담당자 체크리스트 + 원문 댓글, 다시 처리하면 409")
    void acceptAddsChecklistToIssueTask() {
        Fixture f = setup();
        IssueReportResponse.Item first = service.create(f.boardId(), f.memberId(), create("보상 팝업 중복"));
        IssueReportResponse.Item second = service.create(f.boardId(), f.viewerId(), create("덱 저장 버튼"));

        IssueReportResponse.AcceptResult r1 = service.accept(
                f.boardId(), first.getId(), f.ownerId(), new IssueReportRequest.Accept(null, null, f.memberId(), null));
        IssueReportResponse.AcceptResult r2 = service.accept(
                f.boardId(),
                second.getId(),
                f.ownerId(),
                new IssueReportRequest.Accept("덱 저장 위치 조정", null, null, null));

        assertThat(r1.getReport().getStatus()).isEqualTo(IssueReportStatus.ACCEPTED);
        assertThat(r1.getTaskTitle()).isEqualTo("미지정_이슈");
        assertThat(r2.getTaskId()).isEqualTo(r1.getTaskId()); // 같은 이슈 태스크에 쌓인다
        assertThat(r1.getReport().getChecklistItemId()).isEqualTo(r1.getChecklistItemId());

        tx.executeWithoutResult(s -> {
            var task = taskRepository.findById(r1.getTaskId()).orElseThrow();
            assertThat(task.getFeature().getTitle()).isEqualTo("이슈");
            var items = checklistItemRepository.findByTaskIdOrderByPositionAsc(task.getId());
            assertThat(items).extracting(c -> c.getTitle()).containsExactly("보상 팝업 중복", "덱 저장 위치 조정");
            assertThat(items.get(0).getAssignee().getId()).isEqualTo(f.memberId());
            assertThat(items.get(1).getAssignee()).isNull();
            var comments = commentRepository.findAll().stream()
                    .filter(c -> r1.getChecklistItemId().equals(c.getChecklistItemId()))
                    .toList();
            assertThat(comments).hasSize(1);
            assertThat(comments.get(0).getContent()).contains("제보 #R-1").contains("iOS 에서만 재현");
            assertThat(featureRepository.findByBoardIdOrderByPositionAsc(f.boardId()).stream()
                            .filter(ft -> "이슈".equals(ft.getTitle())))
                    .hasSize(1);
        });

        assertThat(service.list(f.boardId(), f.ownerId()).getOpenCount()).isZero();
        assertThatThrownBy(() ->
                        service.decline(f.boardId(), first.getId(), f.ownerId(), new IssueReportRequest.Decline("중복")))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.ISSUE_REPORT_ALREADY_TRIAGED);
    }

    @Test
    @DisplayName("분류는 관리자 이상만 — 멤버가 반려하면 거부")
    void memberCannotTriage() {
        Fixture f = setup();
        IssueReportResponse.Item report = service.create(f.boardId(), f.memberId(), create("일러 해상도"));
        assertThatThrownBy(() -> service.decline(
                        f.boardId(), report.getId(), f.memberId(), new IssueReportRequest.Decline("아님")))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    @DisplayName("반려 → 되돌리기 → 보류 → 병합(태스크 댓글)")
    void declineReopenSnoozeMerge() {
        Fixture f = setup();
        IssueReportResponse.Item report = service.create(f.boardId(), f.memberId(), create("상점 탭 멈춤"));

        IssueReportResponse.Item declined =
                service.decline(f.boardId(), report.getId(), f.ownerId(), new IssueReportRequest.Decline("의도된 동작"));
        assertThat(declined.getStatus()).isEqualTo(IssueReportStatus.DECLINED);
        assertThat(declined.getDeclineReason()).isEqualTo("의도된 동작");
        assertThat(declined.getTriagedByName()).isEqualTo("오너");

        IssueReportResponse.Item reopened = service.reopen(f.boardId(), report.getId(), f.ownerId());
        assertThat(reopened.getStatus()).isEqualTo(IssueReportStatus.NEW);
        assertThat(reopened.getDeclineReason()).isNull();

        IssueReportResponse.Item snoozed =
                service.snooze(f.boardId(), report.getId(), f.ownerId(), new IssueReportRequest.Snooze(3));
        assertThat(snoozed.getStatus()).isEqualTo(IssueReportStatus.SNOOZED);
        assertThat(service.list(f.boardId(), f.ownerId()).getOpenCount()).isZero();
        assertThatThrownBy(() ->
                        service.merge(f.boardId(), report.getId(), f.ownerId(), new IssueReportRequest.Merge("x")))
                .isInstanceOf(BusinessException.class);

        service.reopen(f.boardId(), report.getId(), f.ownerId());
        IssueReportResponse.AcceptResult target = service.accept(
                f.boardId(),
                service.create(f.boardId(), f.memberId(), create("상점 로딩")).getId(),
                f.ownerId(),
                new IssueReportRequest.Accept(null, null, null, null));
        IssueReportResponse.Item merged = service.merge(
                f.boardId(), report.getId(), f.ownerId(), new IssueReportRequest.Merge(target.getTaskId()));
        assertThat(merged.getStatus()).isEqualTo(IssueReportStatus.MERGED);
        assertThat(merged.getTaskTitle()).isEqualTo("미지정_이슈");
        // 마일스톤·스프린트가 없으면 스프린트 담기는 조용히 건너뛴다
        assertThat(target.getSprintName()).isNull();
    }

    @Test
    @DisplayName("슬랙 제보 반려 → 원 메시지에 🚫 리액션, 되돌리면 떼고, 보류 뒤 전환하면 💤 떼고 ✅")
    void slackReactionsFollowStatus() {
        Fixture f = setup();
        var slackReport = service.createFromSlack(
                f.boardId(),
                null,
                "QA 담당",
                "브리올 획득 연출",
                null,
                IssueReportKind.BUG,
                IssueReportSeverity.HIGH,
                "T1",
                "C1",
                "1733550000.000200",
                null);
        String id = slackReport.getId();

        events.clear();
        service.decline(f.boardId(), id, f.ownerId(), new IssueReportRequest.Decline("러브랑 통일하기 어려움"));
        IssueReportSlackReplyEvent declined = lastReply();
        assertThat(declined.addReaction()).isEqualTo("no_entry_sign");
        assertThat(declined.removeReactions()).isEmpty();
        assertThat(declined.mrkdwnText()).contains("진행하지 않기로");

        service.reopen(f.boardId(), id, f.ownerId());
        IssueReportSlackReplyEvent reopened = lastReply();
        assertThat(reopened.mrkdwnText()).isNull();
        assertThat(reopened.addReaction()).isNull();
        assertThat(reopened.removeReactions()).containsExactly("no_entry_sign");

        service.snooze(f.boardId(), id, f.ownerId(), new IssueReportRequest.Snooze(3));
        assertThat(lastReply().addReaction()).isEqualTo("zzz");
        service.reopen(f.boardId(), id, f.ownerId());
        assertThat(lastReply().removeReactions()).containsExactly("zzz");

        service.accept(f.boardId(), id, f.ownerId(), new IssueReportRequest.Accept(null, null, null, null));
        IssueReportSlackReplyEvent accepted = lastReply();
        assertThat(accepted.addReaction()).isEqualTo("white_check_mark");
        assertThat(accepted.removeReactions()).isEmpty();
    }

    private IssueReportSlackReplyEvent lastReply() {
        List<IssueReportSlackReplyEvent> replies =
                events.stream(IssueReportSlackReplyEvent.class).toList();
        assertThat(replies).isNotEmpty();
        return replies.get(replies.size() - 1);
    }

    @Test
    @DisplayName("스프린트를 지정하면 '{마일스톤}_이슈' 태스크를 그 마일스톤에 만들어 스프린트에 담는다")
    void acceptIntoGivenSprint() {
        Fixture f = setup();
        String sprintId = tx.execute(s -> {
            Board board = boardRepository.findById(f.boardId()).orElseThrow();
            Milestone m = milestoneRepository.save(Milestone.builder()
                    .board(board)
                    .title("1차 업데이트")
                    .startDate(LocalDate.now().minusDays(3))
                    .endDate(LocalDate.now().plusDays(10))
                    .build());
            return sprintRepository
                    .save(Sprint.builder()
                            .milestone(m)
                            .name("Sprint 1")
                            .sequenceNo(1)
                            .startDate(LocalDate.now().minusDays(3))
                            .endDate(LocalDate.now().plusDays(10))
                            .build())
                    .getId();
        });
        IssueReportResponse.Item report = service.create(f.boardId(), f.memberId(), create("상점 탭 멈춤"));

        IssueReportResponse.AcceptResult result = service.accept(
                f.boardId(), report.getId(), f.ownerId(), new IssueReportRequest.Accept(null, null, null, sprintId));

        assertThat(result.getSprintName()).isEqualTo("Sprint 1");
        assertThat(result.getTaskTitle()).isEqualTo("1차 업데이트_이슈");
        tx.executeWithoutResult(s -> {
            var task = taskRepository.findById(result.getTaskId()).orElseThrow();
            assertThat(task.getSprint().getId()).isEqualTo(sprintId);
            assertThat(task.getMilestone().getId())
                    .isEqualTo(task.getSprint().getMilestone().getId());
        });
    }

    @Test
    @DisplayName("슬랙 제보가 들어간 체크리스트 항목이 완료되면 한 번만 완료 회신 — 이슈 태스크 완료로는 안 알린다")
    void completionNotifiedOnce() {
        Fixture f = setup();
        var slackReport = service.createFromSlack(
                f.boardId(),
                null,
                "QA 담당",
                "보상 팝업 중복",
                "iOS",
                IssueReportKind.BUG,
                IssueReportSeverity.HIGH,
                "T1",
                "C1",
                "1733550000.000100",
                "https://x.slack.com/archives/C1/p1733550000000100");
        assertThat(slackReport.getReporterName()).isEqualTo("QA 담당");
        IssueReportResponse.AcceptResult result = service.accept(
                f.boardId(), slackReport.getId(), f.ownerId(), new IssueReportRequest.Accept(null, null, null, null));

        service.onTaskCompleted(result.getTaskId());
        assertThat(reportRepository.findById(slackReport.getId()).orElseThrow().getDoneNotifiedAt())
                .isNull();

        service.onChecklistItemCompleted(result.getChecklistItemId());
        var first = reportRepository.findById(slackReport.getId()).orElseThrow().getDoneNotifiedAt();
        assertThat(first).isNotNull();
        service.onChecklistItemCompleted(result.getChecklistItemId());
        assertThat(reportRepository.findById(slackReport.getId()).orElseThrow().getDoneNotifiedAt())
                .isEqualTo(first);
    }
}
