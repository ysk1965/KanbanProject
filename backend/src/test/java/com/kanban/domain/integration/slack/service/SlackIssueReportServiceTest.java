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
    @DisplayName("멘션·링크 마크업 정리 후 첫 줄을 제목으로")
    void cleanTextAndTitle() {
        String raw = "<@U01|민지> 스토리 3-7 보상 팝업 &amp; 로비 튕김\n<https://x.dev/log|로그> 첨부";
        String cleaned = SlackIssueReportService.cleanSlackText(raw);
        assertThat(cleaned).isEqualTo("@민지 스토리 3-7 보상 팝업 & 로비 튕김\n로그 (https://x.dev/log) 첨부");
        assertThat(SlackIssueReportService.firstLine(cleaned)).isEqualTo("@민지 스토리 3-7 보상 팝업 & 로비 튕김");
        assertThat(SlackIssueReportService.firstLine("")).isEmpty();
        assertThat(SlackIssueReportService.firstLine("가".repeat(300))).hasSize(200);
    }
}
