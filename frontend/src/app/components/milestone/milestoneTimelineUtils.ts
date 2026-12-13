// 마일스톤 관리 모달 공용 — 날짜·상태·타임라인 배치 계산
// 날짜는 모두 'yyyy-MM-dd' 문자열로 다루고, 계산은 UTC 자정 정수로 해서 타임존 영향을 받지 않는다.

const DAY_MS = 86400000;

export type MilestoneStatus = 'done' | 'current' | 'risk' | 'todo';

/** 'yyyy-MM-dd'(또는 ISO) → UTC 자정 ms */
export function dateToNum(s: string): number {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/** UTC 자정 ms → 'yyyy-MM-dd' */
export function numToDate(n: number): string {
  const d = new Date(n);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${d.getUTCFullYear()}-${mm}-${dd}`;
}

export function addDays(s: string, days: number): string {
  return numToDate(dateToNum(s) + days * DAY_MS);
}

/** b - a (일) */
export function daysBetween(a: string, b: string): number {
  return Math.round((dateToNum(b) - dateToNum(a)) / DAY_MS);
}

/** 'M/d' 표기 — 해가 다르면 'yy.M/d' */
export function shortDate(s: string, refYear?: number): string {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return refYear !== undefined && y !== refYear ? `'${String(y).slice(2)} ${m}/${d}` : `${m}/${d}`;
}

/** 기간 표기 — 시작은 올해와 다를 때, 끝은 시작과 해가 다를 때만 연도를 붙인다 */
export function periodText(start: string, end: string, today: string): string {
  const ty = Number(today.slice(0, 4));
  const sy = Number(start.slice(0, 4));
  return `${shortDate(start, ty)} – ${shortDate(end, sy)}`;
}

export function deriveMilestoneStatus(
  m: { start_date: string; end_date: string; progress_percentage: number },
  today: string,
): MilestoneStatus {
  if (m.progress_percentage >= 100) return 'done';
  if (m.start_date.slice(0, 10) > today) return 'todo';
  if (m.end_date.slice(0, 10) < today) return 'risk';
  return 'current';
}

/** 기간 경과율(%) — 시작 전 0, 종료 후 100 */
export function elapsedPercent(start: string, end: string, today: string): number {
  const s = dateToNum(start);
  const e = dateToNum(end) + DAY_MS; // 종료일 포함
  const t = dateToNum(today);
  if (e <= s) return t >= s ? 100 : 0;
  return Math.max(0, Math.min(100, Math.round(((t - s) / (e - s)) * 100)));
}

// ── 타임라인 배치 ─────────────────────────────────────────

export interface Span {
  id: string;
  start: string;
  end: string;
}

/**
 * 겹치면 아래 줄로 — 시작일 순으로 훑으며 비어 있는 가장 위 줄에 넣는다.
 * 반환: id → 줄 번호(0부터)
 */
export function assignLanes(spans: Span[]): Record<string, number> {
  const sorted = [...spans].sort((a, b) =>
    a.start < b.start ? -1 : a.start > b.start ? 1 : a.end < b.end ? -1 : 1,
  );
  const laneEnds: string[] = [];
  const out: Record<string, number> = {};
  for (const s of sorted) {
    let lane = laneEnds.findIndex((end) => end < s.start);
    if (lane < 0) {
      lane = laneEnds.length;
      laneEnds.push(s.end);
    } else {
      laneEnds[lane] = s.end;
    }
    out[s.id] = lane;
  }
  return out;
}

export interface Overlap {
  otherId: string;
  start: string;
  end: string;
  days: number;
}

/** target 과 겹치는 다른 구간들 */
export function overlapsOf(target: Span, spans: Span[]): Overlap[] {
  const out: Overlap[] = [];
  for (const o of spans) {
    if (o.id === target.id) continue;
    const s = target.start > o.start ? target.start : o.start;
    const e = target.end < o.end ? target.end : o.end;
    if (s <= e) out.push({ otherId: o.id, start: s, end: e, days: daysBetween(s, e) + 1 });
  }
  return out;
}

/** 월 단위 눈금 — 한 달을 같은 폭으로 그리는 좌표계 */
export interface MonthScale {
  months: { key: string; year: number; month: number; x: number }[];
  width: number;
  x: (date: string) => number; // 그 날 시작 지점
  xEnd: (date: string) => number; // 그 날 끝 지점
}

export function buildMonthScale(from: string, to: string, monthPx: number): MonthScale {
  const fy = Number(from.slice(0, 4));
  const fm = Number(from.slice(5, 7)) - 1;
  const ty = Number(to.slice(0, 4));
  const tm = Number(to.slice(5, 7)) - 1;
  const count = (ty - fy) * 12 + (tm - fm) + 1;
  const months = Array.from({ length: count }, (_, i) => {
    const y = fy + Math.floor((fm + i) / 12);
    const m = (fm + i) % 12;
    return { key: `${y}-${m}`, year: y, month: m + 1, x: i * monthPx };
  });
  const x = (date: string) => {
    const y = Number(date.slice(0, 4));
    const m = Number(date.slice(5, 7)) - 1;
    const d = Number(date.slice(8, 10));
    const idx = (y - fy) * 12 + (m - fm);
    const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return (idx + (d - 1) / dim) * monthPx;
  };
  return { months, width: count * monthPx, x, xEnd: (date: string) => x(addDays(date, 1)) };
}
