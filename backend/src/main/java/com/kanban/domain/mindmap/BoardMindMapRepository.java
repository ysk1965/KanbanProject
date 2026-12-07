package com.kanban.domain.mindmap;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BoardMindMapRepository extends JpaRepository<BoardMindMap, String> {

    Optional<BoardMindMap> findByBoardId(String boardId);

    /** 저장 시 revision 비교-증가를 직렬화하기 위한 행 잠금 조회 */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT m FROM BoardMindMap m WHERE m.boardId = :boardId")
    Optional<BoardMindMap> findByBoardIdForUpdate(@Param("boardId") String boardId);
}
