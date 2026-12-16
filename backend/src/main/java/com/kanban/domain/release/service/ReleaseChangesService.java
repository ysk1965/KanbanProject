package com.kanban.domain.release.service;

import com.kanban.domain.board.service.BoardPermissionService;
import com.kanban.domain.integration.github.dto.GithubCommit;
import com.kanban.domain.integration.github.service.GithubApiClient;
import com.kanban.domain.integration.github.service.GithubApiClient.CompareResult;
import com.kanban.domain.integration.github.service.GithubTargetResolver.CollectionPlan;
import com.kanban.domain.integration.github.service.GithubTargetResolver.RepoTarget;
import com.kanban.domain.release.GithubCommitFiles;
import com.kanban.domain.release.dto.ReleaseDto;
import com.kanban.domain.release.service.ReleaseSnapshotResolver.FeatureInfo;
import com.kanban.domain.release.service.ReleaseSnapshotResolver.Snapshot;
import com.kanban.domain.release.service.ReleaseSnapshotResolver.VersionRef;
import com.kanban.domain.release.support.CommitClassifier;
import com.kanban.domain.release.support.CommitTaskLinker;
import com.kanban.domain.release.support.CommitTaskLinker.Link;
import com.kanban.domain.release.support.CommitTaskLinker.TaskInfo;
import com.kanban.domain.release.support.ContentClassifier;
import com.kanban.domain.release.support.VersionOrder;
import com.kanban.domain.release.support.VersionRefs;
import com.kanban.domain.release.support.VersionRefs.Ref;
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
import java.util.Optional;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClientException;

