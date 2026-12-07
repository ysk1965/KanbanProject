package com.kanban.domain.imagevote;

import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ImageVoteCandidateRepository extends JpaRepository<ImageVoteCandidate, String> {
    List<ImageVoteCandidate> findByVoteIdOrderByPositionAsc(String voteId);

    /** 여러 투표의 후보 일괄 조회 (목록 썸네일·후보 수용) */
    @Query("SELECT c FROM ImageVoteCandidate c WHERE c.vote.id IN :voteIds ORDER BY c.position ASC")
    List<ImageVoteCandidate> findByVoteIdIn(@Param("voteIds") Collection<String> voteIds);
}
