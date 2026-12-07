import type { MindMapDocument, MindMapEdge, MindMapNode } from '../types';

/**
 * 마인드맵 3-way 병합.
 *
 * 마인드맵은 보드당 문서 1개를 통째로 저장하므로, 다른 사람이 그 사이 저장한 문서를
 * 내 화면 상태로 덮어쓰면 그 사람이 추가한 노드가 사라진다. 서버가 409 로 거절하거나
 * 실시간 갱신 알림이 오면 최신본(remote)을 받아, 마지막으로 동기화한 기준본(base) 대비
 * 내가 바꾼 것(local)만 remote 위에 다시 얹는다.
 *
 * 규칙 (id 단위):
 * - local 에서 새로 생긴 항목 → 추가
 * - local 에서 바뀐 항목 → local 값으로 덮음
 * - local 에서 지운 항목 → remote 에서도 제거
 * - local 에서 손대지 않은 항목 → remote 그대로 (remote 의 추가·수정·삭제 반영)
 * - 같은 피처를 양쪽에서 각각 올린 경우 remote 쪽 노드 하나만 남긴다
 * - 끝점이 사라진 엣지는 제거
 */
export function mergeMindMapDocs(
  base: MindMapDocument,
  local: MindMapDocument,
  remote: MindMapDocument,
): MindMapDocument {
  const mergedNodes = mergeById<MindMapNode>(
    base.nodes || [],
    local.nodes || [],
    remote.nodes || [],
  );

  // 같은 피처 노드 중복 제거 — remote 노드가 앞에 오므로 remote 쪽이 남는다
  const seenFeatures = new Set<string>();
  const nodes = mergedNodes.filter((n) => {
    if (n.kind !== 'feature' || !n.feature_id) return true;
    if (seenFeatures.has(n.feature_id)) return false;
    seenFeatures.add(n.feature_id);
    return true;
  });

  const nodeIds = new Set(nodes.map((n) => n.id));
  const edges = mergeById<MindMapEdge>(
    base.edges || [],
    local.edges || [],
    remote.edges || [],
  ).filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target));

  const baseExp = new Set(base.expanded_features || []);
  const localExp = new Set(local.expanded_features || []);
  const expanded = new Set(remote.expanded_features || []);
  baseExp.forEach((id) => {
    if (!localExp.has(id)) expanded.delete(id);
  });
  localExp.forEach((id) => {
    if (!baseExp.has(id)) expanded.add(id);
  });

  return { nodes, edges, expanded_features: [...expanded] };
}

function mergeById<T extends { id: string }>(base: T[], local: T[], remote: T[]): T[] {
  const baseJson = new Map(base.map((x) => [x.id, stableStringify(x)]));
  const localIds = new Set(local.map((x) => x.id));
  // remote 순서를 유지하고, local 에서 새로 생긴 항목은 뒤에 붙는다
  const result = new Map(remote.map((x) => [x.id, x]));
  baseJson.forEach((_, id) => {
    if (!localIds.has(id)) result.delete(id);
  });
  local.forEach((x) => {
    const b = baseJson.get(x.id);
    if (b === undefined || b !== stableStringify(x)) result.set(x.id, x);
  });
  return [...result.values()];
}

/**
 * 순서 무관 비교 키 — 노드/엣지 배열 순서나 객체 키 순서가 달라도 내용이 같으면 같은 키.
 * 저장 여부 판단(변경 없음이면 PUT 생략)에 쓴다. 순서 차이로 불필요한 저장이 생기면
 * 다른 클라이언트가 다시 동기화하며 저장을 주고받는 핑퐁이 생길 수 있어서다.
 */
export function mindMapDocKey(doc: MindMapDocument): string {
  const byId = <T extends { id: string }>(arr: T[] | undefined) =>
    [...(arr || [])].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map(stableStringify);
  return JSON.stringify({
    n: byId(doc.nodes),
    e: byId(doc.edges),
    x: [...(doc.expanded_features || [])].sort(),
  });
}

function stableStringify(obj: object): string {
  const entries = Object.entries(obj)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return JSON.stringify(Object.fromEntries(entries));
}
