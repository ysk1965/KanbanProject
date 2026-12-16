package com.kanban.domain.release.service;

import com.kanban.domain.board.BoardMember;
import com.kanban.domain.board.BoardMemberRepository;
import com.kanban.domain.feature.Feature;
import com.kanban.domain.integration.github.service.GithubTargetResolver;
import com.kanban.domain.integration.github.service.GithubTargetResolver.CollectionPlan;
import com.kanban.domain.release.MilestoneVersion;
import com.kanban.domain.release.MilestoneVersionRepository;
import com.kanban.domain.release.ReleaseContentRepository;
import com.kanban.domain.release.dto.ReleaseDto;
import com.kanban.domain.release.support.CommitTaskLinker.TaskInfo;
import com.kanban.domain.task.Task;
import com.kanban.domain.task.TaskRepository;
import com.kanban.global.exception.BusinessException;
import com.kanban.global.exception.ErrorCode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * 변경 내역 계산에 필요한 DB 값을 트랜잭션 안에서 한 번에 읽어 값으로 넘긴다.
 * GitHub 호출은 수십 번이 될 수 있어 커넥션을 붙든 채 하지 않는다(Hikari 고갈 방지).
 * 같은 빈 안에서 부르면 프록시를 안 거쳐 트랜잭션이 안 걸리므로 별도 빈이다.
 */
@Component
@RequiredArgsConstructor
public class ReleaseSnapshotResolver {

    private final MilestoneVersionRepository versionRepository;
    private final TaskRepository taskRepository;
    private final BoardMemberRepository boardMemberRepository;
    private final GithubTargetResolver targetResolver;
    private final ReleaseContentRepository contentRepository;

    public record VersionRef(
            String id, String milestoneId, String version, String branch, int position, String effectiveBranch) {
        static VersionRef of(MilestoneVersion v) {
            return new VersionRef(
                    v.getId(),
                    v.getMilestone().getId(),
                    v.getVersion(),
                    v.getBranch(),
                    v.getPosition(),
                    v.effectiveBranch());
        }
    }

    public record FeatureInfo(String id, String title, String color) {}

    public record Snapshot(
            VersionRef target,
            LocalDate milestoneStart,
            List<VersionRef> boardVersions,
            CollectionPlan plan,
            List<TaskInfo> boardTasks,
            List<TaskInfo> milestoneTasks,
            Map<String, FeatureInfo> features,
            Map<String, String> memberNameByLogin,
            List<ReleaseDto.Content> contents) {}

    @Transactional(readOnly = true)
    public Snapshot resolve(String boardId, String versionId) {
        MilestoneVersion target = versionRepository
                .findById(versionId)
                .filter(v -> v.getMilestone().getBoard().getId().equals(boardId))
                .orElseThrow(() -> new BusinessException(ErrorCode.MILESTONE_NOT_FOUND));
        String milestoneId = target.getMilestone().getId();

        List<VersionRef> boardVersions = versionRepository.findByBoardId(boardId).stream()
                .map(VersionRef::of)
                .toList();

        List<TaskInfo> boardTasks = new ArrayList<>();
        List<TaskInfo> milestoneTasks = new ArrayList<>();
        // 이 마일스톤 피처를 앞에 두고, 키로 연결된 마일스톤 밖 태스크의 피처도 이름은 보이게 뒤에 담는다
        Map<String, FeatureInfo> features = new LinkedHashMap<>();
        Map<String, FeatureInfo> otherFeatures = new LinkedHashMap<>();
        for (Task t : taskRepository.findByBoardIdWithFetch(boardId)) {
            Feature f = t.getFeature();
            String taskMilestoneId = t.getMilestone() != null ? t.getMilestone().getId() : null;
            TaskInfo info = new TaskInfo(
                    t.getId(),
                    t.getTaskKey(),
                    t.getTitle(),
                    f.getId(),
                    taskMilestoneId,
                    Boolean.TRUE.equals(t.getIsCompleted()));
            boardTasks.add(info);
            FeatureInfo fi = new FeatureInfo(f.getId(), f.getTitle(), f.getColor());
            if (milestoneId.equals(taskMilestoneId)) {
                milestoneTasks.add(info);
                features.putIfAbsent(f.getId(), fi);
            } else {
                otherFeatures.putIfAbsent(f.getId(), fi);
            }
        }
        otherFeatures.forEach(features::putIfAbsent);

        Map<String, String> names = new HashMap<>();
        for (BoardMember m : boardMemberRepository.findByBoardId(boardId)) {
            if (m.getGithubLogin() != null && !m.getGithubLogin().isBlank() && m.getUser() != null) {
                names.put(
                        m.getGithubLogin().toLowerCase(Locale.ROOT), m.getUser().getName());
            }
        }

        return new Snapshot(
                VersionRef.of(target),
                target.getMilestone().getStartDate(),
                boardVersions,
                targetResolver.resolve(boardId),
                boardTasks,
                milestoneTasks,
                features,
                names,
                contentRepository.findByBoardIdOrderByPositionAsc(boardId).stream()
                        .map(ReleaseDto.Content::of)
                        .toList());
    }

    @Transactional(readOnly = true)
    public CollectionPlan plan(String boardId) {
        return targetResolver.resolve(boardId);
    }
}
