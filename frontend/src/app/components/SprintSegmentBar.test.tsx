import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { SprintInfo } from '../types';
import { SprintSegmentBar } from './SprintSegmentBar';

const sprint = (over: Partial<SprintInfo>): SprintInfo => ({
  id: 's1',
  name: 'Sprint 1',
  sequence_no: 1,
  state: 'CURRENT',
  start_date: '2026-07-16',
  end_date: '2026-09-14',
  done: 17,
  total: 50,
  progress_percentage: 34,
  ...over,
});

const renderBar = (sprints: SprintInfo[]) =>
  render(
    <SprintSegmentBar
      milestoneTitle="2"
      milestoneStart="2026-07-16"
      milestoneEnd="2026-09-14"
      sprints={sprints}
      selectedSprintId={sprints[0]?.id ?? null}
      unfinishedBySprint={{}}
      onSelect={() => {}}
    />,
  );

describe('SprintSegmentBar', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // 7/16 시작 → 8/21은 37일째, 종료(9/14)까지 24일
    vi.setSystemTime(new Date(2026, 7, 21, 10));
  });
  afterEach(() => vi.useRealTimers());

  it('스프린트 1개(나누지 않음)면 세그먼트 대신 기간 트랙과 오늘 라벨을 그린다', () => {
    renderBar([sprint({})]);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('오늘 · D-24')).toBeTruthy();
    expect(screen.getByText('7/16')).toBeTruthy();
    expect(screen.getByText('9/14')).toBeTruthy();
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('61일 중 37일 지남');
  });

  it('기간이 끝났으면 눈금 대신 종료 상태를 보여 준다', () => {
    vi.setSystemTime(new Date(2026, 9, 1, 10));
    renderBar([sprint({ state: 'PAST' })]);
    expect(screen.getByText('종료됨')).toBeTruthy();
  });

  it('스프린트를 나눴으면 세그먼트 버튼을 그린다', () => {
    renderBar([
      sprint({ id: 'a', end_date: '2026-08-15' }),
      sprint({ id: 'b', name: 'Sprint 2', sequence_no: 2, start_date: '2026-08-16' }),
    ]);
    expect(screen.getAllByRole('button')).toHaveLength(2);
    expect(screen.queryByText(/오늘 ·/)).toBeNull();
  });
});
