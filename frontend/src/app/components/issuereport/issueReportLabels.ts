import type { IssueReportKind, IssueReportSeverity, IssueReportStatus } from '../../types';

export const KIND_LABEL: Record<IssueReportKind, string> = {
  BUG: '버그',
  IMPROVEMENT: '개선',
  QUESTION: '질문',
};

export const SEVERITY_LABEL: Record<IssueReportSeverity, string> = {
  HIGH: '긴급',
  NORMAL: '보통',
  LOW: '낮음',
};

/** 목록 왼쪽 점 색 */
export const SEVERITY_DOT: Record<IssueReportSeverity, string> = {
  HIGH: 'bg-rose-500',
  NORMAL: 'bg-amber-500',
  LOW: 'bg-slate-400',
};

/** 상태 뱃지 — 배경 /15, 텍스트만 dark: 분기 */
export const STATUS_BADGE: Record<IssueReportStatus, { label: string; className: string }> = {
  NEW: { label: '새 제보', className: 'bg-bridge-accent/15 text-bridge-accent' },
  ACCEPTED: {
    label: '태스크 전환',
    className: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  },
  MERGED: { label: '병합', className: 'bg-teal-500/15 text-teal-600 dark:text-teal-400' },
  SNOOZED: { label: '보류', className: 'bg-amber-500/15 text-amber-600 dark:text-amber-400' },
  DECLINED: { label: '반려', className: 'bg-slate-500/15 text-slate-600 dark:text-slate-400' },
};

/** apiClient 는 ApiError({code,message})를 throw 하므로 message 를 우선 꺼낸다 */
export function errMessage(e: unknown, fallback: string): string {
  if (e && typeof e === 'object' && 'message' in e) {
    const m = (e as { message?: unknown }).message;
    if (typeof m === 'string' && m) return m;
  }
  return fallback;
}
