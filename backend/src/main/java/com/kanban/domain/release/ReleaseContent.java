package com.kanban.domain.release;

import com.kanban.domain.board.Board;
import com.kanban.domain.common.BaseTimeEntity;
import jakarta.persistence.*;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

/**
 * 업데이트 탭 「콘텐츠별」 분류의 콘텐츠 사전 한 줄 — 콘텐츠 이름(예: 길드)과 별칭(Guild, 길드전, [길드] …).
 * 별칭은 태스크 말머리·바뀐 파일 폴더·커밋 제목 단어와 맞춰 본다.
 */
@Entity
@Table(name = "release_contents", indexes = @Index(name = "idx_release_contents_board", columnList = "board_id"))
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ReleaseContent extends BaseTimeEntity {

    @Id
    @Column(name = "id", length = 36)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "board_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Board board;

    @Column(name = "name", nullable = false, length = 50)
    private String name;

    @Column(name = "color", length = 20)
    private String color;

    /** 줄바꿈으로 이은 별칭 */
    @Column(name = "aliases", columnDefinition = "TEXT")
    private String aliases;

    @Column(name = "position", nullable = false)
    private Integer position = 0;

    @Builder
    private ReleaseContent(Board board, String name, String color, List<String> aliases, Integer position) {
        this.board = board;
        this.name = name;
        this.color = color;
        this.aliases = join(aliases);
        this.position = position != null ? position : 0;
    }

    @PrePersist
    public void prePersist() {
        if (this.id == null) {
            this.id = UUID.randomUUID().toString();
        }
        if (this.position == null) {
            this.position = 0;
        }
    }

    public void update(String name, String color, List<String> aliases, int position) {
        this.name = name;
        this.color = color;
        this.aliases = join(aliases);
        this.position = position;
    }

    public List<String> aliasList() {
        if (aliases == null || aliases.isBlank()) {
            return List.of();
        }
        return Arrays.stream(aliases.split("\n"))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
    }

    private static String join(List<String> aliases) {
        return aliases == null || aliases.isEmpty() ? null : String.join("\n", aliases);
    }
}
