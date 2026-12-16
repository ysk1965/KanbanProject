package com.kanban.domain.release.support;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 커밋 제목 → 업데이트 노트 분류.
 *
 * <p>접두어(feat/fix/…)가 있으면 그것을 따르고, 없으면 제목 단어로 짐작한다. 짐작도 안 되면
 * "change"(변경) — 숨기지 않고 보이게 둔다. 게임 저장소처럼 접두어를 거의 안 쓰는 곳이 많아서다.
 */
public final class CommitClassifier {

    public static final String FEAT = "feat";
    public static final String FIX = "fix";
    public static final String STYLE = "style";
    public static final String PERF = "perf";
    public static final String INFRA = "infra";
    public static final String ETC = "etc";
    public static final String CHANGE = "change";

    /** "type(scope)!: ..." — group(1)=type, group(2)=scope */
    private static final Pattern TYPE_SCOPE = Pattern.compile("^\\s*([a-zA-Z]+)(?:\\(([^)]*)\\))?!?\\s*:\\s*");
    /** "[태그] ..." 형태의 머리말 — scope로 본다 */
    private static final Pattern BRACKET_SCOPE = Pattern.compile("^\\s*\\[([^\\]]{1,30})\\]\\s*");

    private static final Pattern FIX_WORDS = Pattern.compile(
            "(버그|오류|에러|크래시|고침|안 ?되던|안 ?되는|누락|깨짐|\\bfix(ed|es)?\\b|\\bbug\\b|hotfix|핫픽스)", Pattern.CASE_INSENSITIVE);
    private static final Pattern FEAT_WORDS =
            Pattern.compile("(추가|신규|구현|도입|\\badd(ed|s)?\\b|\\bnew\\b|\\bimplement)", Pattern.CASE_INSENSITIVE);
    private static final Pattern PERF_WORDS =
            Pattern.compile("(개선|최적화|리팩|정리|\\brefactor|\\boptimi[sz]e|\\bimprove)", Pattern.CASE_INSENSITIVE);

    private CommitClassifier() {}

    public record Result(String type, String scope, String subject) {}

    public static Result classify(String subject) {
        String s = subject == null ? "" : subject.trim();
        Matcher m = TYPE_SCOPE.matcher(s);
        if (m.find()) {
            String type = mapType(m.group(1).toLowerCase(Locale.ROOT));
            if (type != null) {
                String scope =
                        m.group(2) != null && !m.group(2).isBlank() ? m.group(2).trim() : null;
                return new Result(type, scope, s.substring(m.end()).trim());
            }
        }
        String scope = null;
        Matcher b = BRACKET_SCOPE.matcher(s);
        if (b.find()) {
            scope = b.group(1).trim();
            s = s.substring(b.end()).trim();
        }
        return new Result(guess(s), scope, s);
    }

    private static String mapType(String t) {
        return switch (t) {
            case "feat", "feature" -> FEAT;
            case "fix", "hotfix", "bugfix" -> FIX;
            case "style", "ui", "design" -> STYLE;
            case "perf", "refactor", "improve" -> PERF;
            case "infra", "ci", "build", "deploy", "ops", "chore", "deps" -> INFRA;
            case "test", "tests", "docs", "doc", "revert", "wip" -> ETC;
            default -> null;
        };
    }

    private static String guess(String s) {
        if (FIX_WORDS.matcher(s).find()) {
            return FIX;
        }
        if (FEAT_WORDS.matcher(s).find()) {
            return FEAT;
        }
        if (PERF_WORDS.matcher(s).find()) {
            return PERF;
        }
        return CHANGE;
    }
}
