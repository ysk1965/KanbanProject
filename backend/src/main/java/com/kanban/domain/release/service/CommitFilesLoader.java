package com.kanban.domain.release.service;

import com.kanban.domain.integration.github.dto.GithubCommit;
import com.kanban.domain.integration.github.service.GithubApiClient;
import com.kanban.domain.release.GithubCommitFiles;
import com.kanban.domain.release.GithubCommitFilesRepository;
import jakarta.annotation.PreDestroy;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * 커밋별 바뀐 파일 경로 — DB 캐시({@code github_commit_files})에 없으면 GitHub 커밋 상세를 병렬로 받는다.
 * 커밋당 API 1회라 처음엔 느리므로 시간 예산을 넘기면 남은 것은 다음 조회로 미룬다(받은 것은 그때까지 저장).
 */
@Slf4j
@Component
public class CommitFilesLoader {

    private static final int THREADS = 6;
    private static final long BUDGET_MILLIS = 12_000;
    private static final int MAX_FETCH_PER_CALL = 400;

    private final GithubApiClient apiClient;
    private final GithubCommitFilesRepository repository;
    private final ExecutorService pool = Executors.newFixedThreadPool(THREADS, r -> {
        Thread t = new Thread(r, "commit-files");
        t.setDaemon(true);
        return t;
    });

    public CommitFilesLoader(GithubApiClient apiClient, GithubCommitFilesRepository repository) {
        this.apiClient = apiClient;
        this.repository = repository;
    }

    @PreDestroy
    void shutdown() {
        pool.shutdownNow();
    }

    /** 결과: 캐시 키("{repo}@{sha}") → 파일 경로. 아직 못 받은 커밋은 빠지고 그 수는 {@code pending}. */
    public record Result(Map<String, List<String>> files, int pending) {}

    public Result load(String installationId, List<GithubCommit> commits) {
        Map<String, List<String>> out = new HashMap<>();
        if (commits.isEmpty()) {
            return new Result(out, 0);
        }
        Map<String, GithubCommit> byKey = new HashMap<>();
        for (GithubCommit c : commits) {
            byKey.putIfAbsent(GithubCommitFiles.key(c.repoFullName(), c.sha()), c);
        }
        for (GithubCommitFiles cached : repository.findAllById(byKey.keySet())) {
            out.put(cached.getId(), cached.fileList());
        }

        List<GithubCommit> missing = byKey.entrySet().stream()
                .filter(e -> !out.containsKey(e.getKey()))
                .map(Map.Entry::getValue)
                .limit(MAX_FETCH_PER_CALL)
                .toList();
        if (missing.isEmpty()) {
            return new Result(out, 0);
        }

        long deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(BUDGET_MILLIS);
        List<Future<GithubCommit>> futures = new ArrayList<>();
        for (GithubCommit c : missing) {
            futures.add(pool.submit(() -> apiClient.enrichWithStats(installationId, c)));
        }
        List<GithubCommitFiles> fresh = new ArrayList<>();
        for (Future<GithubCommit> f : futures) {
            long left = deadline - System.nanoTime();
            try {
                GithubCommit enriched = left > 0 ? f.get(left, TimeUnit.NANOSECONDS) : null;
                // 상세 조회가 실패하면 files 가 null 로 돌아온다 — 캐시하지 않고 다음에 다시 받는다
                if (enriched != null && enriched.files() != null) {
                    GithubCommitFiles row =
                            new GithubCommitFiles(enriched.repoFullName(), enriched.sha(), enriched.files());
                    fresh.add(row);
                    out.put(row.getId(), enriched.files());
                } else if (enriched == null) {
                    f.cancel(true);
                }
            } catch (TimeoutException e) {
                f.cancel(true);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            } catch (ExecutionException e) {
                log.debug("커밋 파일 조회 실패: {}", e.getMessage());
            }
        }
        if (!fresh.isEmpty()) {
            try {
                repository.saveAll(fresh);
            } catch (RuntimeException e) {
                // 동시에 같은 커밋을 저장한 경우 등 — 캐시일 뿐이라 조회를 막지 않는다
                log.debug("커밋 파일 캐시 저장 실패: {}", e.getMessage());
            }
        }
        int pending =
                (int) byKey.keySet().stream().filter(k -> !out.containsKey(k)).count();
        if (pending > 0) {
            log.info("커밋 파일 경로 {}건 남음 (이번에 {}건 받음)", pending, fresh.size());
        }
        return new Result(out, pending);
    }
}
