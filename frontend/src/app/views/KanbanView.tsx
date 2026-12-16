import {
  Suspense,
  memo,
  useState,
  useMemo,
  useEffect,
  useCallback,
  useRef,
  Dispatch,
  SetStateAction,
  RefObject,
} from 'react';
import { motion } from 'framer-motion';
import { Eye, Plus, GripVertical, Diamond, Loader2, Inbox, GitBranch } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  DragStartEvent,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { restrictToHorizontalAxis } from '@dnd-kit/modifiers';
import { Feature, Task, Tag, Block, ChecklistItem } from '../types';
import type { BoardFeatures } from '../hooks/useBoardFeatures';
import { KanbanBlock } from '../components/KanbanBlock';
import { lazyWithRetry } from '../utils/lazyWithRetry';
// 스프린트/JIRA 보드(6,600줄)는 블록 보드 모드에서는 쓰이지 않으므로 전환 시에만 내려받는다.
const SprintBoard = lazyWithRetry(
  () =>
    import('../components/SprintBoard').then((m) => ({
      default: m.SprintBoard,
    })),
  'SprintBoard',
);
import { KanbanFilterToolbar } from '../components/KanbanFilterToolbar';
import { EmptyBoardGuide } from '../components/EmptyBoardGuide';
import JoinRequestBanner from '../components/JoinRequestBanner';
import { FilterOptions } from '../components/FilterModal';
import { BoardMember as ShareBoardMember } from '../components/ShareBoardModal';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';
import { blockService } from '../utils/services';
import { jiraAPI } from '../utils/api';
import { useIssueReports } from '../hooks/useIssueReports';
import { IssueReportInbox } from '../components/issuereport/IssueReportInbox';
import { QuickReportModal } from '../components/issuereport/QuickReportModal';
import { ReportTray } from '../components/issuereport/ReportTray';
import { ReleaseNotesView } from '../components/release/ReleaseNotesView';

/**
 * 칸반 탭 안의 형제 화면. 셋 다 컬럼 축·데이터 스코프가 서로 달라 "뷰 전환"이 아니라
 * 화면 전환이다 — 스프린트(스프린트 스코프) · 블록 보드(보드 스코프, 블록 관리)
 * · JIRA(보드 스코프, 진행 단계 축) · 제보함(태스크가 되기 전 대기 칸, 관리자가 분류)
 * · 업데이트(마일스톤 버전 브랜치에 들어간 커밋, git 기준).
 */
type BoardMode = 'sprint' | 'blocks' | 'jira' | 'reports' | 'updates';

