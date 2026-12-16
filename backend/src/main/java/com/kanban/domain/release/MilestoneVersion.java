package com.kanban.domain.release;

import com.kanban.domain.common.BaseTimeEntity;
import com.kanban.domain.milestone.Milestone;
import jakarta.persistence.*;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

/**
 * 마일스톤에 붙는 출시 버전. 버전 번호가 주인이고 브랜치는 보조다 —
 * {@link #branch}가 비어 있으면 버전 번호와 같은 이름의 브랜치를 찾는다.
 *
 * <p>한 마일스톤에 여러 개(본 버전 + 핫픽스)가 붙을 수 있어 마일스톤 컬럼이 아니라 별도 테이블이다.
 * position 0이 본 버전, 나머지는 핫픽스로 표시한다.
 */
@Entity
@Table(
        name = "milestone_versions",
        indexes = @Index(name = "idx_milestone_versions_milestone", columnList = "milestone_id"))
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class MilestoneVersion extends BaseTimeEntity {

    @Id
    @Column(name = "id", length = 36)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "milestone_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Milestone milestone;

    @Column(name = "version", nullable = false, length = 50)
    private String version;

    /** 버전 번호와 브랜치 이름이 다를 때만 채운다. */
    @Column(name = "branch", length = 200)
    private String branch;

    @Column(name = "position", nullable = false)
    private Integer position = 0;

    @Builder
    private MilestoneVersion(Milestone milestone, String version, String branch, Integer position) {
        this.milestone = milestone;
        this.version = version;
        this.branch = branch;
        this.position = position != null ? position : 0;
    }

    @PrePersist
    public void prePersist() {
        if (this.id == null) {
            this.id = UUID.randomUUID().toString();
        }
        if (this.position == null) {
            this.position = 0;
        }
    }

    public void update(String version, String branch, int position) {
        this.version = version;
        this.branch = branch;
        this.position = position;
    }

    /** 실제로 찾을 브랜치 이름 — 따로 적은 게 없으면 버전 번호 그대로. */
    public String effectiveBranch() {
        return branch != null && !branch.isBlank() ? branch : version;
    }
}
