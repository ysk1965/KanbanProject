package com.kanban.domain.issuereport.event;

/** 슬랙 출처 제보가 저장됐다 — 커밋 뒤 원문 이미지를 가져와 첨부한다. */
public record IssueReportSlackCreatedEvent(String reportId, String slackTeamId, String channelId, String messageTs) {}
