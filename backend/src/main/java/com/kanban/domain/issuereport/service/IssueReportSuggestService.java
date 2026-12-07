package com.kanban.domain.issuereport.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.kanban.domain.board.BoardMember;
import com.kanban.domain.board.BoardMemberRepository;
import com.kanban.domain.board.service.BoardPermissionService;
import com.kanban.domain.checklist.ChecklistItem;
import com.kanban.domain.checklist.ChecklistItemRepository;
import com.kanban.domain.feature.Feature;
import com.kanban.domain.feature.FeatureRepository;
import com.kanban.domain.issuereport.BoardIssueReport;
import com.kanban.domain.issuereport.BoardIssueReportRepository;
import com.kanban.domain.issuereport.dto.IssueReportResponse;
import com.kanban.domain.subscription.CreditConsumption;
import com.kanban.domain.subscription.service.AiCreditService;
import com.kanban.domain.task.Task;
import com.kanban.domain.task.TaskRepository;
import com.kanban.global.config.AIProvider;
import com.kanban.global.config.AIResponse;
import com.kanban.global.exception.BusinessException;
import com.kanban.global.exception.ErrorCode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 제보 → 피처·담당자·중복 태스크 AI 추천 (크레딧 1).
 *
 * <p>메서드에 트랜잭션을 걸지 않는다 — DB 읽기는 읽기 전용 트랜잭션으로 짧게 끝내고 AI 호출(수 초~수십 초)은 커넥션
 * 없이 한다(커넥션 풀 고갈 재발 방지). AI 에는 ID 대신 번호를 보여 주고 번호로 돌려받아 없는 ID 를 지어내지 못하게
 * 한다. 담당자 근거는 피처별 체크리스트 담당 이력(최근 많이 맡은 사람)이다.
 */
@Slf4j
@Service
public class IssueReportSuggestService {

    static final String FEATURE_TYPE = "ISSUE_REPORT_SUGGEST";
    private static final int MAX_TASK_CANDIDATES = 150;
    private static final int MAX_DUPLICATES = 3;
    private static final int MAX_TOKENS = 300;

    private final BoardIssueReportRepository reportRepository;
    private final FeatureRepository featureRepository;
    private final TaskRepository taskRepository;
    private final ChecklistItemRepository checklistItemRepository;
    private final BoardMemberRepository boardMemberRepository;
    private final BoardPermissionService boardPermissionService;
    private final AiCreditService aiCreditService;
    private final AIProvider aiProvider;
    private final ObjectMapper objectMapper;
    private final TransactionTemplate readOnlyTx;

    @Value("${ai.provider:claude}")
    private String provider;

    @Value("${ai.claude.model.team:claude-haiku-4-5-20251001}")
    private String claudeModel;

    @Value("${ai.openai.model.team:gpt-4o-mini}")
    private String openaiModel;

    public IssueReportSuggestService(
            BoardIssueReportRepository reportRepository,
            FeatureRepository featureRepository,
            TaskRepository taskRepository,
            ChecklistItemRepository checklistItemRepository,
            BoardMemberRepository boardMemberRepository,
            BoardPermissionService boardPermissionService,
            AiCreditService aiCreditService,
            AIProvider aiProvider,
            ObjectMapper objectMapper,
            @Qualifier("readOnlyTransactionTemplate") TransactionTemplate readOnlyTx) {
        this.reportRepository = reportRepository;
        this.featureRepository = featureRepository;
        this.taskRepository = taskRepository;
        this.checklistItemRepository = checklistItemRepository;
        this.boardMemberRepository = boardMemberRepository;
        this.boardPermissionService = boardPermissionService;
        this.aiCreditService = aiCreditService;
        this.aiProvider = aiProvider;
        this.objectMapper = objectMapper;
        this.readOnlyTx = readOnlyTx;
    }

    record Option(String id, String label) {}

    record DupOption(String id, String key, String title) {}

