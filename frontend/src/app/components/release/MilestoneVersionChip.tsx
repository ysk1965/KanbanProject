import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, GitBranch, Loader2, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { IconButton } from '../ui/IconButton';
import {
  MilestoneVersion,
  MilestoneVersionInput,
  ReleaseBranchStatus,
  ReleaseRefKind,
  compareVersions,
  releaseAPI,
  suggestNextVersions,
} from '../../utils/releaseApi';

/** 같은 브랜치를 칩·팝오버가 반복 조회하지 않도록 잠깐 기억해 둔다 */
const statusCache = new Map<string, { at: number; p: Promise<ReleaseBranchStatus | null> }>();
const CACHE_MS = 60_000;

function fetchBranchStatus(boardId: string, branch: string, fresh = false) {
  const key = `${boardId}:${branch}`;
  const hit = statusCache.get(key);
  if (!fresh && hit && Date.now() - hit.at < CACHE_MS) return hit.p;
  const p = releaseAPI.branchStatus(boardId, branch).catch(() => null);
  statusCache.set(key, { at: Date.now(), p });
  return p;
}

type BranchState = 'checking' | 'found' | 'missing' | 'not-connected' | 'unknown';

function stateOf(s: ReleaseBranchStatus | null): BranchState {
  if (!s) return 'unknown';
  if (!s.connected) return 'not-connected';
  return s.repos.some((r) => r.exists) ? 'found' : 'missing';
}

/** 찾은 브랜치·태그 (저장소가 여럿이면 첫 번째) */
interface FoundRef {
  ref: string;
  kind: ReleaseRefKind;
}

function foundOf(s: ReleaseBranchStatus | null): FoundRef | null {
  const hit = s?.repos.find((r) => r.exists && r.ref);
  return hit?.ref ? { ref: hit.ref, kind: hit.kind ?? 'BRANCH' } : null;
}

/** 버전 번호(또는 직접 적은 이름)의 브랜치·태그를 찾는다. 「1.01.02」는 version/1.01.02 브랜치나 1.01.02/6 태그로도 잡힌다. */
function useBranchState(
  boardId: string,
  branch: string,
  delay = 0,
): { state: BranchState; found: FoundRef | null } {
  const [state, setState] = useState<{
    branch: string;
    value: BranchState;
    found: FoundRef | null;
  }>({
    branch: '',
    value: 'unknown',
    found: null,
  });
  useEffect(() => {
    const name = branch.trim();
    if (!name) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      fetchBranchStatus(boardId, name).then((s) => {
        if (alive) setState({ branch: name, value: stateOf(s), found: foundOf(s) });
      });
    }, delay);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [boardId, branch, delay]);
  if (!branch.trim()) return { state: 'unknown', found: null };
  return state.branch === branch.trim()
    ? { state: state.value, found: state.found }
    : { state: 'checking', found: null };
}

function StatusDot({ state }: { state: BranchState }) {
  if (state === 'found') {
    return <span className="h-2 w-2 shrink-0 rounded-full bg-bridge-secondary" aria-hidden />;
  }
  return (
    <span
      className="h-2 w-2 shrink-0 rounded-full border border-dashed border-slate-400"
      aria-hidden
    />
  );
}

interface DraftRow {
  version: string;
  branch: string;
  advanced: boolean;
}

