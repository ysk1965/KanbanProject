import { describe, expect, it } from 'vitest';
import { formatFeaturePeriod, formatPeriodMilestones, getFeaturePeriod } from './featurePeriod';

const M3 = {
  id: 'm3',
  title: 'M3',
  start_date: '2026-12-01',
  end_date: '2026-12-14',
  features: [{ id: 'f1' }],
};
const M4 = {
  id: 'm4',
  title: 'M4',
  start_date: '2026-12-15',
  end_date: '2026-12-31',
  features: [{ id: 'f1' }],
};

describe('getFeaturePeriod', () => {
  it('태스크 날짜가 있으면 가장 이른 시작 ~ 가장 늦은 마감', () => {
    const p = getFeaturePeriod(
      'f1',
      [
        { feature_id: 'f1', start_date: '2026-12-03', due_date: '2026-12-06' },
        { feature_id: 'f1', start_date: null, due_date: '2026-12-22T00:00:00' },
        { feature_id: 'f1', start_date: null, due_date: null },
        { feature_id: 'other', start_date: '2026-11-01', due_date: '2027-01-30' },
      ],
      [M4, M3],
    );
    expect(p).toMatchObject({
      start: '2026-12-03',
      end: '2026-12-22',
      source: 'tasks',
      taskCount: 2,
    });
    expect(p.milestones.map((m) => m.id)).toEqual(['m3', 'm4']);
    expect(formatFeaturePeriod(p)).toBe('12.3 ~ 12.22');
    expect(formatPeriodMilestones(p)).toBe('M3 → M4');
  });

  it('태스크 날짜가 없으면 연결 마일스톤 범위', () => {
    const p = getFeaturePeriod('f1', [{ feature_id: 'f1' }], [M3, M4]);
    expect(p).toMatchObject({ start: '2026-12-01', end: '2026-12-31', source: 'milestones' });
  });

  it('둘 다 없으면 기간 없음', () => {
    const p = getFeaturePeriod('f2', [], [M3]);
    expect(p).toMatchObject({ start: null, end: null, source: 'none' });
    expect(formatFeaturePeriod(p)).toBeNull();
  });
});
