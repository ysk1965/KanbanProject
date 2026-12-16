package com.kanban.domain.release.support;

import static org.assertj.core.api.Assertions.assertThat;

import com.kanban.domain.release.support.CommitTaskLinker.Link;
import com.kanban.domain.release.support.CommitTaskLinker.TaskInfo;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

class ReleaseSupportTest {

    @Test
    void 버전은_숫자_단위로_비교한다() {
        assertThat(VersionOrder.compare("1.10.0", "1.9.0")).isPositive();
        assertThat(VersionOrder.compare("1.01.02", "1.01.03")).isNegative();
        assertThat(VersionOrder.compare("1.01.02", "1.1.2")).isZero();
        assertThat(VersionOrder.compare("release/1.01.02", "1.01.01")).isPositive();

        List<String> sorted = new ArrayList<>(List.of("1.01.10", "1.01.02", "1.02.00", "1.01.09"));
        sorted.sort(VersionOrder.COMPARATOR);
        assertThat(sorted).containsExactly("1.01.02", "1.01.09", "1.01.10", "1.02.00");
    }

    @Test
    void 브랜치_앞부분을_뽑는다() {
        assertThat(VersionOrder.prefix("release/1.01.02")).isEqualTo("release/");
        assertThat(VersionOrder.prefix("1.01.02")).isEmpty();
        assertThat(VersionOrder.prefix("develop")).isNull();
    }

    @Test
    void 접두어로_분류하고_없으면_단어로_짐작한다() {
        assertThat(CommitClassifier.classify("feat(sprint): 자동 배치").type()).isEqualTo("feat");
        assertThat(CommitClassifier.classify("feat(sprint): 자동 배치").scope()).isEqualTo("sprint");
        assertThat(CommitClassifier.classify("feat(sprint): 자동 배치").subject()).isEqualTo("자동 배치");
        assertThat(CommitClassifier.classify("fix: 결제 복원").type()).isEqualTo("fix");
        assertThat(CommitClassifier.classify("chore(deps): bump").type()).isEqualTo("infra");
        assertThat(CommitClassifier.classify("test: 보강").type()).isEqualTo("etc");

        assertThat(CommitClassifier.classify("[텐틱스] 상점 UI 추가").type()).isEqualTo("feat");
        assertThat(CommitClassifier.classify("[텐틱스] 상점 UI 추가").scope()).isEqualTo("텐틱스");
        assertThat(CommitClassifier.classify("컷신 스킵 시 보상 누락").type()).isEqualTo("fix");
        assertThat(CommitClassifier.classify("로비 재화 바 정리").type()).isEqualTo("perf");
        assertThat(CommitClassifier.classify("12월 출석부 데이터").type()).isEqualTo("change");
        // 알 수 없는 접두어는 접두어로 보지 않는다
        assertThat(CommitClassifier.classify("Note: 메모").type()).isEqualTo("change");
    }

    private static TaskInfo task(String id, String key, String title) {
        return new TaskInfo(id, key, title, "f1", "m1", false);
    }

    @Test
    void 태스크_키가_있으면_확실히_연결한다() {
        TaskInfo a = task("a", "TAC-12", "덱 편성 UI");
        TaskInfo outside = new TaskInfo("b", "STORY-3", "챕터 5", "f2", "m0", false);
        CommitTaskLinker linker = new CommitTaskLinker(List.of(a, outside), List.of(a));

        Link link = linker.link("fix: 보스 체력 (story-3)", "보스 체력");
        assertThat(link).isNotNull();
        assertThat(link.task().id()).isEqualTo("b");
        assertThat(link.inferred()).isFalse();
    }

    @Test
    void 키가_없으면_제목_단어로_추정한다() {
        TaskInfo deck = task("a", null, "덱 편성 UI");
        TaskInfo reward = task("b", null, "시즌 랭킹 보상 정산");
        CommitTaskLinker linker = new CommitTaskLinker(List.of(deck, reward), List.of(deck, reward));

        Link link = linker.link("텐틱스 모드 덱 편성 화면", "텐틱스 모드 덱 편성 화면");
        assertThat(link).isNotNull();
        assertThat(link.task().id()).isEqualTo("a");
        assertThat(link.inferred()).isTrue();

        // 조사가 붙어도 같은 단어로 본다
        assertThat(linker.link("x", "시즌 랭킹을 보상 테이블에").task().id()).isEqualTo("b");
    }

    @Test
    void 애매하면_연결하지_않는다() {
        TaskInfo a = task("a", null, "상점 배너 교체");
        TaskInfo b = task("b", null, "상점 배너 위치");
        CommitTaskLinker linker = new CommitTaskLinker(List.of(a, b), List.of(a, b));
        assertThat(linker.link("x", "상점 배너")).isNull(); // 동점

        TaskInfo longTitle = task("c", null, "아르카나 도감 수집 보상 연출 정리");
        CommitTaskLinker linker2 = new CommitTaskLinker(List.of(longTitle), List.of(longTitle));
        assertThat(linker2.link("x", "연출 속도")).isNull(); // 한 단어만, 비율 낮음
    }
}
