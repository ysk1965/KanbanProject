import { apiClient } from './api';

/**
 * 보드 「업데이트」 탭 — 마일스톤 버전 번호와 버전 브랜치에 들어간 커밋.
 * 백엔드: ReleaseController (/boards/{boardId}/releases/*, /milestones/{id}/versions)
 */

export interface MilestoneVersion {
  id: string;
  milestone_id: string;
  version: string;
  /** 버전 번호와 브랜치 이름이 다를 때만 채워짐. 없으면 version 이 곧 브랜치 이름 */
  branch?: string | null;
  /** 0 = 본 버전, 1.. = 핫픽스 */
  position: number;
}

export interface MilestoneVersionInput {
  version: string;
  branch?: string | null;
}

export type ReleaseRefKind = 'BRANCH' | 'TAG';

export interface ReleaseBranchStatus {
  connected: boolean;
  branch: string;
  /** ref = 찾은 브랜치·태그 이름(version/1.01.02, 1.01.02/6 등), kind = BRANCH·TAG */
  repos: { repo: string; exists: boolean; ref?: string | null; kind?: ReleaseRefKind | null }[];
}

export type ReleaseCommitType = 'feat' | 'fix' | 'style' | 'perf' | 'infra' | 'etc' | 'change';

export interface ReleaseCommit {
  repo: string;
  sha: string;
  short_sha: string;
  subject: string;
  type: ReleaseCommitType;
  scope?: string | null;
  author?: string | null;
  committed_at?: string | null;
  html_url?: string | null;
  task?: {
    id: string;
    key?: string | null;
    title: string;
    feature_id: string;
    /** true = 제목 단어로 추정한 연결 (확인 필요) */
    inferred: boolean;
  } | null;
  /** 콘텐츠별 분류 결과. null = 미분류 */
  content?: ReleaseContentMatch | null;
}

/** 콘텐츠 사전 한 줄. auto = 사전이 비어 있어 태스크 말머리로 임시로 만든 것 */
export interface ReleaseContent {
  id: string;
  name: string;
  color?: string | null;
  aliases: string[];
  auto: boolean;
}

export interface ReleaseContentInput {
  name: string;
  color?: string | null;
  aliases: string[];
}

export type ReleaseContentReason = 'TASK' | 'PATH' | 'WORD';

export interface ReleaseContentMatch {
  id: string;
  /** TASK = 태스크 말머리·제목 · PATH = 바뀐 파일 경로 · WORD = 커밋 제목 단어 */
  reason: ReleaseContentReason;
  detail?: string | null;
  /** 태스크와 다른 콘텐츠를 가리키는 경로가 있으면 그 콘텐츠 id */
  alt_id?: string | null;
}

export interface ReleaseContentSuggestion {
  name: string;
  count: number;
}

export interface ReleaseRepoRange {
  repo: string;
  head: string;
  /** 앞 버전 브랜치·태그. 없으면 마일스톤 시작일 이후 커밋으로 대신함 */
  base?: string | null;
  head_exists: boolean;
  head_kind?: ReleaseRefKind | null;
  base_kind?: ReleaseRefKind | null;
  compare_url?: string | null;
  commit_count: number;
  truncated: boolean;
  error?: string | null;
}

export interface ReleaseFeatureStat {
  id: string;
  title: string;
  color?: string | null;
  task_total: number;
  task_linked: number;
  commit_count: number;
}

export interface ReleaseChanges {
  version: MilestoneVersion;
  /** BRANCH = 브랜치·태그 있음(확정) · PLANNED = 브랜치·태그 없음(develop 기준 미리보기) · NOT_CONNECTED = GitHub 미연결 */
  status: 'BRANCH' | 'PLANNED' | 'NOT_CONNECTED';
  repos: ReleaseRepoRange[];
  commits: ReleaseCommit[];
  features: ReleaseFeatureStat[];
  check: {
    planned_tasks: number;
    linked_tasks: number;
    completed_without_commit_count: number;
    completed_without_commit: {
      id: string;
      key?: string | null;
      title: string;
      feature_title?: string | null;
    }[];
    unlinked_commit_count: number;
  };
  contents: ReleaseContent[];
  content_suggestions: { tags: ReleaseContentSuggestion[]; folders: ReleaseContentSuggestion[] };
  /** 파일 경로를 아직 못 받은 커밋 수 — 새로고침하면 이어서 받는다 */
  files_pending: number;
}

export const releaseAPI = {
  listVersions: (boardId: string) =>
    apiClient.get<MilestoneVersion[]>(`/boards/${boardId}/releases/versions`),

  replaceVersions: (boardId: string, milestoneId: string, versions: MilestoneVersionInput[]) =>
    apiClient.put<MilestoneVersion[]>(`/boards/${boardId}/milestones/${milestoneId}/versions`, {
      versions,
    }),

  branchStatus: (boardId: string, branch: string) =>
    apiClient.get<ReleaseBranchStatus>(
      `/boards/${boardId}/releases/branch-status?branch=${encodeURIComponent(branch)}`,
    ),

  listContents: (boardId: string) =>
    apiClient.get<ReleaseContent[]>(`/boards/${boardId}/releases/contents`),

  replaceContents: (boardId: string, contents: ReleaseContentInput[]) =>
    apiClient.put<ReleaseContent[]>(`/boards/${boardId}/releases/contents`, { contents }),

  changes: (boardId: string, versionId: string) =>
    apiClient.get<ReleaseChanges>(`/boards/${boardId}/releases/versions/${versionId}/changes`),
};

/** 버전 저장 후 다른 화면(마일스톤 칩·업데이트 탭)이 다시 읽도록 알리는 이벤트 */
export const MILESTONE_VERSIONS_CHANGED = 'bridge:milestone-versions-changed';

export function emitMilestoneVersionsChanged(boardId: string) {
  window.dispatchEvent(new CustomEvent(MILESTONE_VERSIONS_CHANGED, { detail: { boardId } }));
}

/** 숫자 단위 버전 비교 — 문자열 정렬이면 1.10.0 이 1.9.0 앞에 온다 */
export function compareVersions(a: string, b: string): number {
  const pa = a
    .match(/(\d+(?:\.\d+)+)$/)?.[1]
    ?.split('.')
    .map(Number);
  const pb = b
    .match(/(\d+(?:\.\d+)+)$/)?.[1]
    ?.split('.')
    .map(Number);
  if (!pa || !pb) return a.localeCompare(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/**
 * 다음 버전 추천 — 마지막 자리를 1 올린 값과, 가운데 자리를 1 올리고 끝을 0으로 만든 값.
 * 자릿수(0 채움)는 원래 모양을 따른다: 1.01.02 → 1.01.03 / 1.02.00
 */
export function suggestNextVersions(latest: string | null | undefined): string[] {
  if (!latest) return [];
  const m = latest.match(/^(.*?)(\d+(?:\.\d+)+)$/);
  if (!m) return [];
  const prefix = m[1];
  const parts = m[2].split('.');
  const pad = (n: number, like: string) => String(n).padStart(like.length, '0');
  const bump = (idx: number) =>
    prefix +
    parts.map((p, i) => (i < idx ? p : i === idx ? pad(Number(p) + 1, p) : pad(0, p))).join('.');
  const out = [bump(parts.length - 1)];
  if (parts.length >= 3) out.push(bump(parts.length - 2));
  return out;
}
