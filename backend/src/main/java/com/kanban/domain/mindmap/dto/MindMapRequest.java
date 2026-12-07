package com.kanban.domain.mindmap.dto;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.ArrayList;
import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

public class MindMapRequest {

    /**
     * 마인드맵 저장 요청. nodes/edges 항목은 {@link JsonNode}로 받아 클라이언트가 보낸 형태
     * (feature 노드는 feature_id+좌표, memo 노드는 label/color+좌표 등)를 그대로 보존한다.
     */
    @Getter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Save {
        private List<JsonNode> nodes = new ArrayList<>();
        private List<JsonNode> edges = new ArrayList<>();
        /** 펼쳐진 Feature id 목록 (마인드맵에서 Task 노드를 노출 중인 Feature) */
        private List<String> expandedFeatures = new ArrayList<>();
        /**
         * 클라이언트가 편집을 시작한 기준 revision. 서버 revision 과 다르면 409(MINDMAP_REVISION_CONFLICT) —
         * 다른 사람이 그 사이 저장한 문서를 통째로 덮어쓰지 않도록 한다. null 이면 검사 생략(구버전 클라이언트 호환).
         */
        private Long baseRevision;
    }
}