    /** 트랜잭션 안에서 만든 AI 입력 — 밖으로는 엔티티가 아니라 이 값만 들고 나간다 */
    record Catalog(
            String reportText, List<Option> features, List<Option> members, List<DupOption> tasks, String text) {}

    public IssueReportResponse.Suggestion suggest(String boardId, String reportId, String userId) {
        boardPermissionService.checkAdminOrAbove(boardId, userId);
        Catalog catalog = readOnlyTx.execute(s -> buildCatalog(boardId, reportId));
        if (catalog == null || catalog.features().isEmpty()) {
            return IssueReportResponse.Suggestion.builder()
                    .duplicates(List.of())
                    .build();
        }

        CreditConsumption consumed = aiCreditService.consumeCredit(boardId, userId, FEATURE_TYPE, 1);
        AIResponse response;
        try {
            String model = "openai".equals(provider) ? openaiModel : claudeModel;
            response = aiProvider.chatWithUsage(SYSTEM_PROMPT, catalog.text(), model, MAX_TOKENS, 0.0);
        } catch (Exception e) {
            aiCreditService.refundCredit(boardId, userId, FEATURE_TYPE, consumed);
            log.warn(
                    "Issue report AI suggestion failed: board={} report={} error={}",
                    boardId,
                    reportId,
                    e.getMessage());
            throw new BusinessException(ErrorCode.ISSUE_REPORT_SUGGEST_FAILED);
        }
        return parse(response.content(), catalog);
    }

    private static final String SYSTEM_PROMPT = """
            You triage an issue report on a game-development kanban board.
            Given the report, pick:
            - "feature": the number of the feature (product area) it belongs to, or null if none fits.
            - "assignee": the number of the member best suited to handle it, or null. Prefer members who have
              recently handled work in the chosen feature (listed next to each feature). Do not guess wildly.
            - "duplicates": up to 3 numbers of existing open tasks that describe the SAME problem (not merely the
              same area). Return [] when none clearly match — precision over recall.
            - "reason": one short Korean sentence (under 60 characters) explaining the feature/assignee choice.
            Respond with JSON only: {"feature":N|null,"assignee":N|null,"duplicates":[N],"reason":"..."}
            """;

