package com.kanban.domain.task;

import com.kanban.domain.block.Block;
import com.kanban.domain.board.Board;
import com.kanban.domain.common.BaseTimeEntity;
import com.kanban.domain.feature.Feature;
import com.kanban.domain.milestone.Milestone;
import com.kanban.domain.sprint.Sprint;
import com.kanban.domain.sprint.SprintColumn;
import com.kanban.domain.task.event.CompletionSignal;
import com.kanban.domain.user.User;
import jakarta.persistence.*;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.UUID;
import lombok.*;
import org.hibernate.annotations.ColumnDefault;
import org.hibernate.annotations.SQLRestriction;

@Entity
@SQLRestriction("deleted_at IS NULL")
@Table(
        name = "tasks",
        indexes = {
            @Index(name = "idx_task_board_id", columnList = "board_id"),
            @Index(name = "idx_task_feature_id", columnList = "feature_id"),
            @Index(name = "idx_task_block_id", columnList = "block_id"),
            @Index(name = "idx_task_board_completed", columnList = "board_id, is_completed"),
            @Index(name = "idx_task_board_position", columnList = "board_id, position"),
            @Index(name = "idx_tasks_sprint", columnList = "sprint_id")
        })
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@AllArgsConstructor
@Builder
public class Task extends BaseTimeEntity {

