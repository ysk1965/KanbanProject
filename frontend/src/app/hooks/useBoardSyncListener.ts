import {
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import type { ChecklistItem, Feature, Milestone, Task } from '../types';
import { checklistAPI, milestoneAPI } from '../utils/api';
import {
  BOARD_CHECKLIST_CHANGED_EVENT,
  BOARD_DATA_CHANGED_EVENT,
  BOARD_FEATURE_PATCHED_EVENT,
  BOARD_TASK_CREATED_EVENT,
  BOARD_TASK_PATCHED_EVENT,
  type BoardChecklistChangedDetail,
  type BoardFeaturePatchedDetail,
  type BoardTaskCreatedDetail,
  type BoardTaskPatchedDetail,
} from '../utils/boardSync';
import { parseChecklistBatch } from './useBoardDataLoader';

interface Options {
  boardId: string | undefined;
  tasksRef: MutableRefObject<Task[]>;
  milestoneIdRef: MutableRefObject<string | null | undefined>;
  setTasks: Dispatch<SetStateAction<Task[]>>;
  setFeatures: Dispatch<SetStateAction<Feature[]>>;
  setAllFeatures: Dispatch<SetStateAction<Feature[]>>;
  setMilestones: Dispatch<SetStateAction<Milestone[]>>;
  handleChecklistSync: (taskId: string, items: ChecklistItem[]) => void;
  reloadFeaturesAndTasks: (milestoneId?: string) => Promise<void>;
  /** 일정·대시보드 패널 재조회(scheduleRefreshPanel + scheduleRefreshKey) */
  refreshScheduleViews: () => void;
}

const CHECKLIST_DEBOUNCE_MS = 150;
const DATA_DEBOUNCE_MS = 300;

/**
 * utils/boardSync 의 같은 탭 동기화 이벤트를 받아 KanbanBoardPage 상태에 반영한다.
 * (자기 탭 WS 이벤트는 useBoardWebSocket 이 버리므로, 페이지 밖 화면의 변경은 여기로만 들어온다.)
 */
export function useBoardSyncListener(opts: Options) {
  const optsRef = useRef(opts);
  optsRef.current = opts;

  useEffect(() => {
    if (!opts.boardId) return;
    const boardId = opts.boardId;
    let disposed = false;

    const currentMilestoneId = () => {
      const mid = optsRef.current.milestoneIdRef.current;
      return mid && mid !== 'all' && mid !== 'none' ? mid : undefined;
    };

    // 마일스톤 진행률(목록) + 선택 마일스톤 상세(총계·피쳐) 갱신
    const refreshMilestones = async () => {
      const { setMilestones } = optsRef.current;
      try {
        const mid = currentMilestoneId();
        const [list, detail] = await Promise.all([
          milestoneAPI.getMilestones(boardId),
          mid ? milestoneAPI.getMilestone(boardId, mid).catch(() => null) : null,
        ]);
        if (disposed) return;
        const byId = new Map(list.milestones.map((m) => [m.id, m]));
        setMilestones((prev) =>
          prev.map((m) => {
            const simple = byId.get(m.id);
            let next = simple ? ({ ...m, ...simple } as Milestone) : m;
            if (detail && detail.id === m.id) next = { ...next, ...detail } as Milestone;
            return next;
          }),
        );
      } catch (e) {
        console.warn('[boardSync] milestone refresh failed', e);
      }
    };

    // ── 태스크 생성: 즉시 상태에 넣고 피쳐 카운트 보정 ──
    const onTaskCreated = (ev: Event) => {
      const { task } = (ev as CustomEvent<BoardTaskCreatedDetail>).detail;
      const o = optsRef.current;
      if (o.tasksRef.current.some((t) => t.id === task.id)) return;
      o.tasksRef.current = [...o.tasksRef.current, task];
      o.setTasks((prev) => (prev.some((t) => t.id === task.id) ? prev : [...prev, task]));
      const bump = (f: Feature): Feature =>
        f.id === task.feature_id
          ? {
              ...f,
              total_tasks: f.total_tasks + 1,
              progress_percentage: Math.round(
                ((f.completed_tasks ?? 0) / (f.total_tasks + 1)) * 100,
              ),
            }
          : f;
      o.setFeatures((prev) => prev.map(bump));
      o.setAllFeatures((prev) => prev.map(bump));
      o.refreshScheduleViews();
      void refreshMilestones();
    };

    // ── 체크리스트 변경: 해당 태스크만 재조회 → 맵·카드 카운트 동기화 ──
    const pendingTaskIds = new Set<string>();
    let checklistTimer: ReturnType<typeof setTimeout> | null = null;
    const flushChecklists = async () => {
      checklistTimer = null;
      const ids = Array.from(pendingTaskIds);
      pendingTaskIds.clear();
      if (ids.length === 0) return;
      try {
        const map = parseChecklistBatch(await checklistAPI.getBatchChecklists(boardId, ids));
        if (disposed) return;
        const o = optsRef.current;
        // handleChecklistSync 가 맵·카드 카운트(tasks)·일정 패널을 함께 맞춘다
        for (const id of ids) o.handleChecklistSync(id, map[id] ?? []);
        void refreshMilestones();
      } catch (e) {
        console.warn('[boardSync] checklist refresh failed', e);
      }
    };
    const onChecklistChanged = (ev: Event) => {
      const { taskIds } = (ev as CustomEvent<BoardChecklistChangedDetail>).detail;
      taskIds.forEach((id) => pendingTaskIds.add(id));
      if (checklistTimer) clearTimeout(checklistTimer);
      checklistTimer = setTimeout(() => void flushChecklists(), CHECKLIST_DEBOUNCE_MS);
    };

    // ── 그 외 변경: 피쳐·태스크·블록·체크리스트 전체 재조회 + 마일스톤 ──
    let dataTimer: ReturnType<typeof setTimeout> | null = null;
    const onDataChanged = () => {
      if (dataTimer) clearTimeout(dataTimer);
      dataTimer = setTimeout(async () => {
        dataTimer = null;
        const o = optsRef.current;
        try {
          await o.reloadFeaturesAndTasks(currentMilestoneId());
        } catch (e) {
          console.warn('[boardSync] board reload failed', e);
        }
        if (disposed) return;
        o.refreshScheduleViews();
        void refreshMilestones();
      }, DATA_DEBOUNCE_MS);
    };

    // ── 필드 일부 변경: 재조회 없이 병합 ──
    const onTaskPatched = (ev: Event) => {
      const { taskId, patch } = (ev as CustomEvent<BoardTaskPatchedDetail>).detail;
      const o = optsRef.current;
      o.setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, ...patch } : t)));
      o.refreshScheduleViews();
    };
    const onFeaturePatched = (ev: Event) => {
      const { featureId, patch } = (ev as CustomEvent<BoardFeaturePatchedDetail>).detail;
      const o = optsRef.current;
      const merge = (f: Feature) => (f.id === featureId ? { ...f, ...patch } : f);
      o.setFeatures((prev) => prev.map(merge));
      o.setAllFeatures((prev) => prev.map(merge));
    };

    window.addEventListener(BOARD_TASK_CREATED_EVENT, onTaskCreated);
    window.addEventListener(BOARD_TASK_PATCHED_EVENT, onTaskPatched);
    window.addEventListener(BOARD_FEATURE_PATCHED_EVENT, onFeaturePatched);
    window.addEventListener(BOARD_CHECKLIST_CHANGED_EVENT, onChecklistChanged);
    window.addEventListener(BOARD_DATA_CHANGED_EVENT, onDataChanged);
    return () => {
      disposed = true;
      if (checklistTimer) clearTimeout(checklistTimer);
      if (dataTimer) clearTimeout(dataTimer);
      window.removeEventListener(BOARD_TASK_CREATED_EVENT, onTaskCreated);
      window.removeEventListener(BOARD_TASK_PATCHED_EVENT, onTaskPatched);
      window.removeEventListener(BOARD_FEATURE_PATCHED_EVENT, onFeaturePatched);
      window.removeEventListener(BOARD_CHECKLIST_CHANGED_EVENT, onChecklistChanged);
      window.removeEventListener(BOARD_DATA_CHANGED_EVENT, onDataChanged);
    };
  }, [opts.boardId]);
}
