import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRightCircle,
  ExternalLink,
  GitMerge,
  Inbox,
  Loader2,
  Moon,
  Plus,
  RotateCcw,
  Slack,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { issueReportAPI } from '../../utils/api';
import { formatDateTime, formatRelativeTime } from '../../utils/dateUtils';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import type { Feature, IssueReport, IssueReportSuggestion, Task } from '../../types';
import { topSimilar } from '../../utils/textSimilarity';
import type { BoardMember as ShareBoardMember } from '../ShareBoardModal';
import {
  KIND_LABEL,
  SEVERITY_DOT,
  SEVERITY_LABEL,
  STATUS_BADGE,
  errMessage,
} from './issueReportLabels';

type InboxFilter = 'open' | 'snoozed' | 'done';

const FILTERS: { key: InboxFilter; label: string }[] = [
  { key: 'open', label: '새 제보' },
  { key: 'snoozed', label: '보류' },
  { key: 'done', label: '처리됨' },
];

function matchesFilter(r: IssueReport, f: InboxFilter) {
  if (f === 'open') return r.status === 'NEW';
  if (f === 'snoozed') return r.status === 'SNOOZED';
  return r.status === 'ACCEPTED' || r.status === 'MERGED' || r.status === 'DECLINED';
}

const SEVERITY_ORDER = { HIGH: 0, NORMAL: 1, LOW: 2 } as const;

interface IssueReportInboxProps {
  boardId: string;
  reports: IssueReport[];
  loading: boolean;
  error: boolean;
  onRefresh: () => void;
  onUpsert: (report: IssueReport) => void;
  /** 분류(전환·병합·보류·반려)는 관리자 이상만 */
  canTriage: boolean;
  features: Feature[];
  milestones: { id: string; title: string }[];
  /** 마일스톤 칩에서 고른 값 — 전환 폼의 기본 마일스톤 */
  defaultMilestoneId?: string;
  members: ShareBoardMember[];
  tasks: Task[];
  onOpenTask: (taskId: string) => void;
  onOpenQuickReport: () => void;
  /** 이 제보를 골라 연다 (스프린트 업무 리스트에서 넘어올 때) */
  focusReportId?: string | null;
}

/**
 * 보드 제보함 — 왼쪽 목록(새 제보·보류·처리됨), 오른쪽 상세 + 분류.
 * 새 제보는 긴급 → 오래된 순으로 세워 먼저 볼 것을 위에 둔다. J/K 로 이동.
 */