function DraftRowEditor({
  boardId,
  row,
  index,
  canRemove,
  onChange,
  onRemove,
}: {
  boardId: string;
  row: DraftRow;
  index: number;
  canRemove: boolean;
  onChange: (next: DraftRow) => void;
  onRemove: () => void;
}) {
  const effective = row.branch.trim() || row.version.trim();
  const { state, found } = useBranchState(boardId, effective, 400);

  return (
    <div className="rounded-xl border border-foreground/[0.08] bg-foreground/[0.03] p-3">
      <div className="flex items-center gap-2">
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-bold ${
            index === 0
              ? 'bg-bridge-accent/15 text-bridge-accent'
              : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
          }`}
        >
          {index === 0 ? '본 버전' : '핫픽스'}
        </span>
        <input
          value={row.version}
          onChange={(e) => onChange({ ...row, version: e.target.value })}
          placeholder="1.01.02"
          aria-label="버전 번호"
          className="h-9 min-w-0 flex-1 rounded-xl border border-foreground/10 bg-foreground/[0.03] px-3 text-base font-bold tabular-nums text-foreground placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-bridge-accent/50"
        />
        {canRemove && (
          <IconButton
            aria-label="이 버전 빼기"
            onClick={onRemove}
            className="!h-9 !w-9 !min-h-0 !min-w-0 rounded-lg text-slate-400 hover:bg-foreground/5 hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </IconButton>
        )}
      </div>

      {effective && (
        <div
          className={`mt-2 flex items-start gap-2 rounded-lg px-2.5 py-1.5 text-xs ${
            state === 'found'
              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              : 'bg-foreground/[0.04] text-slate-400'
          }`}
        >
          {state === 'checking' ? (
            <Loader2 className="mt-0.5 h-3 w-3 shrink-0 animate-spin" />
          ) : (
            <GitBranch className="mt-0.5 h-3 w-3 shrink-0" />
          )}
          <span className="min-w-0">
            <b className="font-mono font-medium">{found?.ref ?? effective}</b>{' '}
            {state === 'found' &&
              (found?.kind === 'TAG' ? '빌드 태그를 찾았어요' : '브랜치를 찾았어요')}
            {state === 'missing' && '브랜치·태그는 아직 없어요 · 생기면 자동으로 연결돼요'}
            {state === 'not-connected' && '· GitHub 저장소가 연결되지 않았어요'}
            {state === 'checking' && '확인 중…'}
            {state === 'unknown' && '· 브랜치·태그를 확인하지 못했어요'}
          </span>
        </div>
      )}

      <button
        type="button"
        onClick={() => onChange({ ...row, advanced: !row.advanced })}
        className="mt-2 flex w-full items-center gap-1 text-xs text-slate-400 transition-colors hover:text-foreground"
      >
        <ChevronRight
          className={`h-3 w-3 transition-transform ${row.advanced ? 'rotate-90' : ''}`}
        />
        고급 · 브랜치 직접 지정
        <span className="ml-auto font-mono text-slate-500">
          {row.branch.trim() ? `직접: ${row.branch.trim()}` : effective ? `자동: ${effective}` : ''}
        </span>
      </button>
      {row.advanced && (
        <div className="mt-2">
          <input
            value={row.branch}
            onChange={(e) => onChange({ ...row, branch: e.target.value })}
            placeholder={row.version.trim() || '브랜치 이름'}
            aria-label="브랜치 이름"
            className="h-9 w-full rounded-xl border border-foreground/10 bg-foreground/[0.03] px-3 font-mono text-xs text-foreground placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-bridge-accent/50"
          />
          <p className="mt-1 text-xs text-slate-500">
            version/1.01.02 브랜치나 1.01.02/6 태그는 자동으로 찾아요. 이름이 전혀 다를 때만 적어요
            (예: release-1.0.9)
          </p>
        </div>
      )}
    </div>
  );
}

interface MilestoneVersionChipProps {
  boardId: string;
  milestoneId: string;
  /** 이 마일스톤의 버전 (position 순) */
  versions: MilestoneVersion[];
  /** 보드 전체 버전 — 다음 번호 추천용 */
  allVersions: MilestoneVersion[];
  canEdit: boolean;
  onSave: (inputs: MilestoneVersionInput[]) => Promise<void>;
}

/**
 * 마일스톤 제목 줄(기간·D-day 옆)의 버전 칩. 누르면 팝오버에서 번호를 넣는다.
 * 브랜치는 버전 번호와 같은 이름으로 자동 연결되고, 다를 때만 「고급」에서 적는다.
 */
export function MilestoneVersionChip({
  boardId,
  milestoneId,
  versions,
  allVersions,
  canEdit,
  onSave,
}: MilestoneVersionChipProps) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [saving, setSaving] = useState(false);

  const main = versions[0];
  const mainBranch = main ? main.branch || main.version : '';
  const { state: mainState, found: mainFound } = useBranchState(boardId, mainBranch);

  // 다음 번호 추천 — 다른 마일스톤에 붙은 가장 큰 버전 기준
  const suggestions = useMemo(() => {
    const others = allVersions.filter((v) => v.milestone_id !== milestoneId).map((v) => v.version);
    const latest = others.sort(compareVersions).at(-1);
    return suggestNextVersions(latest);
  }, [allVersions, milestoneId]);
  const latestOther = useMemo(() => {
    const others = allVersions.filter((v) => v.milestone_id !== milestoneId).map((v) => v.version);
    return others.sort(compareVersions).at(-1) ?? null;
  }, [allVersions, milestoneId]);

  const openEditor = (o: boolean) => {
    setOpen(o);
    if (o) {
      setRows(
        versions.length > 0
          ? versions.map((v) => ({
              version: v.version,
              branch: v.branch ?? '',
              advanced: !!v.branch,
            }))
          : [{ version: suggestions[0] ?? '', branch: '', advanced: false }],
      );
    }
  };

  const save = async () => {
    const inputs = rows
      .map((r) => ({ version: r.version.trim(), branch: r.branch.trim() || null }))
      .filter((r) => r.version);
    setSaving(true);
    try {
      await onSave(inputs);
      setOpen(false);
    } catch {
      toast.error('버전을 저장하지 못했어요');
    } finally {
      setSaving(false);
    }
  };

  if (!canEdit && versions.length === 0) return null;

  return (
    <Popover open={open} onOpenChange={openEditor}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={!canEdit}
          title={
            main
              ? mainState === 'found'
                ? `${mainFound?.ref ?? mainBranch} ${mainFound?.kind === 'TAG' ? '태그' : '브랜치'} 연결됨`
                : `${mainBranch} 브랜치·태그는 아직 없음`
              : '이 마일스톤의 출시 버전을 적어요'
          }
          className={
            main
              ? 'inline-flex items-center gap-1.5 rounded-full bg-bridge-accent/15 px-2 py-0.5 text-xs font-bold tabular-nums text-bridge-accent transition-colors enabled:hover:bg-bridge-accent/25 disabled:cursor-default'
              : 'inline-flex items-center gap-1 rounded-full border border-dashed border-foreground/20 px-2 py-0.5 text-xs text-slate-500 transition-colors hover:bg-foreground/5 hover:text-foreground'
          }
        >
          {main ? (
            <>
              <StatusDot state={mainState} />
              {main.version}
              {versions.length > 1 && (
                <span className="font-normal text-slate-400">+{versions.length - 1}</span>
              )}
            </>
          ) : (
            <>
              <Plus className="h-3 w-3" />
              버전
            </>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[340px] border-foreground/10 bg-bridge-obsidian p-0"
        align="start"
      >
        <div className="flex items-center border-b border-foreground/[0.08] px-4 py-2.5">
          <span className="text-xs font-bold uppercase tracking-widest text-slate-400">
            버전 연결
          </span>
          {latestOther && (
            <span className="ml-auto text-xs text-slate-500">
              직전 버전 <span className="tabular-nums">{latestOther}</span>
            </span>
          )}
        </div>
        <div className="custom-scrollbar max-h-[60vh] space-y-2 overflow-y-auto px-4 py-3">
          {rows.map((row, i) => (
            <DraftRowEditor
              key={i}
              boardId={boardId}
              row={row}
              index={i}
              canRemove={rows.length > 1 || versions.length > 0}
              onChange={(next) => setRows((prev) => prev.map((r, j) => (j === i ? next : r)))}
              onRemove={() => setRows((prev) => prev.filter((_, j) => j !== i))}
            />
          ))}
          {rows.length === 0 && (
            <p className="py-2 text-center text-xs text-slate-500">저장하면 버전 연결이 해제돼요</p>
          )}
          {suggestions.length > 0 && rows.length <= 1 && !rows[0]?.version.trim() && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-500">추천</span>
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() =>
                    setRows((prev) =>
                      prev.length
                        ? prev.map((r, j) => (j === 0 ? { ...r, version: s } : r))
                        : [{ version: s, branch: '', advanced: false }],
                    )
                  }
                  className="rounded-full border border-foreground/10 px-2 py-0.5 text-xs tabular-nums text-slate-400 transition-colors hover:bg-foreground/5 hover:text-foreground"
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between border-t border-foreground/[0.08] px-4 py-2.5">
          <button
            type="button"
            onClick={() => {
              const base = rows.at(-1)?.version.trim() || latestOther;
              const next = suggestNextVersions(base)[0] ?? '';
              setRows((prev) => [...prev, { version: next, branch: '', advanced: false }]);
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-bridge-accent transition-colors hover:text-bridge-accent/80"
          >
            <Plus className="h-3 w-3" />
            {rows.length === 0 ? '버전 추가' : '핫픽스 추가'}
          </button>
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-bridge-accent px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-bridge-accent/90 disabled:opacity-40"
          >
            {saving && <Loader2 className="h-3 w-3 animate-spin" />}
            저장
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
