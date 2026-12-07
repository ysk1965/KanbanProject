package com.kanban.domain.imagevote;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ImageVoteRepository extends JpaRepository<ImageVote, String> {
    Optional<ImageVote> findByToken(String token);

    Optional<ImageVote> findByAdminToken(String adminToken);

    /** 노트별 투표 목록 (최신순) — 만든 사람 이름 표시용으로 createdBy fetch */
    @Query("SELECT v FROM ImageVote v JOIN FETCH v.createdBy "
            + "WHERE v.note.id = :noteId AND v.boardId = :boardId ORDER BY v.createdAt DESC")
    List<ImageVote> findByNoteIdAndBoardIdOrderByCreatedAtDesc(
            @Param("noteId") String noteId, @Param("boardId") String boardId);
}
