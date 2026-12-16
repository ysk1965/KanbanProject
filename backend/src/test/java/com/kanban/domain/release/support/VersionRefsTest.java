package com.kanban.domain.release.support;

import static org.assertj.core.api.Assertions.assertThat;

import com.kanban.domain.release.support.VersionRefs.Kind;
import com.kanban.domain.release.support.VersionRefs.Ref;
import java.util.List;
import org.junit.jupiter.api.Test;

class VersionRefsTest {

    // 실제 게임 저장소 모양: 1.01.x 는 release 브랜치에서 빌드하고 태그만, 그 앞뒤는 version/ 브랜치
    private final VersionRefs refs = new VersionRefs(
            List.of("develop", "release", "version/1.00.00", "version/1.02.01", "0.6.9", "0.6.9-2", "hotfix-mod"),
            List.of("1.01.01/3", "1.01.02/5", "1.01.02/6", "1.01.03/7", "1.01.02/10x", "build-1"));

    @Test
    void 버전_브랜치가_없으면_빌드번호가_가장_큰_태그를_쓴다() {
        Ref r = refs.resolve("1.01.02").orElseThrow();
        assertThat(r.name()).isEqualTo("1.01.02/6");
        assertThat(r.kind()).isEqualTo(Kind.TAG);
    }

    @Test
    void 접두사_붙은_버전_브랜치도_찾는다() {
        Ref r = refs.resolve("1.02.01").orElseThrow();
        assertThat(r.name()).isEqualTo("version/1.02.01");
        assertThat(r.kind()).isEqualTo(Kind.BRANCH);
        assertThat(refs.resolve("1.2.1")).map(Ref::name).contains("version/1.02.01");
    }

    @Test
    void 직접_적은_이름은_그대로_찾는다() {
        assertThat(refs.resolve("1.01.02/5")).map(Ref::name).contains("1.01.02/5");
        assertThat(refs.resolve("hotfix-mod")).map(Ref::kind).contains(Kind.BRANCH);
        assertThat(refs.resolve("1.03.00")).isEmpty();
        assertThat(refs.resolve("없는-브랜치")).isEmpty();
    }

    @Test
    void 앞_버전은_브랜치와_태그를_통틀어_가장_큰_작은_버전() {
        assertThat(refs.latestBefore("1.01.02", "1.01.02/6")).map(Ref::name).contains("1.01.01/3");
        assertThat(refs.latestBefore("1.01.01", null)).map(Ref::name).contains("version/1.00.00");
        assertThat(refs.latestBefore("1.02.01", "version/1.02.01"))
                .map(Ref::name)
                .contains("1.01.03/7");
        assertThat(refs.latestBefore("0.6.9", null)).isEmpty();
    }

    @Test
    void 같은_버전이면_브랜치를_태그보다_먼저() {
        VersionRefs both = new VersionRefs(List.of("release/1.01.02", "1.01.02"), List.of("1.01.02/6"));
        assertThat(both.resolve("1.01.02")).map(Ref::name).contains("1.01.02");
        VersionRefs prefixed = new VersionRefs(List.of("release/1.01.02", "version/1.01.02"), List.of("1.01.02/6"));
        assertThat(prefixed.resolve("1.01.02")).map(Ref::name).contains("version/1.01.02");
    }
}
