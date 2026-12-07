import { describe, expect, it } from 'vitest';
import type { MindMapDocument, MindMapNode } from '../types';
import { mergeMindMapDocs, mindMapDocKey } from './mindMapMerge';

const f = (id: string, featureId: string, x = 0, y = 0): MindMapNode => ({
  id,
  kind: 'feature',
  feature_id: featureId,
  x,
  y,
});
const memo = (id: string, label: string): MindMapNode => ({
  id,
  kind: 'memo',
  label,
  color: '#6366F1',
  x: 0,
  y: 0,
});
const doc = (nodes: MindMapNode[], edges: MindMapDocument['edges'] = [], exp: string[] = []) => ({
  nodes,
  edges,
  expanded_features: exp,
});
const ids = (d: MindMapDocument) => d.nodes.map((n) => n.id).sort();

describe('mergeMindMapDocs', () => {
  it('다른 사람이 추가한 노드를, 내 이동이 덮어쓰지 않는다 (속성던전 시나리오)', () => {
    const base = doc([f('a', 'F1'), f('b', 'F2')]);
    const remote = doc([f('a', 'F1'), f('b', 'F2'), f('new', 'F3', 50, 50)]); // 남이 추가
    const local = doc([f('a', 'F1', 100, 100), f('b', 'F2')]); // 내가 a 이동
    const merged = mergeMindMapDocs(base, local, remote);
    expect(ids(merged)).toEqual(['a', 'b', 'new']);
    expect(merged.nodes.find((n) => n.id === 'a')).toMatchObject({ x: 100, y: 100 });
  });

  it('내가 추가한 노드와 남이 추가한 노드가 모두 남는다', () => {
    const base = doc([f('a', 'F1')]);
    const remote = doc([f('a', 'F1'), memo('m1', 'remote')]);
    const local = doc([f('a', 'F1'), memo('m2', 'mine')]);
    expect(ids(mergeMindMapDocs(base, local, remote))).toEqual(['a', 'm1', 'm2']);
  });

  it('내가 지운 노드는 지워지고, 남이 지운 노드는 내가 손대지 않았으면 지워진다', () => {
    const base = doc([f('a', 'F1'), f('b', 'F2'), f('c', 'F3')]);
    const remote = doc([f('a', 'F1'), f('b', 'F2')]); // 남이 c 삭제
    const local = doc([f('a', 'F1'), f('c', 'F3')]); // 내가 b 삭제
    expect(ids(mergeMindMapDocs(base, local, remote))).toEqual(['a']);
  });

  it('손대지 않은 노드는 남의 수정(이동)을 따른다', () => {
    const base = doc([f('a', 'F1')]);
    const remote = doc([f('a', 'F1', 9, 9)]);
    const local = doc([f('a', 'F1')]);
    expect(mergeMindMapDocs(base, local, remote).nodes[0]).toMatchObject({ x: 9, y: 9 });
  });

  it('같은 피처를 양쪽에서 올리면 remote 노드 하나만 남고, 사라진 노드의 엣지는 버린다', () => {
    const base = doc([memo('m', 'hub')]);
    const remote = doc([memo('m', 'hub'), f('r', 'F9')]);
    const local = doc(
      [memo('m', 'hub'), f('l', 'F9')],
      [{ id: 'e1', source: 'm', target: 'l', source_handle: null, target_handle: null }],
    );
    const merged = mergeMindMapDocs(base, local, remote);
    expect(ids(merged)).toEqual(['m', 'r']);
    expect(merged.edges).toEqual([]);
  });

  it('펼침 상태는 양쪽 변경을 합친다', () => {
    const base = doc([], [], ['F1', 'F2']);
    const remote = doc([], [], ['F1', 'F2', 'F3']);
    const local = doc([], [], ['F2', 'F4']); // F1 접고 F4 펼침
    expect(mergeMindMapDocs(base, local, remote).expanded_features?.sort()).toEqual([
      'F2',
      'F3',
      'F4',
    ]);
  });
});

describe('mindMapDocKey', () => {
  it('배열·키 순서가 달라도 같은 키', () => {
    const a = doc([f('a', 'F1'), memo('m', 'x')], [], ['F1', 'F2']);
    const b = doc(
      [{ y: 0, x: 0, label: 'x', kind: 'memo', id: 'm', color: '#6366F1' }, f('a', 'F1')],
      [],
      ['F2', 'F1'],
    );
    expect(mindMapDocKey(a)).toBe(mindMapDocKey(b));
  });
});
