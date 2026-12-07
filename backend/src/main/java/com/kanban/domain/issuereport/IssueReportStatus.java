package com.kanban.domain.issuereport;

/**
 * 제보 처리 상태. NEW 만 제보함의 "새 제보"에 보인다.
 * SNOOZED 는 snooze_until 이 지나면 조회 시 NEW 로 취급된다(스케줄러 없이 읽을 때 판정).
 */
public enum IssueReportStatus {
    NEW,
    ACCEPTED, // 새 태스크로 전환됨
    MERGED, // 기존 태스크에 병합됨
    SNOOZED,
    DECLINED
}
