package com.kanban.domain.release.support;

import static org.assertj.core.api.Assertions.assertThat;

import com.kanban.domain.release.support.ContentClassifier.Entry;
import com.kanban.domain.release.support.ContentClassifier.Input;
import com.kanban.domain.release.support.ContentClassifier.Match;
import com.kanban.domain.release.support.ContentClassifier.Suggestion;
import java.util.List;
import org.junit.jupiter.api.Test;

class ContentClassifierTest {

    private final ContentClassifier classifier = new ContentClassifier(List.of(
            new Entry("event", "이벤트", List.of("Event", "출석부")),
            new Entry("arcana", "아르카나", List.of("Arcana", "관측")),
            new Entry("guild", "길드", List.of("Guild")),
            new Entry("story", "스토리", List.of("Story", "Assets/Scripts/Chapter/"))));

    private static Input in(String subject, String taskTitle, List<String> files) {
        return new Input(subject, null, taskTitle == null ? null : "TBTRP-1", taskTitle, files);
    }

    @Test
    void 태스크_말머리가_가장_먼저() {
        Match m = classifier.classify(in("이미지 다시 체크", "[아르카나] 성장 카드 목록 이미지", List.of()));
        assertThat(m.id()).isEqualTo("arcana");
        assertThat(m.reason()).isEqualTo(ContentClassifier.TASK);
        assertThat(m.detail()).isEqualTo("TBTRP-1 [아르카나]");
    }

    @Test
    void 말머리가_별칭을_품으면_그_콘텐츠() {
        Match m = classifier.classify(in("배너 수정", "[신년 이벤트] 메인 일러스트", List.of()));
        assertThat(m.id()).isEqualTo("event");
    }

    @Test
    void 일반_말머리는_건너뛴다() {
        assertThat(ContentClassifier.tags("[QA][아르카나] 확률 표시")).containsExactly("아르카나");
        assertThat(ContentClassifier.tags("말머리 없음")).isEmpty();
    }

    @Test
    void 태스크가_없으면_파일_경로_다수결() {
        Match m = classifier.classify(in(
                "팝업 마스크 정리",
                null,
                List.of(
                        "Assets/Prefabs/UI/Guild/GuildCreatPopup.prefab",
                        "Assets/Prefabs/UI/Guild/GuildEditPopup.prefab",
                        "Assets/Scripts/Event/EventHub.cs")));
        assertThat(m.id()).isEqualTo("guild");
        assertThat(m.reason()).isEqualTo(ContentClassifier.PATH);
    }

    @Test
    void 슬래시가_든_별칭은_경로_일부로() {
        Match m = classifier.classify(in("탭 스크롤", null, List.of("Assets/Scripts/Chapter/ArchiveTab.cs")));
        assertThat(m.id()).isEqualTo("story");
    }

    @Test
    void 태스크와_경로가_다르면_alt로_알린다() {
        Match m = classifier.classify(
                in("Maskable 해제", "[아르카나] 이미지 오류", List.of("Assets/Prefabs/UI/Guild/GuildJoinCover_NEW.prefab")));
        assertThat(m.id()).isEqualTo("arcana");
        assertThat(m.altId()).isEqualTo("guild");
    }

    @Test
    void 마지막은_제목_단어() {
        Match m = classifier.classify(in("GuildCreatPopup 버튼 위치", null, List.of()));
        assertThat(m.id()).isEqualTo("guild");
        assertThat(m.reason()).isEqualTo(ContentClassifier.WORD);
        assertThat(classifier.classify(in("출석부 보상 연출", null, List.of())).id()).isEqualTo("event");
        assertThat(classifier.classify(in("로딩 문구 수정", null, List.of()))).isNull();
    }

    @Test
    void 사전에_없는_말머리와_폴더를_제안한다() {
        List<Suggestion> tags = classifier.suggestTags(List.of("[불타는 전장] 컷인", "[불타는 전장] 배속", "[아르카나] 확률", "[QA] 기타"));
        assertThat(tags).extracting(Suggestion::name).containsExactly("불타는 전장");
        assertThat(tags.get(0).count()).isEqualTo(2);

        List<Suggestion> folders = classifier.suggestFolders(List.of(
                List.of("Assets/Scripts/Raid/RaidBoss.cs", "Assets/Scripts/UI/Common.cs"),
                List.of("Assets/Prefabs/Raid/RaidLobby.prefab"),
                List.of("Assets/Scripts/Profile/ProfileView.cs")));
        assertThat(folders).extracting(Suggestion::name).containsExactly("Raid");
    }
}
