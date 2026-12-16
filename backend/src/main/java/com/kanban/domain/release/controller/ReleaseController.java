package com.kanban.domain.release.controller;

import com.kanban.domain.release.dto.ReleaseDto;
import com.kanban.domain.release.service.MilestoneVersionService;
import com.kanban.domain.release.service.ReleaseChangesService;
import com.kanban.domain.release.service.ReleaseContentService;
import com.kanban.global.security.UserPrincipal;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/**
 * 보드 「업데이트」 탭 — 마일스톤 버전 번호와, 그 버전 브랜치에 들어간 커밋.
 */
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/boards/{boardId}")
public class ReleaseController {

    private final MilestoneVersionService versionService;
    private final ReleaseChangesService changesService;
    private final ReleaseContentService contentService;

    /** 보드의 모든 마일스톤 버전 — 마일스톤 칩·모달에 번호를 붙일 때 */
    @GetMapping("/releases/versions")
    public ResponseEntity<List<ReleaseDto.Version>> listVersions(
            @PathVariable String boardId, @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(versionService.list(boardId, principal.getUserId()));
    }

    /** 마일스톤의 버전 목록 통째 교체 (첫 번째 = 본 버전, 나머지 = 핫픽스) */
    @PutMapping("/milestones/{milestoneId}/versions")
    public ResponseEntity<List<ReleaseDto.Version>> replaceVersions(
            @PathVariable String boardId,
            @PathVariable String milestoneId,
            @Valid @RequestBody ReleaseDto.ReplaceVersions request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(versionService.replace(boardId, milestoneId, principal.getUserId(), request));
    }

    /** 그 이름의 브랜치가 연결 저장소에 있는지 — 버전 입력 중 실시간 확인 */
    @GetMapping("/releases/branch-status")
    public ResponseEntity<ReleaseDto.BranchStatus> branchStatus(
            @PathVariable String boardId,
            @RequestParam("branch") String branch,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(changesService.branchStatus(boardId, principal.getUserId(), branch));
    }

    /** 버전 하나에 들어간 커밋 + 계획 대비 점검 */
    @GetMapping("/releases/versions/{versionId}/changes")
    public ResponseEntity<ReleaseDto.Changes> changes(
            @PathVariable String boardId,
            @PathVariable String versionId,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(changesService.changes(boardId, principal.getUserId(), versionId));
    }

    /** 콘텐츠 사전 — 「콘텐츠별」 분류의 콘텐츠 이름과 별칭 */
    @GetMapping("/releases/contents")
    public ResponseEntity<List<ReleaseDto.Content>> listContents(
            @PathVariable String boardId, @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(contentService.list(boardId, principal.getUserId()));
    }

    /** 콘텐츠 사전 통째 교체 (순서 = 우선순위) */
    @PutMapping("/releases/contents")
    public ResponseEntity<List<ReleaseDto.Content>> replaceContents(
            @PathVariable String boardId,
            @Valid @RequestBody ReleaseDto.ReplaceContents request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(contentService.replace(boardId, principal.getUserId(), request));
    }
}
