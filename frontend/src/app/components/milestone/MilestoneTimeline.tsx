import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Milestone } from '../../types';
import {
  addDays,
  assignLanes,
  buildMonthScale,
  deriveMilestoneStatus,
  overlapsOf,
  periodText,
  type MilestoneStatus,
  type Span,
} from './milestoneTimelineUtils';

const MONTH_PX = 120;
const LANE_H = 40;
const LANE_GAP = 6;
const AXIS_H = 22;
const MIN_MONTHS = 10;

// 상태별 막대 채움 색 (진행률 만큼 옅게 채운다)
const FILL: Record<MilestoneStatus, string> = {
  done: 'bg-emerald-500/15',
  current: 'bg-bridge-accent/15',
  risk: 'bg-amber-500/15',
  todo: '',
};
const PCT_TEXT: Record<MilestoneStatus, string> = {
  done: 'text-emerald-600 dark:text-emerald-400',
  current: 'text-slate-500',
  risk: 'text-amber-600 dark:text-amber-400',
  todo: 'text-slate-500',
};

const HATCH = {
  backgroundImage:
    'repeating-linear-gradient(-45deg, rgba(217,119,6,0.22) 0 4px, transparent 4px 8px)',
};

export interface TimelineDraft {
  title: string;
  start: string;
  end: string;
}

interface Props {
  milestones: Milestone[];
  selectedId: string | null;
  today: string;
  draft?: TimelineDraft | null;
  onSelect: (m: Milestone) => void;
  /** 값이 바뀔 때마다 오늘 위치로 스크롤 */
  scrollToTodayNonce?: number;
  /** 생성 팝오버 위치 계산용 — 초안 막대 DOM */
  draftRef?: React.Ref<HTMLDivElement>;
  /** 타임라인 가로 스크롤 시 (생성 팝오버 재배치용) */
  onScroll?: () => void;
}

