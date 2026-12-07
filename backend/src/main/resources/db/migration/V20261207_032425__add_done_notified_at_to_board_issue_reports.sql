-- 제보로 만든/병합한 태스크가 완료되면 원 슬랙 스레드에 한 번만 ✅ 회신하기 위한 표시
DO $$ BEGIN
    ALTER TABLE board_issue_reports ADD COLUMN done_notified_at TIMESTAMP;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;
