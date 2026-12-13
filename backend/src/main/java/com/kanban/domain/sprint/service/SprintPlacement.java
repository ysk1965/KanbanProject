package com.kanban.domain.sprint.service;

import com.kanban.domain.sprint.Sprint;
import com.kanban.domain.sprint.SprintColumn;
import com.kanban.domain.task.Task;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * 태스크가 어느 기간(스프린트)에 서야 하는가 — 분할 시 기간순 배분·미리보기·나눈 뒤 자동 배치가 모두 이 규칙 하나를 쓴다.
 *
 * <p>먼저 맞는 규칙 하나를 적용한다:
 * <ol>
 *   <li>이미 완료 → 완료일이 속한 기간 (끝난 기록을 미래 기간으로 옮기면 게이지가 거짓말이 된다)</li>
 *   <li>작업 중(시작 칸을 떠나 리뷰 등에 있음) → 오늘 기간</li>
 *   <li>시작일 → 그 기간</li>
 *   <li>마감일 → 그 기간</li>
 *   <li>날짜 없음 → 오늘 기간 (분할 시) / 자리 없음 (나눈 뒤 자동 배치 — 백로그에서 담기 대기)</li>
 * </ol>
 * 날짜가 기간 앞이면 첫 기간, 뒤면 마지막 기간. 오늘이 마일스톤 밖이면 가장 가까운 기간.
 */
final class SprintPlacement {

    private SprintPlacement() {}

    /** 기간 하나. 끝이 null이면 열린 구간. */
    record Range(LocalDate start, LocalDate end) {
        static Range of(Sprint s) {
            return new Range(s.getStartDate(), s.getEndDate());
        }
    }

    /** 배치에 필요한 태스크 사실만 — 엔티티와 분리해 미리보기·테스트에서 그대로 쓴다. */
    record Facts(boolean done, boolean inProgress, LocalDate doneDate, LocalDate startDate, LocalDate dueDate) {
        static Facts of(Task t) {
            SprintColumn col = t.getSprintColumn();
            boolean done = Boolean.TRUE.equals(t.getIsCompleted()) || (col != null && col.isEnd());
            boolean inProgress = !done && col != null && !col.isStart();
            LocalDateTime doneAt = t.getSprintDoneAt() != null ? t.getSprintDoneAt() : t.getCompletedAt();
            return new Facts(
                    done, inProgress, doneAt == null ? null : doneAt.toLocalDate(), t.getStartDate(), t.getDueDate());
        }

        boolean hasDate() {
            return startDate != null || dueDate != null;
        }
    }

    /**
     * 기간 인덱스. {@code fallbackToday=false}면 날짜 단서가 없는 미완료 태스크는 -1(자리 없음).
     */
    static int place(Facts f, List<Range> ranges, LocalDate today, boolean fallbackToday) {
        if (ranges.isEmpty()) {
            return -1;
        }
        if (f.done()) {
            return f.doneDate() != null ? indexOf(ranges, f.doneDate()) : todayIndex(ranges, today);
        }
        if (f.inProgress()) {
            return todayIndex(ranges, today);
        }
        if (f.startDate() != null) {
            return indexOf(ranges, f.startDate());
        }
        if (f.dueDate() != null) {
            return indexOf(ranges, f.dueDate());
        }
        return fallbackToday ? todayIndex(ranges, today) : -1;
    }

    /** 날짜가 속한 기간. 첫 기간 앞이면 0, 마지막 뒤면 마지막. */
    static int indexOf(List<Range> ranges, LocalDate date) {
        for (int i = 0; i < ranges.size(); i++) {
            LocalDate end = ranges.get(i).end();
            if (end == null || !date.isAfter(end)) {
                return i;
            }
        }
        return ranges.size() - 1;
    }

    /** 오늘이 속한 기간 — 아직 지나지 않은 첫 기간, 모두 지났으면 마지막. */
    static int todayIndex(List<Range> ranges, LocalDate today) {
        return indexOf(ranges, today);
    }
}
