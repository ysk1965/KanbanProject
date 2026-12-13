import { useMemo, useState } from 'react';
import { ChevronRight, Inbox, Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { issueReportAPI } from '../../utils/api';
import { emitBoardDataChanged } from '../../utils/boardSync';
import type { IssueReport } from '../../types';
import type { BoardMember as ShareBoardMember } from '../ShareBoardModal';
import { SEVERITY_DOT, SEVERITY_LABEL, errMessage } from './issueReportLabels';

const COLLAPSE_KEY = 'issueReportTrayCollapsed';
const SEVERITY_ORDER = { HIGH: 0, NORMAL: 1, LOW: 2 } as const;

interface ReportTrayProps {
  boardId: string;
  /** 새 제보(NEW)만 넘긴다 */
  reports: IssueReport[];
  members: ShareBoardMember[];
  /** 담을 스프린트 — 없으면 마일스톤 백로그로 만든다 */
  sprintId: string | null;
  sprintName: string | null;
  milestoneId: string | null;
  onUpsert: (r: IssueReport) => void;
  /** 제목 클릭 → 제보함 탭에서 자세히 */
  onOpenReport: (reportId: string) => void;
}

/**
 * 스프린트 업무 리스트 맨 위 "제보함" 묶음 (관리자 전용).
 * 리스트→보드 드래그 담기는 스프린트 보드에서 일부러 없앤 방식이라, 같은 규칙대로 호버 "담기" 버튼으로 담는다.
 * 담기 = 그 스프린트 마일스톤의 '{마일스톤명}_이슈' 태스크에 체크리스트로 넣기. 담당자만 고른다.
 */
export function ReportTray({
  boardId,
  reports,
  members,
  sprintId,
  sprintName,
  milestoneId,
  onUpsert,
  onOpenReport,
}: ReportTrayProps) {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [openFormId, setOpenFormId] = useState<string | null>(null);

  const sorted = useMemo(
    () =>
      [...reports].sort(
        (a, b) =>
          SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
          a.created_at.localeCompare(b.created_at),
      ),
    [reports],
  );

  if (sorted.length === 0) return null;

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
    } catch {
      /* noop */
    }
  };

  return (
    <div className="mb-2 rounded-xl border border-foreground/[0.08] bg-bridge-accent/[0.04]">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={!collapsed}
        className="w-full h-8 px-2 flex items-center gap-1.5 text-xs font-bold text-foreground"
      >
        <ChevronRight
          className={`w-3 h-3 text-slate-400 transition-transform motion-reduce:transition-none ${
            collapsed ? '' : 'rotate-90'
          }`}
        />
        <Inbox className="w-3.5 h-3.5 text-bridge-accent" />
        제보함
        <span className="ml-0.5 px-1.5 rounded-full text-xs font-bold tabular-nums bg-rose-500/15 text-rose-600 dark:text-rose-400">
          {sorted.length}
        </span>
      </button>
      {!collapsed && (
        <ul className="pb-1">
          {sorted.slice(0, 8).map((r) => (
            <li key={r.id}>
              <div className="group flex items-center gap-1.5 pl-3 pr-1.5 min-h-[32px]">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${SEVERITY_DOT[r.severity]}`}
                  aria-label={`심각도 ${SEVERITY_LABEL[r.severity]}`}
                />
                <button
                  type="button"
                  onClick={() => onOpenReport(r.id)}
                  title={`#R-${r.report_number} 제보함에서 보기`}
                  className="min-w-0 flex-1 text-left text-xs text-foreground truncate hover:underline"
                >
                  {r.title}
                </button>
                <button
                  type="button"
                  onClick={() => setOpenFormId(openFormId === r.id ? null : r.id)}
                  aria-expanded={openFormId === r.id}
                  aria-label={`${r.title} 스프린트에 담기`}
                  className={`shrink-0 inline-flex items-center gap-0.5 h-6 px-1.5 rounded-md text-xs font-bold text-bridge-accent hover:bg-bridge-accent/15 transition-opacity ${
                    openFormId === r.id
                      ? 'opacity-100'
                      : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
                  }`}
                >
                  <Plus className="w-3 h-3" />
                  담기
                </button>
              </div>
              {openFormId === r.id && (
                <AddForm
                  boardId={boardId}
                  report={r}
                  members={members}
                  sprintId={sprintId}
                  sprintName={sprintName}
                  milestoneId={milestoneId}
                  onDone={(updated) => {
                    setOpenFormId(null);
                    onUpsert(updated);
                  }}
                  onCancel={() => setOpenFormId(null)}
                />
              )}
            </li>
          ))}
          {sorted.length > 8 && (
            <li className="px-3 py-1 text-xs text-slate-500">
              그 밖에 {sorted.length - 8}건은 제보함 탭에서
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

function AddForm({
  boardId,
  report,
  members,
  sprintId,
  sprintName,
  milestoneId,
  onDone,
  onCancel,
}: {
  boardId: string;
  report: IssueReport;
  members: ShareBoardMember[];
  sprintId: string | null;
  sprintName: string | null;
  milestoneId: string | null;
  onDone: (r: IssueReport) => void;
  onCancel: () => void;
}) {
  const [assigneeId, setAssigneeId] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      const res = await issueReportAPI.accept(boardId, report.id, {
        assigneeId: assigneeId || undefined,
        milestoneId: sprintId ? undefined : (milestoneId ?? undefined),
        sprintId: sprintId ?? undefined,
      });
      emitBoardDataChanged(); // 서버가 이슈 태스크·체크리스트를 만든다
      toast.success(
        `${res.task_title}에 추가했어요${res.sprint_name ? ` · ${res.sprint_name}` : ''}`,
      );
      onDone(res.report);
    } catch (e) {
      toast.error(errMessage(e, '담지 못했어요'));
    } finally {
      setBusy(false);
    }
  };

  const selectClass =
    'w-full min-w-0 bg-foreground/[0.03] border border-foreground/10 rounded-lg py-1.5 px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-bridge-accent/50';

  return (
    <div className="mx-2 mb-1.5 p-2 rounded-lg border border-foreground/[0.08] bg-bridge-dark flex flex-col gap-1.5">
      <select
        aria-label="담당자"
        value={assigneeId}
        onChange={(e) => setAssigneeId(e.target.value)}
        className={selectClass}
        autoFocus
      >
        <option value="">담당자 나중에</option>
        {members.map((m) => (
          <option key={m.userId} value={m.userId}>
            {m.name}
          </option>
        ))}
      </select>
      <div className="flex items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={onCancel}
          className="px-2.5 py-1 rounded-md text-xs font-bold text-slate-400 hover:text-foreground hover:bg-foreground/5"
        >
          취소
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={busy}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold text-white bg-bridge-accent hover:bg-bridge-accent/90 disabled:opacity-50"
        >
          {busy && <Loader2 className="w-3 h-3 animate-spin" />}
          {sprintName ? `${sprintName} 이슈에 담기` : '이슈에 담기'}
        </button>
      </div>
    </div>
  );
}
