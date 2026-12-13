import { describe, expect, it } from 'vitest';
import {
  addDays,
  assignLanes,
  buildMonthScale,
  daysBetween,
  deriveMilestoneStatus,
  elapsedPercent,
  overlapsOf,
  periodText,
} from './milestoneTimelineUtils';

describe('milestoneTimelineUtils', () => {
  it('날짜 더하기·차이는 월/연 경계를 넘어도 맞는다', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(daysBetween('2026-12-13', '2026-12-20')).toBe(7);
  });

  it('겹치지 않으면 한 줄, 겹치면 다음 줄로 간다', () => {
    const lanes = assignLanes([
      { id: 'a', start: '2026-06-01', end: '2026-07-15' },
      { id: 'b', start: '2026-07-16', end: '2026-12-20' },
      { id: 'c', start: '2026-11-20', end: '2026-12-31' },
      { id: 'd', start: '2027-01-01', end: '2027-01-31' },
    ]);
    expect(lanes).toEqual({ a: 0, b: 0, c: 1, d: 0 });
  });

  it('같은 날 끝나고 시작하면 겹침으로 본다', () => {
    const lanes = assignLanes([
      { id: 'a', start: '2026-01-01', end: '2026-01-10' },
      { id: 'b', start: '2026-01-10', end: '2026-01-20' },
    ]);
    expect(lanes.b).toBe(1);
  });

  it('겹친 기간과 일수를 구한다', () => {
    const spans = [
      { id: 'b', start: '2026-07-16', end: '2026-12-20' },
      { id: 'c', start: '2026-11-20', end: '2026-12-31' },
    ];
    expect(overlapsOf(spans[0], spans)).toEqual([
      { otherId: 'c', start: '2026-11-20', end: '2026-12-20', days: 31 },
    ]);
    expect(overlapsOf({ id: 'x', start: '2027-01-01', end: '2027-01-02' }, spans)).toEqual([]);
  });

  it('상태: 완료 / 시작 전 / 기간 지남 / 진행 중', () => {
    const base = { start_date: '2026-12-01', end_date: '2026-12-31' };
    expect(deriveMilestoneStatus({ ...base, progress_percentage: 100 }, '2026-12-13')).toBe('done');
    expect(deriveMilestoneStatus({ ...base, progress_percentage: 0 }, '2026-11-30')).toBe('todo');
    expect(deriveMilestoneStatus({ ...base, progress_percentage: 50 }, '2027-01-01')).toBe('risk');
    expect(deriveMilestoneStatus({ ...base, progress_percentage: 50 }, '2026-12-13')).toBe(
      'current',
    );
  });

  it('기간 경과율은 종료일을 포함해 계산하고 0~100으로 자른다', () => {
    expect(elapsedPercent('2026-12-01', '2026-12-10', '2026-12-06')).toBe(50);
    expect(elapsedPercent('2026-12-01', '2026-12-10', '2026-11-01')).toBe(0);
    expect(elapsedPercent('2026-12-01', '2026-12-10', '2027-01-01')).toBe(100);
  });

  it('월 눈금: 한 달을 같은 폭으로, 날짜는 그 달 안에서 비례 배치', () => {
    const sc = buildMonthScale('2026-11-15', '2027-01-10', 120);
    expect(sc.months.map((m) => `${m.year}-${m.month}`)).toEqual(['2026-11', '2026-12', '2027-1']);
    expect(sc.width).toBe(360);
    expect(sc.x('2026-11-01')).toBe(0);
    expect(sc.x('2026-12-01')).toBe(120);
    expect(sc.xEnd('2026-12-31')).toBe(240);
    expect(sc.x('2027-01-01')).toBe(240);
  });

  it('기간 표기: 올해와 다른 해에만 연도를 붙인다', () => {
    expect(periodText('2026-07-16', '2026-12-20', '2026-12-13')).toBe('7/16 – 12/20');
    expect(periodText('2026-12-21', '2027-01-24', '2026-12-13')).toBe("12/21 – '27 1/24");
    expect(periodText('2027-01-01', '2027-01-28', '2026-12-13')).toBe("'27 1/1 – 1/28");
  });
});
