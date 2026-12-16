-- 업데이트 탭 「콘텐츠별」 분류용 콘텐츠 사전. 보드마다 콘텐츠 이름 + 별칭(태스크 말머리·폴더명·제목 단어).
-- aliases 는 줄바꿈으로 이은 문자열. 보드 삭제 시 함께 삭제.
CREATE TABLE IF NOT EXISTS release_contents (
    id          VARCHAR(36)  PRIMARY KEY,
    board_id    VARCHAR(36)  NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    name        VARCHAR(50)  NOT NULL,
    color       VARCHAR(20),
    aliases     TEXT,
    position    INTEGER      NOT NULL DEFAULT 0,
    created_at  TIMESTAMP    NOT NULL,
    updated_at  TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_release_contents_board ON release_contents(board_id);

-- 커밋별 바뀐 파일 경로 캐시. 커밋 내용은 바뀌지 않으므로 한 번 받으면 계속 쓴다. id = "{repo}@{sha}".
CREATE TABLE IF NOT EXISTS github_commit_files (
    id          VARCHAR(300) PRIMARY KEY,
    files       TEXT,
    created_at  TIMESTAMP    NOT NULL
);
