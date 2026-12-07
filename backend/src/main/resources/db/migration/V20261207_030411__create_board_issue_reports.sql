-- 보드 제보함: 슬랙·보드에서 가볍게 올린 이슈를 Owner/Admin 이 태스크로 배분하기 전 대기 칸.
-- users 참조는 모두 ON DELETE SET NULL (탈퇴 FK 함정 방지), 보드 삭제 시 함께 삭제.
CREATE TABLE IF NOT EXISTS board_issue_reports (
    id                  VARCHAR(36)  PRIMARY KEY,
    board_id            VARCHAR(36)  NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    report_number       INTEGER      NOT NULL,
    title               VARCHAR(200) NOT NULL,
    body                TEXT,
    kind                VARCHAR(20)  NOT NULL,
    severity            VARCHAR(20)  NOT NULL,
    status              VARCHAR(20)  NOT NULL,
    source              VARCHAR(30)  NOT NULL,
    reporter_id         VARCHAR(36)  REFERENCES users(id) ON DELETE SET NULL,
    reporter_name       VARCHAR(100),
    slack_team_id       VARCHAR(50),
    slack_channel_id    VARCHAR(50),
    slack_message_ts    VARCHAR(50),
    slack_permalink     VARCHAR(500),
    attachments_json    TEXT,
    task_id             VARCHAR(36)  REFERENCES tasks(id) ON DELETE SET NULL,
    triaged_by_id       VARCHAR(36)  REFERENCES users(id) ON DELETE SET NULL,
    triaged_at          TIMESTAMP,
    snooze_until        TIMESTAMP,
    decline_reason      VARCHAR(500),
    created_at          TIMESTAMP    NOT NULL,
    updated_at          TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uk_board_issue_reports_board_number
    ON board_issue_reports(board_id, report_number);
CREATE INDEX IF NOT EXISTS idx_board_issue_reports_board_status
    ON board_issue_reports(board_id, status);
-- 같은 슬랙 메시지를 여러 번 제보하지 않도록 (슬랙 출처일 때만)
CREATE UNIQUE INDEX IF NOT EXISTS uk_board_issue_reports_slack_message
    ON board_issue_reports(board_id, slack_channel_id, slack_message_ts)
    WHERE slack_message_ts IS NOT NULL;
