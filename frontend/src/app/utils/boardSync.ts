import type { Feature, Task } from '../types';

/**
 * 같은 탭 안 화면 간 보드 데이터 동기화 채널.
 *
 * 배경: 모든 API 요청에 X-Client-Id 가 붙고, useBoardWebSocket 은 자기 탭이 일으킨 이벤트를
 * 버린다(낙관적 업데이트 전제). 그래서 KanbanBoardPage 핸들러를 거치지 않고 API 를 직접 부르는
 * 화면(스프린트·마일스톤 콘솔·일정·대시보드 등)의 변경은 페이지 상태(tasks/features/
 * checklistDataMap/milestones)에 반영되지 않아 블록 보드·피처 모달·카드 진행도가 어긋났다.
 *
 * 규칙: 페이지 밖에서 보드 데이터를 바꾸는 API 호출이 성공하면 아래 중 하나를 부른다.
 *  - 태스크 생성            → emitBoardTaskCreated(task)
 *  - 체크리스트만 변경       → emitBoardChecklistChanged(taskIds)
 *  - 태스크/피쳐 필드 일부(태그·날짜 등, 서버 재계산 없음) → emitBoardTaskPatched / emitBoardFeaturePatched
 *  - 그 외(피처 생성·태스크 이동·서버가 여러 엔티티를 만드는 작업 등) → emitBoardDataChanged()
 * 수신은 KanbanBoardPage 한 곳(useBoardSyncListener)에서만 한다.
 */
export const BOARD_TASK_CREATED_EVENT = 'board:task-created';
export const BOARD_CHECKLIST_CHANGED_EVENT = 'board:checklist-changed';
export const BOARD_DATA_CHANGED_EVENT = 'board:data-changed';
export const BOARD_TASK_PATCHED_EVENT = 'board:task-patched';
export const BOARD_FEATURE_PATCHED_EVENT = 'board:feature-patched';

export interface BoardTaskCreatedDetail {
  task: Task;
}
export interface BoardChecklistChangedDetail {
  taskIds: string[];
}
export interface BoardTaskPatchedDetail {
  taskId: string;
  patch: Partial<Task>;
}
export interface BoardFeaturePatchedDetail {
  featureId: string;
  patch: Partial<Feature>;
}

export function emitBoardTaskCreated(task: Task | null | undefined) {
  if (!task?.id) return;
  window.dispatchEvent(
    new CustomEvent<BoardTaskCreatedDetail>(BOARD_TASK_CREATED_EVENT, { detail: { task } }),
  );
}

export function emitBoardChecklistChanged(...taskIds: Array<string | null | undefined>) {
  const ids = Array.from(new Set(taskIds.filter((id): id is string => !!id && id !== '__none__')));
  if (ids.length === 0) return;
  window.dispatchEvent(
    new CustomEvent<BoardChecklistChangedDetail>(BOARD_CHECKLIST_CHANGED_EVENT, {
      detail: { taskIds: ids },
    }),
  );
}

export function emitBoardDataChanged() {
  window.dispatchEvent(new CustomEvent(BOARD_DATA_CHANGED_EVENT));
}

export function emitBoardTaskPatched(taskId: string | null | undefined, patch: Partial<Task>) {
  if (!taskId) return;
  window.dispatchEvent(
    new CustomEvent<BoardTaskPatchedDetail>(BOARD_TASK_PATCHED_EVENT, {
      detail: { taskId, patch },
    }),
  );
}

export function emitBoardFeaturePatched(
  featureId: string | null | undefined,
  patch: Partial<Feature>,
) {
  if (!featureId) return;
  window.dispatchEvent(
    new CustomEvent<BoardFeaturePatchedDetail>(BOARD_FEATURE_PATCHED_EVENT, {
      detail: { featureId, patch },
    }),
  );
}
