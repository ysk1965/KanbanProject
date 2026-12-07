package com.kanban.domain.issuereport;

import com.kanban.domain.board.Board;
import com.kanban.domain.common.BaseTimeEntity;
import com.kanban.domain.user.User;
import jakarta.persistence.*;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.UUID;
import lombok.*;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

/**
 * 보드 제보함 항목. 제보자는 제목만 쓰고, 피처·스프린트·담당자는 Owner/Admin 이 분류할 때 정한다.
 *
 * <p>태스크는 soft delete({@code @SQLRestriction})라 ManyToOne 으로 들고 있으면 삭제된 태스크를 로드할 때
 * 예외가 나므로 ID 문자열로만 보관한다. users 참조는 탈퇴 시 SET NULL 이며 표시용 이름은 {@link #reporterName}에
 * 스냅샷으로 남긴다(BRIDGE 계정 없는 슬랙 사용자도 이름만으로 제보 가능).
 */
@Entity
@Table(name = "board_issue_reports")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@AllArgsConstructor
@Builder
public class BoardIssueReport extends BaseTimeEntity {

    @Id
    @Column(name = "id", length = 36)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "board_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Board board;

    @Column(name = "report_number", nullable = false)
    private Integer reportNumber;

    @Column(name = "title", nullable = false, length = 200)
    private String title;

    @Column(name = "body", columnDefinition = "TEXT")
    private String body;

    @Enumerated(EnumType.STRING)
    @Column(name = "kind", nullable = false, length = 20)
    private IssueReportKind kind;

    @Enumerated(EnumType.STRING)
    @Column(name = "severity", nullable = false, length = 20)
    private IssueReportSeverity severity;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    @Builder.Default
    private IssueReportStatus status = IssueReportStatus.NEW;

    @Enumerated(EnumType.STRING)
    @Column(name = "source", nullable = false, length = 30)
    private IssueReportSource source;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reporter_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private User reporter;

    @Column(name = "reporter_name", length = 100)
    private String reporterName;

    @Column(name = "slack_team_id", length = 50)
    private String slackTeamId;

    @Column(name = "slack_channel_id", length = 50)
    private String slackChannelId;

    @Column(name = "slack_message_ts", length = 50)
    private String slackMessageTs;

    @Column(name = "slack_permalink", length = 500)
    private String slackPermalink;

    /** [{url, thumbnail_url, s3_key, content_type}] JSON 배열. 서비스에서 직렬화한다. */
    @Column(name = "attachments_json", columnDefinition = "TEXT")
    private String attachmentsJson;

    @Column(name = "task_id", length = 36)
    private String taskId;

    /** 받아들인 제보가 들어간 '{마일스톤}_이슈' 태스크의 체크리스트 항목 */
    @Column(name = "checklist_item_id", length = 36)
    private String checklistItemId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "triaged_by_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private User triagedBy;

    @Column(name = "triaged_at")
    private LocalDateTime triagedAt;

    @Column(name = "snooze_until")
    private LocalDateTime snoozeUntil;

    @Column(name = "decline_reason", length = 500)
    private String declineReason;

    /** 연결 태스크 완료를 슬랙 스레드에 알린 시각 — 한 번만 알린다 */
    @Column(name = "done_notified_at")
    private LocalDateTime doneNotifiedAt;

    @PrePersist
    public void prePersist() {
        if (this.id == null) {
            this.id = UUID.randomUUID().toString();
        }
    }

    /** 보류 기한이 지난 SNOOZED 는 NEW 와 같다. */
    public IssueReportStatus effectiveStatus(LocalDateTime nowUtc) {
        if (status == IssueReportStatus.SNOOZED && snoozeUntil != null && !snoozeUntil.isAfter(nowUtc)) {
            return IssueReportStatus.NEW;
        }
        return status;
    }

    public boolean isOpen(LocalDateTime nowUtc) {
        return effectiveStatus(nowUtc) == IssueReportStatus.NEW;
    }

    public void attachFiles(String attachmentsJson) {
        this.attachmentsJson = attachmentsJson;
    }

    public void accept(String taskId, String checklistItemId, User by) {
        this.status = IssueReportStatus.ACCEPTED;
        this.taskId = taskId;
        this.checklistItemId = checklistItemId;
        markTriaged(by);
    }

    public void merge(String taskId, User by) {
        this.status = IssueReportStatus.MERGED;
        this.taskId = taskId;
        markTriaged(by);
    }

    public void snooze(LocalDateTime until, User by) {
        this.status = IssueReportStatus.SNOOZED;
        this.snoozeUntil = until;
        markTriaged(by);
    }

    public void decline(String reason, User by) {
        this.status = IssueReportStatus.DECLINED;
        this.declineReason = reason;
        markTriaged(by);
    }

    /** 완료 회신은 한 번만 — 이미 알렸으면 false */
    public boolean markDoneNotified() {
        if (this.doneNotifiedAt != null) return false;
        this.doneNotifiedAt = LocalDateTime.now(ZoneOffset.UTC);
        return true;
    }

    /** 처리 취소 — 실수로 반려·보류한 제보를 제보함으로 되돌린다. 전환·병합된 태스크는 그대로 둔다. */
    public void reopen() {
        this.status = IssueReportStatus.NEW;
        this.snoozeUntil = null;
        this.declineReason = null;
        this.taskId = null;
        this.checklistItemId = null;
        this.triagedBy = null;
        this.triagedAt = null;
    }

    private void markTriaged(User by) {
        this.triagedBy = by;
        this.triagedAt = LocalDateTime.now(ZoneOffset.UTC);
    }
}
