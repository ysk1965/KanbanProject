package com.kanban.domain.release.service;

import com.kanban.domain.board.service.BoardPermissionService;
import com.kanban.domain.milestone.Milestone;
import com.kanban.domain.milestone.MilestoneRepository;
import com.kanban.domain.release.MilestoneVersion;
import com.kanban.domain.release.MilestoneVersionRepository;
import com.kanban.domain.release.dto.ReleaseDto;
import com.kanban.global.exception.BusinessException;
import com.kanban.global.exception.ErrorCode;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 마일스톤 ↔ 버전 번호 저장. 브랜치 확인 같은 GitHub 호출은 하지 않는다. */
@Service
@RequiredArgsConstructor
public class MilestoneVersionService {

    private final BoardPermissionService boardPermissionService;
    private final MilestoneRepository milestoneRepository;
    private final MilestoneVersionRepository versionRepository;

    @Transactional(readOnly = true)
    public List<ReleaseDto.Version> list(String boardId, String userId) {
        boardPermissionService.checkViewerOrAbove(boardId, userId);
        return versionRepository.findByBoardId(boardId).stream()
                .map(ReleaseDto.Version::of)
                .toList();
    }

    /**
     * 마일스톤의 버전 목록을 통째로 교체한다. 같은 자리(position)의 행은 id를 유지해 고친다 —
     * 화면에서 선택해 둔 버전이 저장 한 번에 사라지지 않게.
     */
    @Transactional
    public List<ReleaseDto.Version> replace(
            String boardId, String milestoneId, String userId, ReleaseDto.ReplaceVersions request) {
        boardPermissionService.checkMemberOrAbove(boardId, userId);
        Milestone milestone = milestoneRepository
                .findById(milestoneId)
                .filter(m -> m.getBoard().getId().equals(boardId))
                .orElseThrow(() -> new BusinessException(ErrorCode.MILESTONE_NOT_FOUND));

        List<ReleaseDto.VersionInput> inputs = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (ReleaseDto.VersionInput in : request.versions()) {
            String version = in.version() == null ? "" : in.version().trim();
            if (version.isEmpty() || !seen.add(version)) {
                continue; // 빈 값·중복은 조용히 버린다
            }
            String branch = in.branch() == null ? null : in.branch().trim();
            if (branch != null && (branch.isEmpty() || branch.equals(version))) {
                branch = null; // 버전과 같으면 따로 적을 필요가 없다
            }
            inputs.add(new ReleaseDto.VersionInput(version, branch));
        }

        List<MilestoneVersion> existing = versionRepository.findByMilestoneIdOrderByPositionAsc(milestoneId);
        List<MilestoneVersion> result = new ArrayList<>();
        for (int i = 0; i < inputs.size(); i++) {
            ReleaseDto.VersionInput in = inputs.get(i);
            if (i < existing.size()) {
                MilestoneVersion v = existing.get(i);
                v.update(in.version(), in.branch(), i);
                result.add(v);
            } else {
                result.add(versionRepository.save(MilestoneVersion.builder()
                        .milestone(milestone)
                        .version(in.version())
                        .branch(in.branch())
                        .position(i)
                        .build()));
            }
        }
        if (existing.size() > inputs.size()) {
            versionRepository.deleteAll(existing.subList(inputs.size(), existing.size()));
        }
        return result.stream().map(ReleaseDto.Version::of).toList();
    }
}