/**
 * 버전 하나에 들어간 커밋을 git에서 계산한다.
 *
 * <ul>
 *   <li>버전 ref(브랜치 또는 빌드 태그, {@link VersionRefs})가 있으면: 앞 버전 ref → 이 버전 ref 비교. 확정.</li>
 *   <li>없으면(예정): 앞 버전 ref → 작업 브랜치(develop 등) 비교 중
 *       <b>이 마일스톤 태스크에 연결된 커밋만</b>. 미리보기.</li>
 *   <li>앞 버전 ref를 못 찾으면 마일스톤 시작일 이후 커밋으로 대신한다.</li>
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
    private final CommitFilesLoader filesLoader;

    /** 버전 입력 팝오버용 — 연결된 저장소마다 그 이름(버전 번호 또는 직접 적은 브랜치)의 브랜치·태그가 있는지. */
    public ReleaseDto.BranchStatus branchStatus(String boardId, String userId, String branch) {
        boardPermissionService.checkViewerOrAbove(boardId, userId);
        String name = branch == null ? "" : branch.trim();
        CollectionPlan plan = snapshotResolver.plan(boardId);
        if (plan.isEmpty() || name.isEmpty()) {
            return new ReleaseDto.BranchStatus(!plan.isEmpty(), name, List.of());
        }
        List<ReleaseDto.RepoBranchStatus> repos = new ArrayList<>();
        for (RepoTarget t : plan.targets()) {
            Optional<Ref> ref;
            try {
                ref = loadRefs(plan.installationId(), t.repoFullName()).resolve(name);
            } catch (BusinessException | RestClientException e) {
                log.debug("브랜치·태그 확인 실패 {}: {}", t.repoFullName(), e.getMessage());
                ref = Optional.empty();
            }
            repos.add(new ReleaseDto.RepoBranchStatus(
                    t.repoFullName(),
                    ref.isPresent(),
                    ref.map(Ref::name).orElse(null),
                    ref.map(r -> r.kind().name()).orElse(null)));
        }
        return new ReleaseDto.BranchStatus(true, name, repos);
    }

    private VersionRefs loadRefs(String installationId, String repoFullName) {
        return new VersionRefs(
                apiClient.listBranches(installationId, repoFullName), apiClient.listTags(installationId, repoFullName));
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
                    new ReleaseDto.Check(snap.milestoneTasks().size(), 0, 0, List.of(), 0),
                    snap.contents(),
                    new ReleaseDto.ContentSuggestions(List.of(), List.of()),
                    0);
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
        List<Kept> kept = new ArrayList<>();
        for (GithubCommit c : collected) {
            CommitClassifier.Result cls = CommitClassifier.classify(c.subject());
            Link link = linker.link(c.message(), cls.subject());
            // 예정 버전은 develop 전체가 아니라 이 마일스톤 일에 연결된 것만 보여 준다
            if (!anyBranch
                    && (link == null || !target.milestoneId().equals(link.task().milestoneId()))) {
                continue;
            }
            kept.add(new Kept(c, cls, link));
        }

        // 콘텐츠별 분류 — 사전이 비어 있으면 연결 태스크의 말머리로 임시 사전을 만든다
        List<ReleaseDto.Content> contents = snap.contents().isEmpty() ? autoContents(kept) : snap.contents();
        ContentClassifier classifier = new ContentClassifier(contents.stream()
                .map(c -> new ContentClassifier.Entry(c.id(), c.name(), c.aliases()))
                .toList());
        CommitFilesLoader.Result files = filesLoader.load(
                snap.plan().installationId(), kept.stream().map(Kept::commit).toList());

        List<ReleaseDto.Commit> commits = new ArrayList<>();
        List<String> taskTitles = new ArrayList<>();
        List<List<String>> unclassifiedFiles = new ArrayList<>();
        for (Kept k : kept) {
            List<String> paths = files.files()
                    .getOrDefault(
                            GithubCommitFiles.key(
                                    k.commit().repoFullName(), k.commit().sha()),
                            List.of());
            String taskTitle = k.link() != null ? k.link().task().title() : null;
            ContentClassifier.Match m = classifier.classify(new ContentClassifier.Input(
                    k.cls().subject(),
                    k.cls().scope(),
                    k.link() != null ? k.link().task().key() : null,
                    taskTitle,
                    paths));
            if (taskTitle != null) {
                taskTitles.add(taskTitle);
            }
            if (m == null) {
                unclassifiedFiles.add(paths);
            }
            ReleaseDto.ContentMatch content =
                    m == null ? null : new ReleaseDto.ContentMatch(m.id(), m.reason(), m.detail(), m.altId());
            commits.add(toDto(k.commit(), k.cls(), k.link(), snap.memberNameByLogin(), content));
        }
        ReleaseDto.ContentSuggestions suggestions = new ReleaseDto.ContentSuggestions(
                toSuggestions(classifier.suggestTags(taskTitles)),
                toSuggestions(classifier.suggestFolders(unclassifiedFiles)));

        return new ReleaseDto.Changes(
                versionDto,
                status,
                ranges,
                commits,
                featureStats(snap, commits),
                check(snap, commits),
                contents,
                suggestions,
                files.pending());
    }

    private record Kept(GithubCommit commit, CommitClassifier.Result cls, Link link) {}

    /** 사전이 없을 때 — 연결된 태스크 말머리 하나하나를 콘텐츠로 (커밋 많은 순). */
    private static List<ReleaseDto.Content> autoContents(List<Kept> kept) {
        Map<String, Integer> count = new LinkedHashMap<>();
        for (Kept k : kept) {
            if (k.link() != null) {
                for (String tag : ContentClassifier.tags(k.link().task().title())) {
                    count.merge(tag, 1, Integer::sum);
                }
            }
        }
        return count.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue().reversed())
                .map(e -> new ReleaseDto.Content("auto:" + e.getKey(), e.getKey(), null, List.of(), true))
                .toList();
    }

    private static List<ReleaseDto.ContentSuggestion> toSuggestions(List<ContentClassifier.Suggestion> list) {
        return list.stream()
                .map(x -> new ReleaseDto.ContentSuggestion(x.name(), x.count()))
                .toList();
    }

    private record RepoOutcome(ReleaseDto.RepoRange range, List<GithubCommit> commits) {}

    private RepoOutcome collectRepo(Snapshot snap, RepoTarget repo) {
        String installationId = snap.plan().installationId();
        String repoName = repo.repoFullName();
        String head = snap.target().effectiveBranch();
        try {
            VersionRefs refs = loadRefs(installationId, repoName);
            Optional<Ref> headFound = refs.resolve(head);
            boolean headExists = headFound.isPresent();
            Optional<Ref> baseFound =
                    findBase(snap, refs, headFound.map(Ref::name).orElse(head));
            String base = baseFound.map(Ref::name).orElse(null);
            String headRef = headExists
                    ? headFound.get().name()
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
                            repoName,
                            headRef,
                            base,
                            headExists,
                            headFound.map(r -> r.kind().name()).orElse(null),
                            baseFound.map(r -> r.kind().name()).orElse(null),
                            compareUrl,
                            kept.size(),
                            truncated,
                            null),
                    kept);
        } catch (BusinessException | RestClientException e) {
            log.warn("버전 변경 내역 수집 실패 repo={} head={}: {}", repoName, head, e.getMessage());
            return new RepoOutcome(
                    new ReleaseDto.RepoRange(repoName, head, null, false, null, null, null, 0, false, e.getMessage()),
                    List.of());
        }
    }

    /**
     * 앞 버전 — 이 버전보다 작은 것 중 가장 큰 버전의 브랜치·태그. 저장소에서 버전 모양의 브랜치·태그를 모두 보고,
     * 보드에 등록된 앞 버전이 브랜치를 직접 적어 뒀으면(버전 모양이 아닌 이름 포함) 그것도 후보다.
     */
    private Optional<Ref> findBase(Snapshot snap, VersionRefs refs, String headName) {
        String version = snap.target().version();
        if (VersionOrder.parse(version) == null) {
            return Optional.empty();
        }
        Optional<Ref> best = refs.latestBefore(version, headName);
        String bestVersion = best.map(Ref::version).orElse(null);

        for (VersionRef v : snap.boardVersions()) {
            if (v.id().equals(snap.target().id())
                    || v.branch() == null
                    || v.branch().isBlank()
                    || VersionOrder.parse(v.version()) == null
                    || VersionOrder.compare(v.version(), version) >= 0) {
                continue;
            }
            if (bestVersion != null && VersionOrder.compare(v.version(), bestVersion) <= 0) {
                continue;
            }
            Optional<Ref> ref = refs.resolve(v.branch());
            if (ref.isPresent() && !ref.get().name().equals(headName)) {
                best = ref;
                bestVersion = v.version();
            }
        }
        return best;
    }

    private ReleaseDto.Commit toDto(
            GithubCommit c,
            CommitClassifier.Result cls,
            Link link,
            Map<String, String> names,
            ReleaseDto.ContentMatch content) {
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
                task,
                content);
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
