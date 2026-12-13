/**
 * 태스크 날짜 ↔ 스프린트 기간.
 *
 * 태스크 날짜는 하루 단위 계획용으로 남기되 스프린트에 묶는다(데이터는 바꾸지 않고 계산만):
 *   - 날짜가 비어 있으면 스프린트 기간을 기본값으로 본다(표시·집계).
 *   - 날짜가 스프린트 기간을 벗어나면 경고한다.
 * BE 집계(리포트 스프린트 게이지 등)도 같은 규칙 — 빈 마감은 스프린트 종료일.
 */

interface SprintRange {
  start_date: string | null;
  end_date: string | null;
}

interface TaskDates {
  start_date?: string | null;
  due_date?: string | null;
}

const ymd = (s: string | null | undefined): string | null => (s ? s.slice(0, 10) : null);

/** 태스크 날짜가 비어 있을 때 쓸 스프린트 기본 기간. 날짜가 하나라도 있으면 null. */
export function sprintDefaultRange(
  task: TaskDates,
  sprint: SprintRange | null | undefined,
): { start: string; end: string } | null {
  if (!sprint || task.start_date || task.due_date) return null;
  const start = ymd(sprint.start_date);
  const end = ymd(sprint.end_date);
  return start && end ? { start, end } : null;
}

/** 태스크 날짜가 스프린트 기간 밖인가 (기간이 열려 있는 쪽은 검사하지 않음) */
export function isOutsideSprint(task: TaskDates, sprint: SprintRange | null | undefined): boolean {
  if (!sprint) return false;
  const sStart = ymd(sprint.start_date);
  const sEnd = ymd(sprint.end_date);
  const start = ymd(task.start_date);
  const due = ymd(task.due_date);
  if (sStart && ((start && start < sStart) || (due && due < sStart))) return true;
  if (sEnd && ((start && start > sEnd) || (due && due > sEnd))) return true;
  return false;
}
