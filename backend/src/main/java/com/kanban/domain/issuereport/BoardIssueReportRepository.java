package com.kanban.domain.issuereport;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BoardIssueReportRepository extends JpaRepository<BoardIssueReport, String> {

    @Query("SELECT r FROM BoardIssueReport r "
            + "LEFT JOIN FETCH r.reporter LEFT JOIN FETCH r.triagedBy "
            + "WHERE r.board.id = :boardId ORDER BY r.createdAt DESC")
    List<BoardIssueReport> findByBoardIdWithUsers(@Param("boardId") String boardId);

    @Query("SELECT COALESCE(MAX(r.reportNumber), 0) FROM BoardIssueReport r WHERE r.board.id = :boardId")
    int findMaxReportNumber(@Param("boardId") String boardId);

    @Query("SELECT r FROM BoardIssueReport r WHERE r.taskId = :taskId AND r.status IN :statuses")
    List<BoardIssueReport> findByTaskIdAndStatusIn(
            @Param("taskId") String taskId, @Param("statuses") List<IssueReportStatus> statuses);

    List<BoardIssueReport> findByChecklistItemIdAndStatus(String checklistItemId, IssueReportStatus status);

    Optional<BoardIssueReport> findByBoardIdAndSlackChannelIdAndSlackMessageTs(
            String boardId, String slackChannelId, String slackMessageTs);
}
