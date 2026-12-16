package com.kanban.domain.release.support;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 커밋을 콘텐츠(이벤트·길드·아르카나 …)로 나눈다. 단서는 셋이고 앞에 있는 것이 이긴다.
 *
 * <ol>
 *   <li>TASK — 연결된 태스크의 말머리([신년 이벤트])나 제목. 사람이 붙인 이름이라 가장 믿을 만하다.</li>
 *   <li>PATH — 바뀐 파일 경로의 폴더·파일 이름(Contents/Guild/…). 파일 수가 가장 많은 콘텐츠.</li>
 *   <li>WORD — 커밋 제목·scope 의 단어(GuildCreatPopup, 스토리 아카이브).</li>
 * </ol>
 *
 * <p>TASK 로 정했는데 경로는 다른 콘텐츠를 가리키면 {@link Match#altId}로 함께 알려 준다 — 화면에서 「경로는 길드」 경고.
 */
public final class ContentClassifier {

    public static final String TASK = "TASK";
    public static final String PATH = "PATH";
    public static final String WORD = "WORD";

    /** 사전 한 줄. id 는 저장된 행 id 이거나 자동 사전이면 "auto:{이름}". */
    public record Entry(String id, String name, List<String> aliases) {}

    /** 분류 결과. detail 은 근거(태스크 키·말머리, 폴더, 단어). altId 는 경로가 가리키는 다른 콘텐츠. */
    public record Match(String id, String reason, String detail, String altId) {}

    public record Input(String subject, String scope, String taskKey, String taskTitle, List<String> files) {}

    public record Suggestion(String name, int count) {}

    private static final Pattern BRACKET = Pattern.compile("^\\s*\\[([^\\[\\]]{1,30})]");

    /** 말머리지만 콘텐츠 이름이 아닌 것 */
    private static final Set<String> GENERIC_TAGS = Set.of(
            "qa", "bug", "버그", "fix", "수정", "긴급", "이슈", "issue", "hotfix", "핫픽스", "기획", "개발", "공통", "기타", "todo", "wip",
            "test", "테스트", "요청", "문의", "확인", "개선", "신규", "feat", "ui", "ux", "client", "server", "클라", "서버", "아트",
            "사운드", "데이터", "data");

    /** 콘텐츠가 아닌 흔한 폴더 이름 — 폴더 제안에서 뺀다 */
    private static final Set<String> GENERIC_DIRS = Set.of(
            "assets",
            "scripts",
            "script",
            "resources",
            "prefabs",
            "prefab",
            "ui",
            "editor",
            "common",
            "src",
            "main",
            "java",
            "kotlin",
            "art",
            "arts",
            "textures",
            "texture",
            "sprites",
            "sprite",
            "images",
            "image",
            "animations",
            "animation",
            "anim",
            "scenes",
            "scene",
            "materials",
            "material",
            "shaders",
            "shader",
            "fonts",
            "font",
            "sounds",
            "sound",
            "audio",
            "data",
            "plugins",
            "packages",
            "projectsettings",
            "addressables",
            "addressableassets",
            "addressableassetsdata",
            "bundles",
            "bundle",
            "localization",
            "tests",
            "test",
            "runtime",
            "core",
            "utils",
            "util",
            "utility",
            "manager",
            "managers",
            "base",
            "streamingassets",
            "atlas",
            "atlases",
            "spine",
            "effect",
            "effects",
            "fx",
            "vfx",
            "models",
            "model",
            "tables",
            "table",
            "json",
            "csv",
            "sheets",
            "sheet",
            "generated",
            "gen",
            "external",
            "thirdparty",
            "libs",
            "lib",
            "network",
            "net",
            "popup",
            "popups",
            "view",
            "views",
            "window",
            "windows",
            "panel",
            "panels",
            "component",
            "components",
            "contents",
            "content",
            "game",
            "games",
            "client",
            "server",
            "app",
            "frontend",
            "backend",
            "infra",
            "config",
            "configs",
            "settings",
            "builds",
            "build",
            "ci",
            "github",
            "workflows",
            "docs",
            "doc",
            "res",
            "raw",
            "temp",
            "tmp",
            "global",
            "shared",
            "share",
            "system",
            "systems",
            "module",
            "modules",
            "feature",
            "features",
            "android",
            "ios",
            "webgl",
            "standalone",
            "resource",
            "texts",
            "text",
            "string",
            "strings",
            "icon",
            "icons",
            "lobby",
            "outgame",
            "ingame",
            "bg",
            "background",
            "character",
            "characters",
            "unit",
            "units");

    private final List<Entry> entries;
    /** 정규화한 별칭 → 사전 줄 (먼저 적힌 것이 이긴다) */
    private final Map<String, Entry> byAlias = new LinkedHashMap<>();

    public ContentClassifier(List<Entry> entries) {
        this.entries = entries;
        for (Entry e : entries) {
            for (String a : aliasesOf(e)) {
                byAlias.putIfAbsent(norm(a), e);
            }
        }
    }

    public boolean isEmpty() {
        return entries.isEmpty();
    }

    public Match classify(Input in) {
        Match byTask = byTask(in.taskKey(), in.taskTitle());
        Match byPath = byPath(in.files());
        if (byTask != null) {
            String alt = byPath != null && !byPath.id().equals(byTask.id()) ? byPath.id() : null;
            return new Match(byTask.id(), TASK, byTask.detail(), alt);
        }
        if (byPath != null) {
            return byPath;
        }
        String text = (in.scope() == null ? "" : in.scope() + " ") + (in.subject() == null ? "" : in.subject());
        Entry word = longestContained(text);
        return word == null ? null : new Match(word.id(), WORD, matchedAlias(word, text), null);
    }

    private Match byTask(String key, String title) {
        if (title == null || title.isBlank()) {
            return null;
        }
        String label = key != null ? key : "태스크";
        for (String tag : tags(title)) {
            Entry exact = byAlias.get(norm(tag));
            if (exact != null) {
                return new Match(exact.id(), TASK, label + " [" + tag + "]", null);
            }
            Entry contained = longestContained(tag);
            if (contained != null) {
                return new Match(contained.id(), TASK, label + " [" + tag + "]", null);
            }
        }
        Entry inTitle = longestContained(title);
        return inTitle == null ? null : new Match(inTitle.id(), TASK, label, null);
    }

    private Match byPath(List<String> files) {
        if (files == null || files.isEmpty()) {
            return null;
        }
        Map<String, Integer> votes = new LinkedHashMap<>();
        Map<String, String> where = new HashMap<>();
        for (String path : files) {
            Entry hit = pathEntry(path);
            if (hit != null) {
                votes.merge(hit.id(), 1, Integer::sum);
                where.putIfAbsent(hit.id(), folderHint(path, hit));
            }
        }
        String best = null;
        int bestVotes = 0;
        for (Map.Entry<String, Integer> v : votes.entrySet()) {
            if (v.getValue() > bestVotes) {
                best = v.getKey();
                bestVotes = v.getValue();
            }
        }
        return best == null ? null : new Match(best, PATH, where.get(best), null);
    }

    /** 경로 하나가 가리키는 콘텐츠 — "/" 가 든 별칭은 경로 일부로, 아니면 폴더·파일 이름과 맞춘다. 깊은 폴더가 이긴다. */
    private Entry pathEntry(String path) {
        String lower = path.toLowerCase(Locale.ROOT);
        for (Entry e : entries) {
            for (String a : aliasesOf(e)) {
                if (a.contains("/") && lower.contains(a.toLowerCase(Locale.ROOT))) {
                    return e;
                }
            }
        }
        String[] segs = path.split("/");
        for (int i = segs.length - 1; i >= 0; i--) {
            String seg = i == segs.length - 1 ? stripExt(segs[i]) : segs[i];
            Entry exact = byAlias.get(norm(seg));
            if (exact != null) {
                return exact;
            }
            Entry contained = longestContainedAscii(seg);
            if (contained != null) {
                return contained;
            }
        }
        return null;
    }

    private String folderHint(String path, Entry e) {
        String[] segs = path.split("/");
        for (int i = segs.length - 2; i >= 0; i--) {
            for (String a : aliasesOf(e)) {
                if (norm(segs[i]).contains(norm(a))) {
                    return String.join("/", java.util.Arrays.copyOfRange(segs, Math.max(0, i - 1), i + 1)) + "/";
                }
            }
        }
        return segs[segs.length - 1];
    }

    /** 문장에 들어 있는 가장 긴 별칭의 사전 줄. 영문 별칭은 3자 이상, 한글은 2자 이상만. */
    private Entry longestContained(String text) {
        String t = norm(text);
        Entry best = null;
        int bestLen = 0;
        for (Map.Entry<String, Entry> a : byAlias.entrySet()) {
            String alias = a.getKey();
            if (alias.length() > bestLen && usable(alias) && t.contains(alias)) {
                best = a.getValue();
                bestLen = alias.length();
            }
        }
        return best;
    }

    /** 파일·폴더 이름 안의 영문 별칭 (GuildCreatPopup ⊃ guild). 4자 이상만 — 짧으면 엉뚱하게 걸린다. */
    private Entry longestContainedAscii(String seg) {
        String s = norm(seg);
        Entry best = null;
        int bestLen = 0;
        for (Map.Entry<String, Entry> a : byAlias.entrySet()) {
            String alias = a.getKey();
            if (alias.length() >= 4 && alias.length() > bestLen && isAscii(alias) && s.contains(alias)) {
                best = a.getValue();
                bestLen = alias.length();
            }
        }
        return best;
    }

    private String matchedAlias(Entry e, String text) {
        String t = norm(text);
        String best = e.name();
        int bestLen = 0;
        for (String a : aliasesOf(e)) {
            String n = norm(a);
            if (n.length() > bestLen && t.contains(n)) {
                best = a;
                bestLen = n.length();
            }
        }
        return best;
    }

    // ── 제안 ──

    /** 태스크 제목의 말머리들. 일반 말머리([QA] 등)는 뺀다. "[QA][아르카나] …" → [아르카나] */
    public static List<String> tags(String title) {
        List<String> out = new ArrayList<>();
        if (title == null) {
            return out;
        }
        String rest = title;
        Matcher m = BRACKET.matcher(rest);
        while (m.find()) {
            String tag = m.group(1).trim();
            if (!tag.isEmpty() && !GENERIC_TAGS.contains(tag.toLowerCase(Locale.ROOT))) {
                out.add(tag);
            }
            rest = rest.substring(m.end());
            m = BRACKET.matcher(rest);
        }
        return out;
    }

    /** 사전에 아직 없는 말머리 — 콘텐츠 이름 후보. 커밋 수 순. */
    public List<Suggestion> suggestTags(List<String> taskTitlesPerCommit) {
        Map<String, Integer> count = new HashMap<>();
        Map<String, String> display = new HashMap<>();
        for (String title : taskTitlesPerCommit) {
            for (String tag : tags(title)) {
                String n = norm(tag);
                if (byAlias.containsKey(n) || longestContained(tag) != null) {
                    continue;
                }
                count.merge(n, 1, Integer::sum);
                display.putIfAbsent(n, tag);
            }
        }
        return top(count, display, 12);
    }

    /** 분류 안 된 커밋들의 폴더 중 콘텐츠 같아 보이는 이름 — 두 커밋 이상에 나온 것. */
    public List<Suggestion> suggestFolders(List<List<String>> filesPerCommit) {
        Map<String, Integer> count = new HashMap<>();
        Map<String, String> display = new HashMap<>();
        for (List<String> files : filesPerCommit) {
            Set<String> seen = new HashSet<>();
            for (String path : files) {
                String[] segs = path.split("/");
                for (int i = 0; i < segs.length - 1; i++) {
                    String seg = segs[i];
                    String n = norm(seg);
                    if (n.length() < 3
                            || GENERIC_DIRS.contains(n)
                            || n.chars().allMatch(Character::isDigit)
                            || seg.startsWith(".")
                            || byAlias.containsKey(n)) {
                        continue;
                    }
                    if (seen.add(n)) {
                        count.merge(n, 1, Integer::sum);
                        display.putIfAbsent(n, seg);
                    }
                }
            }
        }
        count.values().removeIf(c -> c < 2);
        return top(count, display, 15);
    }

    private static List<Suggestion> top(Map<String, Integer> count, Map<String, String> display, int limit) {
        return count.entrySet().stream()
                .sorted(Map.Entry.<String, Integer>comparingByValue()
                        .reversed()
                        .thenComparing(Map.Entry.comparingByKey()))
                .limit(limit)
                .map(e -> new Suggestion(display.get(e.getKey()), e.getValue()))
                .toList();
    }

    // ── 공통 ──

    private static List<String> aliasesOf(Entry e) {
        List<String> all = new ArrayList<>();
        all.add(e.name());
        all.addAll(e.aliases());
        return all;
    }

    /** 비교용 — 소문자, 공백·_·- 제거 */
    static String norm(String s) {
        return s == null ? "" : s.toLowerCase(Locale.ROOT).replaceAll("[\\s_\\-]+", "");
    }

    private static boolean usable(String alias) {
        return isAscii(alias) ? alias.length() >= 3 : alias.length() >= 2;
    }

    private static boolean isAscii(String s) {
        return s.chars().allMatch(c -> c < 128);
    }

    private static String stripExt(String file) {
        int dot = file.indexOf('.');
        return dot > 0 ? file.substring(0, dot) : file;
    }
}
