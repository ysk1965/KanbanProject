package com.kanban.domain.mindmap.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.kanban.domain.board.service.BoardPermissionService;
import com.kanban.domain.mindmap.BoardMindMap;
import com.kanban.domain.mindmap.BoardMindMapRepository;
import com.kanban.domain.mindmap.dto.MindMapRequest;
import com.kanban.domain.mindmap.dto.MindMapResponse;
import com.kanban.global.exception.BusinessException;
import com.kanban.global.exception.ErrorCode;
import com.kanban.global.websocket.WebSocketEventService;
import com.kanban.global.websocket.dto.BoardEventType;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MindMapService {

    private final BoardMindMapRepository mindMapRepository;

    private final BoardPermissionService boardPermissionService;
    private final ObjectMapper objectMapper;
    private final WebSocketEventService webSocketEventService;

    /** 마인드맵 조회 (Viewer 이상). 저장된 행이 없으면 빈 문서를 반환한다. */
    public MindMapResponse getMindMap(String boardId, String userId) {
        boardPermissionService.checkViewerOrAbove(boardId, userId);

        return mindMapRepository
                .findByBoardId(boardId)
                .map(this::toResponse)
                .orElseGet(() -> MindMapResponse.builder()
                        .nodes(new ArrayList<>())
                        .edges(new ArrayList<>())
                        .expandedFeatures(new ArrayList<>())
                        .build());
    }

    /**
     * 마인드맵 저장 (Member 이상). 보드당 1행 upsert.
     *
     * <p>문서 전체를 덮어쓰는 구조라, 다른 사람이 그 사이 저장한 노드를 지우지 않도록
     * {@code base_revision} 이 현재 revision 과 다르면 409 로 거절한다. 클라이언트는 최신본을 다시 받아
     * 자기 변경분과 병합한 뒤 재저장한다. 저장 성공 시 {@code MINDMAP_UPDATED} 로 다른 탭/사용자에게 알린다.
     */
    @Transactional
    public MindMapResponse saveMindMap(String boardId, String userId, MindMapRequest.Save request) {
        boardPermissionService.checkMemberOrAbove(boardId, userId);

        String data = serialize(request);
        Long baseRevision = request.getBaseRevision();

        BoardMindMap mindMap = mindMapRepository.findByBoardIdForUpdate(boardId).orElse(null);
        long current = mindMap == null ? 0L : mindMap.currentRevision();
        if (baseRevision != null && baseRevision != current) {
            throw new BusinessException(ErrorCode.MINDMAP_REVISION_CONFLICT);
        }
        if (mindMap == null) {
            mindMap = BoardMindMap.builder().boardId(boardId).build();
        }
        mindMap.updateData(data, userId);
        try {
            mindMap = mindMapRepository.saveAndFlush(mindMap);
        } catch (DataIntegrityViolationException e) {
            // 첫 저장이 동시에 들어와 board_id 유니크 충돌 — 먼저 만든 쪽이 이겼으니 재병합 유도
            throw new BusinessException(ErrorCode.MINDMAP_REVISION_CONFLICT);
        }

        long revision = mindMap.currentRevision();
        afterCommit(() -> webSocketEventService.sendBoardEvent(
                boardId, BoardEventType.MINDMAP_UPDATED, userId, null, Map.of("revision", revision)));

        return toResponse(mindMap);
    }

    /** 커밋 후 실행 — 수신 측이 이벤트를 받고 GET 했을 때 이미 새 revision 이 보이도록 */
    private void afterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }

    private String serialize(MindMapRequest.Save request) {
        ObjectNode root = objectMapper.createObjectNode();
        ArrayNode nodes = root.putArray("nodes");
        ArrayNode edges = root.putArray("edges");
        ArrayNode expandedFeatures = root.putArray("expanded_features");
        if (request.getNodes() != null) request.getNodes().forEach(nodes::add);
        if (request.getEdges() != null) request.getEdges().forEach(edges::add);
        if (request.getExpandedFeatures() != null) request.getExpandedFeatures().forEach(expandedFeatures::add);
        try {
            return objectMapper.writeValueAsString(root);
        } catch (Exception e) {
            log.warn("Failed to serialize mindmap data for board", e);
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE);
        }
    }

    private MindMapResponse toResponse(BoardMindMap mindMap) {
        List<JsonNode> nodes = new ArrayList<>();
        List<JsonNode> edges = new ArrayList<>();
        List<String> expandedFeatures = new ArrayList<>();
        if (mindMap.getData() != null && !mindMap.getData().isBlank()) {
            try {
                JsonNode root = objectMapper.readTree(mindMap.getData());
                if (root.has("nodes") && root.get("nodes").isArray()) {
                    root.get("nodes").forEach(nodes::add);
                }
                if (root.has("edges") && root.get("edges").isArray()) {
                    root.get("edges").forEach(edges::add);
                }
                if (root.has("expanded_features")
                        && root.get("expanded_features").isArray()) {
                    root.get("expanded_features").forEach(n -> {
                        if (n.isTextual()) expandedFeatures.add(n.asText());
                    });
                }
            } catch (Exception e) {
                log.warn("Failed to parse stored mindmap data for board {}", mindMap.getBoardId(), e);
            }
        }
        return MindMapResponse.builder()
                .nodes(nodes)
                .edges(edges)
                .expandedFeatures(expandedFeatures)
                .revision(mindMap.currentRevision())
                .build();
    }
}
