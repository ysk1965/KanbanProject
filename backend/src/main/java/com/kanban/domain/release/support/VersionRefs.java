package com.kanban.domain.release.support;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 저장소의 브랜치·태그를 버전으로 읽는다. 출시 방식이 저장소마다 달라서 셋 다 같은 버전으로 본다.
 *
 * <ul>
 *   <li>버전 브랜치: {@code 1.01.02}, {@code version/1.01.02}, {@code release/v1.01.02}</li>
 *   <li>빌드 태그: {@code 1.01.02}, {@code v1.01.02}, {@code 1.01.02/6}(버전/빌드번호) — 같은 버전이면 빌드번호가 큰 것</li>
 * </ul>
 *
 * <p>같은 버전에 브랜치와 태그가 다 있으면 브랜치를 쓴다(태그 뒤 핫픽스 커밋까지 담는다).
 */
public final class VersionRefs {

    public enum Kind {
        BRANCH,
        TAG
    }

    /** 버전으로 읽힌 ref. {@code version}은 숫자부(앞부분·빌드번호 뺀 것), 빌드번호가 없으면 -1. */
    public record Ref(String name, Kind kind, String version, int build) {}

    /** 앞부분은 영문 단어 + "/" 한 단계까지, 그 뒤 v 를 붙여도 된다. */
    private static final Pattern BRANCH_VERSION = Pattern.compile("^(?:[A-Za-z][\\w-]*/)?[vV]?(\\d+(?:\\.\\d+)+)$");

    /** 버전 뒤에 "/빌드번호" 가 붙을 수 있다. */
    private static final Pattern TAG_VERSION = Pattern.compile("^[vV]?(\\d+(?:\\.\\d+)+)(?:/(\\d{1,9}))?$");

    /** 같은 버전 브랜치가 여럿이면 앞부분 없는 것 → version/ → release/ → 나머지 이름순. */
    private static final List<String> PREFERRED_PREFIXES = List.of("", "version/", "release/");

    private final Set<String> branchNames;
    private final Set<String> tagNames;
    private final List<Ref> refs = new ArrayList<>();

    public VersionRefs(List<String> branches, List<String> tags) {
        this.branchNames = new HashSet<>(branches);
        this.tagNames = new HashSet<>(tags);
        for (String b : branches) {
            Matcher m = BRANCH_VERSION.matcher(b);
            if (m.matches()) {
                refs.add(new Ref(b, Kind.BRANCH, m.group(1), -1));
            }
        }
        for (String t : tags) {
            Matcher m = TAG_VERSION.matcher(t);
            if (m.matches()) {
                refs.add(new Ref(t, Kind.TAG, m.group(1), m.group(2) == null ? -1 : Integer.parseInt(m.group(2))));
            }
        }
    }

    /**
     * 이름 하나를 ref로 찾는다. 그 이름의 브랜치·태그가 있으면 그대로, 없고 버전 모양이면 그 버전의 브랜치·태그.
     * 버전 입력("1.01.02")과 직접 적은 브랜치("release-1.0.9", "1.01.02/6") 모두 여기로 온다.
     */
    public Optional<Ref> resolve(String name) {
        if (name == null || name.isBlank()) {
            return Optional.empty();
        }
        String n = name.trim();
        if (branchNames.contains(n)) {
            return Optional.of(new Ref(n, Kind.BRANCH, versionOf(n), -1));
        }
        if (tagNames.contains(n) && !isBareVersion(n)) {
            return Optional.of(new Ref(n, Kind.TAG, versionOf(n), -1));
        }
        if (VersionOrder.parse(n) == null) {
            return Optional.empty();
        }
        return forVersion(versionOf(n));
    }

    /** 이 버전의 ref — 브랜치가 있으면 브랜치, 없으면 빌드번호가 가장 큰 태그. */
    public Optional<Ref> forVersion(String version) {
        return refs.stream()
                .filter(r -> VersionOrder.compare(r.version(), version) == 0)
                .max(SAME_VERSION_ORDER);
    }

    /** 이 버전보다 작은 것 중 가장 큰 버전의 ref. {@code exclude}(head 이름)는 빼고 찾는다. */
    public Optional<Ref> latestBefore(String version, String exclude) {
        return refs.stream()
                .filter(r -> !r.name().equals(exclude))
                .filter(r -> VersionOrder.compare(r.version(), version) < 0)
                .max(Comparator.<Ref, String>comparing(Ref::version, VersionOrder.COMPARATOR)
                        .thenComparing(SAME_VERSION_ORDER));
    }

    /** 같은 버전끼리 — 클수록 우선. 브랜치 > 태그, 브랜치는 선호 앞부분, 태그는 빌드번호 큰 것. */
    private static final Comparator<Ref> SAME_VERSION_ORDER = Comparator.<Ref>comparingInt(
                    r -> r.kind() == Kind.BRANCH ? 1 : 0)
            .thenComparingInt(r -> r.kind() == Kind.BRANCH ? -prefixRank(r.name()) : r.build())
            .thenComparing(Ref::name, Comparator.reverseOrder());

    private static int prefixRank(String branch) {
        Matcher m = BRANCH_VERSION.matcher(branch);
        String prefix =
                m.matches() ? branch.substring(0, branch.length() - m.group(1).length()) : branch;
        prefix = prefix.replaceFirst("[vV]$", "");
        int i = PREFERRED_PREFIXES.indexOf(prefix);
        return i >= 0 ? i : PREFERRED_PREFIXES.size();
    }

    private static boolean isBareVersion(String name) {
        Matcher m = TAG_VERSION.matcher(name);
        return m.matches() && m.group(2) == null;
    }

    /** ref 이름에서 버전 숫자부. 태그의 "/빌드번호" 는 뺀다. 버전 모양이 아니면 이름 그대로. */
    private static String versionOf(String name) {
        Matcher t = TAG_VERSION.matcher(name);
        if (t.matches()) {
            return t.group(1);
        }
        Matcher b = BRANCH_VERSION.matcher(name);
        return b.matches() ? b.group(1) : name;
    }
}
