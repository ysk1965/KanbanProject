package com.kanban.domain.release.support;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 버전 번호를 숫자 단위로 비교한다 — 문자열로 정렬하면 1.10.0이 1.9.0보다 앞에 온다.
 * "1.01.02", "v1.2.3", "release/1.01.02" 모두 끝의 숫자 묶음으로 읽는다.
 */
public final class VersionOrder {

    /** 앞부분(prefix) + 점으로 이은 숫자들. group(1)=prefix, group(2)=숫자부 */
    private static final Pattern TRAILING_VERSION = Pattern.compile("^(.*?)(\\d+(?:\\.\\d+)+)$");

    public static final Comparator<String> COMPARATOR = VersionOrder::compare;

    private VersionOrder() {}

    /** 숫자부만 뽑는다. 없으면 null. */
    public static List<Integer> parse(String raw) {
        if (raw == null) {
            return null;
        }
        Matcher m = TRAILING_VERSION.matcher(raw.trim());
        if (!m.matches()) {
            return null;
        }
        List<Integer> parts = new ArrayList<>();
        for (String s : m.group(2).split("\\.")) {
            try {
                parts.add(Integer.parseInt(s));
            } catch (NumberFormatException e) {
                return null; // 자릿수가 너무 긴 숫자 — 버전으로 보지 않는다
            }
        }
        return parts;
    }

    /** 브랜치 이름의 앞부분("release/" 등). 버전 모양이 아니면 null. */
    public static String prefix(String raw) {
        if (raw == null) {
            return null;
        }
        Matcher m = TRAILING_VERSION.matcher(raw.trim());
        return m.matches() ? m.group(1) : null;
    }

    public static int compare(String a, String b) {
        List<Integer> pa = parse(a);
        List<Integer> pb = parse(b);
        if (pa == null || pb == null) {
            if (pa == null && pb == null) {
                return String.valueOf(a).compareTo(String.valueOf(b));
            }
            return pa == null ? -1 : 1;
        }
        int n = Math.max(pa.size(), pb.size());
        for (int i = 0; i < n; i++) {
            int x = i < pa.size() ? pa.get(i) : 0;
            int y = i < pb.size() ? pb.get(i) : 0;
            if (x != y) {
                return Integer.compare(x, y);
            }
        }
        return 0;
    }
}
