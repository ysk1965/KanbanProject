package com.kanban.domain.mindmap.dto;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
@AllArgsConstructor
public class MindMapResponse {
    private List<JsonNode> nodes;
    private List<JsonNode> edges;
    /** 펼쳐진 Feature id 목록 */
    private List<String> expandedFeatures;
    /** 현재 문서 revision (저장 행이 없으면 0) */
    private long revision;
}
