package com.kanban.domain.task.event;

/** 태스크가 완료로 넘어갔다(Done 블록 이동·complete()·스프린트 END 컬럼 도달). 커밋 뒤에 발행된다. */
public record TaskCompletedEvent(String taskId, String boardId) {}
