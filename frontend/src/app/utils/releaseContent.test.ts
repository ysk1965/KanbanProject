import { describe, expect, it } from 'vitest';
import type { ReleaseCommit, ReleaseContent } from './releaseApi';
import {
  BUILD_GROUP,
  UNCLASSIFIED_GROUP,
  classifiedRatio,
  groupByContent,
  parseAliases,
} from './releaseContent';

const commit = (sha: string, type: ReleaseCommit['type'], contentId?: string): ReleaseCommit => ({
  repo: 'o/r',
  sha,
  short_sha: sha,
  subject: sha,
  type,
  content: contentId ? { id: contentId, reason: 'PATH' } : null,
});

const contents: ReleaseContent[] = [
  { id: 'guild', name: '길드', aliases: [], auto: false },
  { id: 'event', name: '이벤트', aliases: [], auto: false, color: '#000000' },
  { id: 'empty', name: '빈 콘텐츠', aliases: [], auto: false },
];

describe('groupByContent', () => {
  it('커밋 많은 콘텐츠부터, 끝에 설정·빌드와 미분류', () => {
    const groups = groupByContent(
      [
        commit('a', 'fix', 'guild'),
        commit('b', 'feat', 'event'),
        commit('c', 'fix', 'event'),
        commit('d', 'infra'),
        commit('e', 'fix'),
      ],
      contents,
    );
    expect(groups.map((g) => g.key)).toEqual(['event', 'guild', BUILD_GROUP, UNCLASSIFIED_GROUP]);
    expect(groups[0].color).toBe('#000000');
    expect(groups[0].typeCounts).toEqual({ feat: 1, fix: 1 });
    expect(classifiedRatio(groups)).toBe(80);
  });

  it('사전에 없는 콘텐츠 id 는 미분류로', () => {
    const groups = groupByContent([commit('a', 'fix', 'gone')], contents);
    expect(groups.map((g) => g.key)).toEqual([UNCLASSIFIED_GROUP]);
  });
});

describe('parseAliases', () => {
  it('쉼표·줄바꿈으로 나누고 대소문자 무시 중복 제거', () => {
    expect(parseAliases('Guild, 길드전,\n guild ,Contents/Guild/')).toEqual([
      'Guild',
      '길드전',
      'Contents/Guild/',
    ]);
  });
});
