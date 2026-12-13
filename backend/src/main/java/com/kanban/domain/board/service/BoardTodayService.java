package com.kanban.domain.board.service;

import com.kanban.domain.board.BoardRepository;
import com.kanban.domain.board.dto.TodayResponse;
import com.kanban.domain.dailychecklist.dto.DailyChecklistResponse;
import com.kanban.domain.dailychecklist.service.DailyChecklistResolver;
import com.kanban.domain.personal.PersonalEventRepository;
import com.kanban.domain.personal.dto.PersonalEventResponse;
import com.kanban.domain.sprint.SprintRepository;
import com.kanban.domain.task.Task;
import com.kanban.domain.task.TaskRepository;
import com.kanban.domain.task.dto.TaskResponse;
import com.kanban.domain.task.service.TaskService;
import com.kanban.global.exception.BusinessException;
import com.kanban.global.exception.ErrorCode;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class BoardTodayService {

    private final BoardRepository boardRepository;
    private final PersonalEventRepository personalEventRepository;
    private final DailyChecklistResolver dailyChecklistResolver;
    private final SprintRepository sprintRepository;
    private final TaskRepository taskRepository;

    private final BoardPermissionService boardPermissionService;
    private final TaskService taskService;

    public TodayResponse getToday(String boardId, String userId) {
        boardRepository.findById(boardId).orElseThrow(() -> new BusinessException(ErrorCode.BOARD_NOT_FOUND));

        boardPermissionService.checkViewerOrAbove(boardId, userId);

        LocalDate today = LocalDate.now(ZoneOffset.UTC);

        // 기존 TaskService 활용 (N+1 방지된 배치 조회)
        TaskResponse.ListResponse allTasks = taskService.getTasks(boardId, userId, null, null, null);

        // 마감이 빈 태스크는 담긴 스프린트의 종료일을 마감으로 본다 (FE utils/taskSprintDates 와 같은 규칙)
        Set<String> sprintEndsTodayTaskIds = sprintRepository.findByBoardId(boardId).stream()
                .filter(s -> today.equals(s.getEndDate()))
                .flatMap(s -> taskRepository.findBySprintId(s.getId()).stream())
                .map(Task::getId)
                .collect(Collectors.toSet());

        // 오늘 마감 Task (미완료)
        List<TaskResponse.Simple> dueTodayTasks = allTasks.getTasks().stream()
                .filter(t -> !t.isCompleted()
                        && (today.equals(t.getDueDate())
                                || (t.getDueDate() == null && sprintEndsTodayTaskIds.contains(t.getId()))))
                .toList();

        // 진행중 Task (미완료)
        List<TaskResponse.Simple> inProgressTasks =
                allTasks.getTasks().stream().filter(t -> !t.isCompleted()).toList();

        // 오늘 PersonalEvent (user_id 기준)
        List<PersonalEventResponse.Detail> personalEvents =
                personalEventRepository.findByUserIdAndDate(userId, today).stream()
                        .map(PersonalEventResponse.Detail::of)
                        .toList();

        // 오늘의 체크리스트 (항목 기간에서 파생 + 핀 - 제외)
        List<DailyChecklistResponse.ItemResponse> dailyChecklistResponses =
                dailyChecklistResolver.resolveForAssignee(boardId, today, userId).stream()
                        .map(DailyChecklistResponse.ItemResponse::of)
                        .toList();

        // 완료율
        long totalTasks = allTasks.getTasks().size();
        long completedTasks = allTasks.getTasks().stream()
                .filter(TaskResponse.Simple::isCompleted)
                .count();
        double completionRate = totalTasks > 0 ? (double) completedTasks / totalTasks : 0.0;

        return TodayResponse.builder()
                .dueTodayTasks(dueTodayTasks)
                .inProgressTasks(inProgressTasks)
                .personalEvents(personalEvents)
                .dailyChecklist(dailyChecklistResponses)
                .completionRate(completionRate)
                .build();
    }
}
