import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ExternalLink,
  FolderOpen,
  GitBranch,
  GitCompare,
  Loader2,
  RefreshCw,
  Settings2,
  Sparkles,
  SquareCheck,
  Type,
} from 'lucide-react';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useMilestoneVersions } from '../../hooks/useMilestoneVersions';
import { formatRelativeTime } from '../../utils/dateUtils';
import {
  MilestoneVersion,
  ReleaseChanges,
  ReleaseCommit,
  ReleaseCommitType,
  releaseAPI,
} from '../../utils/releaseApi';
import { MilestoneVersionChip } from './MilestoneVersionChip';
import { ContentDictionaryModal } from './ContentDictionaryModal';
import {
  BUILD_GROUP,
  UNCLASSIFIED_GROUP,
  classifiedRatio,
  groupByContent,
} from '../../utils/releaseContent';

// ── 분류 표시 ──

const TYPE_META: Record<ReleaseCommitType, { label: string; cls: string }> = {
  feat: { label: '새 기능', cls: 'bg-bridge-accent/15 text-bridge-accent' },
  fix: { label: '버그 수정', cls: 'bg-rose-500/15 text-rose-600 dark:text-rose-400' },
  style: { label: '디자인', cls: 'bg-purple-500/15 text-purple-600 dark:text-purple-400' },
  perf: { label: '개선', cls: 'bg-amber-500/15 text-amber-600 dark:text-amber-400' },
  change: { label: '변경', cls: 'bg-sky-500/15 text-sky-600 dark:text-sky-400' },
  infra: { label: '설정·빌드', cls: 'bg-teal-500/15 text-teal-600 dark:text-teal-400' },
  etc: { label: '기타', cls: 'bg-slate-500/15 text-slate-500' },
};
const TYPE_ORDER: ReleaseCommitType[] = ['feat', 'fix', 'style', 'perf', 'change', 'infra', 'etc'];
const NO_FEATURE = '__none__';

type GroupBy = 'feature' | 'type' | 'content';

const GROUP_LABEL: Record<GroupBy, string> = {
  feature: '피처별',
  type: '유형별',
  content: '콘텐츠별',
};
const GROUP_BY_KEY = 'bridge:release-group-by';

interface ReleaseNotesViewProps {
  boardId: string;
  milestones: { id: string; title: string; start_date?: string; end_date?: string }[];
  /** 상단 마일스톤 줄에서 고른 마일스톤 ('all' / 'none' 이면 여기서 고르게 한다) */
  selectedMilestoneId: string;
  canEdit: boolean;
  onOpenTask: (taskId: string) => void;
}

/**
 * 칸반 탭 「업데이트」 — 고른 마일스톤에 연결된 버전 브랜치에 들어간 커밋.
 * 왼쪽은 피처별(또는 유형별) 변경 내역, 오른쪽은 계획 대비 점검.
 */