    Catalog buildCatalog(String boardId, String reportId) {
        BoardIssueReport report = reportRepository
                .findById(reportId)
                .filter(r -> r.getBoard().getId().equals(boardId))
                .orElseThrow(() -> new BusinessException(ErrorCode.ISSUE_REPORT_NOT_FOUND));
        String reportText =
                report.getTitle() + (report.getBody() != null ? "\n" + truncate(report.getBody(), 1500) : "");

        List<Feature> features = featureRepository.findByBoardIdOrderByPositionAsc(boardId).stream()
                .filter(f -> !Boolean.TRUE.equals(f.getIsInbox()))
                .toList();
        List<Option> memberOptions = new ArrayList<>();
        Map<String, Integer> memberIndex = new HashMap<>();
        for (BoardMember m : boardMemberRepository.findByBoardId(boardId)) {
            memberIndex.put(m.getUser().getId(), memberOptions.size());
            memberOptions.add(new Option(m.getUser().getId(), m.getUser().getName()));
        }

        // 피처별 담당 이력: featureId → (memberIdx → count)
        Map<String, Map<Integer, Integer>> history = new HashMap<>();
        for (ChecklistItem c : checklistItemRepository.findByBoardIdWithTask(boardId)) {
            if (c.getAssignee() == null || c.getTask() == null || c.getTask().getFeature() == null) continue;
            Integer idx = memberIndex.get(c.getAssignee().getId());
            if (idx == null) continue;
            history.computeIfAbsent(c.getTask().getFeature().getId(), k -> new HashMap<>())
                    .merge(idx, 1, Integer::sum);
        }

        List<Task> openTasks = taskRepository.findByBoardIdWithFetch(boardId).stream()
                .filter(t -> !Boolean.TRUE.equals(t.getIsCompleted()))
                .sorted(Comparator.comparing(Task::getUpdatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .limit(MAX_TASK_CANDIDATES)
                .toList();

        StringBuilder text = new StringBuilder("Report:\n").append(reportText).append("\n\nFeatures:\n");
        List<Option> featureOptions = new ArrayList<>();
        for (Feature f : features) {
            featureOptions.add(new Option(f.getId(), f.getTitle()));
            text.append(featureOptions.size()).append(". ").append(f.getTitle());
            Map<Integer, Integer> h = history.get(f.getId());
            if (h != null && !h.isEmpty()) {
                text.append(" — handled by: ");
                h.entrySet().stream()
                        .sorted(Map.Entry.<Integer, Integer>comparingByValue().reversed())
                        .limit(3)
                        .forEach(e -> text.append('#').append(e.getKey() + 1).append(' '));
            }
            text.append('\n');
        }
        text.append("\nMembers:\n");
        for (int i = 0; i < memberOptions.size(); i++) {
            text.append('#')
                    .append(i + 1)
                    .append(' ')
                    .append(memberOptions.get(i).label())
                    .append('\n');
        }
        text.append("\nOpen tasks:\n");
        List<DupOption> taskOptions = new ArrayList<>();
        for (Task t : openTasks) {
            taskOptions.add(new DupOption(t.getId(), t.getTaskKey(), t.getTitle()));
            text.append(taskOptions.size()).append(". ");
            if (t.getFeature() != null)
                text.append('[').append(t.getFeature().getTitle()).append("] ");
            text.append(t.getTitle()).append('\n');
        }
        text.append("\nMember numbers in \"assignee\" refer to the #N list.");
        return new Catalog(reportText, featureOptions, memberOptions, taskOptions, text.toString());
    }

    IssueReportResponse.Suggestion parse(String content, Catalog catalog) {
        IssueReportResponse.Suggestion.SuggestionBuilder out =
                IssueReportResponse.Suggestion.builder().duplicates(List.of());
        JsonNode node = readJson(content);
        if (node == null) return out.build();

        Option feature = pick(node.get("feature"), catalog.features());
        if (feature != null) out.featureId(feature.id()).featureTitle(feature.label());
        Option member = pick(node.get("assignee"), catalog.members());
        if (member != null) out.assigneeId(member.id()).assigneeName(member.label());

        Map<String, IssueReportResponse.DuplicateTask> dups = new LinkedHashMap<>();
        JsonNode arr = node.get("duplicates");
        if (arr != null && arr.isArray()) {
            for (JsonNode n : arr) {
                if (dups.size() >= MAX_DUPLICATES || !n.canConvertToInt()) continue;
                int i = n.asInt();
                if (i < 1 || i > catalog.tasks().size()) continue;
                DupOption t = catalog.tasks().get(i - 1);
                dups.putIfAbsent(
                        t.id(),
                        IssueReportResponse.DuplicateTask.builder()
                                .taskId(t.id())
                                .taskKey(t.key())
                                .title(t.title())
                                .build());
            }
        }
        out.duplicates(new ArrayList<>(dups.values()));
        JsonNode reason = node.get("reason");
        if (reason != null && reason.isTextual()) out.reason(truncate(reason.asText(), 120));
        return out.build();
    }

    private static Option pick(JsonNode n, List<Option> options) {
        if (n == null || !n.canConvertToInt()) return null;
        int i = n.asInt();
        return i >= 1 && i <= options.size() ? options.get(i - 1) : null;
    }

    private JsonNode readJson(String content) {
        if (content == null) return null;
        int start = content.indexOf('{');
        int end = content.lastIndexOf('}');
        if (start < 0 || end <= start) return null;
        try {
            return objectMapper.readTree(content.substring(start, end + 1));
        } catch (Exception e) {
            log.debug("Unparseable issue report suggestion: {}", content);
            return null;
        }
    }

    private static String truncate(String s, int max) {
        return s.length() > max ? s.substring(0, max - 1) + "…" : s;
    }
}
