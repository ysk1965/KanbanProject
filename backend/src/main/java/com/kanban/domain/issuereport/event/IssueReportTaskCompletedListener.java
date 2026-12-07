package com.kanban.domain.issuereport.event;

import com.kanban.domain.issuereport.service.IssueReportService;
import com.kanban.domain.task.event.ChecklistItemCompletedEvent;
import com.kanban.domain.task.event.TaskCompletedEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

/** 체크리스트 항목·태스크 완료(커밋 뒤 발행) → 그것으로 이어진 슬랙 제보에 ✅ 회신. */
@Slf4j
@Component
@RequiredArgsConstructor
public class IssueReportTaskCompletedListener {

    private final IssueReportService issueReportService;

    @Async
    @EventListener
    public void onTaskCompleted(TaskCompletedEvent event) {
        try {
            issueReportService.onTaskCompleted(event.taskId());
        } catch (Exception e) {
            log.warn("Issue report completion reply failed for task {}: {}", event.taskId(), e.getMessage());
        }
    }

    @Async
    @EventListener
    public void onChecklistItemCompleted(ChecklistItemCompletedEvent event) {
        try {
            issueReportService.onChecklistItemCompleted(event.checklistItemId());
        } catch (Exception e) {
            log.warn(
                    "Issue report completion reply failed for checklist item {}: {}",
                    event.checklistItemId(),
                    e.getMessage());
        }
    }
}
