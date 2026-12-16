package com.kanban.domain.release;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MilestoneVersionRepository extends JpaRepository<MilestoneVersion, String> {

    @Query("SELECT v FROM MilestoneVersion v JOIN FETCH v.milestone m "
            + "WHERE m.board.id = :boardId ORDER BY m.startDate ASC, v.position ASC")
    List<MilestoneVersion> findByBoardId(@Param("boardId") String boardId);

    List<MilestoneVersion> findByMilestoneIdOrderByPositionAsc(String milestoneId);
}
