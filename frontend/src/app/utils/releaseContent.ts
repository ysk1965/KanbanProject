import type { ReleaseCommit, ReleaseCommitType, ReleaseContent } from './releaseApi';

/** 콘텐츠 색 — 사전에 색을 안 정했으면 순서대로 돌려 쓴다 */
export const CONTENT_COLORS = [
  '#f472b6',
  '#a78bfa',
  '#fb923c',
  '#34d399',
  '#60a5fa',
  '#fbbf24',
  '#f87171',
  '#22d3ee',
  '#c084fc',
  '#a3e635',
];

export const BUILD_GROUP = '__build__';
export const UNCLASSIFIED_GROUP = '__none__';

export function contentColor(content: Pick<ReleaseContent, 'color'>, index: number): string {
  return content.color || CONTENT_COLORS[index % CONTENT_COLORS.length];
}

export interface ContentGroup {
  key: string;
  title: string;
  color: string | null;
  items: ReleaseCommit[];
  /** 유형별 커밋 수 — 헤더의 비율 막대 */
  typeCounts: Partial<Record<ReleaseCommitType, number>>;
}

/**
 * 커밋을 콘텐츠별로 묶는다. 콘텐츠는 커밋 많은 순(같으면 사전 순서),
 * 끝에 「설정·빌드」(분류 안 된 infra 커밋)와 「미분류」.
 */
export function groupByContent(
  commits: ReleaseCommit[],
  contents: ReleaseContent[],
): ContentGroup[] {
  const byId = new Map<string, ContentGroup>();
  contents.forEach((c, i) =>
    byId.set(c.id, {
      key: c.id,
      title: c.name,
      color: contentColor(c, i),
      items: [],
      typeCounts: {},
    }),
  );
  const build: ContentGroup = {
    key: BUILD_GROUP,
    title: '설정·빌드',
    color: null,
    items: [],
    typeCounts: {},
  };
  const none: ContentGroup = {
    key: UNCLASSIFIED_GROUP,
    title: '미분류',
    color: null,
    items: [],
    typeCounts: {},
  };

  for (const c of commits) {
    const g = (c.content && byId.get(c.content.id)) || (c.type === 'infra' ? build : none);
    g.items.push(c);
    g.typeCounts[c.type] = (g.typeCounts[c.type] ?? 0) + 1;
  }

  const order = new Map(contents.map((c, i) => [c.id, i]));
  const named = [...byId.values()]
    .filter((g) => g.items.length > 0)
    .sort((a, b) => b.items.length - a.items.length || order.get(a.key)! - order.get(b.key)!);
  return [...named, build, none].filter((g) => g.items.length > 0);
}

/** 분류율 — 「설정·빌드」는 분류된 것으로 친다 (콘텐츠가 아닌 게 맞으니) */
export function classifiedRatio(groups: ContentGroup[]): number {
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  if (total === 0) return 0;
  const none = groups.find((g) => g.key === UNCLASSIFIED_GROUP)?.items.length ?? 0;
  return Math.round(((total - none) / total) * 100);
}

/** "길드, Guild,  Contents/Guild/" → ['길드', 'Guild', 'Contents/Guild/'] (중복 제거) */
export function parseAliases(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[,\n]/)) {
    const a = raw.trim();
    if (a && !seen.has(a.toLowerCase())) {
      seen.add(a.toLowerCase());
      out.push(a);
    }
  }
  return out;
}
