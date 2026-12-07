package com.kanban.domain.task.event;

/** 체크리스트 항목이 완료로 넘어갔다. 커밋 뒤에 발행된다. */
public record ChecklistItemCompletedEvent(String checklistItemId) {}
