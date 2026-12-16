-- 마일스톤 ↔ 출시 버전(예: 1.01.02). 한 마일스톤에 본 버전 + 핫픽스처럼 여러 개가 붙을 수 있다.
-- branch 가 NULL 이면 버전 번호와 같은 이름의 브랜치를 찾는다(브랜치명은 다를 때만 적는 보조 값).
-- 마일스톤 삭제 시 함께 삭제.
CREATE TABLE IF NOT EXISTS milestone_versions (
    id            VARCHAR(36)  PRIMARY KEY,
    milestone_id  VARCHAR(36)  NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
    version       VARCHAR(50)  NOT NULL,
    branch        VARCHAR(200),
    position      INTEGER      NOT NULL DEFAULT 0,
    created_at    TIMESTAMP    NOT NULL,
    updated_at    TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_milestone_versions_milestone ON milestone_versions(milestone_id);
