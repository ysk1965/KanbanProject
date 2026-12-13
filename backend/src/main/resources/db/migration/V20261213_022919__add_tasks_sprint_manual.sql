-- 태스크의 기간(스프린트)을 사람이 직접 정했는가.
-- true면 나눈 마일스톤의 날짜 기반 자동 배치·날짜 추종이 건드리지 않는다.
DO $$ BEGIN
    ALTER TABLE tasks ADD COLUMN sprint_manual BOOLEAN NOT NULL DEFAULT FALSE;
    -- 기존 태스크는 지금까지 사람이 담고 뺀 결과이므로 손으로 정한 것으로 본다.
    -- (배포 직후 나눈 마일스톤의 백로그가 한꺼번에 자동 배치되는 것을 막는다. 컬럼을 처음 만들 때만 실행)
    UPDATE tasks SET sprint_manual = TRUE;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;
