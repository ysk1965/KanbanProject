package com.kanban.domain.release.dto;

import com.kanban.domain.release.MilestoneVersion;
import com.kanban.domain.release.ReleaseContent;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** 업데이트(버전) 탭 API 요청·응답. JSON은 전역 SNAKE_CASE 전략을 따른다. */
public final class ReleaseDto {

    private ReleaseDto() {}

    // ── 요청 ──

    public record VersionInput(
            @NotBlank @Size(max = 50) String version,
            @Size(max = 200) String branch) {}

    /** 마일스톤의 버전 목록 통째 교체. 순서대로 position 0(본 버전), 1..(핫픽스). */
    public record ReplaceVersions(@NotNull @Size(max = 10) List<@Valid VersionInput> versions) {}

    public record ContentInput(
            @NotBlank @Size(max = 50) String name,
            @Size(max = 20) String color,
            @NotNull @Size(max = 50) List<@NotBlank @Size(max = 100) String> aliases) {}

    /** 보드의 콘텐츠 사전 통째 교체. 순서가 곧 우선순위(겹치면 앞의 것). */
    public record ReplaceContents(@NotNull @Size(max = 60) List<@Valid ContentInput> contents) {}

    // ── 응답 ──

    /** 콘텐츠 사전 한 줄. auto=true 는 사전이 비어 있어 태스크 말머리로 임시로 만든 것(id "auto:…"). */
    public record Content(String id, String name, String color, List<String> aliases, boolean auto) {
        public static Content of(ReleaseContent c) {
            return new Content(c.getId(), c.getName(), c.getColor(), c.aliasList(), false);
        }
    }

    /**
     * 커밋이 어느 콘텐츠로 갔는지. reason = TASK(태스크 말머리·제목) / PATH(파일 경로) / WORD(커밋 제목 단어),
     * detail = 근거, altId = 태스크와 다른 콘텐츠를 가리키는 경로가 있으면 그 콘텐츠.
     */
    public record ContentMatch(String id, String reason, String detail, String altId) {}

    public record ContentSuggestion(String name, int count) {}

    /** 사전에 없는 말머리·폴더 — 사전 편집 화면의 제안 칩 */
    public record ContentSuggestions(List<ContentSuggestion> tags, List<ContentSuggestion> folders) {}

    public record Version(String id, String milestoneId, String version, String branch, int position) {
        public static Version of(MilestoneVersion v) {
            return new Version(v.getId(), v.getMilestone().getId(), v.getVersion(), v.getBranch(), v.getPosition());
        }
    }

    /**
     * @param ref 찾은 브랜치·태그 이름(예: version/1.01.02, 1.01.02/6). 못 찾으면 null
     * @param kind BRANCH / TAG. 못 찾으면 null
     */
    public record RepoBranchStatus(String repo, boolean exists, String ref, String kind) {}

    /** 버전 입력 팝오버의 실시간 확인 — 연결된 저장소마다 그 버전의 브랜치·태그가 있는지. */
    public record BranchStatus(boolean connected, String branch, List<RepoBranchStatus> repos) {}

    /**
     * 저장소 하나에서 어떻게 비교했는지. base가 null이면 앞 버전 브랜치·태그를 못 찾아 기간으로 모은 것.
     * headKind/baseKind 는 BRANCH·TAG, headExists=false 면 headKind 는 null(작업 브랜치 기준).
     */
    public record RepoRange(
            String repo,
            String head,
            String base,
            boolean headExists,
            String headKind,
            String baseKind,
            String compareUrl,
            int commitCount,
            boolean truncated,
            String error) {}

    public record LinkedTask(String id, String key, String title, String featureId, boolean inferred) {}

    public record Commit(
            String repo,
            String sha,
            String shortSha,
            String subject,
            String type,
            String scope,
            String author,
            String committedAt,
            String htmlUrl,
            LinkedTask task,
            ContentMatch content) {}

    public record FeatureStat(String id, String title, String color, int taskTotal, int taskLinked, int commitCount) {}

    public record TaskRef(String id, String key, String title, String featureTitle) {}

    public record Check(
            int plannedTasks,
            int linkedTasks,
            int completedWithoutCommitCount,
            List<TaskRef> completedWithoutCommit,
            int unlinkedCommitCount) {}

    /**
     * 버전 하나의 변경 내역.
     *
     * @param status BRANCH(브랜치·태그 있음 — 확정), PLANNED(아직 브랜치·태그 없음 — develop 기준 미리보기),
     *               NOT_CONNECTED(GitHub 미연결)
     */
    public record Changes(
            Version version,
            String status,
            List<RepoRange> repos,
            List<Commit> commits,
            List<FeatureStat> features,
            Check check,
            List<Content> contents,
            ContentSuggestions contentSuggestions,
            int filesPending) {}
}
