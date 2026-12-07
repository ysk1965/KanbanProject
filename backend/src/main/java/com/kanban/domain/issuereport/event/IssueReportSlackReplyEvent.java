package com.kanban.domain.issuereport.event;

/**
 * 제보의 원 슬랙 메시지 스레드에 남길 답글. 커밋 후 비동기로 보낸다(트랜잭션 안에서 HTTP 금지 —
 * 커넥션 풀 고갈 재발 방지). 문구는 트랜잭션 안에서 미리 조립해 둔다.
 */
public record IssueReportSlackReplyEvent(String slackTeamId, String channelId, String threadTs, String mrkdwnText) {}