interface KanbanViewProps {
  boardId: string;
  /** 외부 링크(?report=)로 들어오면 제보함 탭에서 이 제보를 연다 */
  initialReportId?: string | null;
  searchInputRef: RefObject<HTMLInputElement>;
  // 데이터
  features: Feature[];
  filteredFeatures: Feature[];
  tasks: Task[];
  filteredTasks: Task[];
  tags: Tag[];
  boardMembersData: ShareBoardMember[];
  blocks: Block[];
  setBlocks: Dispatch<SetStateAction<Block[]>>;
  sortedBlocks: Block[];
  hiddenBlocks: Block[];
  checklistDataMap: { [taskId: string]: ChecklistItem[] };
  memberColorMap: Record<string, string | null>;
  /** 보드 화면 복잡도 — 레벨/옵션 게이팅. SprintBoard로 그대로 흘려보낸다. */
  boardFeatures: BoardFeatures;
  /** 구성원 전환이 꺼졌을 때 그 자리에 세울 유령 노드 (페이지가 정책을 소유). */
  memberGhost?: React.ReactNode;
  /** 리뷰 컬럼이 꺼졌을 때 그 자리에 세울 유령 컬럼. */
  reviewGhost?: React.ReactNode;
  expandedChecklistTaskIds: Set<string>;
  scheduledTaskIds: Set<string>;
  recentlyCompletedTaskIds: Set<string>;
  cascadeFeatureId: string | null;
  selectedFeatureIds: string[] | null;
  selectedMilestoneId: string;
  // start_date/end_date는 스프린트 분할(마일스톤 기간 N등분)에 필요해 SprintBoard로 넘긴다.
  milestones: {
    id: string;
    title: string;
    progress_percentage?: number;
    start_date?: string;
    end_date?: string;
  }[];
  isAdminOrOwner: boolean;
  filterOptions: FilterOptions;
  canEdit: boolean;
  isOrgMemberViewer: boolean;
  hasPendingJoinRequest: boolean;
  // 콜백
  onFilterChange: (options: FilterOptions) => void;
  onToggleFeatureChip: (featureId: string) => void;
  onSelectAllFeatureChips: () => void;
  onFeatureClick: (feature: Feature) => void;
  onOpenAddFeature: () => void;
  /** 스프린트 좌측 업무 리스트 "+" → 새 피쳐 생성(제목만) 후 상세 모달로 이어짐 */
  onCreateFeature?: (data: { title: string; milestoneId?: string }) => Promise<Feature | null>;
  onOpenAddBlock: () => void;
  onTaskClick: (task: Task) => void;
  /** 스프린트 좌측 트리에서 체크리스트 행 클릭 → 태스크 모달(+ 해당 항목 하이라이트) */
  onOpenChecklistItem: (taskId: string, checklistItemId?: string) => void;
  onMoveTask: (taskId: string, targetBlock: string, newOrder: number) => void;
  onReorderTask: (taskId: string, blockId: string, newPosition: number) => void;
  onEditBlock: (block: Block) => void;
  onDeleteBlock: (blockId: string) => void;
  onToggleProgressBar: (blockId: string, enabled: boolean) => void;
  onHideBlock: (blockId: string) => void;
  onShowBlock: (blockId: string) => void;
  onToggleChecklistExpand: (taskId: string) => void;
  onQuickAddTask: (blockId: string) => void;
  onJoinRequestSent: () => void;
}

