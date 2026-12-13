-- 피처 직접 입력 기간 정리
-- 피처 기간은 더 이상 저장하지 않고 하위 태스크 → 연결 마일스톤 순으로 계산한다
-- (FE utils/featurePeriod.ts, BE ManagementService.computeFeatureEnds).
-- 남아 있는 직접 입력값은 계산값과 어긋나므로 비운다. 컬럼 삭제는 안정화 후 별도 마이그레이션.
-- 멱등: 이미 NULL 이면 영향 없음.
UPDATE features
SET start_date = NULL,
    due_date   = NULL
WHERE start_date IS NOT NULL
   OR due_date IS NOT NULL;
