package com.kanban.domain.task.event;

import java.util.function.Consumer;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * 엔티티(태스크·체크리스트 항목)의 완료 전이 지점에서 부르는 정적 신호.
 *
 * <p>완료로 바뀌는 경로가 여러 서비스에 흩어져 있어(블록 이동, 체크리스트 자동 완료, 스프린트 컬럼 이동) 엔티티의
 * 상태 전이 메서드에서 직접 신호를 낸다 — 어떤 서비스도 빠뜨릴 수 없게. 이벤트는 커밋 뒤에만 발행해 롤백된 완료를
 * 알리지 않는다. 엔티티는 Spring 빈이 아니므로 {@link CompletionSignalBinder} 가 기동 시 퍼블리셔를 묶는다.
 */
public final class CompletionSignal {

    private static volatile Consumer<Object> publisher;

    private CompletionSignal() {}

    static void bind(Consumer<Object> eventPublisher) {
        publisher = eventPublisher;
    }

    static void unbind(Consumer<Object> eventPublisher) {
        if (publisher == eventPublisher) publisher = null;
    }

    public static void fire(String taskId, String boardId) {
        if (taskId == null) return;
        fireEvent(new TaskCompletedEvent(taskId, boardId));
    }

    /** 체크리스트 항목이 완료로 넘어갔다 */
    public static void fireChecklistCompleted(String itemId) {
        if (itemId == null) return;
        fireEvent(new ChecklistItemCompletedEvent(itemId));
    }

    private static void fireEvent(Object event) {
        Consumer<Object> p = publisher;
        if (p == null) return;
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    p.accept(event);
                }
            });
        } else {
            p.accept(event);
        }
    }
}
