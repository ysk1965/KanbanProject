-- 마인드맵 동시 편집 덮어쓰기 방지용 낙관적 버전 (저장마다 +1, 클라이언트 base_revision 과 불일치 시 409)
DO $$ BEGIN
    ALTER TABLE board_mindmaps ADD COLUMN revision BIGINT NOT NULL DEFAULT 0;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;
