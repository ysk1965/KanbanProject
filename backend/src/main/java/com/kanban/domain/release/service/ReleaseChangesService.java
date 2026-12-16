package com.kanban.domain.release.service;

import com.kanban.domain.board.service.BoardPermissionService;
import com.kanban.domain.integration.github.dto.GithubCommit;
import com.kanban.domain.integration.github.service.GithubApiClient;
import com.kanban.domain.integration.github.service.GithubApiClient.CompareResult;
import com.kanban.domain.integration.github.service.GithubTargetResolver.CollectionPlan;
import com.kanban.domain.integration.github.service.GithubTargetResolver.RepoTarget;
import com.kanban.domain.release.dto.ReleaseDto;
import com.kanban.domain.release.service.ReleaseSnapshotResolver.FeatureInfo;
import com.kanban.domain.release.service.ReleaseSnapshotResolver.Snapshot;
import com.kanban.domain.release.service.ReleaseSnapshotResolver.VersionRef;
import com.kanban.domain.release.support.CommitClassifier;
import com.kanban.domain.release.support.CommitTaskLinker;
import com.kanban.domain.release.support.CommitTaskLinker.Link;
import com.kanban.domain.release.support.CommitTaskLinker.TaskInfo;
import com.kanban.domain.release.support.VersionOrder;
import com.kanban.global.exception.BusinessException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClientException;

