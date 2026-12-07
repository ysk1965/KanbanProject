package com.kanban.domain.integration.slack.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.kanban.domain.board.BoardMemberRepository;
import com.kanban.domain.integration.slack.SlackInstallation;
import com.kanban.domain.integration.slack.SlackInstallationRepository;
import com.kanban.domain.integration.slack.SlackUserLinkRepository;
import com.kanban.domain.issuereport.BoardIssueReport;
import com.kanban.domain.issuereport.IssueReportKind;
import com.kanban.domain.issuereport.IssueReportSeverity;
import com.kanban.domain.issuereport.service.IssueReportService;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

/**
 * 슬랙 메시지 단축키 "보드에 제보" → 모달 → 보드 제보함.
 *
 * <p>흐름: 메시지 ⋯ 메뉴의 단축키({@link #CALLBACK_SHORTCUT}) → 제목(메시지 첫 줄)·본문·종류·심각도를 미리 채운
 * 모달을 연다 → 제출({@link #CALLBACK_SUBMIT}, view_submission)에서 제보를 만들고 모달을 완료 화면으로 바꾼다
 * → 커밋 후 원 메시지 스레드에 "제보함에 담았어요" 답글.
 *
 * <p>보드 결정은 멘션 체크리스트와 같다: ① 채널이 기본 채널인 보드 설치 → ② 워크스페이스에 보드 설치가 하나뿐 →
 * ③ 그 외엔 모달에서 보드를 고르게 한다. 원 메시지 위치(채널·ts·퍼머링크)는 모달의 private_metadata 로 전달한다.
 *
 * <p>슬랙 앱 설정에서 Message Shortcut(callback_id = {@value #CALLBACK_SHORTCUT})을 등록해야 메뉴에 나타난다.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SlackIssueReportService {

    public static final String CALLBACK_SHORTCUT = "bridge_report_message";
    public static final String CALLBACK_SUBMIT = "bridge_report_submit";
    /** 이 리액션이 달린 메시지를 제보함에 담는다 (:ticket: 🎫) */
    public static final String TICKET_REACTION = "ticket";

    private static final String BLOCK_BOARD = "report_board";
    private static final String BLOCK_TITLE = "report_title";
    private static final String BLOCK_BODY = "report_body";
    private static final String BLOCK_KIND = "report_kind";
    private static final String BLOCK_SEVERITY = "report_severity";
    private static final String ACTION_VALUE = "value";

    private static final int TITLE_MAX = 200;
    private static final int BODY_MAX = 3000; // plain_text_input 상한
    private static final int OPTION_TEXT_MAX = 75;

    private final SlackInstallationRepository installationRepository;
    private final SlackUserLinkRepository userLinkRepository;
    private final BoardMemberRepository boardMemberRepository;
    private final SlackOAuthService slackOAuthService;
    private final SlackApiClient slackApiClient;
    private final IssueReportService issueReportService;
    private final ObjectMapper objectMapper;

    // ==================== 1단계: 메시지 단축키 → 모달 ====================

    @SuppressWarnings("unchecked")
    public void handleMessageShortcut(Map<String, Object> payload) {
        Map<String, Object> team = (Map<String, Object>) payload.get("team");
        Map<String, Object> channel = (Map<String, Object>) payload.get("channel");
        Map<String, Object> message = (Map<String, Object>) payload.get("message");
        String triggerId = str(payload.get("trigger_id"));
        String responseUrl = str(payload.get("response_url"));
        if (team == null || channel == null || message == null || triggerId == null) {
            log.warn("Slack report shortcut payload missing fields");
            return;
        }
        String teamId = str(team.get("id"));
        String channelId = str(channel.get("id"));
        String ts = str(message.get("ts"));

        List<SlackInstallation> boardInstallations = installationRepository.findActiveByTeamId(teamId).stream()
                .filter(si -> si.getBoard() != null)
                .toList();
        if (boardInstallations.isEmpty()) {
            respondEphemeral(responseUrl, "이 워크스페이스에 연결된 BRIDGE 보드가 없어요. 보드 설정 → Slack 연동에서 먼저 연결해 주세요.");
            return;
        }
        SlackInstallation resolved = resolveInstallation(boardInstallations, channelId);
        String botToken = slackOAuthService.decryptBotToken(resolved != null ? resolved : boardInstallations.get(0));

        // 보드가 정해졌으면 같은 메시지 중복 제보를 모달 열기 전에 막는다
        if (resolved != null) {
            Optional<BoardIssueReport> dup =
                    issueReportService.findSlackDuplicate(resolved.getBoard().getId(), channelId, ts);
            if (dup.isPresent()) {
                slackApiClient.viewsOpen(
                        botToken,
                        triggerId,
                        infoView("이미 제보된 메시지예요 (#R-" + dup.get().getReportNumber() + ")\n> "
                                + escape(dup.get().getTitle())));
                return;
            }
        }

        Map<String, Object> meta = new HashMap<>();
        meta.put("t", teamId);
        meta.put("d", team.get("domain"));
        meta.put("c", channelId);
        meta.put("ts", ts);
        meta.put("th", message.get("thread_ts"));
        if (resolved != null) meta.put("b", resolved.getBoard().getId());

        String text = cleanSlackText(str(message.get("text")));
        String title = firstLine(text);

        List<Map<String, Object>> blocks = new ArrayList<>();
        if (resolved == null) {
            blocks.add(boardSelect(boardInstallations));
        }
        blocks.add(input(BLOCK_TITLE, "제목", plainInput(title, false, TITLE_MAX), false));
        blocks.add(input(BLOCK_BODY, "내용", plainInput(truncate(text, BODY_MAX), true, BODY_MAX), true));
        blocks.add(input(
                BLOCK_KIND,
                "종류",
                select(List.of(option("버그", "BUG"), option("개선", "IMPROVEMENT"), option("질문", "QUESTION")), 0),
                false));
        blocks.add(input(
                BLOCK_SEVERITY,
                "심각도",
                select(List.of(option("긴급", "HIGH"), option("보통", "NORMAL"), option("낮음", "LOW")), 1),
                false));
        blocks.add(Map.of(
                "type",
                "context",
                "elements",
                List.of(Map.of(
                        "type",
                        "mrkdwn",
                        "text",
                        (resolved != null ? "*" + escape(resolved.getBoard().getName()) + "* 보드 " : "")
                                + "제보함에 원문 링크와 함께 담겨요. 보드 관리자가 확인한 뒤 태스크로 배분해요."))));

        Map<String, Object> view = new LinkedHashMap<>();
        view.put("type", "modal");
        view.put("callback_id", CALLBACK_SUBMIT);
        view.put("title", plain("보드에 제보"));
        view.put("submit", plain("제보"));
        view.put("close", plain("취소"));
        view.put("private_metadata", writeJson(meta));
        view.put("blocks", blocks);
        slackApiClient.viewsOpen(botToken, triggerId, view);
    }

    // ==================== 2단계: 모달 제출 → 제보 생성 ====================

    /**
     * view_submission 응답 본문. null 이면 빈 200(모달 닫힘), 아니면 {@code response_action}을 담은 맵.
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> handleSubmission(Map<String, Object> payload) {
        Map<String, Object> view = (Map<String, Object>) payload.get("view");
        Map<String, Object> user = (Map<String, Object>) payload.get("user");
        if (view == null) return null;

        Map<String, Object> meta = readJson(str(view.get("private_metadata")));
        Map<String, Object> values =
                view.get("state") instanceof Map<?, ?> state && state.get("values") instanceof Map<?, ?> v
                        ? (Map<String, Object>) v
                        : Map.of();

        String teamId = str(meta.get("t"));
        String channelId = str(meta.get("c"));
        String ts = str(meta.get("ts"));
        String boardId = meta.get("b") != null ? str(meta.get("b")) : selectedValue(values, BLOCK_BOARD);
        if (teamId == null || channelId == null || ts == null || boardId == null) {
            return errors(BLOCK_TITLE, "제보할 보드를 확인할 수 없어요. 다시 시도해 주세요.");
        }
        // 고른 보드가 정말 이 워크스페이스에 연결된 보드인지 확인 (metadata 위조 방지)
        if (installationRepository.findActiveByTeamIdAndBoardId(teamId, boardId).isEmpty()) {
            return errors(meta.get("b") != null ? BLOCK_TITLE : BLOCK_BOARD, "이 워크스페이스에 연결된 보드가 아니에요.");
        }

        String title = Optional.ofNullable(inputValue(values, BLOCK_TITLE))
                .map(String::trim)
                .orElse("");
        if (title.isEmpty()) {
            return errors(BLOCK_TITLE, "제목을 적어 주세요.");
        }
        Optional<BoardIssueReport> dup = issueReportService.findSlackDuplicate(boardId, channelId, ts);
        if (dup.isPresent()) {
            return errors(BLOCK_TITLE, "이미 #R-" + dup.get().getReportNumber() + " 으로 제보된 메시지예요.");
        }

        String slackUserId = user != null ? str(user.get("id")) : null;
        String reporterUserId = slackUserId == null
                ? null
                : userLinkRepository
                        .findBySlackUserId(slackUserId)
                        .map(link -> link.getUser().getId())
                        .filter(id -> boardMemberRepository.existsByBoardIdAndUserId(boardId, id))
                        .orElse(null);
        String reporterName =
                user == null ? null : Optional.ofNullable(str(user.get("name"))).orElse(str(user.get("username")));

        BoardIssueReport report = issueReportService.createFromSlack(
                boardId,
                reporterUserId,
                reporterName,
                truncate(title, TITLE_MAX),
                inputValue(values, BLOCK_BODY),
                parseEnum(IssueReportKind.class, selectedValue(values, BLOCK_KIND), IssueReportKind.BUG),
                parseEnum(IssueReportSeverity.class, selectedValue(values, BLOCK_SEVERITY), IssueReportSeverity.NORMAL),
                teamId,
                channelId,
                ts,
                permalink(str(meta.get("d")), channelId, ts, str(meta.get("th"))));

        return Map.of(
                "response_action",
                "update",
                "view",
                infoView(":inbox_tray: 제보함에 담았어요 (#R-" + report.getReportNumber() + ")\n> "
                        + escape(report.getTitle())));
    }

    // ==================== 🎫 리액션 → 제보 ====================

    /**
     * 메시지에 🎫({@value #TICKET_REACTION}) 리액션이 달리면 그 메시지를 제보함에 담는다.
     * 대화 당사자가 아니어도 "이건 챙겨야 한다"고 표시만 하면 된다. 보드를 정할 수 없거나 이미 제보된 메시지면
     * 조용히 넘긴다(보드 모호 시에만 안내 답글). 슬랙 HTTP 가 섞여 있어 트랜잭션 없이 별도 스레드에서 돈다.
     */
    @Async
    @SuppressWarnings("unchecked")
    public void handleTicketReaction(Map<String, Object> event, Map<String, Object> payload) {
        try {
            if (!(event.get("item") instanceof Map<?, ?> rawItem)) return;
            Map<String, Object> item = (Map<String, Object>) rawItem;
            if (!"message".equals(str(item.get("type")))) return;
            String teamId = str(payload.get("team_id"));
            String channelId = str(item.get("channel"));
            String ts = str(item.get("ts"));
            if (teamId == null || channelId == null || ts == null) return;

            List<SlackInstallation> boardInstallations = installationRepository.findActiveByTeamId(teamId).stream()
                    .filter(si -> si.getBoard() != null)
                    .toList();
            if (boardInstallations.isEmpty()) return;
            SlackInstallation installation = resolveInstallation(boardInstallations, channelId);
            String botToken =
                    slackOAuthService.decryptBotToken(installation != null ? installation : boardInstallations.get(0));
            if (installation == null) {
                replyInThread(
                        botToken, channelId, ts, "이 채널이 어느 보드의 채널인지 알 수 없어 🎫 제보를 담지 못했어요. 메시지 ⋯ 메뉴의 *보드에 제보*를 써 주세요.");
                return;
            }
            String boardId = installation.getBoard().getId();
            if (issueReportService.findSlackDuplicate(boardId, channelId, ts).isPresent()) return;

            Map<String, Object> message = fetchMessage(botToken, channelId, ts);
            if (message == null) {
                log.info("Ticket reaction ignored: cannot read message {} in {}", ts, channelId);
                return;
            }
            String text = cleanSlackText(str(message.get("text")));
            String title = firstLine(text);
            if (title.isBlank()) title = "슬랙 메시지 (텍스트 없음)";

            String slackUserId = str(event.get("user"));
            String reporterUserId = slackUserId == null
                    ? null
                    : userLinkRepository
                            .findBySlackUserId(slackUserId)
                            .map(link -> link.getUser().getId())
                            .filter(id -> boardMemberRepository.existsByBoardIdAndUserId(boardId, id))
                            .orElse(null);

            issueReportService.createFromSlack(
                    boardId,
                    reporterUserId,
                    "슬랙 사용자",
                    title,
                    truncate(text, BODY_MAX),
                    IssueReportKind.BUG,
                    IssueReportSeverity.NORMAL,
                    teamId,
                    channelId,
                    ts,
                    slackApiClient.getPermalink(botToken, channelId, ts));
        } catch (org.springframework.dao.DataIntegrityViolationException e) {
            log.debug("Ticket reaction raced with another report of the same message: {}", e.getMessage());
        } catch (Exception e) {
            log.warn("Failed to create issue report from ticket reaction: {}", e.getMessage());
        }
    }

    /**
     * 메시지 한 건을 읽는다. 최상위 메시지는 history 로, 스레드 답글이면 그 스레드를 훑어 찾는다.
     * 읽지 못하면 null (봇이 채널에 없거나 권한 부족).
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> fetchMessage(String botToken, String channelId, String ts) {
        try {
            Map<String, Object> res = slackApiClient.conversationsMessage(botToken, channelId, ts);
            Map<String, Object> found = findByTs(res, ts);
            if (found != null) return found;
            return findByTs(slackApiClient.conversationsReplies(botToken, channelId, ts, 200), ts);
        } catch (Exception e) {
            log.debug("Could not read Slack message {} in {}: {}", ts, channelId, e.getMessage());
            return null;
        }
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> findByTs(Map<String, Object> res, String ts) {
        if (res == null || !(res.get("messages") instanceof List<?> messages)) return null;
        for (Object m : messages) {
            if (m instanceof Map<?, ?> msg && ts.equals(String.valueOf(msg.get("ts")))) {
                return (Map<String, Object>) msg;
            }
        }
        return null;
    }

    private void replyInThread(String botToken, String channelId, String ts, String text) {
        try {
            slackApiClient.postThreadReply(
                    botToken,
                    channelId,
                    ts,
                    List.of(Map.of("type", "section", "text", Map.of("type", "mrkdwn", "text", text))));
        } catch (Exception e) {
            log.debug("Failed to post Slack thread reply: {}", e.getMessage());
        }
    }

    // ==================== 헬퍼 ====================

    /** ① 기본 채널 일치 → ② 유일한 보드 설치 → ③ 결정 불가(null) */
    private SlackInstallation resolveInstallation(List<SlackInstallation> installations, String channelId) {
        for (SlackInstallation si : installations) {
            if (Objects.equals(si.getDefaultChannelId(), channelId)) return si;
        }
        return installations.size() == 1 ? installations.get(0) : null;
    }

    private Map<String, Object> boardSelect(List<SlackInstallation> installations) {
        List<Map<String, Object>> options = new ArrayList<>();
        java.util.Set<String> seen = new java.util.HashSet<>();
        for (SlackInstallation si : installations) {
            if (options.size() >= 100) break;
            if (!seen.add(si.getBoard().getId())) continue;
            options.add(option(
                    truncate(si.getBoard().getName(), OPTION_TEXT_MAX),
                    si.getBoard().getId()));
        }
        Map<String, Object> select = new LinkedHashMap<>();
        select.put("type", "static_select");
        select.put("action_id", ACTION_VALUE);
        select.put("placeholder", plain("보드 선택"));
        select.put("options", options);
        return input(BLOCK_BOARD, "보드", select, false);
    }

    private Map<String, Object> select(List<Map<String, Object>> options, int initialIndex) {
        Map<String, Object> select = new LinkedHashMap<>();
        select.put("type", "static_select");
        select.put("action_id", ACTION_VALUE);
        select.put("options", options);
        select.put("initial_option", options.get(initialIndex));
        return select;
    }

    private Map<String, Object> plainInput(String initial, boolean multiline, int maxLength) {
        Map<String, Object> element = new LinkedHashMap<>();
        element.put("type", "plain_text_input");
        element.put("action_id", ACTION_VALUE);
        element.put("multiline", multiline);
        element.put("max_length", maxLength);
        if (initial != null && !initial.isBlank()) element.put("initial_value", initial);
        return element;
    }

    private Map<String, Object> input(String blockId, String label, Map<String, Object> element, boolean optional) {
        Map<String, Object> block = new LinkedHashMap<>();
        block.put("type", "input");
        block.put("block_id", blockId);
        block.put("label", plain(label));
        block.put("element", element);
        block.put("optional", optional);
        return block;
    }

    private Map<String, Object> infoView(String mrkdwn) {
        return Map.of(
                "type", "modal",
                "title", plain("보드에 제보"),
                "close", plain("닫기"),
                "blocks", List.of(Map.of("type", "section", "text", Map.of("type", "mrkdwn", "text", mrkdwn))));
    }

    private Map<String, Object> errors(String blockId, String message) {
        return Map.of("response_action", "errors", "errors", Map.of(blockId, message));
    }

    private Map<String, Object> option(String text, String value) {
        return Map.of("text", plain(text), "value", value);
    }

    private Map<String, Object> plain(String text) {
        return Map.of("type", "plain_text", "text", text);
    }

    @SuppressWarnings("unchecked")
    private String inputValue(Map<String, Object> values, String blockId) {
        if (!(values.get(blockId) instanceof Map<?, ?> block)) return null;
        if (!(block.get(ACTION_VALUE) instanceof Map<?, ?> action)) return null;
        Object value = action.get("value");
        return value != null ? String.valueOf(value) : null;
    }

    private String selectedValue(Map<String, Object> values, String blockId) {
        if (!(values.get(blockId) instanceof Map<?, ?> block)) return null;
        if (!(block.get(ACTION_VALUE) instanceof Map<?, ?> action)) return null;
        if (!(action.get("selected_option") instanceof Map<?, ?> selected)) return null;
        Object value = selected.get("value");
        return value != null ? String.valueOf(value) : null;
    }

    private static <E extends Enum<E>> E parseEnum(Class<E> type, String value, E fallback) {
        if (value == null) return fallback;
        try {
            return Enum.valueOf(type, value);
        } catch (IllegalArgumentException e) {
            return fallback;
        }
    }

    /** 슬랙 퍼머링크는 워크스페이스 도메인 + 채널 + ts 로 조립된다 (chat.getPermalink 호출 없이). */
    static String permalink(String domain, String channelId, String ts, String threadTs) {
        if (domain == null || channelId == null || ts == null) return null;
        String url = "https://" + domain + ".slack.com/archives/" + channelId + "/p" + ts.replace(".", "");
        if (threadTs != null && !threadTs.equals(ts)) {
            url += "?thread_ts=" + threadTs + "&cid=" + channelId;
        }
        return url;
    }

    /** 사용자 멘션·링크 마크업을 걷어내고 이스케이프를 되돌린다. */
    static String cleanSlackText(String raw) {
        if (raw == null) return "";
        // 요즘 슬랙은 멘션을 이름 없이 <@U123> 로만 보낸다(봇에 users:read 가 없어 이름을 알 수 없음) → 지운다.
        // 이름이 실려 온 멘션(<@U123|민지>)과 그룹 멘션 라벨은 살린다.
        String text = raw.replaceAll("<@[^>|]+\\|([^>]+)>", "@$1")
                .replaceAll("<@[^>]+>", "")
                .replaceAll("<!subteam\\^[^>|]+\\|([^>]+)>", "$1")
                .replaceAll("<![^>]+>", "")
                .replaceAll("<#[^>|]+\\|([^>]+)>", "#$1")
                .replaceAll("<#[^>]+>", "")
                .replaceAll("<(https?://[^>|]+)\\|([^>]+)>", "$2 ($1)")
                .replaceAll("<(https?://[^>]+)>", "$1");
        text = text.replace("&lt;", "<").replace("&gt;", ">").replace("&amp;", "&");
        // 멘션을 지운 자리의 공백을 줄 단위로 정리한다 (줄바꿈은 유지)
        StringBuilder out = new StringBuilder();
        for (String line : text.split("\\R", -1)) {
            out.append(line.replaceAll("[ \\t]+", " ").trim()).append('\n');
        }
        return out.toString().replaceAll("\n{3,}", "\n\n").trim();
    }

    /**
     * 제목 = 내용이 있는 첫 줄. 멘션만 있는 줄은 건너뛰고, 줄 앞머리의 멘션(@이름)은 떼어 낸다.
     * 예: "@민지 @준\n소탕 횟수 문구 수정" → "소탕 횟수 문구 수정"
     */
    static String firstLine(String text) {
        if (text == null || text.isBlank()) return "";
        for (String line : text.split("\\R")) {
            String stripped = line.replaceAll("^(\\s*@\\S+)+\\s*", "").trim();
            if (!stripped.isEmpty()) return truncate(stripped, TITLE_MAX);
        }
        return "";
    }

    private static String truncate(String s, int max) {
        if (s == null) return null;
        return s.length() > max ? s.substring(0, max - 1) + "…" : s;
    }

    private static String escape(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }

    private static String str(Object o) {
        return o == null || "null".equals(String.valueOf(o)) ? null : String.valueOf(o);
    }

    private String writeJson(Map<String, Object> map) {
        try {
            return objectMapper.writeValueAsString(map);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private Map<String, Object> readJson(String json) {
        if (json == null || json.isBlank()) return Map.of();
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception e) {
            return Map.of();
        }
    }

    private void respondEphemeral(String responseUrl, String text) {
        if (responseUrl == null) return;
        try {
            slackApiClient.postToResponseUrl(responseUrl, Map.of("response_type", "ephemeral", "text", text));
        } catch (Exception e) {
            log.warn("Failed to post ephemeral response: {}", e.getMessage());
        }
    }
}
