import { describe, expect, it } from 'vitest';
import { isOutsideSprint, sprintDefaultRange } from './taskSprintDates';

const S22 = { start_date: '2026-12-08', end_date: '2026-12-14' };

describe('sprintDefaultRange', () => {
  it('날짜 없는 태스크는 스프린트 기간', () => {
    expect(sprintDefaultRange({}, S22)).toEqual({ start: '2026-12-08', end: '2026-12-14' });
  });
  it('날짜가 하나라도 있으면 기본값 없음', () => {
    expect(sprintDefaultRange({ due_date: '2026-12-10' }, S22)).toBeNull();
  });
  it('스프린트가 없거나 기간이 비면 없음', () => {
    expect(sprintDefaultRange({}, null)).toBeNull();
    expect(sprintDefaultRange({}, { start_date: null, end_date: '2026-12-14' })).toBeNull();
  });
});

describe('isOutsideSprint', () => {
  it('기간 안이면 false', () => {
    expect(isOutsideSprint({ start_date: '2026-12-08', due_date: '2026-12-14' }, S22)).toBe(false);
  });
  it('마감이 스프린트 뒤면 true', () => {
    expect(isOutsideSprint({ due_date: '2026-12-17' }, S22)).toBe(true);
  });
  it('시작이 스프린트 앞이면 true', () => {
    expect(isOutsideSprint({ start_date: '2026-12-01', due_date: '2026-12-10' }, S22)).toBe(true);
  });
  it('날짜 없음 / 스프린트 없음은 false', () => {
    expect(isOutsideSprint({}, S22)).toBe(false);
    expect(isOutsideSprint({ due_date: '2026-12-30' }, null)).toBe(false);
  });
});
