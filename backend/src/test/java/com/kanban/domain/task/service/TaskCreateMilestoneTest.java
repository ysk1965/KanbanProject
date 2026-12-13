package com.kanban.domain.task.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.kanban.domain.board.Board;
import com.kanban.domain.feature.Feature;
import com.kanban.domain.milestone.Milestone;
import com.kanban.domain.milestone.MilestoneFeature;
import com.kanban.domain.milestone.MilestoneFeatureRepository;
import com.kanban.domain.milestone.MilestoneRepository;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
@DisplayName("태스크 생성 시 마일스톤 결정 — null=자동, \"\"=미배치, 값=그 마일스톤")
class TaskCreateMilestoneTest {

    @Mock
    MilestoneFeatureRepository milestoneFeatureRepository;

    @Mock
    MilestoneRepository milestoneRepository;

    @InjectMocks
    TaskService taskService;

    Board board;
    Feature feature;
    Milestone march;
    Milestone april;

    @BeforeEach
    void setUp() {
        board = mock(Board.class);
        when(board.getId()).thenReturn("board-1");
        feature = mock(Feature.class);
        when(feature.getId()).thenReturn("feature-1");
        march = mock(Milestone.class);
        when(march.getId()).thenReturn("ms-march");
        when(march.getBoard()).thenReturn(board);
        april = mock(Milestone.class);
        when(april.getId()).thenReturn("ms-april");
        when(april.getBoard()).thenReturn(board);

        MilestoneFeature link = mock(MilestoneFeature.class);
        when(link.getMilestone()).thenReturn(march);
        when(milestoneFeatureRepository.findByFeatureIdOrderByMilestoneStartDate("feature-1"))
                .thenReturn(List.of(link));
    }

    @Test
    @DisplayName("미전달(null)이면 피처의 대표(가장 이른) 마일스톤")
    void nullPicksPrimary() {
        assertThat(taskService.resolveCreateMilestone(board, feature, null)).isSameAs(march);
    }

    @Test
    @DisplayName("빈 문자열은 사용자가 고른 '마일스톤 없음' — 피처에 연결이 있어도 붙이지 않는다")
    void emptyMeansNone() {
        assertThat(taskService.resolveCreateMilestone(board, feature, "")).isNull();
        verifyNoInteractions(milestoneRepository);
    }

    @Test
    @DisplayName("연결 안 된 마일스톤을 지정하면 그 마일스톤에 만들고 피처를 자동 연결")
    void explicitLinksFeature() {
        when(milestoneRepository.findById("ms-april")).thenReturn(Optional.of(april));
        when(milestoneFeatureRepository.findByMilestoneIdAndFeatureId("ms-april", "feature-1"))
                .thenReturn(Optional.empty());

        assertThat(taskService.resolveCreateMilestone(board, feature, "ms-april"))
                .isSameAs(april);
        verify(milestoneFeatureRepository).save(any(MilestoneFeature.class));
    }

    @Test
    @DisplayName("이미 연결된 마일스톤이면 링크를 다시 만들지 않는다")
    void explicitAlreadyLinked() {
        when(milestoneRepository.findById("ms-march")).thenReturn(Optional.of(march));
        when(milestoneFeatureRepository.findByMilestoneIdAndFeatureId("ms-march", "feature-1"))
                .thenReturn(Optional.of(mock(MilestoneFeature.class)));

        assertThat(taskService.resolveCreateMilestone(board, feature, "ms-march"))
                .isSameAs(march);
        verify(milestoneFeatureRepository, never()).save(any());
    }
}
