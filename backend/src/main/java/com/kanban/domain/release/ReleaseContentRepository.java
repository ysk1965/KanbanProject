package com.kanban.domain.release;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ReleaseContentRepository extends JpaRepository<ReleaseContent, String> {

    List<ReleaseContent> findByBoardIdOrderByPositionAsc(String boardId);
}
