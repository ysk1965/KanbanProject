package com.kanban.domain.issuereport;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kanban.domain.block.Block;
import com.kanban.domain.block.BlockRepository;
import com.kanban.domain.block.BlockType;
import com.kanban.domain.block.FixedBlockType;
import com.kanban.domain.board.Board;
import com.kanban.domain.board.BoardMember;
import com.kanban.domain.board.BoardMemberRepository;
import com.kanban.domain.board.BoardRepository;
import com.kanban.domain.board.BoardRole;
import com.kanban.domain.checklist.ChecklistItemRepository;
import com.kanban.domain.feature.Feature;
import com.kanban.domain.feature.FeatureRepository;
import com.kanban.domain.issuereport.dto.IssueReportRequest;
import com.kanban.domain.issuereport.dto.IssueReportResponse;
import com.kanban.domain.issuereport.service.IssueReportService;
import com.kanban.domain.milestone.Milestone;
import com.kanban.domain.milestone.MilestoneRepository;
import com.kanban.domain.sprint.Sprint;
import com.kanban.domain.sprint.SprintRepository;
import com.kanban.domain.task.TaskRepository;
import com.kanban.domain.user.User;
import com.kanban.domain.user.UserRepository;
import com.kanban.global.exception.BusinessException;
import com.kanban.global.exception.ErrorCode;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;

/** 보드 제보함 흐름 — test 프로파일(H2)에서 서비스를 실제 저장소로 끝까지 돌린다. */
@SpringBootTest
@ActiveProfiles("test")
@DisplayName("보드 제보함 흐름")
class IssueReportFlowTest {

    @Autowired
    IssueReportService service;

    @Autowired
    TransactionTemplate tx;

    @Autowired
    UserRepository userRepository;

    @Autowired
    BoardRepository boardRepository;

    @Autowired
    BoardMemberRepository boardMemberRepository;

    @Autowired
    BlockRepository blockRepository;

    @Autowired
    FeatureRepository featureRepository;

    @Autowired
    TaskRepository taskRepository;

    @Autowired
    ChecklistItemRepository checklistItemRepository;

    @Autowired
    MilestoneRepository milestoneRepository;

    @Autowired
    SprintRepository sprintRepository;

    @Autowired
    BoardIssueReportRepository reportRepository;

    record Fixture(String boardId, String featureId, String ownerId, String memberId, String viewerId) {}

    private Fixture setup() {
        return tx.execute(s -> {
            User owner = newUser("오너");
            User member = newUser("멤버");
            User viewer = newUser("뷰어");
            Board board = boardRepository.save(
                    Board.builder().name("오토배틀러").owner(owner).build());
            boardMemberRepository.save(BoardMember.builder()
                    .board(board)
                    .user(owner)
                    .role(BoardRole.OWNER)
                    .build());
            boardMemberRepository.save(BoardMember.builder()
                    .board(board)
                    .user(member)
                    .role(BoardRole.MEMBER)
                    .build());
            boardMemberRepository.save(BoardMember.builder()
                    .board(board)
                    .user(viewer)
                    .role(BoardRole.VIEWER)
                    .build());
            blockRepository.save(Block.builder()
                    .board(board)
                    .name("Task")
                    .type(BlockType.FIXED)
                    .fixedType(FixedBlockType.TASK)
                    .position(0)
                    .build());
            Feature feature = featureRepository.save(
                    Feature.builder().board(board).title("스토리 모드").build());
            return new Fixture(board.getId(), feature.getId(), owner.getId(), member.getId(), viewer.getId());
        });
    }

    private User newUser(String name) {
        return userRepository.save(User.builder()
                .email(UUID.randomUUID() + "@test.local")
                .name(name)
                .build());
    }

    private IssueReportRequest.Create create(String title) {
        return new IssueReportRequest.Create(title, "iOS 에서만 재현", IssueReportKind.BUG, IssueReportSeverity.HIGH, null);
    }

