-- 제보는 이제 '{마일스톤}_이슈' 태스크의 체크리스트 항목으로 들어간다 — 완료 회신·바로가기에 쓰는 항목 ID
DO $$ BEGIN
    ALTER TABLE board_issue_reports ADD COLUMN checklist_item_id VARCHAR(36);
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_board_issue_reports_checklist_item ON board_issue_reports(checklist_item_id);
CREATE INDEX IF NOT EXISTS idx_board_issue_reports_task ON board_issue_reports(task_id);