export function MilestoneTimeline({
  milestones,
  selectedId,
  today,
  draft,
  onSelect,
  scrollToTodayNonce = 0,
  draftRef,
  onScroll,
}: Props) {
  const { t, i18n } = useTranslation();
  const monthName = (y: number, m: number) =>
    new Intl.DateTimeFormat(i18n.language, { month: 'short', timeZone: 'UTC' }).format(
      new Date(Date.UTC(y, m - 1, 1)),
    );
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [scrollLeft, setScrollLeft] = useState(0);
  const rafRef = useRef<number | null>(null);

  const spans = useMemo<Span[]>(() => {
    const s: Span[] = milestones.map((m) => ({
      id: m.id,
      start: m.start_date.slice(0, 10),
      end: m.end_date.slice(0, 10),
    }));
    if (draft) s.push({ id: '__draft__', start: draft.start, end: draft.end });
    return s;
  }, [milestones, draft]);

  const lanes = useMemo(() => assignLanes(spans), [spans]);
  const laneCount = Math.max(1, ...Object.values(lanes).map((l) => l + 1));

  const scale = useMemo(() => {
    let from = today;
    let to = today;
    for (const s of spans) {
      if (s.start < from) from = s.start;
      if (s.end > to) to = s.end;
    }
    // 앞뒤 여유: 끝쪽은 새 마일스톤이 들어갈 자리로 한 달 이상
    to = addDays(to, 40);
    const sc = buildMonthScale(from, to, MONTH_PX);
    if (sc.months.length < MIN_MONTHS) {
      const extra = MIN_MONTHS - sc.months.length;
      return buildMonthScale(from, addDays(to, extra * 31), MONTH_PX);
    }
    return sc;
  }, [spans, today]);

  const scrollToX = (px: number, smooth = true) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({
      left: Math.max(0, px - el.clientWidth * 0.35),
      behavior: smooth ? 'smooth' : 'auto',
    });
  };

  // 처음 열릴 때: 선택 마일스톤(없으면 오늘) 위치로
  const didInitRef = useRef(false);
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;
    const sel = spans.find((s) => s.id === selectedId);
    scrollToX(sel ? scale.x(sel.start) + 60 : scale.x(today), false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 선택이 바뀌면 화면 밖일 때만 따라간다
  useEffect(() => {
    const el = scrollRef.current;
    const sel = spans.find((s) => s.id === selectedId);
    if (!el || !sel) return;
    const l = scale.x(sel.start);
    const r = scale.xEnd(sel.end);
    if (r < el.scrollLeft + 40 || l > el.scrollLeft + el.clientWidth - 80) scrollToX(l + 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  // 초안 기간이 바뀌면 초안 막대로
  useEffect(() => {
    if (draft) scrollToX(scale.x(draft.start) + 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft?.start, draft?.end]);

  useEffect(() => {
    if (scrollToTodayNonce > 0) scrollToX(scale.x(today));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollToTodayNonce]);

  useEffect(
    () => () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  const handleScroll = () => {
    onScroll?.();
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      setScrollLeft(scrollRef.current?.scrollLeft ?? 0);
    });
  };

  const todayX = scale.x(today);
  const lanesH = laneCount * (LANE_H + LANE_GAP);
  const todayYear = Number(today.slice(0, 4));

  const renderSeg = (span: Span) => {
    const isDraft = span.id === '__draft__';
    const m = isDraft ? null : milestones.find((x) => x.id === span.id);
    if (!isDraft && !m) return null;
    const left = scale.x(span.start);
    const width = scale.xEnd(span.end) - left;
    const top = (lanes[span.id] ?? 0) * (LANE_H + LANE_GAP);
    const title = isDraft ? draft!.title || t('milestone.new', '새 마일스톤') : m!.title;
    // 왼쪽이 화면 밖으로 잘리면 이름을 보이는 쪽으로 밀어 준다
    const nameShift = Math.max(0, Math.min(scrollLeft - left, width - 150));
    const ov = overlapsOf(span, spans);
    const segStyle = { left: left + 2, width: Math.max(24, width - 4), top, height: LANE_H };

    if (isDraft) {
      return (
        <div
          key="__draft__"
          ref={draftRef}
          className="absolute z-[1] flex items-center overflow-hidden rounded-xl border-[1.5px] border-dashed border-bridge-accent/70 bg-bridge-accent/[0.08] px-2.5"
          style={segStyle}
          aria-hidden
        >
          <span
            className="truncate text-xs font-bold text-bridge-accent"
            style={{ transform: nameShift ? `translateX(${nameShift}px)` : undefined }}
          >
            {title}
          </span>
        </div>
      );
    }

    const ms = m!;
    const status = deriveMilestoneStatus(ms, today);
    const pct = Math.max(0, Math.min(100, ms.progress_percentage || 0));
    const isSel = ms.id === selectedId;
    return (
      <button
        key={ms.id}
        type="button"
        onClick={() => onSelect(ms)}
        aria-pressed={isSel}
        aria-label={`${ms.title}, ${periodText(span.start, span.end, today)}, ${pct}%`}
        title={`${ms.title} · ${periodText(span.start, span.end, today)}`}
        className={`absolute flex items-center gap-2 overflow-hidden rounded-xl border px-2.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-bridge-accent/50 ${
          isSel
            ? 'z-[1] border-bridge-accent bg-bridge-dark shadow-[0_0_0_3px_rgba(99,102,241,0.15)]'
            : status === 'risk'
              ? 'border-amber-500/40 bg-foreground/[0.03] hover:border-amber-500/70'
              : 'border-foreground/10 bg-foreground/[0.03] hover:border-bridge-accent/40'
        }`}
        style={segStyle}
      >
        <span
          className={`absolute inset-y-0 left-0 ${FILL[status]}`}
          style={{ width: `${pct}%` }}
        />
        {ov.map((o) => (
          <span
            key={o.otherId}
            className="pointer-events-none absolute inset-y-0"
            style={{
              left: scale.x(o.start) - left - 2,
              width: scale.xEnd(o.end) - scale.x(o.start),
              ...HATCH,
            }}
          />
        ))}
        <span
          className="relative flex min-w-0 flex-1 items-center gap-1.5"
          style={{ transform: nameShift ? `translateX(${nameShift}px)` : undefined }}
        >
          <span className="truncate text-xs font-bold text-foreground">{ms.title}</span>
          {ms.is_default && (
            <span className="shrink-0 rounded-full bg-slate-500/15 px-1.5 text-xs font-medium text-slate-500">
              {t('milestone.statusDefault', { defaultValue: '기본' })}
            </span>
          )}
        </span>
        <span className={`relative shrink-0 text-xs tabular-nums ${PCT_TEXT[status]}`}>{pct}%</span>
      </button>
    );
  };

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      className="relative h-[150px] overflow-auto custom-scrollbar"
      role="group"
      aria-label={t('milestone.timelineAria', { defaultValue: '마일스톤 타임라인' })}
    >
      <div className="relative" style={{ width: scale.width, minHeight: '100%' }}>
        {/* 월 눈금 (세로 스크롤해도 위에 고정) */}
        <div className="sticky top-0 z-[2] bg-bridge-dark" style={{ height: AXIS_H }}>
          {scale.months.map((mo) => (
            <span
              key={mo.key}
              className="absolute top-0 h-full whitespace-nowrap border-l border-foreground/10 pl-1.5 text-xs text-slate-400"
              style={{ left: mo.x }}
            >
              {mo.month === 1 || mo.year !== todayYear
                ? t('milestone.yearMonth', {
                    defaultValue: '{{y}}년 {{m}}월',
                    y: mo.year,
                    m: mo.month,
                    name: monthName(mo.year, mo.month),
                  })
                : t('milestone.monthOnly', {
                    defaultValue: '{{m}}월',
                    m: mo.month,
                    name: monthName(mo.year, mo.month),
                  })}
            </span>
          ))}
          <span
            className="absolute top-0 z-[3] whitespace-nowrap rounded bg-bridge-dark px-1 text-xs font-bold text-rose-500 dark:text-rose-400"
            style={{ left: todayX + 3 }}
          >
            {t('milestone.todayLabel', { defaultValue: '오늘' })}
          </span>
        </div>

        <div className="relative mt-2 pb-2" style={{ height: lanesH }}>
          {scale.months.map((mo) => (
            <span
              key={mo.key}
              className="pointer-events-none absolute inset-y-0 border-l border-dashed border-foreground/[0.08]"
              style={{ left: mo.x }}
              aria-hidden
            />
          ))}
          {spans.map(renderSeg)}
        </div>

        {/* 오늘 선 */}
        <span
          className="pointer-events-none absolute bottom-0 top-0 z-[2] border-l-2 border-rose-500/80"
          style={{ left: todayX }}
          aria-hidden
        />
      </div>
    </div>
  );
}
