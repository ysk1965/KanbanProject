import { useState, useEffect, useMemo, useRef, useCallback, useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  X,
  Flag,
  Plus,
  MoreHorizontal,
  Trash2,
  Loader2,
  AlertTriangle,
  Calendar as CalendarIcon,
  LayoutGrid,
} from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { ko } from 'date-fns/locale';
import { Calendar } from './ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { MotionModal } from './ui/MotionModal';
import { IconButton } from './ui/IconButton';
import { useEscClose } from '../hooks/useEscClose';
import type { Milestone, Feature, MilestoneFeatureInfo } from '../types';
import { getTodayDateString } from '../utils/dateUtils';
import { MilestoneTimeline, type TimelineDraft } from './milestone/MilestoneTimeline';
import { MilestoneFeatureStrip } from './milestone/MilestoneFeatureStrip';
import { MilestoneVersionChip } from './release/MilestoneVersionChip';
import { useMilestoneVersions } from '../hooks/useMilestoneVersions';
import {
  addDays,
  daysBetween,
  deriveMilestoneStatus,
  elapsedPercent,
  overlapsOf,
  periodText,
  type Span,
} from './milestone/milestoneTimelineUtils';

// 마일스톤 체크리스트 집계 — 응답에 없으면 피처 합산으로 폴백
function milestoneItemTotals(m: Milestone) {
  const feats = m.features ?? [];
  const sum = (pick: (f: MilestoneFeatureInfo) => number | undefined) =>
    feats.reduce((acc, f) => acc + (pick(f) ?? 0), 0);
  return {
    totalItems: m.total_items ?? sum((f) => f.total_items),
    completedItems: m.completed_items ?? sum((f) => f.completed_items),
  };
}

const ymd = (d: Date) => format(d, 'yyyy-MM-dd');
const fromYmd = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
};

type StartMode = 'after' | 'today';

interface MilestoneModalProps {
  isOpen: boolean;
  onClose: () => void;
  milestone?: Milestone | null;
  milestones: Milestone[];
  features: Feature[];
  featureMilestoneCountMap?: Record<string, number>;
  featurePrimaryMilestoneMap?: Record<string, string>;
  /** 선택된 마일스톤이 있으면 수정, 없으면 생성 (부모 규약) */
  onSave: (data: {
    title: string;
    description?: string;
    start_date: string;
    end_date: string;
    feature_ids?: string[];
  }) => Promise<void>;
  onDelete?: (milestoneId: string) => Promise<void>;
  onSelectMilestone: (milestone: Milestone | null) => void;
  /** 피처 블록 헤더 클릭 → 피처 상세 */
  onOpenFeature?: (featureId: string) => void;
  /** 태스크 줄 클릭 → 태스크 상세 */
  onOpenTask?: (taskId: string) => void;
  /** "콘솔 열기" → 마일스톤 콘솔 */
  onOpenConsole?: (milestoneId: string) => void;
  /** 피처 블록의 태스크 목록을 불러오는 데 필요 */
  boardId?: string;
  canEdit?: boolean;
}

