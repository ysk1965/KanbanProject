package com.kanban.domain.imagevote;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ImageVoteBallotRepository extends JpaRepository<ImageVoteBallot, String> {
    Optional<ImageVoteBallot> findByVoteIdAndVoterKey(String voteId, String voterKey);

    List<ImageVoteBallot> findByVoteId(String voteId);

    long countByVoteId(String voteId);

    /** 투표별 참여 수 — [voteId, count] */
    @Query("SELECT b.vote.id, COUNT(b) FROM ImageVoteBallot b WHERE b.vote.id IN :voteIds GROUP BY b.vote.id")
    List<Object[]> countGroupByVoteIds(@Param("voteIds") Collection<String> voteIds);
}
