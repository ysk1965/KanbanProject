package com.kanban.domain.integration.slack.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.kanban.domain.board.Board;
import com.kanban.domain.board.BoardMemberRepository;
import com.kanban.domain.integration.slack.SlackInstallation;
import com.kanban.domain.integration.slack.SlackInstallationRepository;
import com.kanban.domain.integration.slack.SlackUserLinkRepository;
import com.kanban.domain.issuereport.BoardIssueReport;
import com.kanban.domain.issuereport.IssueReportKind;
import com.kanban.domain.issuereport.IssueReportSeverity;
import com.kanban.domain.issuereport.service.IssueReportService;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("🎫 리액션 → 제보함")
class SlackTicketReactionTest {

    SlackInstallationRepository installations = mock(SlackInstallationRepository.class);
    SlackUserLinkRepository userLinks = mock(SlackUserLinkRepository.class);
    BoardMemberRepository members = mock(BoardMemberRepository.class);
    SlackOAuthService oauth = mock(SlackOAuthService.class);
    SlackApiClient api = mock(SlackApiClient.class);
    IssueReportService reports = mock(IssueReportService.class);
    SlackIssueReportService service;

    Map<String, Object> event = Map.of(
            "type", "reaction_added",
            "reaction", "ticket",
            "user", "U_REACTOR",
            "item", Map.of("type", "message", "channel", "C1", "ts", "1733550000.000100"));
    Map<String, Object> payload = Map.of("team_id", "T1", "event", event);

    @BeforeEach
    void setUp() {
        service =
                new SlackIssueReportService(installations, userLinks, members, oauth, api, reports, new ObjectMapper());
        SlackInstallation inst = mock(SlackInstallation.class);
        Board board = Board.builder().id("B1").name("오토배틀러").build();
        when(inst.getBoard()).thenReturn(board);
        when(inst.getDefaultChannelId()).thenReturn("C1");
        when(installations.findActiveByTeamId("T1")).thenReturn(List.of(inst));
        when(oauth.decryptBotToken(inst)).thenReturn("xoxb");
        when(userLinks.findBySlackUserId(anyString())).thenReturn(Optional.empty());
    }

    @Test
    @DisplayName("메시지를 읽어 첫 줄을 제목으로, 퍼머링크와 함께 담는다")
    void createsReport() {
        when(reports.findSlackDuplicate("B1", "C1", "1733550000.000100")).thenReturn(Optional.empty());
        when(api.conversationsMessage("xoxb", "C1", "1733550000.000100"))
                .thenReturn(Map.of(
                        "messages", List.of(Map.of("ts", "1733550000.000100", "text", "아르카나 일러 해상도 낮음\n원본은 2048"))));
        when(api.getPermalink("xoxb", "C1", "1733550000.000100")).thenReturn("https://x.slack.com/p1");

        service.handleTicketReaction(event, payload);

        verify(reports)
                .createFromSlack(
                        eq("B1"),
                        isNull(),
                        eq("슬랙 사용자"),
                        eq("아르카나 일러 해상도 낮음"),
                        eq("아르카나 일러 해상도 낮음\n원본은 2048"),
                        eq(IssueReportKind.BUG),
                        eq(IssueReportSeverity.NORMAL),
                        eq("T1"),
                        eq("C1"),
                        eq("1733550000.000100"),
                        eq("https://x.slack.com/p1"));
    }

    @Test
    @DisplayName("이미 제보된 메시지면 다시 담지 않는다")
    void skipsDuplicate() {
        when(reports.findSlackDuplicate("B1", "C1", "1733550000.000100"))
                .thenReturn(Optional.of(mock(BoardIssueReport.class)));
        service.handleTicketReaction(event, payload);
        verify(reports, never())
                .createFromSlack(any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    @DisplayName("다른 리액션은 무시 — 이미지만 있는 메시지는 기본 제목")
    void imageOnlyTitle() {
        when(reports.findSlackDuplicate(anyString(), anyString(), anyString())).thenReturn(Optional.empty());
        when(api.conversationsMessage(anyString(), anyString(), anyString())).thenReturn(Map.of("messages", List.of()));
        when(api.conversationsReplies("xoxb", "C1", "1733550000.000100", 200))
                .thenReturn(Map.of("messages", List.of(Map.of("ts", "1733550000.000100", "text", ""))));
        service.handleTicketReaction(event, payload);
        verify(reports)
                .createFromSlack(
                        eq("B1"),
                        isNull(),
                        anyString(),
                        eq("슬랙 메시지 (텍스트 없음)"),
                        any(),
                        any(),
                        any(),
                        any(),
                        any(),
                        any(),
                        any());
    }

    @Test
    @DisplayName("이미지 첨부만, 크기 상한 안에서 고른다")
    void imageFilter() {
        Map<String, Object> message = Map.of(
                "files",
                List.of(
                        Map.of("id", "F1", "mimetype", "image/png", "size", 1000),
                        Map.of("id", "F2", "mimetype", "application/pdf", "size", 1000),
                        Map.of("id", "F3", "mimetype", "image/jpeg", "size", 99L * 1024 * 1024)));
        assertThat(SlackIssueReportImageImporter.imageFiles(message)).hasSize(1);
    }

    @Test
    @DisplayName("BRIDGE 와 연결된 슬랙 사용자면 엔티티가 아니라 사용자 ID 를 넘긴다 (트랜잭션 밖 지연 로딩 방지)")
    void linkedReporterPassesId() {
        com.kanban.domain.integration.slack.SlackUserLink link =
                mock(com.kanban.domain.integration.slack.SlackUserLink.class);
        com.kanban.domain.user.User user = mock(com.kanban.domain.user.User.class);
        when(user.getId()).thenReturn("USER-1");
        when(link.getUser()).thenReturn(user);
        when(userLinks.findBySlackUserId("U_REACTOR")).thenReturn(Optional.of(link));
        when(members.existsByBoardIdAndUserId("B1", "USER-1")).thenReturn(true);
        when(reports.findSlackDuplicate(anyString(), anyString(), anyString())).thenReturn(Optional.empty());
        when(api.conversationsMessage(anyString(), anyString(), anyString()))
                .thenReturn(Map.of("messages", List.of(Map.of("ts", "1733550000.000100", "text", "소탕 횟수 문구"))));

        service.handleTicketReaction(event, payload);

        verify(reports)
                .createFromSlack(
                        eq("B1"), eq("USER-1"), any(), eq("소탕 횟수 문구"), any(), any(), any(), any(), any(), any(), any());
        verify(user, never()).getName();
    }
}