export function MilestoneModal({
  isOpen,
  onClose,
  milestone,
  milestones,
  onSave,
  onDelete,
  onSelectMilestone,
  onOpenFeature,
  onOpenTask,
  onOpenConsole,
  boardId,
  canEdit = true,
}: MilestoneModalProps) {
  const { t } = useTranslation();
  const today = getTodayDateString();
  // 마일스톤 ↔ 출시 버전(1.01.02) — 제목 줄 버전 칩
  const milestoneVersions = useMilestoneVersions(isOpen ? boardId : undefined);

  // ── 생성 상태 ──
  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [startMode, setStartMode] = useState<StartMode>('after');
  const [weeks, setWeeks] = useState(4);
  const [customRange, setCustomRange] = useState<{ from?: Date; to?: Date } | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [popPos, setPopPos] = useState<{ left: number; top: number; arrow: number } | null>(null);
  // 생성 시작 직전에 보고 있던 마일스톤 — 생성 중엔 흐리게 보여 주고, 취소하면 돌아간다
  const prevRef = useRef<Milestone | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const draftRef = useRef<HTMLDivElement | null>(null);

  // ── 인라인 편집 상태 ──
  const [titleEditing, setTitleEditing] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const [descEditing, setDescEditing] = useState(false);
  const [descDraft, setDescDraft] = useState('');
  const [periodOpen, setPeriodOpen] = useState(false);
  const [periodRange, setPeriodRange] = useState<{ from?: Date; to?: Date } | undefined>();
  const [savingField, setSavingField] = useState(false);

  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Milestone | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [todayNonce, setTodayNonce] = useState(0);

  const sorted = useMemo(
    () =>
      [...milestones].sort((a, b) =>
        a.start_date < b.start_date ? -1 : a.start_date > b.start_date ? 1 : 0,
      ),
    [milestones],
  );

  // 열릴 때: 선택 없이 열렸으면 = 새 마일스톤 만들기
  useEffect(() => {
    if (!isOpen) return;
    prevRef.current = null;
    setCreateOpen(!milestone);
    setNewTitle('');
    setStartMode('after');
    setWeeks(4);
    setCustomRange(null);
    setMenuOpen(false);
    setDeleteTarget(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // 선택이 바뀌면 편집 중이던 것 정리
  useEffect(() => {
    setTitleEditing(false);
    setDescEditing(false);
    setPeriodOpen(false);
    setMenuOpen(false);
  }, [milestone?.id]);

  const shown: Milestone | null = milestone ?? (createOpen ? prevRef.current : null);

  // 현재(오늘 포함) 마일스톤 → 없으면 마지막
  const fallbackMilestone = useMemo(
    () =>
      sorted.find((m) => m.start_date.slice(0, 10) <= today && today <= m.end_date.slice(0, 10)) ??
      sorted[sorted.length - 1] ??
      null,
    [sorted, today],
  );

  const spans = useMemo<Span[]>(
    () =>
      sorted.map((m) => ({
        id: m.id,
        start: m.start_date.slice(0, 10),
        end: m.end_date.slice(0, 10),
      })),
    [sorted],
  );

  // ── 생성 초안 기간 ──
  const draft = useMemo<TimelineDraft | null>(() => {
    if (!createOpen) return null;
    let start: string;
    let end: string;
    if (customRange?.from && customRange?.to) {
      start = ymd(customRange.from);
      end = ymd(customRange.to);
    } else {
      const lastEnd = spans.reduce<string | null>(
        (acc, s) => (!acc || s.end > acc ? s.end : acc),
        null,
      );
      start = startMode === 'after' && lastEnd ? addDays(lastEnd, 1) : today;
      end = addDays(start, weeks * 7 - 1);
    }
    return { title: newTitle.trim(), start, end };
  }, [createOpen, customRange, spans, startMode, today, weeks, newTitle]);

  const draftOverlaps = useMemo(
    () => (draft ? overlapsOf({ id: '__draft__', start: draft.start, end: draft.end }, spans) : []),
    [draft, spans],
  );

  // 생성 팝오버를 초안 막대 바로 아래에 붙인다
  const placePopover = useCallback(() => {
    const wrap = wrapRef.current;
    const el = draftRef.current;
    if (!wrap) return;
    const wr = wrap.getBoundingClientRect();
    const popW = Math.min(340, wr.width - 24);
    if (!el) {
      setPopPos({ left: wr.width - popW - 12, top: 210, arrow: popW - 40 });
      return;
    }
    const r = el.getBoundingClientRect();
    const scroller = el.closest('.overflow-auto') as HTMLElement | null;
    const sr = scroller?.getBoundingClientRect() ?? wr;
    const cx = Math.max(sr.left + 24, Math.min(r.left + r.width / 2, sr.right - 24)) - wr.left;
    const left = Math.max(12, Math.min(cx - popW / 2, wr.width - popW - 12));
    const top = Math.min(r.bottom, sr.bottom) - wr.top + 10;
    setPopPos({ left, top, arrow: Math.max(16, Math.min(cx - left - 6, popW - 28)) });
  }, []);

  useLayoutEffect(() => {
    if (!createOpen) {
      setPopPos(null);
      return;
    }
    // 타임라인 스크롤 애니메이션이 끝난 뒤에도 한 번 더 맞춘다
    placePopover();
    const id = window.setTimeout(placePopover, 350);
    window.addEventListener('resize', placePopover);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('resize', placePopover);
    };
  }, [createOpen, draft?.start, draft?.end, placePopover]);

  // ── 생성 열기/닫기 ──
  const openCreate = () => {
    if (!canEdit) return;
    prevRef.current = milestone ?? prevRef.current;
    setNewTitle('');
    setStartMode('after');
    setWeeks(4);
    setCustomRange(null);
    setCreateOpen(true);
    // 부모 규약상 선택이 비어 있어야 onSave 가 "생성"으로 동작한다
    if (milestone) onSelectMilestone(null);
  };

  const cancelCreate = useCallback(() => {
    setCreateOpen(false);
    setCustomOpen(false);
    const back = prevRef.current ?? fallbackMilestone;
    prevRef.current = null;
    if (back) onSelectMilestone(back);
    else onClose();
  }, [fallbackMilestone, onSelectMilestone, onClose]);

  const submitCreate = async () => {
    if (!draft || !draft.title || isCreating) return;
    setIsCreating(true);
    try {
      await onSave({ title: draft.title, start_date: draft.start, end_date: draft.end });
      prevRef.current = null;
      setCreateOpen(false);
    } catch (error) {
      console.error('Failed to create milestone:', error);
      toast.error(t('milestone.saveFailed'));
    } finally {
      setIsCreating(false);
    }
  };

  // Esc: 위에 떠 있는 것부터 닫는다 (모달 자체보다 먼저)
  useEscClose(createOpen && !customOpen, cancelCreate);
  useEscClose(customOpen, () => setCustomOpen(false));
  useEscClose(periodOpen, () => setPeriodOpen(false));
  useEscClose(menuOpen, () => setMenuOpen(false));

  // ── 선택 ──
  const select = (m: Milestone) => {
    if (createOpen) {
      setCreateOpen(false);
      prevRef.current = null;
    }
    if (m.id !== milestone?.id) onSelectMilestone(m);
  };

  // ── 인라인 저장 (선택된 마일스톤 수정) ──
  const saveFields = async (patch: {
    title?: string;
    description?: string;
    start_date?: string;
    end_date?: string;
  }) => {
    if (!milestone) return;
    const next = {
      title: patch.title ?? milestone.title,
      description: patch.description ?? milestone.description ?? '',
      start_date: patch.start_date ?? milestone.start_date.slice(0, 10),
      end_date: patch.end_date ?? milestone.end_date.slice(0, 10),
    };
    if (
      next.title === milestone.title &&
      next.description === (milestone.description ?? '') &&
      next.start_date === milestone.start_date.slice(0, 10) &&
      next.end_date === milestone.end_date.slice(0, 10)
    ) {
      return;
    }
    setSavingField(true);
    try {
      await onSave({
        title: next.title,
        description: next.description.trim() || undefined,
        start_date: next.start_date,
        end_date: next.end_date,
      });
    } catch (error) {
      console.error('Failed to save milestone:', error);
      toast.error(t('milestone.saveFailed'));
    } finally {
      setSavingField(false);
    }
  };

  const commitTitle = () => {
    setTitleEditing(false);
    const v = titleDraft.trim();
    if (v && v !== milestone?.title) void saveFields({ title: v });
  };

  const commitDesc = () => {
    setDescEditing(false);
    if (descDraft !== (milestone?.description ?? '')) void saveFields({ description: descDraft });
  };

  useEscClose(titleEditing, () => setTitleEditing(false));
  useEscClose(descEditing, () => setDescEditing(false));

  const applyPeriod = (from: Date, to: Date) => {
    setPeriodOpen(false);
    void saveFields({ start_date: ymd(from), end_date: ymd(to) });
  };

  // ── 삭제 ──
  const confirmDelete = async () => {
    if (!onDelete || !deleteTarget) return;
    setIsDeleting(true);
    try {
      const deletedId = deleteTarget.id;
      await onDelete(deletedId);
      setDeleteTarget(null);
      if (milestone?.id === deletedId) {
        const next =
          sorted.find((m) => m.id !== deletedId && m.id === fallbackMilestone?.id) ??
          sorted.find((m) => m.id !== deletedId);
        onSelectMilestone(next ?? null);
        if (!next) setCreateOpen(true);
      }
    } catch (error) {
      console.error('Failed to delete milestone:', error);
      toast.error(t('milestone.deleteFailed'));
    } finally {
      setIsDeleting(false);
    }
  };

  const openFeature = (featureId: string) => {
    if (!onOpenFeature) return;
    onClose();
    onOpenFeature(featureId);
  };

  // 피처 id → 이 마일스톤 말고 걸쳐 있는 마일스톤 이름들
  const featureSpans = useMemo(() => {
    const map: Record<string, string[]> = {};
    if (!shown) return map;
    for (const m of sorted) {
      if (m.id === shown.id) continue;
      for (const f of m.features ?? []) (map[f.id] ||= []).push(m.title);
    }
    return map;
  }, [sorted, shown]);

  // ── 선택 마일스톤 파생 ──
  const info = useMemo(() => {
    if (!shown) return null;
    const start = shown.start_date.slice(0, 10);
    const end = shown.end_date.slice(0, 10);
    const status = deriveMilestoneStatus(shown, today);
    const pct = Math.round(shown.progress_percentage || 0);
    const elapsed = elapsedPercent(start, end, today);
    const totals = milestoneItemTotals(shown);
    const overlaps = overlapsOf({ id: shown.id, start, end }, spans).map((o) => ({
      ...o,
      other: sorted.find((m) => m.id === o.otherId),
    }));
    return { start, end, status, pct, elapsed, ...totals, overlaps };
  }, [shown, today, spans, sorted]);

  const dayPill = (() => {
    if (!shown || !info) return null;
    const { status, start, end } = info;
    if (status === 'done')
      return {
        text: t('milestone.statusCompleted', { defaultValue: '완료' }),
        cls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
      };
    if (status === 'todo')
      return {
        text: t('milestone.startsIn', {
          defaultValue: '{{n}}일 후 시작',
          n: daysBetween(today, start),
        }),
        cls: 'bg-slate-500/15 text-slate-500 dark:text-slate-400',
      };
    if (status === 'risk') {
      if (shown.is_default) return null;
      return {
        text: t('milestone.daysOverdue', {
          defaultValue: '{{n}}일 지남',
          n: daysBetween(end, today),
        }),
        cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
      };
    }
    const left = daysBetween(today, end);
    return {
      text: left === 0 ? 'D-DAY' : `D-${left}`,
      cls:
        info.elapsed - info.pct >= 10
          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
          : 'bg-bridge-accent/15 text-bridge-accent',
    };
  })();

  const chip = (active: boolean) =>
    `inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-bridge-accent/50 ${
      active
        ? 'border-bridge-accent/50 bg-bridge-accent/15 font-bold text-bridge-accent'
        : 'border-foreground/10 bg-foreground/[0.03] text-foreground hover:border-bridge-accent/40'
    }`;

  const presetChips = (onPick: (w: number) => void, activeWeeks: number | null) =>
    [2, 4, 6].map((w) => (
      <button key={w} type="button" onClick={() => onPick(w)} className={chip(activeWeeks === w)}>
        {t('milestone.presetWeeks', { defaultValue: '{{n}}주', n: w })}
      </button>
    ));

  // ── 렌더 ──────────────────────────────────────────────────
  const detail = shown && info && (
    <div className="shrink-0 px-5 pb-3 pt-4">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        {titleEditing ? (
          <input
            autoFocus
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'Enter') commitTitle();
            }}
            aria-label={t('milestone.titleLabel')}
            className="h-9 w-full max-w-sm rounded-xl border border-foreground/10 bg-foreground/[0.03] px-3 text-base font-bold text-foreground placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-bridge-accent/50"
          />
        ) : (
          <button
            type="button"
            disabled={!canEdit || !milestone}
            onClick={() => {
              setTitleDraft(shown.title);
              setTitleEditing(true);
            }}
            title={
              canEdit ? t('milestone.clickToEdit', { defaultValue: '클릭해서 수정' }) : undefined
            }
            className="-ml-1.5 min-w-0 max-w-full truncate rounded-lg px-1.5 py-0.5 text-left text-sm font-bold tracking-tight text-foreground transition-colors enabled:hover:bg-foreground/5 md:text-lg disabled:cursor-default"
          >
            {shown.title}
          </button>
        )}

        <Popover
          open={periodOpen}
          onOpenChange={(o) => {
            setPeriodOpen(o);
            if (o) setPeriodRange({ from: fromYmd(info.start), to: fromYmd(info.end) });
          }}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              disabled={!canEdit || !milestone}
              className="rounded-lg px-1.5 py-0.5 text-sm tabular-nums text-slate-500 transition-colors enabled:hover:bg-foreground/5 enabled:hover:text-foreground disabled:cursor-default"
            >
              {periodText(info.start, info.end, today)}
            </button>
          </PopoverTrigger>
          <PopoverContent
            className="w-auto border-foreground/10 bg-bridge-obsidian p-0"
            align="start"
          >
            <div className="flex flex-wrap items-center gap-1.5 border-b border-foreground/[0.08] px-3 py-2">
              {presetChips((w) => {
                const from = periodRange?.from ?? fromYmd(info.start);
                applyPeriod(from, fromYmd(addDays(ymd(from), w * 7 - 1)));
              }, null)}
            </div>
            <Calendar
              mode="range"
              selected={periodRange as never}
              onSelect={(range: { from?: Date; to?: Date } | undefined) => setPeriodRange(range)}
              numberOfMonths={2}
              locale={ko}
              className="text-foreground"
            />
            <div className="flex items-center justify-between gap-3 border-t border-foreground/[0.08] px-3 py-2">
              <span className="text-xs tabular-nums text-slate-500">
                {periodRange?.from
                  ? periodText(
                      ymd(periodRange.from),
                      ymd(periodRange.to ?? periodRange.from),
                      today,
                    )
                  : ''}
              </span>
              <button
                type="button"
                disabled={!periodRange?.from || !periodRange?.to}
                onClick={() =>
                  periodRange?.from &&
                  periodRange.to &&
                  applyPeriod(periodRange.from, periodRange.to)
                }
                className="rounded-lg bg-bridge-accent px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-bridge-accent/90 disabled:opacity-40"
              >
                {t('milestone.apply', { defaultValue: '적용' })}
              </button>
            </div>
          </PopoverContent>
        </Popover>

        {dayPill && (
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${dayPill.cls}`}
          >
            {dayPill.text}
          </span>
        )}
        {boardId && milestone && (
          <MilestoneVersionChip
            boardId={boardId}
            milestoneId={milestone.id}
            versions={milestoneVersions.byMilestone[milestone.id] ?? []}
            allVersions={milestoneVersions.versions}
            canEdit={canEdit}
            onSave={(inputs) => milestoneVersions.save(milestone.id, inputs)}
          />
        )}
        {shown.is_default && (
          <span className="rounded-full bg-slate-500/15 px-2 py-0.5 text-xs font-bold text-slate-500">
            {t('milestone.statusDefault', { defaultValue: '기본' })}
          </span>
        )}
        {info.overlaps.map(
          (o) =>
            o.other && (
              <button
                key={o.otherId}
                type="button"
                onClick={() => select(o.other!)}
                title={t('milestone.goToMilestone', { defaultValue: '이 마일스톤으로 이동' })}
                className="rounded-full border border-dashed border-amber-500/60 px-2 py-0.5 text-xs text-amber-600 transition-colors hover:bg-amber-500/15 dark:text-amber-400"
              >
                {t('milestone.overlapWith', {
                  defaultValue: '{{title}}과(와) {{days}}일 겹침',
                  title: o.other.title,
                  days: o.days,
                })}
              </button>
            ),
        )}
        {savingField && <Loader2 className="h-4 w-4 animate-spin text-bridge-accent" />}

        <span className="ml-auto flex items-center gap-1">
          {onOpenConsole && milestone && (
            <button
              type="button"
              onClick={() => onOpenConsole(milestone.id)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-foreground/10 bg-foreground/5 px-3 py-1.5 text-xs font-bold text-foreground transition-all hover:bg-foreground/10"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              {t('milestone.openConsole', { defaultValue: '콘솔 열기' })}
            </button>
          )}
          {onDelete && canEdit && milestone && (
            <span className="relative">
              <IconButton
                onClick={() => setMenuOpen((v) => !v)}
                aria-label={t('common.more', { defaultValue: '더보기' })}
                aria-expanded={menuOpen}
                className="!h-9 !w-9 !min-h-0 !min-w-0 rounded-lg text-slate-400 hover:bg-foreground/5 hover:text-foreground"
              >
                <MoreHorizontal className="h-4 w-4" />
              </IconButton>
              {menuOpen && (
                <>
                  <span
                    className="fixed inset-0 z-10"
                    onClick={() => setMenuOpen(false)}
                    aria-hidden
                  />
                  <span className="absolute right-0 top-10 z-20 w-36 rounded-xl border border-foreground/10 bg-bridge-obsidian p-1 shadow-2xl">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setDeleteTarget(milestone);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-red-500 transition-colors hover:bg-red-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {t('common.delete')}
                    </button>
                  </span>
                </>
              )}
            </span>
          )}
        </span>
      </div>

      {/* 설명 — 클릭해서 바로 수정 */}
      {descEditing ? (
        <textarea
          autoFocus
          value={descDraft}
          onChange={(e) => setDescDraft(e.target.value)}
          onBlur={commitDesc}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') commitDesc();
          }}
          rows={2}
          placeholder={t('milestone.descriptionPlaceholder')}
          className="mt-1 w-full resize-none rounded-xl border border-foreground/10 bg-foreground/[0.03] p-2.5 text-sm text-foreground placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-bridge-accent/50"
        />
      ) : shown.description || (canEdit && milestone) ? (
        <button
          type="button"
          disabled={!canEdit || !milestone}
          onClick={() => {
            setDescDraft(shown.description ?? '');
            setDescEditing(true);
          }}
          className={`-ml-1.5 mt-0.5 block max-w-full truncate rounded-lg px-1.5 py-0.5 text-left text-sm transition-colors enabled:hover:bg-foreground/5 disabled:cursor-default ${
            shown.description ? 'text-slate-500 dark:text-slate-400' : 'text-slate-400'
          }`}
        >
          {shown.description || `+ ${t('milestone.addDescription', { defaultValue: '설명 추가' })}`}
        </button>
      ) : null}

      {/* 진행률 — 체크리스트 기준, 오늘 경과 위치를 눈금으로 */}
      <div className="mt-3">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="text-foreground">
            {t('milestone.checklistLabel', { defaultValue: '체크리스트' })}{' '}
            <b className="font-bold">{info.pct}%</b>{' '}
            <span className="text-xs tabular-nums text-slate-500">
              {info.completedItems}/{info.totalItems}
            </span>
          </span>
          {info.status === 'current' && (
            <span
              className={`text-xs ${
                info.elapsed - info.pct >= 10
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-500'
              }`}
            >
              {info.elapsed - info.pct >= 10
                ? t('milestone.elapsedBehind', {
                    defaultValue: '기간 {{elapsed}}% 지남 · {{gap}}%p 뒤처짐',
                    elapsed: info.elapsed,
                    gap: info.elapsed - info.pct,
                  })
                : t('milestone.elapsedOnly', {
                    defaultValue: '기간 {{elapsed}}% 지남',
                    elapsed: info.elapsed,
                  })}
            </span>
          )}
        </div>
        <div className="relative mt-1.5 h-2 rounded-full bg-foreground/10">
          <span
            className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-bridge-secondary to-bridge-accent"
            style={{ width: `${info.pct}%` }}
          />
          {info.status === 'current' && (
            <span
              className="absolute -bottom-1 -top-1 w-0.5 rounded-full bg-rose-500"
              style={{ left: `${info.elapsed}%` }}
              aria-hidden
            />
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <MotionModal
        open={isOpen}
        onClose={onClose}
        aria-label={t('milestone.manageTitle', '마일스톤 관리')}
        className="sm:max-w-6xl h-[min(760px,92dvh)] bg-bridge-dark p-0 overflow-hidden flex flex-col"
      >
        <div ref={wrapRef} className="relative flex h-full min-h-0 flex-col">
          <div className="h-[2px] shrink-0 bg-gradient-to-r from-bridge-accent/60 via-bridge-secondary/40 to-transparent" />

          {/* 헤더 */}
          <div className="flex shrink-0 items-center gap-2 px-5 py-2.5">
            <Flag className="h-5 w-5 text-bridge-accent" />
            <h2 className="text-sm font-bold tracking-tight text-foreground md:text-lg">
              {t('milestone.modalTitle', { defaultValue: '마일스톤' })}
            </h2>
            <span className="flex-1" />
            {sorted.length > 0 && (
              <button
                type="button"
                onClick={() => setTodayNonce((n) => n + 1)}
                className="rounded-lg px-2.5 py-1.5 text-xs text-slate-400 transition-colors hover:bg-foreground/5 hover:text-foreground"
              >
                {t('milestone.scrollToToday', { defaultValue: '오늘로' })}
              </button>
            )}
            {canEdit && (
              <button
                type="button"
                onClick={openCreate}
                disabled={createOpen}
                className="inline-flex items-center gap-1.5 rounded-xl border border-foreground/10 bg-foreground/5 px-3 py-1.5 text-xs font-bold text-foreground transition-all hover:bg-foreground/10 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                {t('milestone.new', '새 마일스톤')}
              </button>
            )}
            <IconButton
              onClick={onClose}
              aria-label={t('common.close', { defaultValue: '닫기' })}
              className="text-slate-400 hover:text-foreground"
            >
              <X className="h-5 w-5" />
            </IconButton>
          </div>

          {/* 타임라인 */}
          {(sorted.length > 0 || draft) && (
            <div className="shrink-0 border-b border-foreground/[0.08] px-5 pb-2">
              <MilestoneTimeline
                milestones={sorted}
                selectedId={milestone?.id ?? null}
                today={today}
                draft={draft}
                draftRef={draftRef}
                onSelect={select}
                scrollToTodayNonce={todayNonce}
                onScroll={createOpen ? placePopover : undefined}
              />
            </div>
          )}

          {/* 상세 */}
          <div
            className={`flex min-h-0 flex-1 flex-col transition-opacity ${
              createOpen ? 'pointer-events-none opacity-35' : ''
            }`}
            aria-hidden={createOpen || undefined}
          >
            {shown ? (
              <>
                {detail}
                {boardId && (
                  <MilestoneFeatureStrip
                    boardId={boardId}
                    milestone={shown}
                    today={today}
                    canEdit={canEdit}
                    featureSpans={featureSpans}
                    onOpenFeature={onOpenFeature ? openFeature : undefined}
                    onOpenTask={onOpenTask}
                  />
                )}
              </>
            ) : (
              <div className="grid flex-1 place-items-center px-6 text-center text-sm text-slate-400">
                {sorted.length === 0
                  ? t('milestone.emptyBoard', {
                      defaultValue: '아직 마일스톤이 없어요. 첫 마일스톤을 만들어 보세요.',
                    })
                  : t('milestone.selectPrompt', {
                      defaultValue: '타임라인에서 마일스톤을 선택하세요.',
                    })}
              </div>
            )}
          </div>

          {/* 새 마일스톤 팝오버 — 초안 막대 아래 */}
          {createOpen && popPos && draft && (
            <div
              role="dialog"
              aria-label={t('milestone.new', '새 마일스톤')}
              className="absolute z-30 rounded-2xl border border-foreground/10 bg-bridge-obsidian p-4 shadow-2xl"
              style={{ left: popPos.left, top: popPos.top, width: 'min(340px, calc(100% - 24px))' }}
            >
              <span
                className="absolute -top-[7px] h-3 w-3 rotate-45 border-l border-t border-foreground/10 bg-bridge-obsidian"
                style={{ left: popPos.arrow }}
                aria-hidden
              />
              <input
                autoFocus
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === 'Enter') void submitCreate();
                }}
                placeholder={t('milestone.namePlaceholder', { defaultValue: '마일스톤 이름' })}
                aria-label={t('milestone.titleLabel')}
                className="w-full rounded-xl border border-foreground/10 bg-foreground/[0.03] px-3 py-2.5 text-sm text-foreground placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-bridge-accent/50"
              />
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="w-8 shrink-0 text-xs text-slate-500">
                  {t('milestone.startLabel', { defaultValue: '시작' })}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCustomRange(null);
                    setStartMode('after');
                  }}
                  disabled={spans.length === 0}
                  className={`${chip(!customRange && startMode === 'after' && spans.length > 0)} disabled:opacity-40`}
                >
                  {t('milestone.startAfterLast', { defaultValue: '마지막 다음 날' })}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCustomRange(null);
                    setStartMode('today');
                  }}
                  className={chip(!customRange && (startMode === 'today' || spans.length === 0))}
                >
                  {t('milestone.startToday', { defaultValue: '오늘' })}
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="w-8 shrink-0 text-xs text-slate-500">
                  {t('milestone.durationLabel', { defaultValue: '기간' })}
                </span>
                {presetChips(
                  (w) => {
                    setCustomRange(null);
                    setWeeks(w);
                  },
                  customRange ? null : weeks,
                )}
                <Popover open={customOpen} onOpenChange={setCustomOpen}>
                  <PopoverTrigger asChild>
                    <button type="button" className={chip(!!customRange)}>
                      <CalendarIcon className="h-3 w-3" />
                      {t('milestone.pickDates', { defaultValue: '날짜' })}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    className="z-[60] w-auto border-foreground/10 bg-bridge-obsidian p-0"
                    align="end"
                  >
                    <Calendar
                      mode="range"
                      selected={(customRange ?? undefined) as never}
                      onSelect={(range: { from?: Date; to?: Date } | undefined) => {
                        if (!range?.from) return;
                        setCustomRange({ from: range.from, to: range.to ?? range.from });
                        if (range.to && ymd(range.from) !== ymd(range.to)) setCustomOpen(false);
                      }}
                      numberOfMonths={2}
                      locale={ko}
                      className="text-foreground"
                    />
                  </PopoverContent>
                </Popover>
              </div>
              <div className="mt-3 text-xs">
                <span className="font-bold tabular-nums text-foreground">
                  {periodText(draft.start, draft.end, today)}
                </span>
                <span className="text-slate-500">
                  {' · '}
                  {t('milestone.dayCount', {
                    defaultValue: '{{n}}일',
                    n: daysBetween(draft.start, draft.end) + 1,
                  })}
                </span>
                {draftOverlaps.length > 0 && (
                  <div className="mt-1 flex items-start gap-1 text-amber-600 dark:text-amber-400">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                    <span>
                      {t('milestone.overlapAllowed', {
                        defaultValue: '{{list}}와 겹쳐요 · 그대로 만들 수 있어요',
                        list: draftOverlaps
                          .map((o) => {
                            const m = sorted.find((x) => x.id === o.otherId);
                            return `${m?.title ?? ''} ${t('milestone.dayCount', { defaultValue: '{{n}}일', n: o.days })}`;
                          })
                          .join(', '),
                      })}
                    </span>
                  </div>
                )}
              </div>
              <div className="mt-4 flex items-center justify-between gap-2">
                <span className="hidden text-xs text-slate-500 sm:inline">
                  {t('milestone.createKeys', { defaultValue: 'Enter 만들기 · Esc 취소' })}
                </span>
                <span className="ml-auto flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={cancelCreate}
                    className="rounded-lg px-3 py-1.5 text-xs font-bold text-slate-400 transition-colors hover:bg-foreground/5 hover:text-foreground"
                  >
                    {t('common.cancel', { defaultValue: '취소' })}
                  </button>
                  <button
                    type="button"
                    onClick={() => void submitCreate()}
                    disabled={!draft.title || isCreating}
                    title={
                      !draft.title
                        ? t('milestone.nameRequired', { defaultValue: '이름을 입력하세요' })
                        : undefined
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-bridge-accent px-4 py-1.5 text-xs font-bold text-white transition-all hover:bg-bridge-accent/90 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {isCreating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {t('milestone.create', { defaultValue: '만들기' })}
                  </button>
                </span>
              </div>
            </div>
          )}
        </div>
      </MotionModal>

      {/* 삭제 확인 */}
      <MotionModal
        open={!!deleteTarget}
        onClose={() => (isDeleting ? undefined : setDeleteTarget(null))}
        aria-label={t('common.delete')}
        className="sm:max-w-sm bg-bridge-obsidian p-0 overflow-hidden flex flex-col"
      >
        <div className="px-5 pb-4 pt-5">
          <h3 className="text-sm font-bold text-foreground">
            {t('milestone.deleteTitle', { defaultValue: '마일스톤을 삭제할까요?' })}
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            <span className="font-medium text-foreground">{deleteTarget?.title}</span>
            {' — '}
            {t('milestone.deleteConfirm')}
            {(deleteTarget?.features?.length ?? 0) > 0 && (
              <>
                {' '}
                {t('milestone.deleteFeaturesHint', {
                  defaultValue: '피처 {{n}}개의 마일스톤 배정이 해제됩니다.',
                  n: deleteTarget?.features?.length ?? 0,
                })}
              </>
            )}
          </p>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-foreground/[0.08] px-5 py-3">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            disabled={isDeleting}
            className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-400 transition-colors hover:bg-foreground/5 hover:text-foreground"
          >
            {t('common.cancel', { defaultValue: '취소' })}
          </button>
          <button
            type="button"
            onClick={() => void confirmDelete()}
            disabled={isDeleting}
            className="inline-flex items-center gap-2 rounded-lg bg-red-500 px-4 py-1.5 text-xs font-bold text-white transition-colors hover:bg-red-500/90 disabled:opacity-50"
          >
            {isDeleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {t('common.delete')}
          </button>
        </div>
      </MotionModal>
    </>
  );
}
