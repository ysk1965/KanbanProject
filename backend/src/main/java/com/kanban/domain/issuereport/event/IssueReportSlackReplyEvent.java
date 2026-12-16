package com.kanban.domain.issuereport.event;

import java.util.List;

/**
 * 제보의 원 슬랙 메시지 스레드에 남길 답글과 원 메시지 리액션. 커밋 후 비동기로 보낸다(트랜잭션 안에서 HTTP 금지 —
 * 커넥션 풀 고갈 재발 방지). 문구는 트랜잭션 안에서 미리 조립해 둔다.
 *
 * <p>{@code mrkdwnText}가 null 이면 답글 없이 리액션만 바꾼다. {@code addReaction}은 처리 결과를 원 메시지
 * 🎫 옆에 보여 주는 이모지 이름(콜론 없이), {@code removeReactions}는 앞선 처리 결과(보류·반려)에서 단 것.
 */
public record IssueReportSlackReplyEvent(
        String slackTeamId,
        String channelId,
        String threadTs,
        String mrkdwnText,
        String addReaction,
        List<String> removeReactions) {

    public IssueReportSlackReplyEvent(String slackTeamId, String channelId, String threadTs, String mrkdwnText) {
        this(slackTeamId, channelId, threadTs, mrkdwnText, null, List.of());
    }

    public IssueReportSlackReplyEvent {
        removeReactions = removeReactions != null ? List.copyOf(removeReactions) : List.of();
    }
}