    @Test
    @DisplayName("뷰어도 제보 가능, 번호는 보드별 1부터, 대기 수에 잡힌다")
    void viewerCanReportAndNumbersIncrement() {
        Fixture f = setup();
        IssueReportResponse.Item first = service.create(f.boardId(), f.viewerId(), create("보상 팝업 중복"));
        IssueReportResponse.Item second = service.create(f.boardId(), f.memberId(), create("덱 저장 버튼 위치"));

        assertThat(first.getReportNumber()).isEqualTo(1);
        assertThat(second.getReportNumber()).isEqualTo(2);
        assertThat(first.getStatus()).isEqualTo(IssueReportStatus.NEW);
        assertThat(first.getReporterName()).isEqualTo("뷰어");

        IssueReportResponse.ListResponse list = service.list(f.boardId(), f.viewerId());
        assertThat(list.getOpenCount()).isEqualTo(2);
        assertThat(list.getReports())
                .extracting(IssueReportResponse.Item::getReportNumber)
                .containsExactly(2, 1);
    }

    @Test
    @DisplayName("전환: 태스크 생성 + 설명에 제보 원문 + 담당자 체크리스트, 다시 처리하면 409")
    void convertCreatesTaskWithAssignee() {
        Fixture f = setup();
        IssueReportResponse.Item report = service.create(f.boardId(), f.memberId(), create("보상 팝업 중복"));

        IssueReportResponse.ConvertResult result = service.convert(
                f.boardId(),
                report.getId(),
                f.ownerId(),
                new IssueReportRequest.Convert(f.featureId(), null, null, f.memberId(), false, null));

        assertThat(result.getReport().getStatus()).isEqualTo(IssueReportStatus.ACCEPTED);
        assertThat(result.getTaskKey()).isNotBlank();
        assertThat(result.getReport().getTaskKey()).isEqualTo(result.getTaskKey());

        tx.executeWithoutResult(s -> {
            var task = taskRepository.findById(result.getTaskId()).orElseThrow();
            assertThat(task.getTitle()).isEqualTo("보상 팝업 중복");
            assertThat(task.getDescription())
                    .contains("iOS 에서만 재현")
                    .contains("제보 #R-1")
                    .contains("멤버");
            var items = checklistItemRepository.findByTaskIdOrderByPositionAsc(task.getId());
            assertThat(items).hasSize(1);
            assertThat(items.get(0).getAssignee().getId()).isEqualTo(f.memberId());
        });

        assertThat(service.list(f.boardId(), f.ownerId()).getOpenCount()).isZero();
        assertThatThrownBy(() ->
                        service.decline(f.boardId(), report.getId(), f.ownerId(), new IssueReportRequest.Decline("중복")))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).getErrorCode())
                .isEqualTo(ErrorCode.ISSUE_REPORT_ALREADY_TRIAGED);
    }

    @Test
    @DisplayName("분류는 관리자 이상만 — 멤버가 반려하면 거부")
    void memberCannotTriage() {
        Fixture f = setup();
        IssueReportResponse.Item report = service.create(f.boardId(), f.memberId(), create("일러 해상도"));
        assertThatThrownBy(() -> service.decline(
                        f.boardId(), report.getId(), f.memberId(), new IssueReportRequest.Decline("아님")))
                .isInstanceOf(BusinessException.class);
    }

    @Test
    @DisplayName("반려 → 되돌리기 → 보류 → 병합(태스크 댓글)")
    void declineReopenSnoozeMerge() {
        Fixture f = setup();
        IssueReportResponse.Item report = service.create(f.boardId(), f.memberId(), create("상점 탭 멈춤"));

        IssueReportResponse.Item declined =
                service.decline(f.boardId(), report.getId(), f.ownerId(), new IssueReportRequest.Decline("의도된 동작"));
        assertThat(declined.getStatus()).isEqualTo(IssueReportStatus.DECLINED);
        assertThat(declined.getDeclineReason()).isEqualTo("의도된 동작");
        assertThat(declined.getTriagedByName()).isEqualTo("오너");

        IssueReportResponse.Item reopened = service.reopen(f.boardId(), report.getId(), f.ownerId());
        assertThat(reopened.getStatus()).isEqualTo(IssueReportStatus.NEW);
        assertThat(reopened.getDeclineReason()).isNull();

        IssueReportResponse.Item snoozed =
                service.snooze(f.boardId(), report.getId(), f.ownerId(), new IssueReportRequest.Snooze(3));
        assertThat(snoozed.getStatus()).isEqualTo(IssueReportStatus.SNOOZED);
        assertThat(service.list(f.boardId(), f.ownerId()).getOpenCount()).isZero();
        assertThatThrownBy(() ->
                        service.merge(f.boardId(), report.getId(), f.ownerId(), new IssueReportRequest.Merge("x")))
                .isInstanceOf(BusinessException.class);

        service.reopen(f.boardId(), report.getId(), f.ownerId());
        IssueReportResponse.ConvertResult target = service.convert(
                f.boardId(),
                service.create(f.boardId(), f.memberId(), create("상점 로딩")).getId(),
                f.ownerId(),
                new IssueReportRequest.Convert(f.featureId(), "상점 로딩 개선", null, null, true, null));
        IssueReportResponse.Item merged = service.merge(
                f.boardId(), report.getId(), f.ownerId(), new IssueReportRequest.Merge(target.getTaskId()));
        assertThat(merged.getStatus()).isEqualTo(IssueReportStatus.MERGED);
        assertThat(merged.getTaskTitle()).isEqualTo("상점 로딩 개선");
        // 마일스톤·스프린트가 없으면 스프린트 담기는 조용히 건너뛴다
        assertThat(target.getSprintName()).isNull();
    }

    @Test
    @DisplayName("스프린트를 지정해 전환하면 그 스프린트의 마일스톤으로 만들고 담는다")
    void convertIntoGivenSprint() {
        Fixture f = setup();
        String sprintId = tx.execute(s -> {
            Board board = boardRepository.findById(f.boardId()).orElseThrow();
            Milestone m = milestoneRepository.save(Milestone.builder()
                    .board(board)
                    .title("1차 업데이트")
                    .startDate(LocalDate.now().minusDays(3))
                    .endDate(LocalDate.now().plusDays(10))
                    .build());
            return sprintRepository
                    .save(Sprint.builder()
                            .milestone(m)
                            .name("Sprint 1")
                            .sequenceNo(1)
                            .startDate(LocalDate.now().minusDays(3))
                            .endDate(LocalDate.now().plusDays(10))
                            .build())
                    .getId();
        });
        IssueReportResponse.Item report = service.create(f.boardId(), f.memberId(), create("상점 탭 멈춤"));

        IssueReportResponse.ConvertResult result = service.convert(
                f.boardId(),
                report.getId(),
                f.ownerId(),
                new IssueReportRequest.Convert(f.featureId(), null, null, null, false, sprintId));

        assertThat(result.getSprintName()).isEqualTo("Sprint 1");
        tx.executeWithoutResult(s -> {
            var task = taskRepository.findById(result.getTaskId()).orElseThrow();
            assertThat(task.getSprint().getId()).isEqualTo(sprintId);
            assertThat(task.getMilestone().getId())
                    .isEqualTo(task.getSprint().getMilestone().getId());
        });
    }

    @Test
    @DisplayName("슬랙 제보로 만든 태스크가 완료되면 한 번만 완료 회신 표시")
    void completionNotifiedOnce() {
        Fixture f = setup();
        var slackReport = service.createFromSlack(
                f.boardId(),
                null,
                "QA 담당",
                "보상 팝업 중복",
                "iOS",
                IssueReportKind.BUG,
                IssueReportSeverity.HIGH,
                "T1",
                "C1",
                "1733550000.000100",
                "https://x.slack.com/archives/C1/p1733550000000100");
        assertThat(slackReport.getReporterName()).isEqualTo("QA 담당");
        IssueReportResponse.ConvertResult result = service.convert(
                f.boardId(),
                slackReport.getId(),
                f.ownerId(),
                new IssueReportRequest.Convert(f.featureId(), null, null, null, false, null));

        service.onTaskCompleted(result.getTaskId());
        var first = reportRepository.findById(slackReport.getId()).orElseThrow().getDoneNotifiedAt();
        assertThat(first).isNotNull();
        service.onTaskCompleted(result.getTaskId());
        assertThat(reportRepository.findById(slackReport.getId()).orElseThrow().getDoneNotifiedAt())
                .isEqualTo(first);
    }
}
