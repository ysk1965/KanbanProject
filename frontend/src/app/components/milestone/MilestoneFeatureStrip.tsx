import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronLeft, ChevronRight, Loader2, Plus } from 'lucide-react';
import { motion } from 'framer-motion';
import type { Milestone, SprintItemCard } from '../../types';
import { sprintAPI } from '../../utils/api';
import { taskService } from '../../utils/services';
import { emitBoardTaskCreated } from '../../utils/boardSync';
import { getAssigneeHex, getInitials } from '../../utils/assigneeColor';
import { IconButton } from '../ui/IconButton';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { daysBetween, shortDate } from './milestoneTimelineUtils';

const NO_FEATURE = '__none__';
const BLOCK_W = 292;
const BLOCK_GAP = 12;

type TaskStatus = 'done' | 'doing' | 'todo';
type Filter = 'all' | 'late' | 'unassigned';

interface Person {
  id: string;
  name: string;
  profile_image: string | null;
}

interface TaskRow {
  id: string;
  title: string;
  status: TaskStatus;
  late: boolean;
  unassigned: boolean;
  due: string | null;
  done: number;
  total: number;
  people: Person[];
}

interface FeatureBlock {
  id: string;
  title: string;
  color: string;
  done: number;
  total: number;
  pct: number;
  tasks: TaskRow[];
}

/** 피처 색 → 옅은 배경 (hex 면 알파, 아니면 color-mix) */
function tint(color: string, alphaHex: string, pct: number): string {
  return /^#[0-9a-f]{6}$/i.test(color)
    ? `${color}${alphaHex}`
    : `color-mix(in srgb, ${color} ${pct}%, transparent)`;
}

const STATUS_ORDER: Record<TaskStatus, number> = { doing: 0, todo: 1, done: 2 };

function toTaskRow(card: SprintItemCard, today: string): TaskRow {
  const items = card.checklist_items ?? [];
  const total = items.length || card.checklist_total || 0;
  const done = items.length ? items.filter((i) => i.completed).length : card.checklist_done || 0;
  const status: TaskStatus =
    card.completed || (total > 0 && done === total) ? 'done' : done > 0 ? 'doing' : 'todo';
  const open = items.filter((i) => !i.completed);
  const taskDue = card.due_date ? card.due_date.slice(0, 10) : null;
  // 마감: 태스크 마감, 없으면 남은 항목 중 가장 이른 마감
  const itemDues = open
    .map((i) => (i.due_date ? i.due_date.slice(0, 10) : null))
    .filter((d): d is string => !!d)
    .sort();
  const due = taskDue ?? itemDues[0] ?? null;
  const late =
    status !== 'done' && ((!!taskDue && taskDue < today) || itemDues.some((d) => d < today));
  const unassigned = status !== 'done' && open.some((i) => !i.assignee && !i.contractor);
  const people: Person[] = card.assignees?.length
    ? card.assignees
    : card.assignee
      ? [card.assignee]
      : [];
  return {
    id: card.task_id ?? card.id,
    title: card.task_title ?? card.title,
    status,
    late,
    unassigned,
    due,
    done,
    total,
    people,
  };
}

interface Props {
  boardId: string;
  milestone: Milestone;
  today: string;
  canEdit: boolean;
  /** 피처 id → 이 마일스톤 말고도 걸쳐 있는 마일스톤 이름들 */
  featureSpans: Record<string, string[]>;
  onOpenFeature?: (featureId: string) => void;
  onOpenTask?: (taskId: string) => void;
}

