import { describe, expect, it } from 'vitest';
import { compareVersions, suggestNextVersions } from './releaseApi';

describe('compareVersions', () => {
  it('숫자 단위로 비교한다', () => {
    expect(compareVersions('1.10.0', '1.9.0')).toBeGreaterThan(0);
    expect(compareVersions('1.01.02', '1.01.03')).toBeLessThan(0);
    expect(compareVersions('1.01.02', '1.1.2')).toBe(0);
    expect(['1.01.10', '1.01.02', '1.02.00'].sort(compareVersions)).toEqual([
      '1.01.02',
      '1.01.10',
      '1.02.00',
    ]);
  });
});

describe('suggestNextVersions', () => {
  it('자릿수를 유지해 다음 번호를 추천한다', () => {
    expect(suggestNextVersions('1.01.02')).toEqual(['1.01.03', '1.02.00']);
    expect(suggestNextVersions('1.01.09')).toEqual(['1.01.10', '1.02.00']);
    expect(suggestNextVersions('release/1.2')).toEqual(['release/1.3']);
    expect(suggestNextVersions(null)).toEqual([]);
    expect(suggestNextVersions('develop')).toEqual([]);
  });
});
