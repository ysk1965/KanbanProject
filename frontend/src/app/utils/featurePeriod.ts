/**
 * 피처 기간 — 저장하지 않고 계산한다.
 *
 * 피처는 "무엇을"(범위)만 갖고, 시간축은 마일스톤·스프린트·태스크가 담당한다.
 * 규칙(위에서부터 처음 맞는 것):
 *   1. 날짜가 있는 하위 태스크 → 가장 이른 시작 ~ 가장 늦은 마감
 *   2. 연결된 마일스톤 → 가장 이른 시작 ~ 가장 늦은 끝
 *   3. 둘 다 없음 → 기간 없음(마일스톤 미배치)
 */

export type FeaturePeriodSource = 'tasks' | 'milestones' | 'none';

export interface FeaturePeriod {
  /** yyyy-MM-dd */
  start: string | null;
  /** yyyy-MM-dd */
  end: string | null;
  source: FeaturePeriodSource;
  /** 계산에 쓰인 날짜 있는 태스크 수 (source=tasks 일 때) */
  taskCount: number;
  /** 피처가 걸친 마일스톤 (시작일 순) — source 와 무관하게 채운다 */
  milestones: { id: string; title: string; start_date: string; end_date: string }[];
}

interface PeriodTask {
  feature_id?: string | null;
  start_date?: string | null;
  due_date?: string | null;
}

interface PeriodMilestone {
  id: string;
  title: string;
  start_date: string;
  end_date: string;
  features?: { id: string }[];
}

const ymd = (s: string | null | undefined): string | null => (s ? s.slice(0, 10) : null);

export function getFeaturePeriod(
  featureId: string,
  tasks: readonly PeriodTask[],
  milestones: readonly PeriodMilestone[] = [],
): FeaturePeriod {
  const linked = milestones
    .filter((m) => (m.features ?? []).some((f) => f.id === featureId))
    .filter((m) => m.start_date && m.end_date)
    .map((m) => ({
      id: m.id,
      title: m.title,
      start_date: ymd(m.start_date)!,
      end_date: ymd(m.end_date)!,
    }))
    .sort((a, b) => a.start_date.localeCompare(b.start_date) || a.id.localeCompare(b.id));

  let lo: string | null = null;
  let hi: string | null = null;
  let taskCount = 0;
  for (const t of tasks) {
    if (t.feature_id !== featureId) continue;
    const s = ymd(t.start_date);
    const e = ymd(t.due_date);
    if (!s && !e) continue;
    taskCount++;
    for (const d of [s, e]) {
      if (!d) continue;
      if (!lo || d < lo) lo = d;
      if (!hi || d > hi) hi = d;
    }
  }
  if (lo && hi) return { start: lo, end: hi, source: 'tasks', taskCount, milestones: linked };

  if (linked.length > 0) {
    const end = linked.reduce(
      (acc, m) => (m.end_date > acc ? m.end_date : acc),
      linked[0].end_date,
    );
    return {
      start: linked[0].start_date,
      end,
      source: 'milestones',
      taskCount: 0,
      milestones: linked,
    };
  }
  return { start: null, end: null, source: 'none', taskCount: 0, milestones: [] };
}

/** "M.d" 표기 — 날짜 문자열을 로컬 날짜로 해석(UTC 파싱으로 하루 밀리는 것 방지) */
export function formatPeriodDay(d: string): string {
  const [, m, day] = d.split('-').map(Number);
  return `${m}.${day}`;
}

/** "12.3 ~ 12.22" / 하루짜리는 "12.3" */
export function formatFeaturePeriod(p: FeaturePeriod): string | null {
  if (!p.start || !p.end) return null;
  return p.start === p.end
    ? formatPeriodDay(p.start)
    : `${formatPeriodDay(p.start)} ~ ${formatPeriodDay(p.end)}`;
}

/** "M3" / "M3→M4" 처럼 걸친 마일스톤 요약 (제목 그대로, 2개 이상이면 첫→끝) */
export function formatPeriodMilestones(p: FeaturePeriod): string | null {
  if (p.milestones.length === 0) return null;
  if (p.milestones.length === 1) return p.milestones[0].title;
  return `${p.milestones[0].title} → ${p.milestones[p.milestones.length - 1].title}`;
}
