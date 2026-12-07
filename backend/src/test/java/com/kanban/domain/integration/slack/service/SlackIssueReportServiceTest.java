package com.kanban.domain.integration.slack.service;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("슬랙 제보 단축키 — 텍스트·링크 조립")
class SlackIssueReportServiceTest {

    @Test
    @DisplayName("퍼머링크: 일반 메시지와 스레드 답글")
    void permalink() {
        assertThat(SlackIssueReportService.permalink("cookapps", "C123", "1733550000.123456", null))
                .isEqualTo("https://cookapps.slack.com/archives/C123/p1733550000123456");
        assertThat(SlackIssueReportService.permalink("cookapps", "C123", "1733550001.000200", "1733550000.123456"))
                .isEqualTo("https://cookapps.slack.com/archives/C123/p1733550001000200"
                        + "?thread_ts=1733550000.123456&cid=C123");
        assertThat(SlackIssueReportService.permalink(null, "C123", "1.2", null)).isNull();
    }

    @Test
    @DisplayName("이름 있는 멘션은 살리고 링크는 풀어 쓴다, 제목은 앞머리 멘션을 뗀다")
    void cleanTextAndTitle() {
        String raw = "<@U01|민지> 스토리 3-7 보상 팝업 &amp; 로비 튕김\n<https://x.dev/log|로그> 첨부";
        String cleaned = SlackIssueReportService.cleanSlackText(raw);
        assertThat(cleaned).isEqualTo("@민지 스토리 3-7 보상 팝업 & 로비 튕김\n로그 (https://x.dev/log) 첨부");
        assertThat(SlackIssueReportService.firstLine(cleaned)).isEqualTo("스토리 3-7 보상 팝업 & 로비 튕김");
        assertThat(SlackIssueReportService.firstLine("")).isEmpty();
        assertThat(SlackIssueReportService.firstLine("가".repeat(300))).hasSize(200);
    }

    @Test
    @DisplayName("이름 없는 멘션만 있는 첫 줄은 건너뛰고 다음 줄을 제목으로 (실제 제보 #R-1 사례)")
    void mentionOnlyFirstLine() {
        String raw = "<@U0AAA> <@U0BBB>\n소탕 횟수 증가 → 스토리 소탕?/도전? 횟수 증가 로 수정 하면 좋을듯합니다.";
        String cleaned = SlackIssueReportService.cleanSlackText(raw);
        assertThat(cleaned).doesNotContain("@사용자").doesNotContain("<@");
        assertThat(SlackIssueReportService.firstLine(cleaned))
                .isEqualTo("소탕 횟수 증가 → 스토리 소탕?/도전? 횟수 증가 로 수정 하면 좋을듯합니다.");
        // 같은 줄에 붙어 있어도 앞머리 멘션은 떨어진다
        assertThat(SlackIssueReportService.firstLine(SlackIssueReportService.cleanSlackText("<@U1><@U2> 상점 멈춤")))
                .isEqualTo("상점 멈춤");
        assertThat(SlackIssueReportService.cleanSlackText("<!here> <!subteam^S1|@qa> 확인 부탁"))
                .isEqualTo("@qa 확인 부탁");
    }
}