/**
 * 버전 하나에 들어간 커밋을 git에서 계산한다.
 *
 * <ul>
 *   <li>브랜치가 있으면: 앞 버전 브랜치 → 이 버전 브랜치 비교(head에만 있는 커밋). 확정.</li>
 *   <li>브랜치가 없으면(예정): 앞 버전 브랜치 → 작업 브랜치(develop 등) 비교 중
 *       <b>이 마일스톤 태스크에 연결된 커밋만</b>. 미리보기.</li>
 *   <li>앞 버전 브랜치를 못 찾으면 마일스톤 시작일 이후 커밋으로 대신한다.</li>
 * </ul>
 *
 * <p>트랜잭션을 걸지 않는다 — DB 값은 {@link ReleaseSnapshotResolver}가 먼저 읽어 둔다.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ReleaseChangesService {

    public static final String STATUS_BRANCH = "BRANCH";
    public static final String STATUS_PLANNED = "PLANNED";
    public static final String STATUS_NOT_CONNECTED = "NOT_CONNECTED";

    private static final int MAX_COMMITS_PER_REPO = 500;
    private static final int MAX_LISTED_TASKS = 30;
    private static final String SKIP_MARKER = "[skip-report]";

    private final BoardPermissionService boardPermissionService;
    private final ReleaseSnapshotResolver snapshotResolver;
    private final GithubApiClient apiClient;

    /** 버전 입력 팝오버용 — 연결된 저장소마다 그 이름의 브랜치가 있는지. */
    public ReleaseDto.BranchStatus branchStatus(String boardId, String userId, String branch) {
        boardPermissionService.checkViewerOrAbove(boardId, userId);
        String name = branch == null ? "" : branch.trim();
        CollectionPlan plan = snapshotResolver.plan(boardId);
        if (plan.isEmpty() || name.isEmpty()) {
            return new ReleaseDto.BranchStatus(!plan.isEmpty(), name, List.of());
        }
        List<ReleaseDto.RepoBranchStatus> repos = new ArrayList<>();
        for (RepoTarget t : plan.targets()) {
            boolean exists;
            try {
                exists = new HashSet<>(apiClient.listBranches(plan.installationId(), t.repoFullName())).contains(name);
            } catch (BusinessException | RestClientException e) {
                log.debug("브랜치 확인 실패 {}: {}", t.repoFullName(), e.getMessage());
                exists = false;
            }
            repos.add(new ReleaseDto.RepoBranchStatus(t.repoFullName(), exists));
        }
        return new ReleaseDto.BranchStatus(true, name, repos);
    }

    public ReleaseDto.Changes changes(String boardId, String userId, String versionId) {
        boardPermissionService.checkViewerOrAbove(boardId, userId);
        Snapshot snap = snapshotResolver.resolve(boardId, versionId);
        VersionRef target = snap.target();
        ReleaseDto.Version versionDto = new ReleaseDto.Version(
                target.id(), target.milestoneId(), target.version(), target.branch(), target.position());

        if (snap.plan().isEmpty()) {
            return new ReleaseDto.Changes(
                    versionDto,
                    STATUS_NOT_CONNECTED,
                    List.of(),
                    List.of(),
                    List.of(),
                    new ReleaseDto.Check(snap.milestoneTasks().size(), 0, 0, List.of(), 0));
        }

        List<ReleaseDto.RepoRange> ranges = new ArrayList<>();
        List<GithubCommit> collected = new ArrayList<>();
        boolean anyBranch = false;
        for (RepoTarget repo : snap.plan().targets()) {
            RepoOutcome out = collectRepo(snap, repo);
            ranges.add(out.range());
            collected.addAll(out.commits());
            anyBranch |= out.range().headExists();
        }
        String status = anyBranch ? STATUS_BRANCH : STATUS_PLANNED;

        CommitTaskLinker linker = new CommitTaskLinker(snap.boardTasks(), snap.milestoneTasks());
        List<ReleaseDto.Commit> commits = new ArrayList<>();
        for (GithubCommit c : collected) {
            CommitClassifier.Result cls = CommitClassifier.classify(c.subject());
            Link link = linker.link(c.message(), cls.subject());
            // 예정 버전은 develop 전체가 아니라 이 마일스톤 일에 연결된 것만 보여 준다
            if (!anyBranch
                    && (link == null || !target.milestoneId().equals(link.task().milestoneId()))) {
                continue;
            }
            commits.add(toDto(c, cls, link, snap.memberNameByLogin()));
        }

        return new ReleaseDto.Changes(
                versionDto, status, ranges, commits, featureStats(snap, commits), check(snap, commits));
    }

    private record RepoOutcome(ReleaseDto.RepoRange range, List<GithubCommit> commits) {}

    private RepoOutcome collectRepo(Snapshot snap, RepoTarget repo) {
        String installationId = snap.plan().installationId();
        String repoName = repo.repoFullName();
        String head = snap.target().effectiveBranch();
        try {
            Set<String> branches = new HashSet<>(apiClient.listBranches(installationId, repoName));
            boolean headExists = branches.contains(head);
            String base = findBase(snap, branches, head);
            String headRef = headExists
                    ? head
                    : (repo.branch() != null && !repo.branch().isBlank()
                            ? repo.branch()
                            : apiClient.getDefaultBranch(installationId, repoName));

            List<GithubCommit> raw;
            String compareUrl = null;
            boolean truncated;
            if (base != null) {
                CompareResult cmp = apiClient.compare(installationId, repoName, base, headRef, MAX_COMMITS_PER_REPO);
                raw = new ArrayList<>(cmp.commits());
                Collections.reverse(raw); // 비교 결과는 오래된 순 → 최신이 위로
                compareUrl = cmp.htmlUrl();
                truncated = cmp.truncated();
            } else {
                LocalDate since = snap.milestoneStart() != null
                        ? snap.milestoneStart()
                        : LocalDate.now(ZoneOffset.UTC).minusDays(30);
                String sinceIso =
                        since.atStartOfDay().atOffset(ZoneOffset.UTC).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME);
                String untilIso = OffsetDateTime.now(ZoneOffset.UTC).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME);
                raw = apiClient.listCommits(installationId, repoName, headRef, sinceIso, untilIso);
                truncated = false;
            }

            List<GithubCommit> kept = raw.stream()
                    .filter(c -> !c.merge())
                    .filter(c -> c.message() == null || !c.message().contains(SKIP_MARKER))
                    .filter(c -> c.authorLogin() == null
                            || !repo.excludedAuthors().contains(c.authorLogin().toLowerCase(Locale.ROOT)))
                    .toList();
            return new RepoOutcome(
                    new ReleaseDto.RepoRange(
                            repoName, headRef, base, headExists, compareUrl, kept.size(), truncated, null),
                    kept);
        } catch (BusinessException | RestClientException e) {
            log.warn("버전 변경 내역 수집 실패 repo={} head={}: {}", repoName, head, e.getMessage());
            return new RepoOutcome(
                    new ReleaseDto.RepoRange(repoName, head, null, false, null, 0, false, e.getMessage()), List.of());
        }
    }

    /**
     * 앞 버전 브랜치 — 이 버전보다 작은 것 중 가장 큰, 저장소에 실제로 있는 브랜치.
     * 보드에 등록된 버전과, 같은 모양(앞부분 + 숫자)의 저장소 브랜치 둘 다 후보다.
     */
    private String findBase(Snapshot snap, Set<String> branches, String head) {
        String version = snap.target().version();
        if (VersionOrder.parse(version) == null) {
            return null;
        }
        String bestBranch = null;
        String bestVersion = null;

        for (VersionRef v : snap.boardVersions()) {
            if (v.id().equals(snap.target().id()) || VersionOrder.parse(v.version()) == null) {
                continue;
            }
            if (VersionOrder.compare(v.version(), version) < 0
                    && branches.contains(v.effectiveBranch())
                    && (bestVersion == null || VersionOrder.compare(v.version(), bestVersion) > 0)) {
                bestVersion = v.version();
                bestBranch = v.effectiveBranch();
            }
        }

        String prefix = Objects.requireNonNullElse(VersionOrder.prefix(head), "");
        for (String b : branches) {
            if (!prefix.equals(VersionOrder.prefix(b)) || b.equals(head)) {
                continue;
            }
            if (VersionOrder.compare(b, version) < 0
                    && (bestVersion == null || VersionOrder.compare(b, bestVersion) > 0)) {
                bestVersion = b;
                bestBranch = b;
            }
        }
        return bestBranch;
    }

    private ReleaseDto.Commit toDto(GithubCommit c, CommitClassifier.Result cls, Link link, Map<String, String> names) {
        String author = c.displayAuthor();
        if (c.authorLogin() != null) {
            author = names.getOrDefault(c.authorLogin().toLowerCase(Locale.ROOT), author);
        }
        ReleaseDto.LinkedTask task = link == null
                ? null
                : new ReleaseDto.LinkedTask(
                        link.task().id(),
                        link.task().key(),
                        link.task().title(),
                        link.task().featureId(),
                        link.inferred());
        return new ReleaseDto.Commit(
                c.repoFullName(),
                c.sha(),
                c.shortSha(),
                cls.subject(),
                cls.type(),
                cls.scope(),
                author,
                c.committedAt() != null ? c.committedAt().toString() : null,
                c.htmlUrl(),
                task);
    }

    private List<ReleaseDto.FeatureStat> featureStats(Snapshot snap, List<ReleaseDto.Commit> commits) {
        Set<String> linkedTaskIds = linkedTaskIds(commits);
        Map<String, int[]> stat = new LinkedHashMap<>(); // featureId → [taskTotal, taskLinked, commitCount]
        for (TaskInfo t : snap.milestoneTasks()) {
            int[] s = stat.computeIfAbsent(t.featureId(), k -> new int[3]);
            s[0]++;
            if (linkedTaskIds.contains(t.id())) {
                s[1]++;
            }
        }
        for (ReleaseDto.Commit c : commits) {
            if (c.task() != null) {
                stat.computeIfAbsent(c.task().featureId(), k -> new int[3])[2]++;
            }
        }
        List<ReleaseDto.FeatureStat> out = new ArrayList<>();
        stat.forEach((fid, s) -> {
            FeatureInfo f = snap.features().get(fid);
            if (f != null && (s[2] > 0 || s[0] > 0)) {
                out.add(new ReleaseDto.FeatureStat(f.id(), f.title(), f.color(), s[0], s[1], s[2]));
            }
        });
        return out;
    }

    private ReleaseDto.Check check(Snapshot snap, List<ReleaseDto.Commit> commits) {
        Set<String> linkedTaskIds = linkedTaskIds(commits);
        Map<String, String> featureTitles = new HashMap<>();
        snap.features().forEach((id, f) -> featureTitles.put(id, f.title()));

        int linked = 0;
        List<ReleaseDto.TaskRef> missing = new ArrayList<>();
        int missingCount = 0;
        for (TaskInfo t : snap.milestoneTasks()) {
            if (linkedTaskIds.contains(t.id())) {
                linked++;
            } else if (t.completed()) {
                missingCount++;
                if (missing.size() < MAX_LISTED_TASKS) {
                    missing.add(new ReleaseDto.TaskRef(t.id(), t.key(), t.title(), featureTitles.get(t.featureId())));
                }
            }
        }
        int unlinked = (int) commits.stream().filter(c -> c.task() == null).count();
        return new ReleaseDto.Check(snap.milestoneTasks().size(), linked, missingCount, missing, unlinked);
    }

    private static Set<String> linkedTaskIds(List<ReleaseDto.Commit> commits) {
        Set<String> ids = new HashSet<>();
        for (ReleaseDto.Commit c : commits) {
            if (c.task() != null) {
                ids.add(c.task().id());
            }
        }
        return ids;
    }
}
