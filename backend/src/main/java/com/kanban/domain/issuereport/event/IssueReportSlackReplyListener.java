package com.kanban.domain.issuereport.event;

import com.kanban.domain.integration.slack.SlackInstallation;
import com.kanban.domain.integration.slack.SlackInstallationRepository;
import com.kanban.domain.integration.slack.service.SlackApiClient;
import com.kanban.domain.integration.slack.service.SlackOAuthService;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/** 제보 처리 결과를 원 슬랙 스레드에 답글로 남기고 원 메시지 리액션을 바꾼다 (best-effort — 실패해도 제보 처리는 유지). */
@Slf4j
@Component
@RequiredArgsConstructor
public class IssueReportSlackReplyListener {

    private final SlackInstallationRepository installationRepository;
    private final SlackOAuthService slackOAuthService;
    private final SlackApiClient slackApiClient;

    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onReply(IssueReportSlackReplyEvent event) {
        try {
            // 같은 워크스페이스면 어느 설치든 같은 봇 토큰이다
            List<SlackInstallation> installations = installationRepository.findActiveByTeamId(event.slackTeamId());
            if (installations.isEmpty()) {
                log.info("Skip issue report Slack reply: no active installation for team {}", event.slackTeamId());
                return;
            }
            String botToken = slackOAuthService.decryptBotToken(installations.get(0));
            // 리액션은 reactions:write 스코프가 필요하다 — 재설치 전 워크스페이스는 missing_scope 로 실패하지만 답글은 그대로 남긴다
            for (String name : event.removeReactions()) {
                try {
                    slackApiClient.removeReaction(botToken, event.channelId(), event.threadTs(), name);
                } catch (Exception e) {
                    log.info(
                            "Issue report reaction :{}: remove skipped (channel {}): {}",
                            name,
                            event.channelId(),
                            e.getMessage());
                }
            }
            if (event.addReaction() != null) {
                try {
                    slackApiClient.addReaction(botToken, event.channelId(), event.threadTs(), event.addReaction());
                } catch (Exception e) {
                    log.info(
                            "Issue report reaction :{}: add skipped (channel {}): {}",
                            event.addReaction(),
                            event.channelId(),
                            e.getMessage());
                }
            }
            if (event.mrkdwnText() == null) return;
            slackApiClient.postThreadReply(
                    botToken,
                    event.channelId(),
                    event.threadTs(),
                    List.of(Map.of("type", "section", "text", Map.of("type", "mrkdwn", "text", event.mrkdwnText()))));
        } catch (Exception e) {
            log.warn("Issue report Slack reply failed (channel {}): {}", event.channelId(), e.getMessage());
        }
    }
}
