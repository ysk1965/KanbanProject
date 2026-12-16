package com.kanban.domain.release.support;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 커밋 → 태스크 연결.
 *
 * <ol>
 *   <li>커밋 메시지에 태스크 키(예: STORY-42)가 있으면 그 태스크 — 확실한 연결</li>
 *   <li>없으면 이 마일스톤 태스크 중 제목 단어가 가장 많이 겹치는 것 — 추정 연결(inferred)</li>
 * </ol>
 *
 * <p>추정은 겹침이 애매하면(동점, 한 단어만 겹치는데 태스크 제목이 길다) 연결하지 않는다.
 * 틀리게 붙는 것보다 비어 있는 게 낫다 — 비어 있으면 "계획 밖 커밋"으로 드러난다.
 */
public final class CommitTaskLinker {

    private static final Pattern TASK_KEY = Pattern.compile("\\b([A-Za-z][A-Za-z0-9]{0,15}-\\d{1,6})\\b");
    private static final Pattern SPLIT = Pattern.compile("[^\\p{L}\\p{N}]+");

    private static final Set<String> STOPWORDS = Set.of(
            "추가",
            "수정",
            "변경",
            "삭제",
            "제거",
            "개선",
            "반영",
            "적용",
            "구현",
            "처리",
            "정리",
            "작업",
            "기능",
            "관련",
            "문제",
            "버그",
            "오류",
            "화면",
            "부분",
            "내용",
            "버전",
            "업데이트",
            "테스트",
            "이슈",
            "feat",
            "fix",
            "style",
            "perf",
            "refactor",
            "chore",
            "test",
            "docs",
            "add",
            "update",
            "remove",
            "the",
            "and",
            "for",
            "with",
            "from",
            "into",
            "wip",
            "merge",
            "branch");

    public record TaskInfo(
            String id, String key, String title, String featureId, String milestoneId, boolean completed) {}

    public record Link(TaskInfo task, boolean inferred) {}

    private final Map<String, TaskInfo> byKey = new HashMap<>();
    private final List<TaskInfo> candidates;
    private final Map<String, List<String>> tokensByTask = new HashMap<>();

    /**
     * @param boardTasks 키 연결 대상 — 보드 전체 태스크
     * @param candidates 추정 연결 대상 — 이 마일스톤 태스크
     */
    public CommitTaskLinker(List<TaskInfo> boardTasks, List<TaskInfo> candidates) {
        for (TaskInfo t : boardTasks) {
            if (t.key() != null) {
                byKey.put(t.key().toUpperCase(Locale.ROOT), t);
            }
        }
        this.candidates = candidates;
        for (TaskInfo t : candidates) {
            tokensByTask.put(t.id(), tokens(t.title()));
        }
    }

    public Link link(String message, String subjectForMatching) {
        if (message != null) {
            Matcher m = TASK_KEY.matcher(message);
            while (m.find()) {
                TaskInfo t = byKey.get(m.group(1).toUpperCase(Locale.ROOT));
                if (t != null) {
                    return new Link(t, false);
                }
            }
        }
        List<String> commitTokens = tokens(subjectForMatching);
        if (commitTokens.isEmpty()) {
            return null;
        }
        TaskInfo best = null;
        int bestShared = 0;
        double bestRatio = 0;
        boolean tie = false;
        for (TaskInfo t : candidates) {
            List<String> taskTokens = tokensByTask.get(t.id());
            if (taskTokens == null || taskTokens.isEmpty()) {
                continue;
            }
            int shared = sharedCount(commitTokens, taskTokens);
            if (shared == 0) {
                continue;
            }
            double ratio = (double) shared / taskTokens.size();
            if (shared > bestShared || (shared == bestShared && ratio > bestRatio)) {
                best = t;
                bestShared = shared;
                bestRatio = ratio;
                tie = false;
            } else if (shared == bestShared && ratio == bestRatio) {
                tie = true;
            }
        }
        if (best == null || tie) {
            return null;
        }
        boolean confident = bestShared >= 2 || bestRatio >= 0.5;
        return confident ? new Link(best, true) : null;
    }

    /** 한 쪽이 다른 쪽으로 시작하면 같은 단어로 본다 — 한국어 조사("모드에서" ↔ "모드")를 흡수. */
    private static int sharedCount(List<String> a, List<String> b) {
        int count = 0;
        for (String x : b) {
            for (String y : a) {
                if (x.equals(y) || (Math.min(x.length(), y.length()) >= 2 && (x.startsWith(y) || y.startsWith(x)))) {
                    count++;
                    break;
                }
            }
        }
        return count;
    }

    static List<String> tokens(String text) {
        if (text == null || text.isBlank()) {
            return List.of();
        }
        Set<String> out = new LinkedHashSet<>();
        for (String raw : SPLIT.split(text.toLowerCase(Locale.ROOT))) {
            if (raw.length() < 2 || STOPWORDS.contains(raw) || raw.chars().allMatch(Character::isDigit)) {
                continue;
            }
            out.add(raw);
        }
        return new ArrayList<>(out);
    }
}