export function ReleaseNotesView({
  boardId,
  milestones,
  selectedMilestoneId,
  canEdit,
  onOpenTask,
}: ReleaseNotesViewProps) {
  const reduceMotion = useReducedMotion();
  const { versions, byMilestone, loaded, save } = useMilestoneVersions(boardId);

  // 상단에서 '전체'를 골랐으면 이 화면 안에서 고른다
  const [localMilestoneId, setLocalMilestoneId] = useState<string | null>(null);
  const milestoneId =
    selectedMilestoneId !== 'all' && selectedMilestoneId !== 'none'
      ? selectedMilestoneId
      : localMilestoneId;
  const milestone = milestones.find((m) => m.id === milestoneId) ?? null;
  const milestoneVersions = useMemo(
    () => (milestoneId ? (byMilestone[milestoneId] ?? []) : []),
    [byMilestone, milestoneId],
  );

  const [versionId, setVersionId] = useState<string | null>(null);
  const activeVersion: MilestoneVersion | undefined =
    milestoneVersions.find((v) => v.id === versionId) ?? milestoneVersions[0];

  const [changes, setChanges] = useState<ReleaseChanges | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [groupBy, setGroupByState] = useState<GroupBy>(() => {
    const saved = localStorage.getItem(GROUP_BY_KEY);
    return saved === 'type' || saved === 'content' ? saved : 'feature';
  });
  const setGroupBy = (g: GroupBy) => {
    setGroupByState(g);
    localStorage.setItem(GROUP_BY_KEY, g);
  };
  const [dictOpen, setDictOpen] = useState(false);
  const [hidden, setHidden] = useState<Set<ReleaseCommitType>>(() => new Set(['etc']));

  const load = useCallback(async () => {
    if (!activeVersion) {
      setChanges(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setChanges(await releaseAPI.changes(boardId, activeVersion.id));
    } catch (e) {
      setChanges(null);
      setError(e instanceof Error ? e.message : '변경 내역을 불러오지 못했어요');
    } finally {
      setLoading(false);
    }
    // 버전 번호·브랜치가 바뀌어도 다시 읽는다
  }, [boardId, activeVersion?.id, activeVersion?.version, activeVersion?.branch]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    load();
  }, [load]);

  const commits = useMemo(
    () => (changes?.commits ?? []).filter((c) => !hidden.has(c.type)),
    [changes, hidden],
  );
  const typeCounts = useMemo(() => {
    const m: Partial<Record<ReleaseCommitType, number>> = {};
    for (const c of changes?.commits ?? []) m[c.type] = (m[c.type] ?? 0) + 1;
    return m;
  }, [changes]);
  const featureById = useMemo(
    () => Object.fromEntries((changes?.features ?? []).map((f) => [f.id, f])),
    [changes],
  );

  const contentGroups = useMemo(
    () => (groupBy === 'content' ? groupByContent(commits, changes?.contents ?? []) : []),
    [groupBy, commits, changes],
  );
  const contentNameById = useMemo(
    () => Object.fromEntries((changes?.contents ?? []).map((c) => [c.id, c.name])),
    [changes],
  );

  const groups = useMemo(() => {
    if (groupBy === 'content') {
      return contentGroups.map((g) => ({
        key: g.key,
        title: g.title,
        color: g.color,
        stat: null as { linked: number; total: number } | null,
        items: g.items,
        typeCounts: g.typeCounts,
      }));
    }
    if (groupBy === 'type') {
      return TYPE_ORDER.map((t) => ({
        key: t,
        title: TYPE_META[t].label,
        color: null as string | null,
        stat: null as { linked: number; total: number } | null,
        items: commits.filter((c) => c.type === t),
        typeCounts: null as Partial<Record<ReleaseCommitType, number>> | null,
      })).filter((g) => g.items.length > 0);
    }
    const map = new Map<string, ReleaseCommit[]>();
    for (const c of commits) {
      const key = c.task?.feature_id ?? NO_FEATURE;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(c);
    }
    const order = (changes?.features ?? []).map((f) => f.id);
    return [...map.entries()]
      .sort(([a], [b]) => {
        if (a === NO_FEATURE) return 1;
        if (b === NO_FEATURE) return -1;
        return order.indexOf(a) - order.indexOf(b);
      })
      .map(([key, items]) => {
        const f = featureById[key];
        return {
          key,
          title: f?.title ?? '피처 미연결',
          color: f?.color ?? null,
          stat: f && f.task_total > 0 ? { linked: f.task_linked, total: f.task_total } : null,
          items,
          typeCounts: null as Partial<Record<ReleaseCommitType, number>> | null,
        };
      });
  }, [commits, groupBy, changes, featureById, contentGroups]);

  // ── 마일스톤 고르기 ──
  if (!milestone) {
    const withVersions = milestones.filter((m) => (byMilestone[m.id] ?? []).length > 0);
    return (
      <div className="custom-scrollbar h-full overflow-y-auto px-4 py-6 md:px-6">
        <EmptyState
          title="위 마일스톤 줄에서 마일스톤을 골라 주세요"
          desc="업데이트 탭은 마일스톤에 연결된 버전(예: 1.01.02) 브랜치의 변경 내역을 보여줘요."
        >
          {withVersions.length > 0 && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {withVersions.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setLocalMilestoneId(m.id)}
                  className="inline-flex items-center gap-2 rounded-xl border border-foreground/10 bg-foreground/5 px-3 py-1.5 text-xs font-bold text-foreground transition-colors hover:bg-foreground/10"
                >
                  {m.title}
                  <span className="rounded-full bg-bridge-accent/15 px-1.5 text-xs tabular-nums text-bridge-accent">
                    {byMilestone[m.id][0].version}
                  </span>
                </button>
              ))}
            </div>
          )}
        </EmptyState>
      </div>
    );
  }

  // ── 버전 없음 ──
  if (loaded && milestoneVersions.length === 0) {
    return (
      <div className="custom-scrollbar h-full overflow-y-auto px-4 py-6 md:px-6">
        <EmptyState
          title={`${milestone.title}에 연결된 버전이 없어요`}
          desc="버전 번호를 적으면 같은 이름의 브랜치를 찾아, 이 마일스톤에 들어간 변경 내역을 정리해 드려요."
        >
          {canEdit && (
            <div className="mt-4 flex justify-center">
              <MilestoneVersionChip
                boardId={boardId}
                milestoneId={milestone.id}
                versions={[]}
                allVersions={versions}
                canEdit={canEdit}
                onSave={(inputs) => save(milestone.id, inputs)}
              />
            </div>
          )}
        </EmptyState>
      </div>
    );
  }

  const status = changes?.status;
  const check = changes?.check;

  return (
    <div className="custom-scrollbar h-full overflow-y-auto px-4 pb-8 pt-2 md:px-6">
      {/* 버전 줄 */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold text-foreground md:text-lg">{milestone.title}</span>
        {milestoneVersions.length > 1 ? (
          <div className="inline-flex rounded-xl border border-foreground/[0.08] bg-foreground/[0.03] p-0.5">
            {milestoneVersions.map((v, i) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setVersionId(v.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs transition-colors ${
                  activeVersion?.id === v.id
                    ? 'bg-bridge-surface font-bold text-foreground'
                    : 'text-slate-400 hover:text-foreground'
                }`}
              >
                <span className="tabular-nums">{v.version}</span>
                <span
                  className={`rounded-full px-1.5 text-xs font-bold ${
                    i === 0
                      ? 'bg-bridge-accent/15 text-bridge-accent'
                      : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {i === 0 ? '본 버전' : '핫픽스'}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <span className="text-sm font-bold tabular-nums text-foreground md:text-lg">
            {activeVersion?.version}
          </span>
        )}
        {canEdit && (
          <MilestoneVersionChip
            boardId={boardId}
            milestoneId={milestone.id}
            versions={milestoneVersions}
            allVersions={versions}
            canEdit={canEdit}
            onSave={(inputs) => save(milestone.id, inputs)}
          />
        )}
        {status === 'BRANCH' && (
          <span className="rounded-full bg-teal-500/15 px-2 py-0.5 text-xs font-bold text-teal-600 dark:text-teal-400">
            {changes?.repos.some((r) => r.head_kind === 'BRANCH') ? '브랜치 있음' : '출시됨'}
          </span>
        )}
        {status === 'PLANNED' && (
          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-bold text-amber-600 dark:text-amber-400">
            예정
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          {changes?.repos
            .filter((r) => r.compare_url)
            .map((r) => (
              <a
                key={r.repo}
                href={r.compare_url!}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-foreground/10 bg-foreground/5 px-3 py-1.5 text-xs font-bold text-foreground transition-colors hover:bg-foreground/10"
              >
                <GitCompare className="h-3.5 w-3.5" />
                GitHub 비교
                {(changes?.repos.length ?? 0) > 1 && (
                  <span className="font-normal text-slate-400">{r.repo.split('/')[1]}</span>
                )}
              </a>
            ))}
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-foreground/10 bg-foreground/5 px-3 py-1.5 text-xs font-bold text-foreground transition-colors hover:bg-foreground/10 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            새로고침
          </button>
        </div>
      </div>

      {/* 비교 범위 */}
      {changes && changes.repos.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {changes.repos.map((r) => (
            <span
              key={r.repo}
              className="inline-flex items-center gap-1.5 rounded-lg border border-foreground/[0.08] bg-foreground/[0.03] px-2 py-0.5 text-xs text-slate-500"
            >
              <GitBranch className="h-3 w-3" />
              {changes.repos.length > 1 && <span className="text-slate-400">{r.repo}</span>}
              {r.error ? (
                <span className="text-rose-600 dark:text-rose-400">{r.error}</span>
              ) : (
                <>
                  <b className="font-mono font-medium text-slate-400">
                    {r.base ? `${r.base} … ${r.head}` : r.head}
                  </b>
                  {r.head_kind === 'TAG' && <span>· 빌드 태그 기준</span>}
                  {!r.base && <span>· 앞 버전 브랜치·태그가 없어 마일스톤 시작일 이후 커밋</span>}
                  {!r.head_exists && <span>· 버전 브랜치·태그가 아직 없어 작업 브랜치 기준</span>}
                  {r.truncated && <span>· 일부만 표시</span>}
                </>
              )}
            </span>
          ))}
        </div>
      )}

      {loading && !changes ? (
        <div className="flex h-60 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-bridge-accent" />
        </div>
      ) : error ? (
        <EmptyState title="변경 내역을 불러오지 못했어요" desc={error} />
      ) : status === 'NOT_CONNECTED' ? (
        <EmptyState
          title="GitHub 저장소가 연결되지 않았어요"
          desc="자동 리포트 설정에서 GitHub 앱을 설치하고 저장소를 고르면, 버전 브랜치의 변경 내역을 여기서 볼 수 있어요."
        />
      ) : changes ? (
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          {/* 왼쪽 — 변경 내역 */}
          <div className="min-w-0">
            {status === 'PLANNED' && (
              <div className="mb-3 rounded-xl border border-dashed border-amber-500/40 bg-amber-500/[0.06] px-3.5 py-2.5 text-xs text-slate-400">
                <b className="text-amber-600 dark:text-amber-400">예정 버전</b> — 아직{' '}
                <span className="font-mono">{activeVersion?.branch || activeVersion?.version}</span>{' '}
                브랜치가 없어서, 작업 브랜치 커밋 중 <u>이 마일스톤 태스크에 연결된 것</u>만
                보여줘요. 브랜치가 생기면 그 시점으로 확정돼요.
              </div>
            )}

            <div className="mb-3 flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-foreground/[0.08] bg-foreground/[0.03] p-0.5">
                {(['feature', 'type', 'content'] as GroupBy[]).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGroupBy(g)}
                    className={`rounded-lg px-2.5 py-1 text-xs transition-colors ${
                      groupBy === g
                        ? 'bg-bridge-surface font-bold text-foreground'
                        : 'text-slate-400 hover:text-foreground'
                    }`}
                  >
                    {GROUP_LABEL[g]}
                  </button>
                ))}
              </div>
              {TYPE_ORDER.filter((t) => typeCounts[t]).map((t) => {
                const off = hidden.has(t);
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={!off}
                    onClick={() =>
                      setHidden((prev) => {
                        const next = new Set(prev);
                        if (next.has(t)) next.delete(t);
                        else next.add(t);
                        return next;
                      })
                    }
                    className={`rounded-full px-2 py-0.5 text-xs font-bold transition-opacity ${TYPE_META[t].cls} ${
                      off ? 'opacity-40' : ''
                    }`}
                  >
                    {TYPE_META[t].label} {typeCounts[t]}
                  </button>
                );
              })}
              <span className="ml-auto hidden text-xs text-slate-500 md:inline">
                <SquareCheck className="mr-0.5 inline h-3 w-3" />
                키로 연결 · <Sparkles className="mx-0.5 inline h-3 w-3" />
                제목으로 추정
              </span>
            </div>

            {groupBy === 'content' && (
              <ContentBar
                ratio={classifiedRatio(contentGroups)}
                auto={(changes.contents ?? []).length > 0 && changes.contents.every((c) => c.auto)}
                empty={(changes.contents ?? []).length === 0}
                filesPending={changes.files_pending ?? 0}
                canEdit={canEdit}
                onEdit={() => setDictOpen(true)}
                groups={contentGroups.map((g) => ({
                  key: g.key,
                  title: g.title,
                  color: g.color,
                  count: g.items.length,
                }))}
              />
            )}

            {groups.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-foreground/10 px-4 py-12 text-center text-sm text-slate-500">
                {(changes.commits.length ?? 0) === 0
                  ? '이 범위에 커밋이 없어요'
                  : '고른 유형에 해당하는 커밋이 없어요'}
              </div>
            ) : (
              <div className="space-y-3">
                {groups.map((g, gi) => (
                  <motion.section
                    key={g.key}
                    id={`release-group-${g.key}`}
                    initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: reduceMotion ? 0 : gi * 0.04 }}
                    className="overflow-hidden rounded-2xl border border-foreground/[0.08] bg-bridge-obsidian"
                  >
                    <div
                      className="flex items-center gap-2 border-b border-foreground/[0.06] px-4 py-2.5"
                      style={g.color ? { boxShadow: `inset 0 2px 0 ${g.color}` } : undefined}
                    >
                      {g.color && (
                        <span className="h-2 w-2 rounded-full" style={{ background: g.color }} />
                      )}
                      {groupBy === 'type' && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-bold ${TYPE_META[g.key as ReleaseCommitType].cls}`}
                        >
                          {g.title}
                        </span>
                      )}
                      {groupBy !== 'type' && (
                        <h3
                          className={`text-xs font-bold md:text-sm ${
                            g.key === UNCLASSIFIED_GROUP ? 'text-slate-400' : 'text-foreground'
                          }`}
                        >
                          {g.title}
                        </h3>
                      )}
                      <span className="text-xs text-slate-500">커밋 {g.items.length}</span>
                      {g.typeCounts && <TypeMix counts={g.typeCounts} total={g.items.length} />}
                      {g.stat && (
                        <span className="ml-auto flex items-center gap-2 text-xs text-slate-400">
                          태스크 반영 {g.stat.linked}/{g.stat.total}
                          <span className="relative h-1 w-16 overflow-hidden rounded-full bg-foreground/[0.08]">
                            <span
                              className="absolute inset-y-0 left-0 rounded-full bg-emerald-500"
                              style={{ width: `${(g.stat.linked / g.stat.total) * 100}%` }}
                            />
                          </span>
                        </span>
                      )}
                    </div>
                    <ul>
                      {g.items.map((c) => (
                        <CommitRow
                          key={`${c.repo}:${c.sha}`}
                          commit={c}
                          showType={groupBy !== 'type'}
                          featureTitle={
                            groupBy === 'type' && c.task
                              ? featureById[c.task.feature_id]?.title
                              : undefined
                          }
                          onOpenTask={onOpenTask}
                          contentNames={groupBy === 'content' ? contentNameById : undefined}
                        />
                      ))}
                    </ul>
                  </motion.section>
                ))}
              </div>
            )}
          </div>

          {/* 오른쪽 — 점검 */}
          {check && (
            <aside className="space-y-3 lg:sticky lg:top-2 lg:self-start">
              <div className="rounded-2xl border border-foreground/[0.08] bg-bridge-obsidian p-4">
                <h4 className="mb-3 text-xs font-bold uppercase tracking-widest text-slate-400">
                  점검
                </h4>
                <div className="grid grid-cols-3 gap-2">
                  <Stat
                    label="반영 태스크"
                    value={check.linked_tasks}
                    tone="text-emerald-600 dark:text-emerald-400"
                  />
                  <Stat label="계획 태스크" value={check.planned_tasks} />
                  <Stat
                    label="계획 밖 커밋"
                    value={check.unlinked_commit_count}
                    tone="text-bridge-accent"
                  />
                </div>

                {status === 'BRANCH' && check.completed_without_commit_count > 0 && (
                  <div className="mt-4">
                    <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      완료인데 이 버전에 커밋 없음 {check.completed_without_commit_count}
                    </p>
                    <ul className="space-y-1">
                      {check.completed_without_commit.map((t) => (
                        <li key={t.id}>
                          <button
                            type="button"
                            onClick={() => onOpenTask(t.id)}
                            className="w-full rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-foreground/5"
                          >
                            <span className="block truncate text-foreground">
                              {t.key && (
                                <span className="mr-1.5 font-mono text-slate-500">{t.key}</span>
                              )}
                              {t.title}
                            </span>
                            {t.feature_title && (
                              <span className="text-slate-500">{t.feature_title}</span>
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                    {check.completed_without_commit_count >
                      check.completed_without_commit.length && (
                      <p className="mt-1 px-2 text-xs text-slate-500">
                        외{' '}
                        {check.completed_without_commit_count -
                          check.completed_without_commit.length}
                        개
                      </p>
                    )}
                    <p className="mt-2 px-2 text-xs text-slate-600">
                      코드 변경이 없는 일(기획·QA 등)이거나, 커밋에 태스크 키가 없어 연결을 못 찾은
                      경우예요.
                    </p>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-foreground/[0.08] bg-bridge-obsidian p-4 text-xs text-slate-400">
                <h4 className="mb-2 font-bold uppercase tracking-widest">연결 규칙</h4>
                <p>
                  커밋 메시지에 태스크 키(예:{' '}
                  <span className="font-mono text-foreground">STORY-42</span>)를 넣으면 그 태스크에
                  확실히 연결돼요. 없으면 이 마일스톤 태스크 제목과 단어가 겹칠 때만 추정해서
                  붙여요.
                </p>
              </div>
            </aside>
          )}
        </div>
      ) : null}

      {changes && (
        <ContentDictionaryModal
          open={dictOpen}
          onClose={() => setDictOpen(false)}
          boardId={boardId}
          contents={changes.contents ?? []}
          suggestions={changes.content_suggestions ?? { tags: [], folders: [] }}
          onSaved={load}
        />
      )}
    </div>
  );
}

function CommitRow({
  commit: c,
  showType,
  featureTitle,
  onOpenTask,
  contentNames,
}: {
  commit: ReleaseCommit;
  showType: boolean;
  featureTitle?: string;
  onOpenTask: (taskId: string) => void;
  /** 콘텐츠별 보기에서만 — 분류 근거 칩을 붙인다 */
  contentNames?: Record<string, string>;
}) {
  const reason = contentNames ? c.content : null;
  const altName = reason?.alt_id ? contentNames?.[reason.alt_id] : undefined;
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2.5 gap-y-1 border-b border-foreground/[0.04] px-4 py-2.5 last:border-b-0 hover:bg-foreground/[0.02]">
      {showType ? (
        <span
          className={`mt-0.5 rounded-full px-2 py-0.5 text-xs font-bold whitespace-nowrap ${TYPE_META[c.type].cls}`}
        >
          {TYPE_META[c.type].label}
        </span>
      ) : (
        <span />
      )}
      <span className="min-w-0 text-sm text-foreground">
        {c.scope && <span className="mr-1.5 text-xs font-bold text-slate-400">{c.scope}</span>}
        {c.subject}
      </span>
      <span className="flex items-center gap-2 text-xs text-slate-500">
        {c.author && <span className="hidden truncate sm:inline">{c.author}</span>}
        {c.committed_at && (
          <span className="hidden md:inline">{formatRelativeTime(c.committed_at)}</span>
        )}
        {c.html_url ? (
          <a
            href={c.html_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-0.5 font-mono hover:text-foreground"
          >
            {c.short_sha}
            <ExternalLink className="h-3 w-3" />
          </a>
        ) : (
          <span className="font-mono">{c.short_sha}</span>
        )}
      </span>
      {(c.task || featureTitle || (reason && reason.reason !== 'TASK') || altName) && (
        <span className="col-start-2 col-end-4 flex flex-wrap gap-1.5">
          {reason && reason.reason !== 'TASK' && (
            <span
              title={
                reason.reason === 'PATH'
                  ? '바뀐 파일 경로로 분류했어요'
                  : '커밋 제목의 단어로 분류했어요'
              }
              className="inline-flex items-center gap-1 rounded-lg border border-dashed border-foreground/20 px-2 text-xs text-slate-400"
            >
              {reason.reason === 'PATH' ? (
                <FolderOpen className="h-3 w-3" />
              ) : (
                <Type className="h-3 w-3" />
              )}
              <span className="font-mono">{reason.detail}</span>
            </span>
          )}
          {altName && (
            <span
              title="태스크 말머리로 분류했지만 바뀐 파일은 다른 콘텐츠 쪽이에요"
              className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2 text-xs text-amber-600 dark:text-amber-400"
            >
              <AlertTriangle className="h-3 w-3" />
              경로는 {altName}
            </span>
          )}
          {featureTitle && (
            <span className="rounded-lg border border-foreground/[0.08] px-2 text-xs text-slate-400">
              {featureTitle}
            </span>
          )}
          {c.task && (
            <button
              type="button"
              onClick={() => onOpenTask(c.task!.id)}
              title={
                c.task.inferred
                  ? '제목 단어로 추정한 연결이에요 — 확인이 필요해요'
                  : '커밋 메시지의 태스크 키로 연결됐어요'
              }
              className={`inline-flex max-w-full items-center gap-1 rounded-lg border px-2 text-xs text-slate-400 transition-colors hover:bg-foreground/5 hover:text-foreground ${
                c.task.inferred ? 'border-dashed border-foreground/20' : 'border-foreground/[0.08]'
              }`}
            >
              {c.task.inferred ? (
                <Sparkles className="h-3 w-3 shrink-0" />
              ) : (
                <SquareCheck className="h-3 w-3 shrink-0" />
              )}
              {c.task.key && <span className="font-mono">{c.task.key}</span>}
              <span className="truncate text-foreground">{c.task.title}</span>
            </button>
          )}
        </span>
      )}
    </li>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-xl bg-foreground/[0.03] px-2.5 py-2">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`text-lg font-bold tabular-nums ${tone ?? 'text-foreground'}`}>{value}</div>
    </div>
  );
}

function EmptyState({
  title,
  desc,
  children,
}: {
  title: string;
  desc: string;
  children?: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto mt-8 max-w-lg rounded-2xl border border-dashed border-foreground/10 px-6 py-12 text-center"
    >
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-bridge-accent/15 text-bridge-accent">
        <GitBranch className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-bold text-foreground md:text-base">{title}</h3>
      <p className="mx-auto mt-1 text-xs text-slate-400">{desc}</p>
      {children}
    </motion.div>
  );
}

/** 콘텐츠 그룹 헤더의 유형 비율 막대 */
function TypeMix({
  counts,
  total,
}: {
  counts: Partial<Record<ReleaseCommitType, number>>;
  total: number;
}) {
  const BAR: Record<ReleaseCommitType, string> = {
    feat: 'bg-bridge-accent',
    fix: 'bg-rose-500',
    style: 'bg-purple-500',
    perf: 'bg-amber-500',
    change: 'bg-sky-500',
    infra: 'bg-teal-500',
    etc: 'bg-slate-500',
  };
  const parts = TYPE_ORDER.filter((t) => counts[t]);
  return (
    <span
      className="ml-auto hidden items-center gap-2 text-xs text-slate-500 sm:flex"
      title={parts.map((t) => `${TYPE_META[t].label} ${counts[t]}`).join(' · ')}
    >
      {parts
        .slice(0, 3)
        .map((t) => `${TYPE_META[t].label} ${counts[t]}`)
        .join(' · ')}
      <span className="flex h-1.5 w-20 overflow-hidden rounded-full bg-foreground/[0.08]">
        {parts.map((t) => (
          <span
            key={t}
            className={BAR[t]}
            style={{ width: `${((counts[t] ?? 0) / total) * 100}%` }}
          />
        ))}
      </span>
    </span>
  );
}

/** 콘텐츠별 보기 위쪽 — 콘텐츠 바로가기, 분류율, 사전 편집 */
function ContentBar({
  ratio,
  auto,
  empty,
  filesPending,
  canEdit,
  onEdit,
  groups,
}: {
  ratio: number;
  auto: boolean;
  empty: boolean;
  filesPending: number;
  canEdit: boolean;
  onEdit: () => void;
  groups: { key: string; title: string; color: string | null; count: number }[];
}) {
  return (
    <div className="mb-3 space-y-2">
      {(auto || empty) && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-bridge-accent/40 bg-bridge-accent/[0.06] px-3.5 py-2.5 text-xs text-slate-400">
          <span className="min-w-0 flex-1">
            {empty
              ? '콘텐츠 사전이 비어 있어요. 콘텐츠 이름과 별칭(폴더·말머리)을 적으면 커밋을 그 기준으로 나눠요.'
              : '저장된 콘텐츠 사전이 없어 연결 태스크의 말머리로 임시로 나눴어요. 사전을 다듬으면 파일 경로·제목까지 보고 나눠요.'}
          </span>
          {canEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="rounded-lg bg-bridge-accent px-3 py-1 text-xs font-bold text-white"
            >
              사전 만들기
            </button>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        {groups.map((g) => (
          <button
            key={g.key}
            type="button"
            onClick={() =>
              document
                .getElementById(`release-group-${g.key}`)
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            className="inline-flex items-center gap-1.5 rounded-full border border-foreground/[0.08] px-2.5 py-0.5 text-xs text-foreground transition-colors hover:bg-foreground/5"
          >
            {g.color ? (
              <span className="h-2 w-2 rounded-full" style={{ background: g.color }} />
            ) : (
              <span
                className={`h-2 w-2 rounded-full ${
                  g.key === BUILD_GROUP ? 'bg-teal-500' : 'border border-dashed border-slate-400'
                }`}
              />
            )}
            {g.title}
            <span className="text-slate-500">{g.count}</span>
          </button>
        ))}
        <span className="ml-auto flex items-center gap-2 text-xs text-slate-500">
          {filesPending > 0 && (
            <span title="커밋마다 GitHub에서 파일 목록을 받는 중이에요. 새로고침하면 이어서 받아요.">
              파일 경로 {filesPending}건 받는 중 ·
            </span>
          )}
          분류 <b className="text-teal-600 dark:text-teal-400">{ratio}%</b>
          {canEdit && !auto && !empty && (
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-slate-400 transition-colors hover:bg-foreground/5 hover:text-foreground"
            >
              <Settings2 className="h-3.5 w-3.5" />
              콘텐츠 사전
            </button>
          )}
        </span>
      </div>
    </div>
  );
}
