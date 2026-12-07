import { describe, expect, it } from 'vitest';
import { titleSimilarity, topSimilar } from './textSimilarity';

describe('titleSimilarity', () => {
  it('띄어쓰기·문장부호가 달라도 같은 말이면 높다', () => {
    expect(titleSimilarity('보상 팝업이 두 번 떠요!', '보상팝업이 두번 떠요')).toBeGreaterThan(0.9);
  });
  it('관련 없는 제목은 낮다', () => {
    expect(titleSimilarity('보상 팝업 중복', '덱 저장 버튼 위치')).toBeLessThan(0.2);
  });
  it('빈 문자열은 0', () => {
    expect(titleSimilarity('', '보상')).toBe(0);
  });
});

describe('topSimilar', () => {
  it('임계값 이상만 점수순으로', () => {
    const tasks = ['덱 저장 버튼', '스토리 3-7 보상 팝업 닫기 안 됨', '보상 팝업 중복 노출 수정'];
    const picked = topSimilar('스토리 3-7 보상 팝업 중복', tasks, (t) => t);
    expect(picked).toHaveLength(2);
    expect(picked).not.toContain('덱 저장 버튼');
    expect(topSimilar('보상 팝업', tasks, (t) => t, 1)).toHaveLength(1);
  });
});
