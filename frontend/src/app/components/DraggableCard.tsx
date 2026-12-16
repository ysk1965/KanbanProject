import { useRef, useState, useMemo, useCallback, useEffect, memo } from 'react';
import { Task, Feature, ChecklistItem } from '../types';
import {
  AlertCircle,
  Calendar,
  Clock,
  ChevronDown,
  ChevronUp,
  CheckSquare,
  Check,
} from 'lucide-react';
import { checklistAPI } from '../utils/api';
import { emitBoardChecklistChanged } from '../utils/boardSync';
import { useTaskDragState, useDragActions } from '../contexts/DragContext';
import { getAssigneeHex, getInitials } from '../utils/assigneeColor';
import { useTranslation } from 'react-i18next';
import { CompletionParticles } from './CompletionParticles';
import { isOutsideSprint } from '../utils/taskSprintDates';

// 클릭으로 인정할 최대 이동 거리 (픽셀)
const CLICK_THRESHOLD = 5;

// 마감일 포맷팅
const formatDueDate = (dateString: string) => {
  const date = new Date(dateString);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}. ${month}. ${day}.`;
};

// 마감일이 임박했는지 확인
const isOverdue = (dateString: string) => {
  const dueDate = new Date(dateString);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return dueDate < today;
};

const isDueSoon = (dateString: string) => {
  const dueDate = new Date(dateString);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const threeDaysLater = new Date(today);
  threeDaysLater.setDate(today.getDate() + 3);
  return dueDate >= today && dueDate <= threeDaysLater;
};

// Task 이름만 추출 (Feature이름 - Task이름 형식인 경우)
const getTaskOnlyTitle = (title: string, linkedFeature?: Feature) => {
  if (linkedFeature && title.includes(' - ')) {
    const parts = title.split(' - ');
    if (parts.length > 1) {
      return parts.slice(1).join(' - '); // Feature이름 이후 부분만 반환
    }
  }
  return title;
};

interface DraggableCardProps {
  task: Task;
  blockId: string;
  index: number;
  onTaskClick?: (task: Task) => void;
  feature?: Feature;
  boardId?: string | null;
  isChecklistExpanded?: boolean;
  onToggleChecklistExpand?: (taskId: string) => void;
  // 부모로부터 전달받는 체크리스트 데이터 (배치 로드용)
  checklistData?: ChecklistItem[];
  memberColorMap?: Record<string, string | null>;
  showFeatureLabel?: boolean;
  isScheduled?: boolean;
  hideAssignees?: boolean;
  justCompleted?: boolean;
  // 담당자 필터 (선택된 멤버 이름 배열, '__no_members__' = 미지정)
  assigneeFilter?: string[];
}

export const DraggableCard = memo(function DraggableCard({
  task,
  blockId,
  index,
  onTaskClick,
  feature,
  boardId,
  isChecklistExpanded = false,
  onToggleChecklistExpand,
  checklistData,
  memberColorMap,
  showFeatureLabel = false,
  isScheduled = false,
  hideAssignees = false,
  justCompleted = false,
  assigneeFilter,
}: DraggableCardProps) {
  const { t } = useTranslation();
  // 날짜가 담긴 스프린트 기간을 벗어남 (완료된 건 경고하지 않음)
  const outsideSprint =
    !task.completed &&
    !!task.sprint_id &&
    isOutsideSprint(task, {
      start_date: task.sprint_start_date ?? null,
      end_date: task.sprint_end_date ?? null,
    });
  const ref = useRef<HTMLDivElement>(null);
  const [localChecklistItems, setLocalChecklistItems] = useState<ChecklistItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [cascadePulse, setCascadePulse] = useState(false);

  // 부모 데이터가 들어오면 로컬 상태로 동기화
  useEffect(() => {
    if (checklistData) {
      setLocalChecklistItems(checklistData);
    }
  }, [checklistData]);

  const checklistItems = localChecklistItems;
  const hasLoaded = localChecklistItems.length > 0;

  // 클릭 vs 드래그 판별을 위한 마우스 위치 추적
  const mouseStartRef = useRef<{ x: number; y: number } | null>(null);
  const wasDraggedRef = useRef(false);

  const { draggedTask } = useTaskDragState();
  const { startTaskDrag, endTaskDrag } = useDragActions();

  // 현재 이 카드가 드래그 중인지 확인
  const isThisCardDragging = draggedTask?.id === task.id;

  // 마우스 다운 - 시작 위치 기록
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    // 버튼 클릭은 무시
    if ((e.target as HTMLElement).closest('button')) return;

    mouseStartRef.current = { x: e.clientX, y: e.clientY };
    wasDraggedRef.current = false;
  };

  // 드래그 시작
  const handleDragStart = (e: React.DragEvent<HTMLDivElement>) => {
    // 버튼에서 시작된 드래그는 취소
    if ((e.target as HTMLElement).closest('button')) {
      e.preventDefault();
      return;
    }

    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('application/task', task.id);
    e.dataTransfer.setData('text/plain', task.id);

    if (ref.current) {
      e.dataTransfer.setDragImage(ref.current, 20, 20);
    }

    wasDraggedRef.current = true;
    setIsDragging(true);
    startTaskDrag(task, blockId);
  };

  // 드래그 종료
  const handleDragEnd = () => {
    setIsDragging(false);
    endTaskDrag();
    // 드래그 후 발생하는 click 이벤트에서 모달이 열리지 않도록 방지
    wasDraggedRef.current = true;
    mouseStartRef.current = null;
  };

  // 클릭 처리 - 드래그가 아닌 경우에만
  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    // 버튼 클릭은 무시
    if ((e.target as HTMLElement).closest('button')) return;

    // 드래그였으면 클릭 무시
    if (wasDraggedRef.current) {
      wasDraggedRef.current = false;
      return;
    }

    // 마우스 이동 거리 체크
    if (mouseStartRef.current) {
      const dx = Math.abs(e.clientX - mouseStartRef.current.x);
      const dy = Math.abs(e.clientY - mouseStartRef.current.y);

      // threshold 이내면 클릭으로 처리
      if (dx <= CLICK_THRESHOLD && dy <= CLICK_THRESHOLD) {
        onTaskClick?.(task);
      }
    }

    mouseStartRef.current = null;
  };

  const taskTags = task.tags || [];

  // 연결된 Feature (부모에서 featuresById 맵으로 조회 후 전달)
  const linkedFeature = feature;

  // Feature 색상 (기본값: indigo)
  const featureColor = linkedFeature?.color || '#6366F1';

  const displayTitle = getTaskOnlyTitle(task.title, linkedFeature);

  // 체크리스트 로드 (부모에서 데이터가 전달되지 않은 경우에만 사용)
  const loadChecklist = async () => {
    // 부모에서 데이터가 전달되면 개별 API 호출하지 않음
    if (!boardId || checklistData !== undefined) return;

    setIsLoading(true);
    try {
      const response = await checklistAPI.getChecklist(boardId, task.id);
      const items: ChecklistItem[] = response.items.map((item) => ({
        id: item.id,
        title: item.title,
        completed: item.completed,
        position: item.position,
        start_date: item.start_date,
        due_date: item.due_date,
        done_date: item.done_date,
        assignee: item.assignee
          ? {
              id: item.assignee.id,
              name: item.assignee.name,
              profile_image: item.assignee.profile_image,
            }
          : null,
      }));
      setLocalChecklistItems(items);
    } catch (error) {
      console.error('Failed to load checklist:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // 확장 버튼 클릭 핸들러
  const handleExpandClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onToggleChecklistExpand?.(task.id);
  };

  // 체크리스트 토글 (낙관적 업데이트 후 API 호출)
  const handleToggleItem = async (e: React.MouseEvent, itemId: string) => {
    e.stopPropagation();
    if (!boardId) return;

    // 캐스케이드 펄스 트리거
    setCascadePulse(true);
    setTimeout(() => setCascadePulse(false), 600);

    // 낙관적 업데이트
    setLocalChecklistItems((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, completed: !item.completed } : item)),
    );

    try {
      await checklistAPI.toggleItem(boardId, task.id, itemId);
      // 카드 카운터(X/Y)·checklistDataMap·일정 화면 동기화 — 같은 탭 WS 이벤트는 페이지가 버린다
      emitBoardChecklistChanged(task.id);
    } catch (error) {
      console.error('Failed to toggle checklist item:', error);
      // 롤백
      setLocalChecklistItems((prev) =>
        prev.map((item) => (item.id === itemId ? { ...item, completed: !item.completed } : item)),
      );
    }
  };

  // 담당자 필터가 활성화되어 있는지 + 매칭 헬퍼
  const isAssigneeFiltered = (assigneeFilter?.length ?? 0) > 0;
  const matchesAssigneeFilter = useCallback(
    (item: ChecklistItem) => {
      if (!assigneeFilter || assigneeFilter.length === 0) return true;
      const hasNoAssigneeFilter = assigneeFilter.includes('__no_members__');
      const memberNames = assigneeFilter.filter((m) => m !== '__no_members__');
      const name = item.assignee?.name;
      const matchesNoAssignee = hasNoAssigneeFilter && !name;
      const matchesMember = !!name && memberNames.length > 0 && memberNames.includes(name);
      return matchesNoAssignee || matchesMember;
    },
    [assigneeFilter],
  );

  // 필터 적용된 체크리스트 (담당자 필터 활성 시 해당 담당자 항목만)
  const visibleChecklistItems = useMemo(
    () => (isAssigneeFiltered ? checklistItems.filter(matchesAssigneeFilter) : checklistItems),
    [checklistItems, isAssigneeFiltered, matchesAssigneeFilter],
  );

  const completedCount = visibleChecklistItems.filter((item) => item.completed).length;
  const totalCount = visibleChecklistItems.length;
  const hasChecklist = isAssigneeFiltered ? totalCount > 0 : (task.checklist_total ?? 0) > 0;

  // position 순 정렬 (state 배열 in-place 변형 방지)
  const sortedChecklistItems = useMemo(
    () => [...visibleChecklistItems].sort((a, b) => a.position - b.position),
    [visibleChecklistItems],
  );

  // 체크리스트 펼칠 때 데이터가 없으면 자동 로드
  useEffect(() => {
    if (
      isChecklistExpanded &&
      hasChecklist &&
      boardId &&
      localChecklistItems.length === 0 &&
      !isLoading
    ) {
      loadChecklist();
    }
  }, [isChecklistExpanded]);

  // 모든 담당자 수집 (task.assignees API 응답 + 체크리스트 담당자 보충)
  const allAssignees = useMemo(() => {
    const assigneeMap = new Map<string, { id: string; name: string }>();

    // API 응답의 task.assignees (primary)
    if (task.assignees) {
      task.assignees.forEach((a) => {
        assigneeMap.set(a.id, { id: a.id, name: a.name });
      });
    }

    // 체크리스트 담당자 보충 (체크리스트 펼침 시 최신 데이터 반영)
    checklistItems.forEach((item) => {
      if (item.assignee && !assigneeMap.has(item.assignee.id)) {
        assigneeMap.set(item.assignee.id, {
          id: item.assignee.id,
          name: item.assignee.name,
        });
      }
    });

    return Array.from(assigneeMap.values());
  }, [task.assignees, checklistItems]);

  // 드래그 중인 다른 카드가 있으면 이 카드는 pointer-events: none (이벤트가 블록으로 직접 전달됨)
  const shouldDisablePointerEvents = draggedTask && draggedTask.id !== task.id;

  return (
    <div
      ref={ref}
      data-task-id={task.id}
      data-task-index={index}
      draggable={!shouldDisablePointerEvents}
      className={`group relative bg-bridge-surface-hover rounded-xl border px-2.5 py-[7px] cursor-pointer overflow-hidden select-none ${
        isDragging || isThisCardDragging
          ? 'opacity-30 scale-95 border-2 border-dashed border-bridge-secondary transition-all'
          : justCompleted
            ? 'card-complete-burst border-green-500/60 shadow-card hover:shadow-card-hover hover:border-foreground/[0.12] hover:-translate-y-0.5 transition-all duration-200 ease-out'
            : 'border-foreground/[0.08] shadow-card hover:shadow-card-hover hover:border-foreground/[0.12] hover:-translate-y-0.5 transition-all duration-200 ease-out'
      } ${task.completed && !justCompleted ? 'opacity-60' : ''} ${
        shouldDisablePointerEvents ? 'pointer-events-none' : ''
      }`}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragEnter={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
      }}
      onDrop={(e) => {
        e.preventDefault();
      }}
    >
      {/* Hover accent gradient line */}
      {!(isDragging || isThisCardDragging) && (
        <div className="absolute top-0 inset-x-0 h-[1.5px] rounded-t-xl bg-gradient-to-r from-transparent via-bridge-accent/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
      )}

      {/* 좌측 컬러 바 */}
      <div
        className="absolute top-0 left-0 bottom-0 w-1"
        style={{ backgroundColor: featureColor }}
      />

      {/* 완료 체크 배지 */}
      {task.completed && (
        <div className={`absolute top-2 right-2 ${justCompleted ? 'z-20' : ''}`}>
          <div
            className={`relative w-5 h-5 rounded-full bg-green-500 flex items-center justify-center shadow-[0_0_8px_rgba(34,197,94,0.4)] ${justCompleted ? 'card-check-pop' : ''}`}
          >
            <Check className="w-3 h-3 text-white" strokeWidth={3} />
          </div>
          {justCompleted && (
            <div className="absolute inset-0 w-5 h-5">
              <CompletionParticles active={true} count={10} variant="chip" />
            </div>
          )}
        </div>
      )}

      {/* 제목 영역 */}
      <div className="mb-1 pl-2">
        {/* Feature 표시: showFeatureLabel이면 뱃지를 윗줄에, 아니면 dot + 제목 한 줄 */}
        {linkedFeature ? (
          showFeatureLabel || isChecklistExpanded ? (
            <div className="flex flex-col gap-0.5">
              <span
                className="text-xs font-bold px-1.5 py-px rounded-full border self-start"
                style={{
                  backgroundColor: `${featureColor}15`,
                  borderColor: `${featureColor}44`,
                  color: featureColor,
                }}
              >
                {linkedFeature.title}
              </span>
              <h4 className="font-bold text-foreground text-xs leading-snug group-hover:text-bridge-secondary transition-colors line-clamp-2">
                {displayTitle}
              </h4>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 min-w-0">
              <div
                className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                style={{ backgroundColor: featureColor }}
                title={linkedFeature.title}
              />
              <h4 className="font-bold text-foreground text-xs leading-snug group-hover:text-bridge-secondary transition-colors truncate">
                {displayTitle}
              </h4>
            </div>
          )
        ) : (
          <div className="flex items-center gap-1.5 min-w-0">
            <div
              className="w-1.5 h-1.5 rounded-full flex-shrink-0"
              style={{
                backgroundColor: task.completed ? '#22c55e' : featureColor,
              }}
            />
            <h4 className="font-bold text-foreground text-xs leading-snug group-hover:text-bridge-secondary transition-colors truncate">
              {displayTitle}
            </h4>
          </div>
        )}
      </div>

      {/* JIRA QA 상태 뱃지 (pull, 읽기전용) */}
      {task.qa_state && (
        <div className="mb-1 pl-2">
          <span
            className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full ${
              task.qa_state === 'VERIFIED'
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : task.qa_state === 'REJECTED'
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  : 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
            }`}
          >
            {task.qa_state === 'VERIFIED'
              ? '✓ QA 완료'
              : task.qa_state === 'REJECTED'
                ? '↩ 반려됨'
                : 'QA 검토중'}
          </span>
        </div>
      )}

      {/* 태그 표시 (펼쳐졌을 때만) */}
      {isChecklistExpanded && taskTags.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-1 pl-2">
          {taskTags.map((tag) => (
            <span
              key={tag.id}
              className="text-xs font-bold px-2 py-0.5 rounded-full border"
              style={{
                backgroundColor: `${tag.color}15`,
                borderColor: `${tag.color}44`,
                color: tag.color,
              }}
            >
              {tag.name}
            </span>
          ))}
        </div>
      )}

      {/* 마감일 + 스프린트 밖 경고 */}
      {(task.due_date || outsideSprint) && (
        <div className="flex items-center gap-1.5 mb-1 pl-2">
          {task.due_date && (
            <>
              <Calendar
                size={12}
                className={`${
                  isOverdue(task.due_date)
                    ? 'text-red-400'
                    : isDueSoon(task.due_date)
                      ? 'text-amber-400'
                      : 'text-amber-400'
                }`}
              />
              <span
                className={`text-xs font-bold ${
                  isOverdue(task.due_date)
                    ? 'text-red-300'
                    : isDueSoon(task.due_date)
                      ? 'text-amber-300'
                      : 'text-amber-300'
                }`}
              >
                {formatDueDate(task.due_date)}
              </span>
            </>
          )}
          {outsideSprint && (
            <span
              className="inline-flex items-center gap-1 text-xs font-bold px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400"
              title={t('task.outsideSprintHint')}
            >
              <AlertCircle size={11} />
              {t('task.outsideSprint', { sprint: `S${task.sprint_seq ?? ''}` })}
            </span>
          )}
        </div>
      )}

      {/* 체크리스트 & 담당자 */}
      <div className="flex items-center justify-between border-t border-foreground/[0.08] pt-1.5 pl-2">
        <div className="flex items-center gap-3">
          {isScheduled && (
            <div
              className="flex items-center gap-1"
              title={t('card.hasTimeblock', 'Timeblock scheduled')}
            >
              <Clock size={11} className="text-teal-400" />
            </div>
          )}
          {hasChecklist && boardId && (
            <button
              onClick={handleExpandClick}
              className="flex items-center gap-2 text-slate-400 hover:text-foreground transition-colors"
            >
              <CheckSquare size={12} className="text-indigo-400" />
              <div className="flex items-center gap-2">
                <div className="w-12 h-1 bg-slate-600 rounded-full overflow-hidden">
                  <div
                    className={`h-full bg-indigo-500 rounded-full transition-all duration-300 ${cascadePulse ? 'cascade-pulse' : ''}`}
                    style={{
                      width: `${
                        isAssigneeFiltered || hasLoaded
                          ? totalCount > 0
                            ? (completedCount / totalCount) * 100
                            : 0
                          : (task.checklist_total ?? 0) > 0
                            ? ((task.checklist_completed ?? 0) / (task.checklist_total ?? 0)) * 100
                            : 0
                      }%`,
                    }}
                  />
                </div>
                <span className="text-xs font-medium text-foreground/80">
                  {isAssigneeFiltered || hasLoaded
                    ? `${completedCount}/${totalCount}`
                    : `${task.checklist_completed ?? 0}/${task.checklist_total ?? 0}`}
                </span>
              </div>
              {isChecklistExpanded ? (
                <ChevronUp size={12} className="text-slate-400" />
              ) : (
                <ChevronDown size={12} className="text-slate-400" />
              )}
            </button>
          )}
        </div>

        {/* 담당자들 */}
        {!hideAssignees && allAssignees.length > 0 && (
          <div className="flex items-center">
            <div className="flex items-center -space-x-2">
              {allAssignees.slice(0, 3).map((assignee, index) => (
                <div
                  key={assignee.id}
                  className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold text-white border-2 border-bridge-surface-hover whitespace-nowrap overflow-hidden"
                  style={{
                    backgroundColor: getAssigneeHex(assignee.name, memberColorMap?.[assignee.id]),
                    zIndex: 3 - index,
                  }}
                  title={assignee.name}
                >
                  {getInitials(assignee.name)}
                </div>
              ))}
              {allAssignees.length > 3 && (
                <div
                  className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold text-white bg-slate-500 border-2 border-bridge-surface-hover"
                  style={{ zIndex: 0 }}
                  title={allAssignees
                    .slice(3)
                    .map((a) => a.name)
                    .join(', ')}
                >
                  +{allAssignees.length - 3}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 체크리스트 펼침 */}
      {isChecklistExpanded && hasChecklist && boardId && (
        <div className="mt-1.5 pt-1.5 border-t border-foreground/[0.08] space-y-0.5 pl-2">
          {isLoading ? (
            <div className="text-xs text-slate-400">{t('common.loading')}</div>
          ) : (
            sortedChecklistItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-2 py-1 px-1.5 rounded-lg bg-bridge-surface-hover hover:bg-foreground/5 transition-colors"
                onClick={(e) => handleToggleItem(e, item.id)}
              >
                <div
                  className={`w-3.5 h-3.5 rounded flex items-center justify-center flex-shrink-0 border transition-colors ${
                    item.completed
                      ? 'bg-green-500 border-green-500'
                      : 'bg-transparent border-slate-500 hover:border-slate-400'
                  }`}
                >
                  {item.completed && (
                    <svg
                      className="w-2.5 h-2.5 text-white"
                      fill="none"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </div>
                <span
                  className={`text-xs flex-1 ${
                    item.completed ? 'text-slate-400 line-through' : 'text-foreground/80'
                  }`}
                >
                  {item.title}
                </span>
                {item.assignee && (
                  <div
                    className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0 border border-foreground/[0.08] whitespace-nowrap overflow-hidden"
                    style={{
                      backgroundColor: getAssigneeHex(
                        item.assignee.name,
                        item.assignee?.id ? memberColorMap?.[item.assignee.id] : undefined,
                      ),
                    }}
                    title={item.assignee.name}
                  >
                    {getInitials(item.assignee.name)}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
});
