/**
 * 짧은 제목끼리의 유사도 (0~1). 한글은 띄어쓰기가 들쭉날쭉해 단어보다 글자 2-gram 이 잘 맞는다.
 * 공백·문장부호를 걷어낸 뒤 2-gram 집합의 Dice 계수를 쓴다.
 */
export function titleSimilarity(a: string, b: string): number {
  const ga = bigrams(a);
  const gb = bigrams(b);
  if (ga.size === 0 || gb.size === 0) return 0;
  let common = 0;
  for (const g of ga) if (gb.has(g)) common++;
  return (2 * common) / (ga.size + gb.size);
}

function bigrams(text: string): Set<string> {
  const s = text.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
  const out = new Set<string>();
  for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2));
  return out;
}

/** 후보 중 기준 제목과 비슷한 것 상위 n개 (임계값 이상만) */
export function topSimilar<T>(
  title: string,
  candidates: T[],
  getTitle: (c: T) => string,
  n = 3,
  threshold = 0.4,
): T[] {
  return candidates
    .map((c) => ({ c, score: titleSimilarity(title, getTitle(c)) }))
    .filter((x) => x.score >= threshold)
    .sort((x, y) => y.score - x.score)
    .slice(0, n)
    .map((x) => x.c);
}
