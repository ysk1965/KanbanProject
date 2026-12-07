package com.kanban.domain.task.event;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import java.util.function.Consumer;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

/** {@link TaskCompletionSignal} 에 Spring 이벤트 퍼블리셔를 묶는다. */
@Component
@RequiredArgsConstructor
public class TaskCompletionSignalBinder {

    private final ApplicationEventPublisher eventPublisher;
    private Consumer<Object> bound;

    @PostConstruct
    void bind() {
        bound = eventPublisher::publishEvent;
        TaskCompletionSignal.bind(bound);
    }

    @PreDestroy
    void unbind() {
        TaskCompletionSignal.unbind(bound);
    }
}