    @Id
    @Column(name = "id", length = 36)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "feature_id", nullable = false)
    private Feature feature;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "board_id", nullable = false)
    private Board board;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "block_id", nullable = false)
    private Block block;

    /**
     * 이 태스크가 배정된 마일스톤. nullable — 피처가 어떤 마일스톤에도 속하지 않으면 null.
     * 불변식: 값이 있으면 항상 이 태스크의 피처가 연결된 마일스톤 중 하나여야 한다.
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "milestone_id")
    private Milestone milestone;

    @Column(name = "title", nullable = false, length = 200)
    private String title;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    @Column(name = "start_date")
    private LocalDate startDate;

    @Column(name = "due_date")
    private LocalDate dueDate;

    @Column(name = "baseline_start_date")
    private LocalDate baselineStartDate;

    @Column(name = "baseline_due_date")
    private LocalDate baselineDueDate;

    @Column(name = "estimated_minutes")
    private Integer estimatedMinutes;

    @Column(name = "is_completed", nullable = false)
    @Builder.Default
    private Boolean isCompleted = false;

    @Column(name = "position", nullable = false)
    @Builder.Default
    private Integer position = 0;

    /**
     * 피처(서브태스크 리스트) 내 표시 순서. position은 칸반 블록 내 순서라 별도 관리한다.
     */
    @Column(name = "feature_position", nullable = false)
    @Builder.Default
    private Integer featurePosition = 0;

    /** 보드 내 태스크 순번 (사람이 읽는 키의 숫자부). 예: 42 */
    @Column(name = "task_number")
    private Integer taskNumber;

    /**
     * 사람이 읽는 불변 키. 예: "STORY-42". 생성 시 발급되며 보드 이동/삭제에도 바뀌지 않는다.
     * 전역 유니크(uk_tasks_task_key). 링크 해석은 이 값의 단일 인덱스 조회로 처리한다.
     */
    @Column(name = "task_key", length = 20)
    private String taskKey;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by", nullable = false)
    private User createdBy;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    /**
     * JIRA에서 pull된 QA 상태 (읽기전용). null이면 QA 흐름 밖(개발 소유).
     * JIRA 연동 카드에서만 세팅되며, 카드에 QA 뱃지/반려 배너로 표시된다.
     */
    // ==================== Sprint (담긴 스프린트 + 컬럼 위치) ====================
    /**
     * 스프린트 멤버십은 태스크 단위다. 체크리스트는 태스크에 딸린 내용물이므로,
     * 태스크가 스프린트에 담겨 있으면 나중에 추가된 체크리스트도 자동으로 같은 스프린트에 포함된다.
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sprint_id")
    private Sprint sprint;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sprint_column_id")
    private SprintColumn sprintColumn;

    /**
     * 스프린트 종료 시 다음 스프린트로 이월된 횟수. 몇 번째 스프린트째 밀리고 있는지 보여주는 값.
     * 기존 행과 컬럼을 나열하지 않는 시드 INSERT를 위해 DDL 기본값을 함께 내보낸다.
     */
    @Column(name = "carry_over_count", nullable = false)
    @ColumnDefault("0")
    @Builder.Default
    private Integer carryOverCount = 0;

    /** END(Done) 컬럼 도달 시각. 칸반 블록 완료(completedAt)와 별개인 "스프린트 상의 완료" 시점. */
    @Column(name = "sprint_done_at")
    private LocalDateTime sprintDoneAt;

    /**
     * 사람이 직접 기간을 정했는가(담기·빼기·다음 기간으로 보내기). true면 나눈 마일스톤의 날짜 기반 자동 배치가
     * 이 태스크를 건드리지 않는다 — 손으로 옮긴 걸 날짜가 다시 끌고 가면 안 된다. 규칙이 놓은 자리는 false.
     */
    @Column(name = "sprint_manual", nullable = false)
    @ColumnDefault("false")
    @Builder.Default
    private Boolean sprintManual = false;

    /**
     * 적용된 체크리스트 프리셋 id (유형 라벨용, nullable).
     * 스냅샷 원칙: 적용 시점에 항목이 복사되므로 프리셋 수정/삭제가 체크리스트에 영향을 주지 않는다.
     * FK 없이 서비스 레이어에서 정리한다 (프리셋 삭제 시 null 처리).
     */
    @Column(name = "preset_id", length = 36)
    private String presetId;

    @Enumerated(EnumType.STRING)
    @Column(name = "qa_state", length = 20)
    private QaState qaState;

    @Column(name = "qa_synced_at")
    private LocalDateTime qaSyncedAt;

    @Column(name = "deleted_at")
    private LocalDateTime deletedAt;

    @Column(name = "deleted_by", length = 36)
    private String deletedBy;

    @PrePersist
    public void prePersist() {
        if (this.id == null) {
            this.id = UUID.randomUUID().toString();
        }
    }

    public void softDelete(String userId, LocalDateTime when) {
        this.deletedAt = when;
        this.deletedBy = userId;
    }

    public void restore() {
        this.deletedAt = null;
        this.deletedBy = null;
    }

    public boolean isDeleted() {
        return this.deletedAt != null;
    }

    public void updateInfo(
            String title, String description, LocalDate startDate, LocalDate dueDate, Integer estimatedMinutes) {
        if (title != null) this.title = title;
        if (description != null) this.description = description;
        this.startDate = startDate;
        this.dueDate = dueDate;
        this.estimatedMinutes = estimatedMinutes;
    }

    public void updateDates(LocalDate startDate, LocalDate dueDate) {
        this.startDate = startDate;
        this.dueDate = dueDate;
    }

    public void updatePosition(Integer position) {
        this.position = position;
    }

    public void updateFeaturePosition(Integer featurePosition) {
        this.featurePosition = featurePosition;
    }

    /** 사람이 읽는 키 배정 (생성 또는 백필 시 1회). */
    public void assignKey(Integer taskNumber, String taskKey) {
        this.taskNumber = taskNumber;
        this.taskKey = taskKey;
    }

    public void moveToBlock(Block newBlock) {
        boolean wasCompleted = this.isCompleted;
        this.block = newBlock;

        // Done 블록으로 이동 시 완료 처리
        if (newBlock.isDoneBlock() && !wasCompleted) {
            this.isCompleted = true;
            this.completedAt = LocalDateTime.now(ZoneOffset.UTC);
            this.feature.incrementCompletedTasks();
            signalCompleted();
        }
        // Done 블록에서 다른 블록으로 이동 시 완료 해제
        else if (!newBlock.isDoneBlock() && wasCompleted) {
            this.isCompleted = false;
            this.completedAt = null;
            this.feature.decrementCompletedTasks();
        }
    }

    /** JIRA pull로 QA 상태 반영 (읽기전용). null이면 QA 흐름 밖으로 해제. */
    public void applyQaState(QaState qaState) {
        this.qaState = qaState;
        this.qaSyncedAt = LocalDateTime.now(ZoneOffset.UTC);
    }

    public void moveToFeature(Feature newFeature) {
        Feature oldFeature = this.feature;

        // 이전 Feature에서 카운트 감소
        oldFeature.decrementTotalTasks();
        if (this.isCompleted) {
            oldFeature.decrementCompletedTasks();
        }

        // 새 Feature로 이동
        this.feature = newFeature;

        // 새 Feature에서 카운트 증가
        newFeature.incrementTotalTasks();
        if (this.isCompleted) {
            newFeature.incrementCompletedTasks();
        }

        // 기존 마일스톤은 새 피처에 유효하지 않을 수 있으므로 해제.
        // 서비스에서 새 피처의 대표 마일스톤으로 재설정한다 (불변식 유지).
        this.milestone = null;
    }

    /** 태스크를 마일스톤에 배정 (null 허용 — 마일스톤 미지정) */
    public void assignMilestone(Milestone milestone) {
        this.milestone = milestone;
    }

    /** 체크리스트 프리셋 라벨 배정 (null 허용 — 해제) */
    public void assignPreset(String presetId) {
        this.presetId = presetId;
    }

    public void moveToBoard(Board newBoard, Block newBlock, Feature newFeature, int newPosition) {
        this.board = newBoard;
        this.block = newBlock;
        this.feature = newFeature;
        this.position = newPosition;
        // 스프린트는 원래 보드의 마일스톤에 묶여 있다 — 보드를 떠나면 함께 빠진다.
        removeFromSprint();
    }

    public void complete() {
        if (!this.isCompleted) {
            this.isCompleted = true;
            this.completedAt = LocalDateTime.now(ZoneOffset.UTC);
            signalCompleted();
        }
    }

    public void reopen() {
        if (this.isCompleted) {
            this.isCompleted = false;
            this.completedAt = null;
        }
    }

    // ==================== Sprint helpers ====================

    /** 백로그 태스크를 스프린트에 담는다 (지정 컬럼으로). */
    public void assignToSprint(Sprint sprint, SprintColumn column) {
        this.sprint = sprint;
        moveToSprintColumn(column);
    }

    /**
     * 자동 담기 — 이미 끝난 태스크는 Done 컬럼에, 나머지는 시작 컬럼에 조용히 넣는다.
     * {@link #moveToSprintColumn}과 달리 완료 신호를 내지 않는다(과거에 끝난 일로 제보 완료 알림 등이 다시 나가면 안 된다).
     */
    public void adoptIntoSprint(Sprint sprint, SprintColumn startColumn, SprintColumn endColumn) {
        this.sprint = sprint;
        this.sprintManual = false;
        if (Boolean.TRUE.equals(this.isCompleted) && endColumn != null) {
            this.sprintColumn = endColumn;
            this.sprintDoneAt = this.completedAt != null ? this.completedAt : LocalDateTime.now(ZoneOffset.UTC);
        } else {
            this.sprintColumn = startColumn;
            this.sprintDoneAt = null;
        }
    }

    /** 프레임 내 카드 이동 (컬럼 변경). END 도달/이탈에 맞춰 스프린트 완료 시각을 갱신한다. */
    public void moveToSprintColumn(SprintColumn column) {
        this.sprintColumn = column;
        if (column != null && column.isEnd()) {
            if (this.sprintDoneAt == null) {
                this.sprintDoneAt = LocalDateTime.now(ZoneOffset.UTC);
                signalCompleted();
            }
        } else {
            this.sprintDoneAt = null;
        }
    }

    /** 스프린트에서 빼서 백로그로 되돌린다. */
    public void removeFromSprint() {
        this.sprint = null;
        this.sprintColumn = null;
        this.sprintDoneAt = null;
    }

    /** 완료 전이 신호 (커밋 뒤 TaskCompletedEvent) — 제보 슬랙 회신 등 완료에 반응하는 기능용 */
    private void signalCompleted() {
        CompletionSignal.fire(this.id, this.board != null ? this.board.getId() : null);
    }

    public boolean isInSprint() {
        return this.sprint != null;
    }

    /** 스프린트 종료 시 다음 스프린트로 이월 (Sprint 컬럼부터 다시 시작). */
    public void carryOverTo(Sprint next, SprintColumn startColumn) {
        this.sprint = next;
        this.sprintManual = true;
        moveToSprintColumn(startColumn);
        this.carryOverCount = (this.carryOverCount == null ? 0 : this.carryOverCount) + 1;
    }

    public boolean isSprintManual() {
        return Boolean.TRUE.equals(this.sprintManual);
    }

    public void markSprintManual(boolean manual) {
        this.sprintManual = manual;
    }

    /** 스프린트 상의 완료 = END 컬럼 도달. 칸반 블록 기준 완료(isCompleted)와는 별개다. */
    public boolean isSprintDone() {
        return this.sprintColumn != null && this.sprintColumn.isEnd();
    }

    public void saveBaseline() {
        this.baselineStartDate = this.startDate;
        this.baselineDueDate = this.dueDate;
    }

    public void clearBaseline() {
        this.baselineStartDate = null;
        this.baselineDueDate = null;
    }
}
