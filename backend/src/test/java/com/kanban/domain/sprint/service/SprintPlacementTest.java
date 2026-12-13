package com.kanban.domain.sprint.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.kanban.domain.sprint.service.SprintPlacement.Facts;
import com.kanban.domain.sprint.service.SprintPlacement.Range;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/** 기간 배치 규칙 — 완료 → 작업 중 → 시작일 → 마감일 → 날짜 없음 순으로 먼저 맞는 하나. */
class SprintPlacementTest {

    private static final List<Range> RANGES = List.of(
            new Range(LocalDate.of(2026, 12, 21), LocalDate.of(2026, 12, 27)),
            new Range(LocalDate.of(2026, 12, 28), LocalDate.of(2027, 1, 2)),
            new Range(LocalDate.of(2027, 1, 3), LocalDate.of(2027, 1, 8)));
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 29); // 2번째 기간

    private static Facts todo(LocalDate start, LocalDate due) {
        return new Facts(false, false, null, start, due);
    }

    @Test
    @DisplayName("완료는 시작일과 무관하게 완료일 기간에 남는다")
    void doneStaysAtCompletion() {
        Facts f = new Facts(true, false, LocalDate.of(2026, 12, 22), LocalDate.of(2027, 1, 5), null);
        assertThat(SprintPlacement.place(f, RANGES, TODAY, true)).isEqualTo(0);
    }

    @Test
    @DisplayName("완료일이 마일스톤 앞이면 첫 기간")
    void doneBeforeMilestone() {
        Facts f = new Facts(true, false, LocalDate.of(2026, 12, 1), null, null);
        assertThat(SprintPlacement.place(f, RANGES, TODAY, true)).isEqualTo(0);
    }

    @Test
    @DisplayName("작업 중(리뷰 등)은 시작일이 미래여도 오늘 기간")
    void inProgressGoesToday() {
        Facts f = new Facts(false, true, null, LocalDate.of(2027, 1, 5), null);
        assertThat(SprintPlacement.place(f, RANGES, TODAY, true)).isEqualTo(1);
    }

    @Test
    @DisplayName("시작일이 마감일보다 우선")
    void startBeatsDue() {
        assertThat(SprintPlacement.place(
                        todo(LocalDate.of(2027, 1, 4), LocalDate.of(2026, 12, 22)), RANGES, TODAY, true))
                .isEqualTo(2);
    }

    @Test
    @DisplayName("시작일 없으면 마감일 기간")
    void dueWhenNoStart() {
        assertThat(SprintPlacement.place(todo(null, LocalDate.of(2026, 12, 23)), RANGES, TODAY, true))
                .isEqualTo(0);
    }

    @Test
    @DisplayName("날짜 없음 — 분할 시엔 오늘 기간, 자동 배치에선 자리 없음(-1)")
    void noDate() {
        assertThat(SprintPlacement.place(todo(null, null), RANGES, TODAY, true)).isEqualTo(1);
        assertThat(SprintPlacement.place(todo(null, null), RANGES, TODAY, false))
                .isEqualTo(-1);
    }

    @Test
    @DisplayName("기간 경계 — 끝날은 그 기간, 다음날은 다음 기간, 마일스톤 뒤는 마지막")
    void boundaries() {
        assertThat(SprintPlacement.indexOf(RANGES, LocalDate.of(2026, 12, 27))).isEqualTo(0);
        assertThat(SprintPlacement.indexOf(RANGES, LocalDate.of(2026, 12, 28))).isEqualTo(1);
        assertThat(SprintPlacement.indexOf(RANGES, LocalDate.of(2027, 3, 1))).isEqualTo(2);
    }

    @Test
    @DisplayName("오늘이 마일스톤 앞이면 첫 기간, 뒤면 마지막 기간")
    void todayOutside() {
        assertThat(SprintPlacement.todayIndex(RANGES, LocalDate.of(2026, 12, 13)))
                .isEqualTo(0);
        assertThat(SprintPlacement.todayIndex(RANGES, LocalDate.of(2027, 2, 1))).isEqualTo(2);
    }
}