export function MilestoneFeatureStrip({
  boardId,
  milestone,
  today,
  canEdit,
  featureSpans,
  onOpenFeature,
  onOpenTask,
}: Props) {
  const { t } = useTranslation();
  const reducedMotion = useReducedMotion();
  const [cards, setCards] = useState<SprintItemCard[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [openDone, setOpenDone] = useState<Set<string>>(new Set());
  const [addingFor, setAddingFor] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const loadSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    setLoadError(false);
    try {
      const data = await sprintAPI.getMilestoneConsole(boardId, milestone.id);
      if (seq === loadSeq.current) setCards(data ?? []);
    } catch {
      if (seq === loadSeq.current) {
        setCards([]);
        setLoadError(true);
      }
    }
  }, [boardId, milestone.id]);

  // 마일스톤이 바뀌면 처음부터
  useEffect(() => {
    setCards(null);
    setFilter('all');
    setOpenDone(new Set());
    setAddingFor(null);
    stripRef.current?.scrollTo({ left: 0 });
    void load();
  }, [load]);

  const blocks = useMemo<FeatureBlock[]>(() => {
    if (!cards) return [];
    const byFeature = new Map<string, FeatureBlock>();
    const info = new Map((milestone.features ?? []).map((f) => [f.id, f]));
    // 마일스톤에 연결된 피처는 태스크가 없어도 블록을 세운다
    for (const f of milestone.features ?? []) {
      byFeature.set(f.id, {
        id: f.id,
        title: f.title,
        color: f.color || '#94a3b8',
        done: 0,
        total: 0,
        pct: 0,
        tasks: [],
      });
    }
    const seen = new Set<string>();
    for (const card of cards) {
      const row = toTaskRow(card, today);
      if (seen.has(row.id)) continue; // 줄 분배(partial) 카드 중복 방지
      seen.add(row.id);
      const fid = card.feature_id ?? NO_FEATURE;
      let b = byFeature.get(fid);
      if (!b) {
        b = {
          id: fid,
          title:
            fid === NO_FEATURE
              ? t('milestone.noFeature', { defaultValue: '피처 없음' })
              : (card.feature_title ?? ''),
          color: card.feature_color || '#94a3b8',
          done: 0,
          total: 0,
          pct: 0,
          tasks: [],
        };
        byFeature.set(fid, b);
      }
      b.tasks.push(row);
    }
    for (const b of byFeature.values()) {
      const fi = info.get(b.id);
      const sumDone = b.tasks.reduce((a, r) => a + r.done, 0);
      const sumTotal = b.tasks.reduce((a, r) => a + r.total, 0);
      b.done = fi?.completed_items ?? sumDone;
      b.total = fi?.total_items ?? sumTotal;
      b.pct = fi
        ? Math.round(fi.progress_percentage || 0)
        : sumTotal
          ? Math.round((sumDone / sumTotal) * 100)
          : 0;
      b.tasks.sort(
        (a, c) =>
          Number(c.late) - Number(a.late) || STATUS_ORDER[a.status] - STATUS_ORDER[c.status],
      );
    }
    const isDone = (b: FeatureBlock) =>
      b.tasks.length > 0 && b.tasks.every((r) => r.status === 'done');
    const score = (b: FeatureBlock) =>
      b.tasks.filter((r) => r.late).length * 100 + b.tasks.filter((r) => r.unassigned).length;
    return [...byFeature.values()].sort(
      (a, b) =>
        Number(isDone(a)) - Number(isDone(b)) ||
        Number(a.id === NO_FEATURE) - Number(b.id === NO_FEATURE) ||
        score(b) - score(a),
    );
  }, [cards, milestone.features, today, t]);

  const allTasks = useMemo(() => blocks.flatMap((b) => b.tasks), [blocks]);
  const lateCount = allTasks.filter((r) => r.late).length;
  const unassignedCount = allTasks.filter((r) => r.unassigned).length;

  const match = (r: TaskRow) => filter === 'all' || (filter === 'late' ? r.late : r.unassigned);
  const visible = blocks
    .map((b) => ({ b, rows: b.tasks.filter(match) }))
    .filter(({ b, rows }) => filter === 'all' || (rows.length > 0 && b.tasks.length > 0));

  const hasVisible = visible.length > 0;

  // ‹ › 버튼 활성 상태
  const updateNav = useCallback(() => {
    const el = stripRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 2);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  }, []);
  useEffect(() => {
    updateNav();
  }, [visible.length, updateNav]);

  // 블록 사이 빈 곳에서 세로 휠 → 가로 이동 (블록 안 목록이 스크롤 가능하면 그쪽 우선)
  useEffect(() => {
    const el = stripRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const inner = (e.target as HTMLElement).closest('[data-task-list]') as HTMLElement | null;
      if (inner && inner.scrollHeight > inner.clientHeight) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      if (el.scrollWidth <= el.clientWidth) return;
      el.scrollLeft += e.deltaY;
      e.preventDefault();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [cards, hasVisible]);

  const page = (dir: 1 | -1) =>
    stripRef.current?.scrollBy({ left: dir * (BLOCK_W + BLOCK_GAP) * 2, behavior: 'smooth' });

  const submitTask = async (featureId: string) => {
    const title = newTitle.trim();
    if (!title || creating) return;
    setCreating(true);
    try {
      const created = await taskService.createTask(boardId, featureId, {
        title,
        milestone_id: milestone.id,
      });
      // 피쳐 상세 모달·블록 보드(페이지 tasks)에도 반영 — 같은 탭 WS 이벤트는 페이지가 버린다
      emitBoardTaskCreated(created);
      setNewTitle('');
      setAddingFor(null);
      await load();
    } catch {
      // 실패해도 입력은 남겨 둔다
    } finally {
      setCreating(false);
    }
  };

  const filterChip = (key: Filter, label: string, count: number, tone?: string) => (
    <button
      type="button"
      onClick={() => setFilter(key)}
      aria-pressed={filter === key}
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-bridge-accent/50 ${
        filter === key
          ? 'border-bridge-accent/50 bg-bridge-accent/15 font-bold text-bridge-accent'
          : 'border-foreground/10 bg-foreground/[0.03] text-foreground hover:border-bridge-accent/40'
      }`}
    >
      {label}
      <span className={`font-bold tabular-nums ${filter === key ? '' : (tone ?? '')}`}>
        {count}
      </span>
    </button>
  );

  const renderTask = (r: TaskRow) => {
    const dueDays = r.due ? daysBetween(today, r.due) : null;
    return (
      <button
        key={r.id}
        type="button"
        onClick={() => onOpenTask?.(r.id)}
        disabled={!onOpenTask}
        className="grid w-full grid-cols-[16px_minmax(0,1fr)_auto_auto_auto] items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-foreground/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-bridge-accent/50 disabled:cursor-default"
      >
        {r.status === 'done' ? (
          <span className="grid h-3.5 w-3.5 place-items-center rounded-full bg-emerald-500">
            <Check className="h-2.5 w-2.5 text-white" strokeWidth={3.5} />
          </span>
        ) : r.status === 'doing' ? (
          <span
            className="h-3.5 w-3.5 rounded-full border-[1.5px] border-bridge-accent"
            style={{ background: 'conic-gradient(#6366F1 0 50%, transparent 50% 100%)' }}
          />
        ) : (
          <span className="h-3.5 w-3.5 rounded-full border-[1.5px] border-slate-400" />
        )}
        <span
          className={`truncate text-sm ${
            r.status === 'done'
              ? 'text-slate-400 line-through decoration-foreground/20'
              : 'text-foreground'
          }`}
        >
          {r.title}
        </span>
        {r.status !== 'done' && dueDays !== null ? (
          <span
            className={`whitespace-nowrap text-xs tabular-nums ${
              r.late ? 'font-bold text-rose-500 dark:text-rose-400' : 'text-slate-500'
            }`}
          >
            {r.late && dueDays < 0
              ? t('milestone.daysOverdue', { defaultValue: '{{n}}일 지남', n: -dueDays })
              : dueDays === 0
                ? t('milestone.dueToday', { defaultValue: '오늘' })
                : shortDate(r.due!, Number(today.slice(0, 4)))}
          </span>
        ) : (
          <span />
        )}
        <span className="text-xs tabular-nums text-slate-400">
          {r.total > 0 ? `${r.done}/${r.total}` : ''}
        </span>
        <span className="flex items-center">
          {r.people[0] ? (
            <>
              {r.people[0].profile_image ? (
                <img
                  src={r.people[0].profile_image}
                  alt={r.people[0].name}
                  title={r.people.map((p) => p.name).join(', ')}
                  className="h-5 w-5 rounded-full object-cover"
                />
              ) : (
                <span
                  title={r.people.map((p) => p.name).join(', ')}
                  className="grid h-5 w-5 place-items-center rounded-full text-xs font-bold text-white"
                  style={{ background: getAssigneeHex(r.people[0].name) }}
                >
                  {getInitials(r.people[0].name).slice(0, 1)}
                </span>
              )}
              {r.people.length > 1 && (
                <span className="ml-0.5 text-xs text-slate-500">+{r.people.length - 1}</span>
              )}
            </>
          ) : r.unassigned ? (
            <span
              title={t('milestone.unassigned', { defaultValue: '미배정' })}
              className="grid h-5 w-5 place-items-center rounded-full border-[1.5px] border-dashed border-amber-500 text-xs font-bold text-amber-600 dark:text-amber-400"
            >
              ?
            </span>
          ) : (
            <span className="h-5 w-5" />
          )}
        </span>
      </button>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 필터 줄 */}
      <div className="flex flex-wrap items-center gap-2 border-b border-foreground/[0.08] px-5 py-2">
        <span className="text-xs font-bold uppercase tracking-widest text-slate-400">
          {t('milestone.features', { defaultValue: '피처' })}
        </span>
        {cards && (
          <span className="text-xs text-slate-500 tabular-nums">
            {t('milestone.taskCount', { defaultValue: '태스크 {{n}}', n: allTasks.length })}
          </span>
        )}
        <span className="hidden items-center sm:flex">
          <IconButton
            aria-label={t('common.previous', { defaultValue: '이전' })}
            onClick={() => page(-1)}
            disabled={!canLeft}
            className="!h-8 !w-8 !min-h-0 !min-w-0 rounded-lg text-slate-400 hover:bg-foreground/5 hover:text-foreground disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4" />
          </IconButton>
          <IconButton
            aria-label={t('common.next', { defaultValue: '다음' })}
            onClick={() => page(1)}
            disabled={!canRight}
            className="!h-8 !w-8 !min-h-0 !min-w-0 rounded-lg text-slate-400 hover:bg-foreground/5 hover:text-foreground disabled:opacity-30"
          >
            <ChevronRight className="h-4 w-4" />
          </IconButton>
        </span>
        <span className="ml-auto flex items-center gap-1.5">
          {filterChip('all', t('common.all', { defaultValue: '전체' }), blocks.length)}
          {filterChip(
            'late',
            t('milestone.statusOverdue', { defaultValue: '지연' }),
            lateCount,
            'text-amber-600 dark:text-amber-400',
          )}
          {filterChip(
            'unassigned',
            t('milestone.unassigned', { defaultValue: '미배정' }),
            unassignedCount,
          )}
        </span>
      </div>

      {/* 피처 블록 — 가로 나열 */}
      {cards === null ? (
        <div className="grid flex-1 place-items-center">
          <Loader2 className="h-6 w-6 animate-spin text-bridge-accent" />
        </div>
      ) : visible.length === 0 ? (
        <div className="grid flex-1 place-items-center px-6 text-center text-sm text-slate-400">
          {loadError
            ? t('milestone.workLoadFailed', { defaultValue: '작업 목록을 불러오지 못했어요.' })
            : blocks.length === 0
              ? t('milestone.noContainedWork', {
                  defaultValue: '배정된 태스크가 없습니다. 마일스톤 보드·태스크에서 배정하세요.',
                })
              : t('milestone.noFilteredTasks', { defaultValue: '조건에 맞는 태스크가 없어요.' })}
        </div>
      ) : (
        <div
          ref={stripRef}
          onScroll={updateNav}
          className="flex min-h-0 flex-1 snap-x snap-proximity items-start gap-3 overflow-x-auto overflow-y-hidden px-5 pb-4 pt-3 custom-scrollbar"
          style={{ scrollPaddingLeft: 20 }}
        >
          {visible.map(({ b, rows }, idx) => {
            const done = b.tasks.length > 0 && b.tasks.every((r) => r.status === 'done');
            const collapsed = done && filter === 'all' && !openDone.has(b.id);
            const late = b.tasks.filter((r) => r.late).length;
            const unassigned = b.tasks.filter((r) => r.unassigned).length;
            const spans = featureSpans[b.id] ?? [];
            const clickable = !!onOpenFeature && b.id !== NO_FEATURE;
            return (
              <motion.section
                key={b.id}
                initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(idx, 8) * 0.04 }}
                className="flex max-h-full shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-foreground/[0.08] bg-bridge-dark"
                style={{ width: collapsed ? 200 : BLOCK_W }}
              >
                {/* 헤더: 피처 색 틴트 + 아래 경계선이 곧 진행선 */}
                <div
                  className="relative shrink-0 pb-[3px]"
                  style={{ background: done ? undefined : tint(b.color, '1a', 10) }}
                >
                  <button
                    type="button"
                    onClick={() => clickable && onOpenFeature!(b.id)}
                    disabled={!clickable}
                    title={b.title}
                    className="group flex w-full items-center gap-2 px-3 pb-2 pt-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-bridge-accent/50 disabled:cursor-default"
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: b.color }}
                    />
                    <span className="min-w-0 flex-1 truncate text-sm font-bold text-foreground group-enabled:group-hover:text-bridge-accent">
                      {b.title}
                    </span>
                    {done && (
                      <span className="shrink-0 rounded-full bg-emerald-500/15 px-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        {t('milestone.statusCompleted', { defaultValue: '완료' })}
                      </span>
                    )}
                    <span className="shrink-0 text-xs tabular-nums text-slate-500">
                      {b.done}/{b.total}
                    </span>
                  </button>
                  {!collapsed && (late > 0 || unassigned > 0 || spans.length > 0) && (
                    <div className="flex flex-wrap gap-1 px-3 pb-2 pl-7">
                      {late > 0 && (
                        <span className="rounded-full bg-amber-500/15 px-1.5 text-xs font-bold text-amber-600 dark:text-amber-400">
                          {t('milestone.statusOverdue', { defaultValue: '지연' })} {late}
                        </span>
                      )}
                      {unassigned > 0 && (
                        <span className="rounded-full bg-slate-500/15 px-1.5 text-xs text-slate-500">
                          {t('milestone.unassigned', { defaultValue: '미배정' })} {unassigned}
                        </span>
                      )}
                      {spans.length > 0 && (
                        <span
                          className="max-w-full truncate rounded-full border border-dashed border-foreground/15 px-1.5 text-xs text-slate-500"
                          title={t('milestone.alsoIn', {
                            defaultValue: '{{list}}에도 걸쳐 있음',
                            list: spans.join(', '),
                          })}
                        >
                          ⇄ {spans.join(', ')}
                        </span>
                      )}
                    </div>
                  )}
                  <span
                    className="absolute inset-x-0 bottom-0 h-[3px]"
                    style={{
                      opacity: done ? 0.45 : 1,
                      background: `linear-gradient(90deg, ${b.color} ${b.pct}%, ${tint(b.color, '26', 15)} ${b.pct}%)`,
                    }}
                    aria-hidden
                  />
                </div>

                {collapsed ? (
                  <button
                    type="button"
                    onClick={() => setOpenDone((s) => new Set(s).add(b.id))}
                    className="px-3 py-2 text-left text-xs text-slate-500 transition-colors hover:text-bridge-accent"
                  >
                    {t('milestone.showTasks', {
                      defaultValue: '태스크 {{n}}개 보기',
                      n: b.tasks.length,
                    })}
                  </button>
                ) : (
                  <>
                    <div data-task-list className="min-h-0 overflow-y-auto p-1 custom-scrollbar">
                      {rows.length > 0 ? (
                        rows.map(renderTask)
                      ) : (
                        <p className="px-2 py-2 text-xs text-slate-500">
                          {t('milestone.noTasksInFeature', {
                            defaultValue: '아직 태스크가 없어요',
                          })}
                        </p>
                      )}
                    </div>
                    {canEdit && filter === 'all' && b.id !== NO_FEATURE && (
                      <div className="shrink-0 border-t border-foreground/[0.06] px-1 py-1">
                        {addingFor === b.id ? (
                          <input
                            autoFocus
                            value={newTitle}
                            disabled={creating}
                            onChange={(e) => setNewTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.nativeEvent.isComposing) return;
                              if (e.key === 'Enter') void submitTask(b.id);
                              if (e.key === 'Escape') {
                                e.stopPropagation();
                                setAddingFor(null);
                              }
                            }}
                            onBlur={() => !newTitle.trim() && setAddingFor(null)}
                            placeholder={t('milestone.newTaskPlaceholder', {
                              defaultValue: '태스크 이름 입력 후 Enter',
                            })}
                            className="w-full rounded-lg border border-foreground/10 bg-foreground/[0.03] px-2.5 py-1.5 text-sm text-foreground placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-bridge-accent/50 disabled:opacity-60"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setAddingFor(b.id);
                              setNewTitle('');
                            }}
                            className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-slate-400 transition-colors hover:bg-foreground/5 hover:text-bridge-accent"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {t('milestone.addTask', { defaultValue: '태스크' })}
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </motion.section>
            );
          })}
          <span className="w-2 shrink-0" aria-hidden />
        </div>
      )}
    </div>
  );
}
