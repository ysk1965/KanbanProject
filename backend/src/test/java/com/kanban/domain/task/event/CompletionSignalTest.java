package com.kanban.domain.task.event;

import static org.assertj.core.api.Assertions.assertThat;

import com.kanban.domain.block.Block;
import com.kanban.domain.block.BlockType;
import com.kanban.domain.block.FixedBlockType;
import com.kanban.domain.board.Board;
import com.kanban.domain.feature.Feature;
import com.kanban.domain.sprint.SprintColumn;
import com.kanban.domain.sprint.SprintColumnKind;
import com.kanban.domain.task.Task;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("태스크 완료 신호 — 완료로 넘어갈 때만 한 번")
class CompletionSignalTest {

    private final List<Object> events = new ArrayList<>();
    private final Consumer<Object> publisher = events::add;

    @BeforeEach
    void bind() {
        CompletionSignal.bind(publisher);
    }

    @AfterEach
    void unbind() {
        CompletionSignal.unbind(publisher);
    }

    private Task task() {
        Board board = Board.builder().id("b1").name("b").build();
        Feature feature = Feature.builder().id("f1").board(board).title("f").build();
        return Task.builder().id("t1").board(board).feature(feature).title("t").build();
    }

    @Test
    @DisplayName("complete(): 처음만 발행, 이미 완료면 다시 안 냄")
    void completeOnce() {
        Task t = task();
        t.complete();
        t.complete();
        assertThat(events).containsExactly(new TaskCompletedEvent("t1", "b1"));
    }

    @Test
    @DisplayName("Done 블록 이동 시 발행, Done 밖으로 나가면 발행 안 함")
    void doneBlock() {
        Task t = task();
        Block done = Block.builder()
                .name("Done")
                .type(BlockType.FIXED)
                .fixedType(FixedBlockType.DONE)
                .position(9)
                .build();
        Block todo =
                Block.builder().name("To do").type(BlockType.CUSTOM).position(1).build();
        t.moveToBlock(todo);
        assertThat(events).isEmpty();
        t.moveToBlock(done);
        assertThat(events).hasSize(1);
    }

    @Test
    @DisplayName("스프린트 END 컬럼 도달 시 발행")
    void sprintEnd() {
        Task t = task();
        SprintColumn end =
                SprintColumn.builder().name("Done").kind(SprintColumnKind.END).build();
        t.moveToSprintColumn(end);
        t.moveToSprintColumn(end);
        assertThat(events).hasSize(1);
    }

    @Test
    @DisplayName("체크리스트 항목 complete(): 처음만 발행")
    void checklistComplete() {
        com.kanban.domain.checklist.ChecklistItem item = com.kanban.domain.checklist.ChecklistItem.builder()
                .id("c1")
                .title("항목")
                .build();
        item.complete();
        item.complete();
        item.uncomplete();
        item.complete();
        assertThat(events)
                .containsExactly(new ChecklistItemCompletedEvent("c1"), new ChecklistItemCompletedEvent("c1"));
    }
}
