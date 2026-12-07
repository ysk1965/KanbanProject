package com.kanban.domain.issuereport.dto;

import com.kanban.domain.issuereport.BoardIssueReport;
import com.kanban.domain.issuereport.IssueReportKind;
import com.kanban.domain.issuereport.IssueReportSeverity;
import com.kanban.domain.issuereport.IssueReportSource;
import com.kanban.domain.issuereport.IssueReportStatus;
import java.time.LocalDateTime;
import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;

public class IssueReportResponse {

    @Getter
    @Builder
    @AllArgsConstructor
    public static class Attachment {
        private String url;
        private String thumbnailUrl;
        private String contentType;
    }

    @Getter
    @Builder
    @AllArgsConstructor
    public static class Item {
        private String id;
        private Integer reportNumber;
        private String title;
        private String body;
        private IssueReportKind kind;
        private IssueReportSeverity severity;
        /** 보류 기한이 지난 SNOOZED 는 NEW 로 내려간다. */
        private IssueReportStatus status;

        private IssueReportSource source;
        private String reporterId;
        private String reporterName;
        private String slackPermalink;
        private List<Attachment> attachments;
        private String taskId;
        private String taskKey;
        private String taskTitle;
        private String checklistItemId;
        private String triagedByName;
        private LocalDateTime triagedAt;
        private LocalDateTime snoozeUntil;
        private String declineReason;
        private LocalDateTime createdAt;

        public static Item of(
                BoardIssueReport r,
                LocalDateTime nowUtc,
                List<Attachment> attachments,
                String taskKey,
                String taskTitle) {
            return Item.builder()
                    .id(r.getId())
                    .reportNumber(r.getReportNumber())
                    .title(r.getTitle())
                    .body(r.getBody())
                    .kind(r.getKind())
                    .severity(r.getSeverity())
                    .status(r.effectiveStatus(nowUtc))
                    .source(r.getSource())
                    .reporterId(r.getReporter() != null ? r.getReporter().getId() : null)
                    .reporterName(r.getReporter() != null ? r.getReporter().getName() : r.getReporterName())
                    .slackPermalink(r.getSlackPermalink())
                    .attachments(attachments)
                    .taskId(r.getTaskId())
                    .taskKey(taskKey)
                    .taskTitle(taskTitle)
                    .checklistItemId(r.getChecklistItemId())
                    .triagedByName(r.getTriagedBy() != null ? r.getTriagedBy().getName() : null)
                    .triagedAt(r.getTriagedAt())
                    .snoozeUntil(r.getSnoozeUntil())
                    .declineReason(r.getDeclineReason())
                    .createdAt(r.getCreatedAt())
                    .build();
        }
    }

    @Getter
    @Builder
    @AllArgsConstructor
    public static class ListResponse {
        private List<Item> reports;
        /** 처리 대기(NEW + 기한 지난 보류) 수 — 탭 배지 */
        private int openCount;
    }

    /** 받아들이기 결과 — 스프린트는 담을 곳이 없으면 비어 있다. */
    @Getter
    @Builder
    @AllArgsConstructor
    public static class AcceptResult {
        private Item report;
        private String taskId;
        private String taskKey;
        private String taskTitle;
        private String checklistItemId;
        private String sprintName;
    }

    @Getter
    @Builder
    @AllArgsConstructor
    public static class DuplicateTask {
        private String taskId;
        private String taskKey;
        private String title;
    }

    /** AI 추천 — 고를 근거가 없으면 해당 필드는 비어 있다(non_null 이라 키째 빠짐). */
    @Getter
    @Builder
    @AllArgsConstructor
    public static class Suggestion {
        private String featureId;
        private String featureTitle;
        private String assigneeId;
        private String assigneeName;
        private List<DuplicateTask> duplicates;
        private String reason;
    }
}
