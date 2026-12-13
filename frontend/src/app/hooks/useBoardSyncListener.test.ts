import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { Feature, Milestone, Task } from '../types';

const getBatchChecklists = vi.fn();
const getMilestones = vi.fn();
const getMilestone = vi.fn();
vi.mock('../utils/api', () => ({
  checklistAPI: { getBatchChecklists: (...a: unknown[]) => getBatchChecklists(...a) },
  milestoneAPI: {
    getMilestones: (...a: unknown[]) => getMilestones(...a),
    getMilestone: (...a: unknown[]) => getMilestone(...a),
  },
}));
// 실제 로더는 무거운 의존성을 끌고 온다 — 파서만 단순화
vi.mock('./useBoardDataLoader', () => ({
  parseChecklistBatch: (data: { checklists: { task_id: string; items: unknown[] }[] }) =>
    Object.fromEntries(data.checklists.map((g) => [g.task_id, g.items])),
}));

import { useBoardSyncListener } from './useBoardSyncListener';
import {
  emitBoardChecklistChanged,
  emitBoardDataChanged,
  emitBoardFeaturePatched,
  emitBoardTaskCreated,
  emitBoardTaskPatched,
} from '../utils/boardSync';

/** setState 흉내 — updater 를 현재 값에 적용해 보관한다 */
function store<T>(initial: T) {
  const box = { value: initial };
  const set = vi.fn((next: T | ((prev: T) => T)) => {
    box.value = typeof next === 'function' ? (next as (p: T) => T)(box.value) : next;
  });
  return { box, set };
}

const feature = (over: Partial<Feature>): Feature =>
  ({ id: 'f1', total_tasks: 2, completed_tasks: 1, progress_percentage: 50, ...over }) as Feature;
const task = (over: Partial<Task>): Task => ({ id: 't1', feature_id: 'f1', ...over }) as Task;

function setup(initialTasks: Task[] = [task({ id: 't1' })]) {
  const tasks = store<Task[]>(initialTasks);
  const features = store<Feature[]>([feature({})]);
  const allFeatures = store<Feature[]>([feature({})]);
  const milestones = store<Milestone[]>([{ id: 'm1', title: 'old' } as Milestone]);
  const tasksRef = { current: initialTasks };
  const milestoneIdRef = { current: 'm1' as string | null | undefined };
  const handleChecklistSync = vi.fn();
  const reloadFeaturesAndTasks = vi.fn().mockResolvedValue(undefined);
  const refreshScheduleViews = vi.fn();
  renderHook(() =>
    useBoardSyncListener({
      boardId: 'b1',
      tasksRef,
      milestoneIdRef,
      setTasks: tasks.set,
      setFeatures: features.set,
      setAllFeatures: allFeatures.set,
      setMilestones: milestones.set,
      handleChecklistSync,
      reloadFeaturesAndTasks,
      refreshScheduleViews,
    }),
  );
  return {
    tasks,
    features,
    allFeatures,
    milestones,
    handleChecklistSync,
    reloadFeaturesAndTasks,
    refreshScheduleViews,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  getMilestones.mockResolvedValue({ milestones: [{ id: 'm1', title: 'new' }] });
  getMilestone.mockResolvedValue({ id: 'm1', total_items: 3 });
});
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('useBoardSyncListener', () => {
  it('태스크 생성 → tasks 추가 + 피쳐 total_tasks 증가, 같은 태스크 중복 수신은 무시', async () => {
    const s = setup();
    await act(async () => {
      emitBoardTaskCreated(task({ id: 't2' }));
      emitBoardTaskCreated(task({ id: 't2' }));
    });
    expect(s.tasks.box.value.map((t) => t.id)).toEqual(['t1', 't2']);
    expect(s.features.box.value[0].total_tasks).toBe(3);
    expect(s.features.box.value[0].progress_percentage).toBe(33);
    expect(s.allFeatures.box.value[0].total_tasks).toBe(3);
  });

  it('체크리스트 변경은 디바운스로 모아 한 번에 재조회하고 태스크별로 동기화한다', async () => {
    getBatchChecklists.mockResolvedValue({
      checklists: [{ task_id: 't1', items: [{ id: 'c1', completed: true }] }],
    });
    const s = setup();
    act(() => {
      emitBoardChecklistChanged('t1');
      emitBoardChecklistChanged('t1', 't9', null, '__none__');
    });
    expect(getBatchChecklists).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(getBatchChecklists).toHaveBeenCalledTimes(1);
    expect(getBatchChecklists).toHaveBeenCalledWith('b1', ['t1', 't9']);
    expect(s.handleChecklistSync).toHaveBeenCalledWith('t1', [{ id: 'c1', completed: true }]);
    // 항목이 모두 사라진 태스크는 빈 목록으로 맞춘다
    expect(s.handleChecklistSync).toHaveBeenCalledWith('t9', []);
    expect(s.milestones.box.value[0]).toMatchObject({ title: 'new', total_items: 3 });
  });

  it('데이터 변경은 선택 마일스톤 기준 전체 재조회 + 일정 패널 갱신', async () => {
    const s = setup();
    act(() => {
      emitBoardDataChanged();
      emitBoardDataChanged();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(s.reloadFeaturesAndTasks).toHaveBeenCalledTimes(1);
    expect(s.reloadFeaturesAndTasks).toHaveBeenCalledWith('m1');
    expect(s.refreshScheduleViews).toHaveBeenCalled();
  });

  it('필드 패치는 재조회 없이 병합한다', async () => {
    const s = setup();
    act(() => {
      emitBoardTaskPatched('t1', { due_date: '2026-12-31' });
      emitBoardFeaturePatched('f1', { title: '새 이름' });
    });
    expect(s.tasks.box.value[0].due_date).toBe('2026-12-31');
    expect(s.features.box.value[0].title).toBe('새 이름');
    expect(s.allFeatures.box.value[0].title).toBe('새 이름');
    expect(getBatchChecklists).not.toHaveBeenCalled();
  });
});