// 칸반 보드 뷰 — 블록 드래그(@dnd-kit) 상태와 블록별 태스크 맵을 자체 소유
export const KanbanView = memo(function KanbanView({
  boardId,
  initialReportId,
  searchInputRef,
  features,
  filteredFeatures,
  tasks,
  filteredTasks,
  tags,
  boardMembersData,
  blocks,
  setBlocks,
  sortedBlocks,
  hiddenBlocks,
  checklistDataMap,
  memberColorMap,
  boardFeatures,
  memberGhost,
  reviewGhost,
  expandedChecklistTaskIds,
  scheduledTaskIds,
  recentlyCompletedTaskIds,
  cascadeFeatureId,
  selectedFeatureIds,
  selectedMilestoneId,
  milestones,
  isAdminOrOwner,
  filterOptions,
  canEdit,
  isOrgMemberViewer,
  hasPendingJoinRequest,
  onFilterChange,
  onToggleFeatureChip,
  onSelectAllFeatureChips,
  onFeatureClick,
  onCreateFeature,
  onOpenAddFeature,
  onOpenAddBlock,
  onTaskClick,
  onOpenChecklistItem,
  onMoveTask,
  onReorderTask,
  onEditBlock,
  onDeleteBlock,
  onToggleProgressBar,
  onHideBlock,
  onShowBlock,
  onToggleChecklistExpand,
  onQuickAddTask,
  onJoinRequestSent,
}: KanbanViewProps) {
  const { t } = useTranslation();

  // 보드 모드: 스프린트 ↔ 블록 보드 ↔ JIRA (칸반 탭 내 화면 선택, 보드별 유지)
  // 스프린트로 단일화하는 중 — 블록 보드는 제거하지 않고 관리자/오너에게만 남겨 둔다.
  // 블록 추가·이름 변경·삭제·숨김·순서(=JIRA 상태 매핑 키)를 다룰 수 있는 화면이 여기뿐이라
  // 전면 제거는 이관 후에.
  // JIRA는 원래 스프린트 안의 그룹 기준 토글(Feature/구성원 옆)에 있었지만, 스코프가
  // 스프린트가 아니라 보드 전체고 컬럼 축·드롭 결과·주변 UI가 전부 달라 형제 화면으로 올렸다.
  const [boardMode, setBoardModeState] = useState<BoardMode>(() => {
    if (typeof window === 'undefined') return 'sprint';
    const saved = localStorage.getItem(`kanbanBoardMode:${boardId}`);
    return saved === 'blocks' || saved === 'jira' || saved === 'reports' || saved === 'updates'
      ? saved
      : 'sprint';
  });
  const setBoardMode = (mode: BoardMode) => {
    setBoardModeState(mode);
    try {
      localStorage.setItem(`kanbanBoardMode:${boardId}`, mode);
    } catch {
      /* noop */
    }
  };

  // JIRA 연동 여부 — 화면 버튼 노출 판정용. SprintBoard도 자체로 상태를 읽지만,
  // 블록 보드에 있는 동안엔 언마운트돼 있어 버튼이 사라진다. 그래서 여기서 따로 확인한다.
  const [jiraConnected, setJiraConnected] = useState(false);
  useEffect(() => {
    let alive = true;
    jiraAPI
      .getStatus(boardId)
      .then((s) => {
        if (alive) setJiraConnected(!!s?.connected);
      })
      .catch(() => {
        /* 미연동/권한없음 → JIRA 화면 버튼 숨김 */
      });
    return () => {
      alive = false;
    };
  }, [boardId]);

  // 새로 유입된 JIRA 이슈 수 — SprintBoard가 올려 준다. 블록 보드로 넘어가면 갱신이 멈추므로
  // 마지막 값을 유지한다(0으로 지우면 "새 이슈 없음"으로 잘못 읽힌다).
  const [jiraFresh, setJiraFresh] = useState(0);

  // 스프린트 패널 "+"로 방금 만든 피쳐 — 생성 직후 상세 모달을 열 때 features prop은 아직
  // 리렌더 전이라 새 피쳐가 없다. 생성 결과를 기억해 두고 조회 폴백으로 쓴다.
  const createdFeatureRef = useRef<Feature | null>(null);
  const handleSprintCreateFeature = useCallback(
    async (data: { title: string; milestoneId?: string }) => {
      const created = (await onCreateFeature?.(data)) ?? null;
      createdFeatureRef.current = created;
      return created;
    },
    [onCreateFeature],
  );
  // SprintBoard의 리포트 effect 의존성에 들어가므로 참조가 고정돼야 한다(무한 루프 방지).
  const handleJiraFreshChange = useCallback((fresh: number) => {
    setJiraFresh(fresh);
  }, []);

  // JIRA 화면은 연동(jiraConnected)과 옵션(has("jira")) 둘 다 있어야 선다 —
  // 연동은 "쓸 수 있나", 옵션은 "지금 쓰기로 했나"로 축이 다르다.
  const jiraVisible = jiraConnected && boardFeatures.has('jira');

  // 저장값이 아니라 이 값으로 렌더한다 — 예전에 blocks로 저장해 둔 일반 멤버가
  // 토글 없는 블록 보드에 갇히지 않도록. 권한이 뒤늦게 도착해도 자동으로 맞춰진다.
  // JIRA도 같은 이유로 연동이 끊기거나 옵션이 꺼지면 스프린트로 되돌린다.
  const effectiveBoardMode: BoardMode =
    boardMode === 'reports' || boardMode === 'updates'
      ? boardMode
      : boardMode === 'blocks'
        ? isAdminOrOwner
          ? 'blocks'
          : 'sprint'
        : boardMode === 'jira'
          ? jiraVisible
            ? 'jira'
            : 'sprint'
          : 'sprint';

  // 제보함 — 탭 배지(대기 수)에 쓰이므로 제보함 화면이 아니어도 목록을 유지한다.
  // 제보는 뷰어 이상 누구나, 분류는 관리자 이상(서버가 같은 규칙으로 막는다).
  const issueReports = useIssueReports(boardId);
  const [quickReportOpen, setQuickReportOpen] = useState(false);
  // 스프린트 업무 리스트의 제보 제목 클릭 → 제보함 탭에서 그 제보를 연다
  const [focusReportId, setFocusReportId] = useState<string | null>(null);
  const openReport = useCallback(
    (reportId: string) => {
      setFocusReportId(reportId);
      setBoardModeState('reports');
      try {
        localStorage.setItem(`kanbanBoardMode:${boardId}`, 'reports');
      } catch {
        /* noop */
      }
    },
    [boardId],
  );

  useEffect(() => {
    if (initialReportId) openReport(initialReportId);
  }, [initialReportId, openReport]);

  const openReports = useMemo(
    () => issueReports.reports.filter((r) => r.status === 'NEW'),
    [issueReports.reports],
  );
  // 관리자에게만, 스프린트 화면에서만 업무 리스트 맨 위에 제보함 묶음을 끼운다
  const renderReportTray = useCallback(
    (ctx: { milestoneId: string | null; sprintId: string | null; sprintName: string | null }) => (
      <ReportTray
        boardId={boardId}
        reports={openReports}
        members={boardMembersData}
        sprintId={ctx.sprintId}
        sprintName={ctx.sprintName}
        milestoneId={ctx.milestoneId}
        onUpsert={issueReports.upsert}
        onOpenReport={openReport}
      />
    ),
    [boardId, openReports, boardMembersData, issueReports.upsert, openReport],
  );

  // R — 빠른 제보. 입력 중·모달 열림·수정키 조합은 무시 (useKeyboardShortcuts 와 같은 가드)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyR' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      const t = e.target as HTMLElement | null;
      if (
        t instanceof HTMLInputElement ||
        t instanceof HTMLTextAreaElement ||
        t instanceof HTMLSelectElement ||
        t?.isContentEditable ||
        t?.closest('.excalidraw-bridge-container')
      )
        return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      setQuickReportOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openTaskById = useCallback(
    (taskId: string) => {
      const task = tasks.find((t) => t.id === taskId);
      if (task) onTaskClick(task);
    },
    [tasks, onTaskClick],
  );

  // 화면 선택 줄 — 제보함은 모두에게 보이므로 항상 선다.
  // (블록 보드는 관리자 전용, JIRA는 연동된 보드에서 뷰어 이상)

  // @dnd-kit 블록 드래그 상태
  const [activeBlockId, setActiveBlockId] = useState<string | null>(null);

  const blockSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  // SortableContext 대상 블록 (FEATURE/TASK 고정 블록 제외)
  const sortableBlocks = useMemo(
    () => sortedBlocks.filter((b) => b.fixed_type !== 'FEATURE' && b.fixed_type !== 'TASK'),
    [sortedBlocks],
  );

  // Feature 칩 선택에 따른 태스크 필터링 여부
  const showFeatureLabel = selectedFeatureIds === null || selectedFeatureIds.length !== 1;

  // 블록별 태스크 맵 캐시 (KanbanBlock 메모이제이션용)
  const blockTasksMap = useMemo(() => {
    const map: Record<string, Task[]> = {};
    sortedBlocks.forEach((block) => {
      if (block.fixed_type === 'FEATURE') return;
      let blockTasks = filteredTasks.filter((task) => task.block_id === block.id);
      if (selectedFeatureIds !== null) {
        blockTasks = blockTasks.filter((task) => selectedFeatureIds.includes(task.feature_id));
      }
      if (block.fixed_type === 'TASK' && scheduledTaskIds.size > 0) {
        blockTasks = [...blockTasks].sort((a, b) => {
          const aScheduled = scheduledTaskIds.has(a.id) ? 0 : 1;
          const bScheduled = scheduledTaskIds.has(b.id) ? 0 : 1;
          if (aScheduled !== bScheduled) return aScheduled - bScheduled;
          return a.position - b.position;
        });
      } else {
        blockTasks = [...blockTasks].sort((a, b) => a.position - b.position);
      }
      map[block.id] = blockTasks;
    });
    return map;
  }, [filteredTasks, sortedBlocks, selectedFeatureIds, scheduledTaskIds]);

  // 스프린트 뷰 라벨(태그) 필터 판정용 맵 — SprintItemCard/JiraTask엔 태그가 없어 부모가 주입.
  const featureTagsMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    features.forEach((f) => {
      if (f.tags?.length) map[f.id] = f.tags.map((t) => t.id);
    });
    return map;
  }, [features]);
  const taskTagsMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    tasks.forEach((t) => {
      if (t.tags?.length) map[t.id] = t.tags.map((tag) => tag.id);
    });
    return map;
  }, [tasks]);

  // 숨긴 블록의 원래 상대 위치를 유지하면서 보이는 블록의 새 순서를 백엔드에 저장
  const persistBlockReorder = (newVisibleOrder: Block[]) => {
    if (!boardId) return;
    const visibleOrder = newVisibleOrder.map((b) => b.id);
    const visibleSet = new Set(visibleOrder);

    blockService
      .getBlocks(boardId)
      .then((allBlocks) => {
        const reorderIds: string[] = [];
        let visibleIdx = 0;
        for (const block of allBlocks) {
          if (visibleSet.has(block.id)) {
            reorderIds.push(visibleOrder[visibleIdx++]);
          } else {
            reorderIds.push(block.id);
          }
        }
        blockService.reorderBlocks(boardId, reorderIds).catch((error) => {
          console.error('Failed to reorder blocks:', error);
        });
      })
      .catch((error) => {
        console.error('Failed to load all blocks for reorder:', error);
      });
  };

  const handleBlockDragStart = (event: DragStartEvent) => {
    setActiveBlockId(event.active.id as string);
  };

  const handleBlockDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveBlockId(null);

    if (!over || active.id === over.id) return;

    // SortableContext에 포함된 블록만 (FEATURE, TASK 제외)
    const oldIndex = sortableBlocks.findIndex((b) => b.id === active.id);
    const newIndex = sortableBlocks.findIndex((b) => b.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const newOrder = arrayMove(sortableBlocks, oldIndex, newIndex);
    // FEATURE + TASK 블록을 앞에 유지
    const fixedBlocks = sortedBlocks.filter(
      (b) => b.fixed_type === 'FEATURE' || b.fixed_type === 'TASK',
    );
    const fullOrder = [...fixedBlocks, ...newOrder];

    const updatedBlocks = blocks.map((b) => {
      const newPos = fullOrder.findIndex((nb) => nb.id === b.id);
      return { ...b, position: newPos };
    });

    setBlocks(updatedBlocks);

    persistBlockReorder(fullOrder);
  };

  const activeBlock = activeBlockId ? sortedBlocks.find((b) => b.id === activeBlockId) : null;

  const taskBlock = sortedBlocks.find((b) => b.fixed_type === 'TASK');

  return (
    <main className="flex-1 flex flex-col overflow-hidden bg-bridge-dark">
      {features.length === 0 ? (
        isOrgMemberViewer ? (
          <div className="flex-1 min-h-0 overflow-y-auto">
            <div className="flex flex-col items-center justify-center min-h-full px-6 py-12">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="flex flex-col items-center max-w-md text-center"
              >
                <div className="w-14 h-14 rounded-2xl bg-bridge-accent/10 border border-bridge-accent/20 flex items-center justify-center mb-6">
                  <Eye className="h-7 w-7 text-bridge-accent" />
                </div>
                <h2 className="font-jakarta text-2xl md:text-3xl font-bold tracking-tight text-foreground mb-3">
                  {t('board.joinRequest.emptyBoardTitle', '아직 콘텐츠가 없는 보드입니다')}
                </h2>
                <p className="text-slate-400 font-normal text-sm md:text-base leading-relaxed mb-8">
                  {t(
                    'board.joinRequest.emptyBoardDesc',
                    '이 보드에 참가하면 Feature를 만들고 편집할 수 있습니다. 상단 배너에서 참가 신청을 해보세요.',
                  )}
                </p>
                {boardId && (
                  <JoinRequestBanner
                    boardId={boardId}
                    hasPendingRequest={hasPendingJoinRequest}
                    onRequestSent={onJoinRequestSent}
                  />
                )}
              </motion.div>
            </div>
          </div>
        ) : (
          <EmptyBoardGuide onCreateFeature={onOpenAddFeature} />
        )
      ) : (
        <>
          {/* 검색 + 필터 툴바 */}
          <KanbanFilterToolbar
            ref={searchInputRef}
            filterOptions={filterOptions}
            onFilterChange={onFilterChange}
            features={features}
            tags={tags}
            boardMembersData={boardMembersData}
            tasks={tasks}
            boardId={boardId}
            canEdit={canEdit}
          />
          {/* 화면 선택 — 스프린트 | 블록 보드 | JIRA.
              블록 보드는 관리자 전용(블록 관리 진입점 보존), JIRA는 연동된 보드에서 뷰어 이상. */}
          <div
            className="shrink-0 flex items-center gap-1 px-4 md:px-6 pt-1 pb-2"
            role="tablist"
            aria-label="보드 화면"
          >
            <button
              type="button"
              role="tab"
              aria-selected={effectiveBoardMode === 'sprint'}
              onClick={() => setBoardMode('sprint')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                effectiveBoardMode === 'sprint'
                  ? 'bg-bridge-accent/15 text-bridge-accent'
                  : 'text-slate-400 hover:text-foreground hover:bg-foreground/5'
              }`}
            >
              스프린트
            </button>
            {isAdminOrOwner && (
              <button
                type="button"
                role="tab"
                aria-selected={effectiveBoardMode === 'blocks'}
                onClick={() => setBoardMode('blocks')}
                title="블록(상태 열) 관리용 화면입니다. 관리자에게만 보입니다."
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  effectiveBoardMode === 'blocks'
                    ? 'bg-bridge-accent/15 text-bridge-accent'
                    : 'text-slate-400 hover:text-foreground hover:bg-foreground/5'
                }`}
              >
                블록 보드
              </button>
            )}
            {jiraVisible && (
              <button
                type="button"
                role="tab"
                aria-selected={effectiveBoardMode === 'jira'}
                onClick={() => setBoardMode('jira')}
                title={
                  jiraFresh > 0
                    ? `새로 들어온 JIRA 이슈 ${jiraFresh}건`
                    : '연동된 JIRA 이슈를 진행 단계별로 봅니다. 보드 전체가 대상입니다.'
                }
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  effectiveBoardMode === 'jira'
                    ? 'bg-bridge-accent/15 text-bridge-accent'
                    : 'text-slate-400 hover:text-foreground hover:bg-foreground/5'
                }`}
              >
                <Diamond className="w-3 h-3" />
                JIRA
                {jiraFresh > 0 && (
                  <span
                    className="ml-0.5 min-w-[1.15rem] px-1 py-[1px] rounded-full text-xs font-bold tabular-nums text-center bg-bridge-accent/15 text-bridge-accent"
                    aria-label={`새 이슈 ${jiraFresh}건`}
                  >
                    {jiraFresh > 99 ? '99+' : jiraFresh}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              role="tab"
              aria-selected={effectiveBoardMode === 'reports'}
              onClick={() => setBoardMode('reports')}
              title={
                issueReports.openCount > 0
                  ? `처리를 기다리는 제보 ${issueReports.openCount}건`
                  : '슬랙·보드에서 올라온 제보를 태스크로 배분합니다.'
              }
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                effectiveBoardMode === 'reports'
                  ? 'bg-bridge-accent/15 text-bridge-accent'
                  : 'text-slate-400 hover:text-foreground hover:bg-foreground/5'
              }`}
            >
              <Inbox className="w-3 h-3" />
              제보함
              {issueReports.openCount > 0 && (
                <span
                  className="ml-0.5 min-w-[1.15rem] px-1 py-[1px] rounded-full text-xs font-bold tabular-nums text-center bg-rose-500/15 text-rose-600 dark:text-rose-400"
                  aria-label={`대기 중인 제보 ${issueReports.openCount}건`}
                >
                  {issueReports.openCount > 99 ? '99+' : issueReports.openCount}
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={effectiveBoardMode === 'updates'}
              onClick={() => setBoardMode('updates')}
              title="마일스톤 버전(예: 1.01.02) 브랜치에 들어간 변경 내역을 봅니다."
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                effectiveBoardMode === 'updates'
                  ? 'bg-bridge-accent/15 text-bridge-accent'
                  : 'text-slate-400 hover:text-foreground hover:bg-foreground/5'
              }`}
            >
              <GitBranch className="w-3 h-3" />
              업데이트
            </button>
            <button
              type="button"
              onClick={() => setQuickReportOpen(true)}
              title="빠른 제보 (R)"
              className="ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-slate-400 hover:text-foreground hover:bg-foreground/5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              제보
            </button>
          </div>

          {effectiveBoardMode === 'updates' ? (
            <div className="flex-1 min-h-0">
              <ReleaseNotesView
                boardId={boardId}
                milestones={milestones}
                selectedMilestoneId={selectedMilestoneId}
                canEdit={canEdit}
                onOpenTask={openTaskById}
              />
            </div>
          ) : effectiveBoardMode === 'reports' ? (
            <div className="flex-1 min-h-0">
              <IssueReportInbox
                boardId={boardId}
                reports={issueReports.reports}
                loading={issueReports.loading}
                error={issueReports.error}
                onRefresh={issueReports.refresh}
                onUpsert={issueReports.upsert}
                canTriage={isAdminOrOwner}
                milestones={milestones}
                defaultMilestoneId={
                  selectedMilestoneId !== 'all' && selectedMilestoneId !== 'none'
                    ? selectedMilestoneId
                    : undefined
                }
                members={boardMembersData}
                tasks={tasks}
                onOpenTask={openTaskById}
                onOpenChecklistItem={onOpenChecklistItem}
                onOpenQuickReport={() => setQuickReportOpen(true)}
                focusReportId={focusReportId}
              />
            </div>
          ) : effectiveBoardMode !== 'blocks' ? (
            <div className="flex-1 min-h-0">
              <Suspense
                fallback={
                  <div className="h-full flex items-center justify-center">
                    <Loader2 className="w-6 h-6 animate-spin text-bridge-accent" />
                  </div>
                }
              >
                <SprintBoard
                  boardId={boardId}
                  milestones={milestones}
                  canEdit={canEdit}
                  isAdminOrOwner={isAdminOrOwner}
                  jiraView={effectiveBoardMode === 'jira'}
                  onJiraFreshChange={handleJiraFreshChange}
                  onOpenChecklistItem={onOpenChecklistItem}
                  onOpenFeature={(featureId) => {
                    const feature =
                      features.find((f) => f.id === featureId) ??
                      (createdFeatureRef.current?.id === featureId
                        ? createdFeatureRef.current
                        : undefined);
                    if (feature) onFeatureClick(feature);
                  }}
                  onCreateFeature={onCreateFeature ? handleSprintCreateFeature : undefined}
                  milestoneId={
                    selectedMilestoneId !== 'all' && selectedMilestoneId !== 'none'
                      ? selectedMilestoneId
                      : undefined
                  }
                  filterOptions={filterOptions}
                  featureTagsMap={featureTagsMap}
                  taskTagsMap={taskTagsMap}
                  memberOrder={boardMembersData.map((m) => m.userId)}
                  memberColorMap={memberColorMap}
                  features={boardFeatures}
                  memberGhost={memberGhost}
                  reviewGhost={reviewGhost}
                  renderListExtra={
                    isAdminOrOwner && effectiveBoardMode === 'sprint' ? renderReportTray : undefined
                  }
                />
              </Suspense>
            </div>
          ) : (
            /* 칸반 보드 */
            <div className="flex-1 p-3 md:p-6 overflow-x-auto overflow-y-hidden min-h-0 custom-scrollbar">
              <DndContext
                sensors={blockSensors}
                collisionDetection={closestCenter}
                modifiers={[restrictToHorizontalAxis]}
                onDragStart={handleBlockDragStart}
                onDragEnd={handleBlockDragEnd}
              >
                <div className="flex gap-3 md:gap-4 min-w-max h-full">
                  {/* TASK 블록 (고정, SortableContext 밖) */}
                  {taskBlock && (
                    <div className="flex items-stretch gap-4">
                      <KanbanBlock
                        block={taskBlock}
                        tasks={blockTasksMap[taskBlock.id] || []}
                        onTaskClick={onTaskClick}
                        features={features}
                        onMoveTask={onMoveTask}
                        onReorderTask={onReorderTask}
                        boardId={boardId}
                        expandedChecklistTaskIds={expandedChecklistTaskIds}
                        onToggleChecklistExpand={onToggleChecklistExpand}
                        checklistDataMap={checklistDataMap}
                        memberColorMap={memberColorMap}
                        showFeatureLabel={showFeatureLabel}
                        scheduledTaskIds={scheduledTaskIds}
                        onQuickAddTask={canEdit ? onQuickAddTask : undefined}
                        recentlyCompletedTaskIds={recentlyCompletedTaskIds}
                        assigneeFilter={filterOptions.members}
                      />
                      <div className="flex flex-col gap-2 mt-4 self-start">
                        <button
                          onClick={onOpenAddBlock}
                          className="h-10 w-10 flex items-center justify-center rounded-xl border border-dashed border-bridge-border text-zinc-500 hover:text-foreground hover:border-indigo-500/50 hover:bg-indigo-500/10 transition-all"
                        >
                          <Plus className="h-5 w-5" />
                        </button>
                        {hiddenBlocks.length > 0 && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button className="h-10 w-10 flex items-center justify-center rounded-xl border border-dashed border-bridge-border text-slate-400 hover:text-foreground hover:border-bridge-secondary/50 hover:bg-bridge-secondary/10 transition-all relative">
                                <Eye className="h-4 w-4" />
                                <span className="absolute -top-1 -right-1 text-xs font-bold bg-bridge-secondary text-white rounded-full w-4 h-4 flex items-center justify-center">
                                  {hiddenBlocks.length}
                                </span>
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                              align="start"
                              className="bg-bridge-surface border-bridge-border"
                            >
                              {hiddenBlocks.map((hb) => (
                                <DropdownMenuItem
                                  key={hb.id}
                                  onClick={() => onShowBlock(hb.id)}
                                  className="text-muted-foreground hover:bg-bridge-surface-hover hover:text-foreground text-xs"
                                >
                                  <Eye className="h-3 w-3 mr-2" />
                                  {hb.name}
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    </div>
                  )}

                  {/* 커스텀 블록 + Done (SortableContext 내부) */}
                  <SortableContext
                    items={sortableBlocks.map((b) => b.id)}
                    strategy={horizontalListSortingStrategy}
                  >
                    {sortableBlocks.map((block) => (
                      <KanbanBlock
                        key={block.id}
                        block={block}
                        tasks={blockTasksMap[block.id] || []}
                        onTaskClick={onTaskClick}
                        features={features}
                        onMoveTask={onMoveTask}
                        onReorderTask={onReorderTask}
                        onEditBlock={onEditBlock}
                        onDeleteBlock={onDeleteBlock}
                        onToggleProgressBar={onToggleProgressBar}
                        onHideBlock={onHideBlock}
                        selectedMilestoneId={
                          selectedMilestoneId !== 'all' && selectedMilestoneId !== 'none'
                            ? selectedMilestoneId
                            : undefined
                        }
                        boardId={boardId}
                        expandedChecklistTaskIds={expandedChecklistTaskIds}
                        onToggleChecklistExpand={onToggleChecklistExpand}
                        checklistDataMap={checklistDataMap}
                        memberColorMap={memberColorMap}
                        showFeatureLabel={showFeatureLabel}
                        scheduledTaskIds={scheduledTaskIds}
                        onQuickAddTask={canEdit ? onQuickAddTask : undefined}
                        recentlyCompletedTaskIds={recentlyCompletedTaskIds}
                        assigneeFilter={filterOptions.members}
                      />
                    ))}
                  </SortableContext>
                </div>
                <DragOverlay>
                  {activeBlock && (
                    <div className="bg-bridge-surface rounded-2xl border border-bridge-accent/50 shadow-2xl shadow-bridge-accent/20 min-w-[260px] max-w-[280px] px-4 py-3 opacity-90">
                      <div className="flex items-center gap-2">
                        <GripVertical className="h-4 w-4 text-bridge-accent" />
                        {activeBlock.color && (
                          <div
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: activeBlock.color }}
                          />
                        )}
                        <h3 className="font-bold text-sm text-foreground">{activeBlock.name}</h3>
                        <span className="text-xs font-medium text-zinc-400 bg-bridge-surface-hover px-2 py-0.5 rounded-md">
                          {(blockTasksMap[activeBlock.id] || []).length}
                        </span>
                      </div>
                    </div>
                  )}
                </DragOverlay>
              </DndContext>
            </div>
          )}
        </>
      )}
      <QuickReportModal
        open={quickReportOpen}
        onClose={() => setQuickReportOpen(false)}
        boardId={boardId}
        onCreated={issueReports.upsert}
      />
    </main>
  );
});