export function IssueReportInbox({
  boardId,
  reports,
  loading,
  error,
  onRefresh,
  onUpsert,
  canTriage,
  features,
  milestones,
  defaultMilestoneId,
  members,
  tasks,
  onOpenTask,
  onOpenQuickReport,
  focusReportId,
}: IssueReportInboxProps) {
  const reduced = useReducedMotion();
  const [filter, setFilter] = useState<InboxFilter>('open');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const lastIndexRef = useRef(0);

  useEffect(() => {
    if (!focusReportId) return;
    setFilter('open');
    setSelectedId(focusReportId);
  }, [focusReportId]);

  const counts = useMemo(
    () => ({
      open: reports.filter((r) => matchesFilter(r, 'open')).length,
      snoozed: reports.filter((r) => matchesFilter(r, 'snoozed')).length,
      done: reports.filter((r) => matchesFilter(r, 'done')).length,
    }),
    [reports],
  );

  const visible = useMemo(() => {
    const list = reports.filter((r) => matchesFilter(r, filter));
    if (filter === 'open') {
      return [...list].sort(
        (a, b) =>
          SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
          a.created_at.localeCompare(b.created_at),
      );
    }
    return list; // 서버가 최신순으로 준다
  }, [reports, filter]);

  // 처리해서 목록에서 빠지면 같은 자리의 다음 제보를 고른다
  const selected = useMemo(() => {
    if (visible.length === 0) return null;
    const found = visible.find((r) => r.id === selectedId);
    if (found) return found;
    return visible[Math.min(lastIndexRef.current, visible.length - 1)];
  }, [visible, selectedId]);

  useEffect(() => {
    if (!selected) return;
    lastIndexRef.current = visible.findIndex((r) => r.id === selected.id);
  }, [selected, visible]);

  // J/K 로 목록 이동 (입력 중·모달 열림·수정키 조합은 무시)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (
        t instanceof HTMLInputElement ||
        t instanceof HTMLTextAreaElement ||
        t instanceof HTMLSelectElement ||
        t?.isContentEditable
      )
        return;
      if (document.querySelector('[role="dialog"]')) return;
      if (e.code !== 'KeyJ' && e.code !== 'KeyK') return;
      if (visible.length === 0) return;
      e.preventDefault();
      const idx = selected ? visible.findIndex((r) => r.id === selected.id) : -1;
      const next = e.code === 'KeyJ' ? Math.min(idx + 1, visible.length - 1) : Math.max(idx - 1, 0);
      setSelectedId(visible[next].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, selected]);

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-bridge-accent" />
      </div>
    );
  }

  if (error && reports.length === 0) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3 text-sm text-slate-400">
        제보함을 불러오지 못했어요.
        <button
          type="button"
          onClick={onRefresh}
          className="px-4 py-1.5 rounded-lg text-xs font-bold text-foreground bg-foreground/5 border border-foreground/10 hover:bg-foreground/10 transition-all"
        >
          다시 시도
        </button>
      </div>
    );
  }

  return (
    <div className="h-full min-h-0 flex flex-col px-3 md:px-6 pb-3 md:pb-6">
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[minmax(0,340px)_minmax(0,1fr)] rounded-2xl border border-foreground/[0.08] overflow-hidden bg-bridge-obsidian">
        {/* 목록 */}
        <section
          aria-label="제보 목록"
          className="min-h-0 flex flex-col border-b md:border-b-0 md:border-r border-foreground/[0.08] max-h-[45vh] md:max-h-none"
        >
          <div className="flex items-center gap-1 px-3 py-2.5 border-b border-foreground/[0.08]">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                aria-pressed={filter === f.key}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                  filter === f.key
                    ? 'bg-bridge-accent/15 text-bridge-accent'
                    : 'text-slate-400 hover:text-foreground hover:bg-foreground/5'
                }`}
              >
                {f.label}
                <span className="ml-1 tabular-nums font-medium opacity-80">{counts[f.key]}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={onOpenQuickReport}
              aria-label="새 제보"
              title="새 제보 (R)"
              className="ml-auto w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-foreground hover:bg-foreground/5 transition-colors"
            >
              <Plus size={16} />
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar">
            {visible.length === 0 ? (
              <EmptyList filter={filter} onOpenQuickReport={onOpenQuickReport} />
            ) : (
              <ul>
                {visible.map((r, index) => (
                  <motion.li
                    key={r.id}
                    initial={reduced ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(index, 10) * 0.04 }}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(r.id)}
                      aria-current={selected?.id === r.id}
                      className={`w-full text-left grid grid-cols-[8px_minmax(0,1fr)_auto] gap-2.5 px-3.5 py-3 border-b border-foreground/[0.06] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-bridge-accent/50 ${
                        selected?.id === r.id
                          ? 'bg-bridge-accent/[0.08] shadow-[inset_2px_0_0_#6366F1]'
                          : 'hover:bg-foreground/5'
                      }`}
                    >
                      <span
                        className={`mt-1.5 w-2 h-2 rounded-full ${SEVERITY_DOT[r.severity]}`}
                        aria-label={`심각도 ${SEVERITY_LABEL[r.severity]}`}
                      />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-foreground line-clamp-2">
                          {r.title}
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                          <span>#R-{r.report_number}</span>
                          {r.source === 'SLACK_SHORTCUT' && <span>· 슬랙</span>}
                          <span>· {KIND_LABEL[r.kind]}</span>
                          {r.reporter_name && <span>· {r.reporter_name}</span>}
                        </span>
                      </span>
                      <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {formatRelativeTime(r.created_at)}
                      </span>
                    </button>
                  </motion.li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* 상세 */}
        <section
          aria-label="제보 상세"
          aria-live="polite"
          className="min-h-0 overflow-y-auto custom-scrollbar bg-bridge-dark"
        >
          {selected ? (
            <ReportDetail
              key={selected.id}
              boardId={boardId}
              report={selected}
              canTriage={canTriage}
              features={features}
              milestones={milestones}
              defaultMilestoneId={defaultMilestoneId}
              members={members}
              tasks={tasks}
              onUpsert={onUpsert}
              onOpenTask={onOpenTask}
            />
          ) : (
            <div className="h-full flex items-center justify-center p-8 text-sm text-slate-500 text-center">
              {filter === 'open' ? '새 제보가 없어요. 모두 처리했어요.' : '고를 제보가 없어요.'}
            </div>
          )}
        </section>
      </div>
      <p className="mt-2 text-xs text-slate-500 hidden md:block">
        <kbd className="font-sans">J</kbd>/<kbd className="font-sans">K</kbd> 이동 ·{' '}
        <kbd className="font-sans">R</kbd> 새 제보 · 슬랙 메시지 ⋯ 메뉴의 "보드에 제보"로도 들어와요
      </p>
    </div>
  );
}

function EmptyList({
  filter,
  onOpenQuickReport,
}: {
  filter: InboxFilter;
  onOpenQuickReport: () => void;
}) {
  if (filter !== 'open') {
    return <p className="p-6 text-sm text-slate-500 text-center">아직 없어요.</p>;
  }
  return (
    <div className="p-6 flex flex-col items-center text-center gap-3">
      <div className="w-10 h-10 rounded-xl bg-bridge-accent/15 flex items-center justify-center">
        <Inbox size={18} className="text-bridge-accent" />
      </div>
      <p className="text-sm text-slate-400">
        새 제보가 없어요.
        <br />
        슬랙에 올린 이슈도 여기로 모을 수 있어요.
      </p>
      <button
        type="button"
        onClick={onOpenQuickReport}
        className="px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-bridge-accent hover:bg-bridge-accent/90 transition-all"
      >
        제보하기
      </button>
    </div>
  );
}

type SecondaryMode = 'none' | 'merge' | 'snooze' | 'decline';

const selectClass =
  'w-full bg-foreground/[0.03] border border-foreground/10 rounded-xl py-2 px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-bridge-accent/50 transition-all';
const labelClass = 'text-xs font-bold uppercase tracking-widest text-slate-400 mb-1.5 block';
const ghostBtn =
  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-slate-400 border border-foreground/10 hover:text-foreground hover:bg-foreground/5 transition-colors disabled:opacity-50';

// 같은 세션에서 연달아 분류할 때 피처·담당자를 다시 고르지 않게 기억해 둔다
const lastChoice: Record<string, { featureId?: string; assigneeId?: string }> = {};

function ReportDetail({
  boardId,
  report,
  canTriage,
  features,
  milestones,
  defaultMilestoneId,
  members,
  tasks,
  onUpsert,
  onOpenTask,
}: {
  boardId: string;
  report: IssueReport;
  canTriage: boolean;
  features: Feature[];
  milestones: { id: string; title: string }[];
  defaultMilestoneId?: string;
  members: ShareBoardMember[];
  tasks: Task[];
  onUpsert: (r: IssueReport) => void;
  onOpenTask: (taskId: string) => void;
}) {
  const remembered = lastChoice[boardId] ?? {};
  const [title, setTitle] = useState(report.title);
  const [featureId, setFeatureId] = useState(
    remembered.featureId && features.some((f) => f.id === remembered.featureId)
      ? remembered.featureId
      : '',
  );
  const [milestoneId, setMilestoneId] = useState(defaultMilestoneId ?? '');
  const [assigneeId, setAssigneeId] = useState(remembered.assigneeId ?? '');
  const [addToSprint, setAddToSprint] = useState(true);
  const [mode, setMode] = useState<SecondaryMode>('none');
  const [declineReason, setDeclineReason] = useState('');
  const [taskQuery, setTaskQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [suggestion, setSuggestion] = useState<IssueReportSuggestion | null>(null);
  const [suggesting, setSuggesting] = useState(false);

  const isOpen = report.status === 'NEW';

  // 제목이 비슷한 열린 태스크 — 서버·AI 없이 바로 보이는 중복 힌트
  const similarTasks = useMemo(
    () =>
      topSimilar(
        report.title,
        tasks.filter((t) => !t.completed),
        (t) => t.title,
      ),
    [report.title, tasks],
  );
  const badge = STATUS_BADGE[report.status];

  const taskMatches = useMemo(() => {
    const q = taskQuery.trim().toLowerCase();
    const list = q
      ? tasks.filter(
          (t) => t.title.toLowerCase().includes(q) || (t.task_key ?? '').toLowerCase().includes(q),
        )
      : tasks;
    return list.slice(0, 8);
  }, [tasks, taskQuery]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      toast.error(errMessage(e, '처리하지 못했어요'));
    } finally {
      setBusy(false);
    }
  };

  const handleConvert = () =>
    run(async () => {
      const res = await issueReportAPI.convert(boardId, report.id, {
        featureId,
        title: title.trim() !== report.title ? title.trim() : undefined,
        milestoneId: milestoneId || undefined,
        assigneeId: assigneeId || undefined,
        addToCurrentSprint: addToSprint,
      });
      lastChoice[boardId] = { featureId, assigneeId };
      onUpsert(res.report);
      toast.success(
        `${res.task_key} 태스크로 등록했어요${res.sprint_name ? ` · ${res.sprint_name}에 담김` : ''}`,
        { action: { label: '열기', onClick: () => onOpenTask(res.task_id) } },
      );
      if (addToSprint && !res.sprint_name) {
        toast.message('진행 중인 스프린트가 없어 스프린트에는 담지 않았어요');
      }
    });

  const handleMerge = (task: { id: string; task_key?: string | null; title: string }) =>
    run(async () => {
      onUpsert(await issueReportAPI.merge(boardId, report.id, task.id));
      toast.success(`${task.task_key ?? task.title}에 병합했어요`);
    });

  const handleSuggest = async () => {
    setSuggesting(true);
    try {
      const s = await issueReportAPI.suggest(boardId, report.id);
      setSuggestion(s);
      if (s.feature_id && features.some((f) => f.id === s.feature_id)) setFeatureId(s.feature_id);
      if (s.assignee_id && members.some((m) => m.userId === s.assignee_id))
        setAssigneeId(s.assignee_id);
      if (!s.feature_id && !s.assignee_id && s.duplicates.length === 0) {
        toast.message('추천할 만한 피처·담당자를 찾지 못했어요');
      }
    } catch (e) {
      // 크레딧 소진(402)은 apiClient 가 전역 모달로 안내한다
      toast.error(errMessage(e, 'AI 추천을 받지 못했어요'));
    } finally {
      setSuggesting(false);
    }
  };

  const handleSnooze = (days: number) =>
    run(async () => {
      onUpsert(await issueReportAPI.snooze(boardId, report.id, days));
      toast.success(`${days}일 뒤 다시 보여드릴게요`);
    });

  const handleDecline = () =>
    run(async () => {
      onUpsert(await issueReportAPI.decline(boardId, report.id, declineReason.trim()));
      toast.success('반려했어요');
    });

  const handleReopen = () =>
    run(async () => {
      onUpsert(await issueReportAPI.reopen(boardId, report.id));
      toast.success('제보함으로 되돌렸어요');
    });

  return (
    <div className="p-4 md:p-6 flex flex-col gap-4 max-w-3xl">
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className={`text-xs font-bold px-1.5 py-0.5 rounded-full ${badge.className}`}>
            {badge.label}
          </span>
          <span>#R-{report.report_number}</span>
          <span>· {KIND_LABEL[report.kind]}</span>
          <span className="inline-flex items-center gap-1">
            · <span className={`w-2 h-2 rounded-full ${SEVERITY_DOT[report.severity]}`} />
            {SEVERITY_LABEL[report.severity]}
          </span>
          <span>· {report.reporter_name ?? '알 수 없음'}</span>
          <span title={formatDateTime(report.created_at)}>
            · {formatRelativeTime(report.created_at)}
          </span>
        </div>
        <h3 className="text-base font-bold text-foreground break-words">{report.title}</h3>
      </div>

      {report.body && (
        <p className="text-sm text-slate-400 whitespace-pre-wrap break-words leading-relaxed">
          {report.body}
        </p>
      )}

      {report.slack_permalink && (
        <a
          href={report.slack_permalink}
          target="_blank"
          rel="noreferrer"
          className="self-start inline-flex items-center gap-1.5 text-xs font-medium text-bridge-accent hover:underline"
        >
          <Slack size={14} /> 슬랙 원문 보기 <ExternalLink size={12} />
        </a>
      )}

      {report.attachments && report.attachments.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {report.attachments.map((a) => (
            <a
              key={a.url}
              href={a.url}
              target="_blank"
              rel="noreferrer"
              className="block w-24 h-24 rounded-xl overflow-hidden border border-foreground/[0.08] hover:border-foreground/[0.12]"
            >
              <img
                src={a.thumbnail_url ?? a.url}
                alt={`#R-${report.report_number} 첨부 이미지`}
                className="w-full h-full object-cover"
              />
            </a>
          ))}
        </div>
      )}

      {/* 처리 결과 */}
      {!isOpen && (
        <div className="rounded-xl border border-foreground/[0.08] bg-bridge-obsidian p-3 flex flex-col gap-2 text-sm">
          {report.status === 'ACCEPTED' || report.status === 'MERGED' ? (
            report.task_id && report.task_key ? (
              <button
                type="button"
                onClick={() => onOpenTask(report.task_id!)}
                className="self-start inline-flex items-center gap-1.5 text-bridge-accent font-medium hover:underline"
              >
                <ArrowRightCircle size={14} /> {report.task_key} {report.task_title}
              </button>
            ) : (
              <span className="text-slate-500">연결된 태스크가 삭제됐어요</span>
            )
          ) : null}
          {report.status === 'SNOOZED' && report.snooze_until && (
            <span className="text-slate-400">
              {formatDateTime(report.snooze_until)}에 다시 새 제보로 올라와요
            </span>
          )}
          {report.status === 'DECLINED' && report.decline_reason && (
            <span className="text-slate-400">사유: {report.decline_reason}</span>
          )}
          {report.triaged_by_name && (
            <span className="text-xs text-slate-500">
              {report.triaged_by_name} ·{' '}
              {report.triaged_at ? formatRelativeTime(report.triaged_at) : ''}
            </span>
          )}
          {canTriage && (report.status === 'SNOOZED' || report.status === 'DECLINED') && (
            <button
              type="button"
              onClick={handleReopen}
              disabled={busy}
              className={`${ghostBtn} self-start`}
            >
              <RotateCcw size={14} /> 제보함으로 되돌리기
            </button>
          )}
        </div>
      )}

      {isOpen && !canTriage && (
        <p className="text-xs text-slate-500">보드 관리자가 확인한 뒤 태스크로 배분해요.</p>
      )}

      {/* 분류 */}
      {isOpen && canTriage && (
        <div className="rounded-2xl border border-foreground/[0.08] bg-bridge-obsidian p-4 flex flex-col gap-3">
          {similarTasks.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className={labelClass}>비슷한 태스크</span>
              {similarTasks.map((t) => (
                <div key={t.id} className="flex items-center gap-2 min-w-0 text-sm">
                  <button
                    type="button"
                    onClick={() => onOpenTask(t.id)}
                    className="min-w-0 flex-1 text-left truncate text-foreground hover:underline"
                  >
                    {t.task_key && (
                      <span className="text-xs text-slate-500 mr-1.5">{t.task_key}</span>
                    )}
                    {t.title}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleMerge(t)}
                    className={`${ghostBtn} shrink-0`}
                  >
                    <GitMerge size={14} /> 여기에 병합
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs md:text-sm font-bold text-foreground">태스크로 전환</h4>
            <button
              type="button"
              onClick={handleSuggest}
              disabled={suggesting || busy}
              title="피처·담당자·중복 태스크를 AI가 추천해요 (AI 크레딧 1)"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-bridge-accent bg-bridge-accent/15 hover:bg-bridge-accent/20 disabled:opacity-50 transition-colors"
            >
              {suggesting ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={14} />}
              AI 추천
            </button>
          </div>
          {suggestion && (
            <div className="rounded-xl border border-bridge-accent/30 bg-bridge-accent/[0.06] p-3 flex flex-col gap-1.5 text-sm">
              <span className="text-xs font-bold text-bridge-accent">AI 추천</span>
              <span className="text-foreground">
                피처 <b className="font-bold">{suggestion.feature_title ?? '없음'}</b> · 담당{' '}
                <b className="font-bold">{suggestion.assignee_name ?? '없음'}</b>
              </span>
              {suggestion.reason && (
                <span className="text-xs text-slate-400">{suggestion.reason}</span>
              )}
              {suggestion.duplicates.map((d) => (
                <div key={d.task_id} className="flex items-center gap-2 min-w-0">
                  <span className="min-w-0 flex-1 truncate text-amber-600 dark:text-amber-400">
                    중복 의심: {d.task_key ? `${d.task_key} ` : ''}
                    {d.title}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleMerge({ id: d.task_id, task_key: d.task_key, title: d.title })
                    }
                    className={`${ghostBtn} shrink-0`}
                  >
                    <GitMerge size={14} /> 병합
                  </button>
                </div>
              ))}
            </div>
          )}
          <div>
            <label htmlFor="ir-title" className={labelClass}>
              태스크 제목
            </label>
            <input
              id="ir-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              className="w-full bg-foreground/[0.03] border border-foreground/10 rounded-xl py-2 px-3 text-sm text-foreground placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-bridge-accent/50 transition-all"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="min-w-0">
              <label htmlFor="ir-feature" className={labelClass}>
                피처
              </label>
              <select
                id="ir-feature"
                value={featureId}
                onChange={(e) => setFeatureId(e.target.value)}
                className={selectClass}
              >
                <option value="">선택</option>
                {features.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <label htmlFor="ir-milestone" className={labelClass}>
                마일스톤
              </label>
              <select
                id="ir-milestone"
                value={milestoneId}
                onChange={(e) => setMilestoneId(e.target.value)}
                className={selectClass}
              >
                <option value="">피처 기본값</option>
                {milestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <label htmlFor="ir-assignee" className={labelClass}>
                담당자
              </label>
              <select
                id="ir-assignee"
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className={selectClass}
              >
                <option value="">나중에</option>
                {members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-foreground self-start cursor-pointer">
            <input
              type="checkbox"
              checked={addToSprint}
              onChange={(e) => setAddToSprint(e.target.checked)}
              className="w-4 h-4 accent-[#6366F1]"
            />
            진행 중인 스프린트에 바로 담기
          </label>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleConvert}
              disabled={busy || !featureId || !title.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-bridge-accent hover:bg-bridge-accent/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              {busy ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <ArrowRightCircle size={14} />
              )}
              태스크로 전환
            </button>
            <button
              type="button"
              onClick={() => setMode(mode === 'merge' ? 'none' : 'merge')}
              aria-expanded={mode === 'merge'}
              className={ghostBtn}
            >
              <GitMerge size={14} /> 기존 태스크에 병합
            </button>
            <button
              type="button"
              onClick={() => setMode(mode === 'snooze' ? 'none' : 'snooze')}
              aria-expanded={mode === 'snooze'}
              className={ghostBtn}
            >
              <Moon size={14} /> 보류
            </button>
            <button
              type="button"
              onClick={() => setMode(mode === 'decline' ? 'none' : 'decline')}
              aria-expanded={mode === 'decline'}
              className={ghostBtn}
            >
              <XCircle size={14} /> 반려
            </button>
          </div>

          {mode === 'merge' && (
            <div className="flex flex-col gap-2 pt-1">
              <input
                value={taskQuery}
                onChange={(e) => setTaskQuery(e.target.value)}
                placeholder="태스크 제목이나 키로 검색"
                aria-label="병합할 태스크 검색"
                autoFocus
                className="w-full bg-foreground/[0.03] border border-foreground/10 rounded-xl py-2 px-3 text-sm text-foreground placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-bridge-accent/50 transition-all"
              />
              <ul className="flex flex-col rounded-xl border border-foreground/[0.08] overflow-hidden">
                {taskMatches.length === 0 && (
                  <li className="px-3 py-2 text-xs text-slate-500">맞는 태스크가 없어요</li>
                )}
                {taskMatches.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleMerge(t)}
                      className="w-full text-left px-3 py-2 text-sm text-foreground hover:bg-foreground/5 border-b border-foreground/[0.06] last:border-b-0 flex gap-2 min-w-0"
                    >
                      {t.task_key && (
                        <span className="text-xs text-slate-500 shrink-0 mt-0.5">{t.task_key}</span>
                      )}
                      <span className="truncate">{t.title}</span>
                      <span className="ml-auto text-xs text-slate-500 shrink-0 mt-0.5">
                        {t.feature_title}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-slate-500">제보 내용은 그 태스크에 댓글로 남아요.</p>
            </div>
          )}

          {mode === 'snooze' && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs text-slate-500">다시 볼 때:</span>
              {[3, 7, 14, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={busy}
                  onClick={() => handleSnooze(d)}
                  className={ghostBtn}
                >
                  {d}일 뒤
                </button>
              ))}
            </div>
          )}

          {mode === 'decline' && (
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <input
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                placeholder="반려 사유 (슬랙 제보면 원 스레드에 전달돼요)"
                aria-label="반려 사유"
                maxLength={500}
                autoFocus
                className="flex-1 min-w-0 bg-foreground/[0.03] border border-foreground/10 rounded-xl py-2 px-3 text-sm text-foreground placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-bridge-accent/50 transition-all"
              />
              <button
                type="button"
                onClick={handleDecline}
                disabled={busy || !declineReason.trim()}
                className="px-4 py-1.5 rounded-lg text-xs font-bold text-foreground bg-foreground/5 border border-foreground/10 hover:bg-foreground/10 disabled:opacity-50 transition-all"
              >
                반려하기
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
