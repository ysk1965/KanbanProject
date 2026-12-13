package com.kanban.domain.sprint.dto;

import com.kanban.domain.checklist.ChecklistItem;
import com.kanban.domain.contractor.entity.BoardContractor;
import com.kanban.domain.feature.Feature;
import com.kanban.domain.sprint.Sprint;
import com.kanban.domain.sprint.SprintColumn;
import com.kanban.domain.task.Task;
import com.kanban.domain.user.User;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;

/**
 * 스프린트 보드 응답. Jackson SNAKE_CASE 전략으로 camelCase 필드는 snake_case JSON으로 직렬화된다.
 */
public class SprintResponse {

    /** 분할 미리보기 — 저장 없이 기간별 장수. counts[i] = i번째 기간, backlog = 담기 대기. */
    @Getter
    @AllArgsConstructor
    @Builder
    public static class SplitPreview {
        private List<Integer> counts;
        private int backlog;
    }

    /** 스프린트 프레임 전체 상태 (조회/변경 공통 반환) */
    @Getter
    @AllArgsConstructor
    @Builder
    public static class Board {
        private boolean sprintEnabled;
        // 미배정 태스크를 보드를 열 때 자동으로 담는가(레벨 1 또는 기간을 나누지 않은 마일스톤).
        // true면 빼기가 무의미하다 — 빼도 다음 조회에서 다시 담긴다.
        private boolean autoAdopt;
        private SprintInfo currentSprint; // 오늘 날짜 기준 현재 스프린트 (없으면 null)
        private List<SprintInfo> sprints; // 세그먼트 타임라인 (전체 버킷, 라이브 게이지 포함)
        private Gauge gauge; // 스코프 게이지 (현재 스프린트 기준)
        private List<Column> columns; // 동적 컬럼 (START..MIDDLE..END), 모든 스프린트의 카드 포함(카드에 sprint_id)
        private List<ItemCard> backlog; // 담기 후보 (아직 미담긴 마일스톤 항목)
        private List<FeatureInfo> boardFeatures; // 보드의 피쳐 전체 (인박스 제외) — 태스크 없는 피쳐도 사이드바에 세울 수 있게 내려준다
        private List<JiraTask> jiraTasks; // JIRA 뷰용 — 스코프 없으면 보드 전체, 있으면 그 소속만. 미연동이면 빈 목록.
        private LocalDateTime jiraLastSeenAt; // 이 사용자가 JIRA 뷰를 마지막으로 확인한 시각. 이보다 나중 linkedAt = 신규.
        private JiraScopeInfo jiraScope; // 이 마일스톤의 활성 JIRA 스코프. null = 보드 전체(기존 동작).
    }

    /** 마일스톤별 JIRA 스코프 — JIRA 뷰 머리말이 "무엇을 세고 있는지" 밝히는 데 쓴다. */
    @Getter
    @AllArgsConstructor
    @Builder
    public static class JiraScopeInfo {
        private String milestoneId;
        private String jql;
        /** null = 보드 기본 프로젝트(JQL 스코프), non-null = 전용 프로젝트 스코프. */
        private String projectKey;
        /** 전용 미러 컬럼이 셋업된 스코프 — FE가 미러 뷰 판정에 OR로 얹는다. */
        private boolean mirrorReady;
        /** 현재 이 스코프 소속으로 내려간 이슈 수(= jira_tasks 크기). */
        private int taskCount;

        private LocalDateTime lastClaimedAt;

        public static JiraScopeInfo of(com.kanban.domain.integration.jira.JiraMilestoneScope s, int taskCount) {
            return JiraScopeInfo.builder()
                    .milestoneId(s.getMilestone().getId())
                    .jql(s.getJql())
                    .projectKey(s.getProjectKey())
                    .mirrorReady(s.getMirrorColumnsJson() != null
                            && !s.getMirrorColumnsJson().isBlank())
                    .taskCount(taskCount)
                    .lastClaimedAt(s.getLastClaimedAt())
                    .build();
        }
    }

    /** 피쳐 담기 단위 정보 — 담긴 피쳐 목록(sprint_features)과 담기 후보(board_features)에 공통 사용 */
    @Getter
    @AllArgsConstructor
    @Builder
    public static class FeatureInfo {
        private String id;
        private String title;
        private String color;
        private String status; // ACTIVE | COMPLETED
        private LocalDateTime createdAt; // 생성 순서 정렬용

        public static FeatureInfo of(Feature f) {
            return FeatureInfo.builder()
                    .id(f.getId())
                    .title(f.getTitle())
                    .color(f.getColor())
                    .status(f.getStatus() != null ? f.getStatus().name() : null)
                    .createdAt(f.getCreatedAt())
                    .build();
        }
    }

    /**
     * JIRA 뷰(컬럼=JIRA 상태) 전용 카드. 스프린트 스코프가 아니라 "보드 스코프" — 스프린트에
     * 담기지 않은 이슈도 JIRA 보드처럼 그대로 비춘다(재동기화 import 카드가 바로 보이도록).
     * 카드 단위가 체크리스트가 아니라 Task(=JIRA 이슈 1건)이며, done/total은 그 Task의 체크리스트 진행도.
     */
    @Getter
    @AllArgsConstructor
    @Builder
    public static class JiraTask {
        private String taskId;
        private String taskTitle;
        private String jiraIssueKey; // 연동 이슈 키 (항상 존재)
        private String qaState; // REVIEW/VERIFIED/REJECTED, 없으면 null
        private String blockId; // 현재 칸반 블록 = 미러 컬럼 배치 키
        private String jiraStatusId; // 마지막 pull 시점의 JIRA 상태 id (매뉴얼 매핑 배치 키)
        private String featureId; // 피쳐 칩 필터용
        private List<AssigneeInfo> assignees; // 체크리스트 담당자(중복 제거)
        private int done; // 완료 체크리스트 수
        private int total; // 전체 체크리스트 수
        /**
         * 이 이슈가 <b>BRIDGE 보드에 링크된</b> 시각(jira_issue_links.created_at).
         * JIRA 원본 생성일이 아니라 "우리 보드에 들어온 시각" — 신규 뱃지 판정 기준.
         * (last_imported_at은 재동기화마다 갱신, jira_updated_at은 코멘트에도 반응해 부적합)
         */
        private LocalDateTime linkedAt;
        /** JIRA에서 원본 이슈가 삭제되어 연동이 끊긴 카드 — FE가 "JIRA 삭제됨" 뱃지로 표시. */
        private boolean jiraDeleted;
        /** JIRA 이슈 타입 이름("버그"/"Story"…). 이름 집합이 프로젝트마다 달라 FE가 표식으로 해석한다. */
        private String jiraIssueType;
        /** JIRA 우선순위 이름("Highest"/"높음"…). FE가 순위 표식으로 해석하고, 모르는 이름은 그대로 보인다. */
        private String jiraPriority;
        /**
         * JIRA {@code fields.updated} — "이 이슈가 JIRA에서 마지막으로 움직인 시각".
         * {@link #linkedAt}(우리 보드에 들어온 시각)과 다른 축이라 둘 다 내려보낸다.
         */
        private LocalDateTime jiraUpdatedAt;
    }

    /** 스프린트 보드 컬럼 (마일스톤 단위). kind: START | MIDDLE | END */
    @Getter
    @AllArgsConstructor
    @Builder
    public static class Column {
        private String id;
        private String name;
        private String kind;
        private int position;
        private String color;
        private List<ItemCard> items;

        public static Column of(SprintColumn c, List<ItemCard> items) {
            return Column.builder()
                    .id(c.getId())
                    .name(c.getName())
                    .kind(c.getKind().name())
                    .position(c.getPosition())
                    .color(c.getColor())
                    .items(items)
                    .build();
        }
    }

    /** 스코프 게이지 = done / total (Done 포함). 역설 해소의 핵심. */
    @Getter
    @AllArgsConstructor
    @Builder
    public static class Gauge {
        private int done;
        private int total;
        private int percentage;

        public static Gauge of(int done, int total) {
            int pct = total > 0 ? Math.round(done * 100f / total) : 0;
            return Gauge.builder().done(done).total(total).percentage(pct).build();
        }
    }

    /** 세그먼트 바의 스프린트 1칸. state는 오늘 날짜 파생(PAST/CURRENT/FUTURE), 게이지는 항상 라이브. */
    @Getter
    @AllArgsConstructor
    @Builder
    public static class SprintInfo {
        private String id;
        private String name;
        private int sequenceNo;
        private String state; // PAST | CURRENT | FUTURE
        private LocalDate startDate;
        private LocalDate endDate;
        private int done; // 라이브 완료 체크리스트 줄 수
        private int total; // 라이브 전체 체크리스트 줄 수
        private int progressPercentage;

        public static SprintInfo of(Sprint s, int done, int total, com.kanban.domain.sprint.SprintState state) {
            return SprintInfo.builder()
                    .id(s.getId())
                    .name(s.getName())
                    .sequenceNo(s.getSequenceNo())
                    .state(state.name())
                    .startDate(s.getStartDate())
                    .endDate(s.getEndDate())
                    .done(done)
                    .total(total)
                    .progressPercentage(total > 0 ? Math.round(done * 100f / total) : 0)
                    .build();
        }
    }

    /**
     * 스프린트 카드 = <b>태스크</b> 1건. 담기/컬럼 이동의 단위이자 게이지의 분모다.
     *
     * <p>체크리스트는 카드 안쪽에 진척(done/total)과 항목 목록으로 붙는다. 태스크가 스프린트에
     * 담긴 뒤 체크리스트가 추가돼도 별도 조작 없이 여기 집계에 자연스럽게 반영된다.
     *
     * <p>DTO 이름은 프론트 호환을 위해 ItemCard를 유지한다(JSON 필드 구조는 동일 스키마).
     */
    @Getter
    @AllArgsConstructor
    @Builder
    public static class ItemCard {
        private String id; // = taskId
        private String title; // = taskTitle
        private boolean completed; // 스프린트 상의 완료 = END(Done) 컬럼 도달
        private String sprintColumnId; // null이면 백로그(미담김)
        private Integer position;
        private LocalDate dueDate;
        private LocalDate startDate; // 진행 현황 4구간 분류용(진행 중 판정)
        private LocalDate doneDate; // 완료일(day 단위)
        private LocalDateTime completedAt; // END 컬럼 도달 시각(오늘 완료 판정 소스)
        private Integer carryOverCount; // 이월 횟수 — 0이면 이번 스프린트에서 처음 잡힌 태스크
        private String sprintId; // 귀속 스프린트 버킷 id — 미담김(백로그)이면 null. FE 스프린트 필터 키
        private Integer sprintSeq; // 귀속 스프린트 회차 — "S{n}" 표기용
        private String featureId;
        private String featureTitle;
        private String featureColor;
        private LocalDateTime featureCreatedAt; // Feature 생성 순서 정렬용
        private String taskId;
        private String taskTitle;
        private String taskKey; // 사람이 읽는 키 (STORY-42)
        private AssigneeInfo assignee; // 대표 담당자 (체크리스트 담당자 중 첫 번째)
        private ContractorInfo contractor; // 대표 외주 담당(있으면)
        private List<AssigneeInfo> assignees; // 체크리스트 담당자 전체(중복 제거) — 구성원 뷰 라우팅 키
        private List<ContractorInfo> contractors; // 체크리스트 외주 담당 전체(중복 제거)
        // ── 체크리스트 롤업 (카드 안쪽 표시용) ──
        private int checklistDone;
        private int checklistTotal;
        private List<ChecklistLine> checklistItems;
        // ── 줄 단위 스프린트 분배 ──
        // partial=true 면 태스크의 홈은 다른 스프린트(또는 백로그)이고, 이 카드는 "이 스프린트로 보낸 줄"만 담는다.
        // id는 "{taskId}@{sprintId}"로 홈 카드와 구분되며, 조작(컬럼 이동·빼기)은 홈 카드에서만 한다.
        private boolean partial;
        private String homeSprintId; // 태스크가 담긴 스프린트. 백로그면 null
        private List<SliceCount> foreignLineCounts; // 홈 카드 전용 — 다른 스프린트로 보낸 줄 요약("S3에 2줄")
        // ── JIRA 뷰 전용 (컬럼=JIRA 상태 그루핑용) ──
        private String blockId; // 현재 칸반 블록 = 매핑된 JIRA 상태(push 시 최신)
        private String qaState; // JIRA pull QA 상태 (REVIEW/VERIFIED/REJECTED), 없으면 null
        private String jiraIssueKey; // 연동된 JIRA 이슈 키(QASA-123), 미연동이면 null
        private String jiraStatusId; // 마지막 pull 시점의 실제 JIRA 상태 id (미러링 컬럼 배치용)

        public static ItemCard of(Task task, List<ChecklistItem> checklists) {
            return of(task, checklists, null, null);
        }

        /** JIRA 뷰용 — JIRA 이슈 키 + 실제 JIRA 상태 id를 함께 주입. */
        public static ItemCard of(Task task, List<ChecklistItem> checklists, String jiraIssueKey, String jiraStatusId) {
            return home(task, checklists, jiraIssueKey, jiraStatusId, List.of(), Map.of());
        }

        /**
         * 홈 카드 — 태스크가 담긴 스프린트(또는 백로그)에 서는 카드.
         * {@code checklists}는 이 스프린트 몫의 줄만 넘긴다(다른 스프린트로 보낸 줄은 foreignLineCounts로 요약).
         */
        public static ItemCard home(
                Task task,
                List<ChecklistItem> checklists,
                String jiraIssueKey,
                String jiraStatusId,
                List<SliceCount> foreignLineCounts,
                Map<String, Integer> seqBySprintId) {
            SprintColumn col = task.getSprintColumn();
            LocalDateTime sprintDoneAt = task.getSprintDoneAt();
            Sprint sprint = task.getSprint();
            return base(task, checklists, seqBySprintId)
                    .id(task.getId())
                    .completed(task.isSprintDone())
                    .sprintColumnId(col != null ? col.getId() : null)
                    .doneDate(sprintDoneAt != null ? sprintDoneAt.toLocalDate() : null)
                    .completedAt(sprintDoneAt)
                    .carryOverCount(task.getCarryOverCount())
                    .sprintId(sprint != null ? sprint.getId() : null)
                    .sprintSeq(sprint != null ? sprint.getSequenceNo() : null)
                    .partial(false)
                    .homeSprintId(sprint != null ? sprint.getId() : null)
                    .foreignLineCounts(foreignLineCounts)
                    .jiraIssueKey(jiraIssueKey)
                    .jiraStatusId(jiraStatusId)
                    .build();
        }

        /**
         * 부분 카드 — 태스크의 홈이 아닌 스프린트에 "그 스프린트로 보낸 줄"만 들고 서는 카드.
         * 컬럼은 저장하지 않고 파생한다: 몫이 전부 완료면 END, 아니면 START.
         */
        public static ItemCard slice(
                Task task,
                List<ChecklistItem> sliceLines,
                Sprint slice,
                SprintColumn derivedColumn,
                Map<String, Integer> seqBySprintId) {
            boolean allDone =
                    !sliceLines.isEmpty() && sliceLines.stream().allMatch(c -> Boolean.TRUE.equals(c.getIsCompleted()));
            LocalDateTime doneAt = null;
            if (allDone) {
                doneAt = sliceLines.stream()
                        .map(ChecklistItem::getCompletedAt)
                        .filter(java.util.Objects::nonNull)
                        .max(java.util.Comparator.naturalOrder())
                        .orElse(null);
            }
            Sprint home = task.getSprint();
            return base(task, sliceLines, seqBySprintId)
                    .id(task.getId() + "@" + slice.getId())
                    .completed(allDone)
                    .sprintColumnId(derivedColumn != null ? derivedColumn.getId() : null)
                    .doneDate(doneAt != null ? doneAt.toLocalDate() : null)
                    .completedAt(doneAt)
                    .carryOverCount(0)
                    .sprintId(slice.getId())
                    .sprintSeq(slice.getSequenceNo())
                    .partial(true)
                    .homeSprintId(home != null ? home.getId() : null)
                    .foreignLineCounts(List.of())
                    .build();
        }

        /** 홈/부분 카드 공통 필드 — 태스크 정체성 + 줄 롤업(담당·진척·목록). */
        private static ItemCardBuilder base(
                Task task, List<ChecklistItem> checklists, Map<String, Integer> seqBySprintId) {
            Feature feature = task.getFeature();
            List<ChecklistLine> lines = new ArrayList<>();
            Map<String, AssigneeInfo> assignees = new LinkedHashMap<>();
            Map<String, ContractorInfo> contractors = new LinkedHashMap<>();
            int done = 0;
            for (ChecklistItem c : checklists) {
                if (Boolean.TRUE.equals(c.getIsCompleted())) {
                    done++;
                }
                lines.add(ChecklistLine.of(c, seqBySprintId));
                if (c.getAssignee() != null) {
                    assignees.putIfAbsent(c.getAssignee().getId(), AssigneeInfo.of(c.getAssignee()));
                }
                if (c.getContractor() != null) {
                    contractors.putIfAbsent(c.getContractor().getId(), ContractorInfo.of(c.getContractor()));
                }
            }
            List<AssigneeInfo> assigneeList = new ArrayList<>(assignees.values());
            List<ContractorInfo> contractorList = new ArrayList<>(contractors.values());

            return ItemCard.builder()
                    .title(task.getTitle())
                    .position(task.getPosition())
                    .dueDate(task.getDueDate())
                    .startDate(task.getStartDate())
                    .featureId(feature != null ? feature.getId() : null)
                    .featureTitle(feature != null ? feature.getTitle() : null)
                    .featureColor(feature != null ? feature.getColor() : null)
                    .featureCreatedAt(feature != null ? feature.getCreatedAt() : null)
                    .taskId(task.getId())
                    .taskTitle(task.getTitle())
                    .taskKey(task.getTaskKey())
                    .assignee(assigneeList.isEmpty() ? null : assigneeList.get(0))
                    .contractor(contractorList.isEmpty() ? null : contractorList.get(0))
                    .assignees(assigneeList)
                    .contractors(contractorList)
                    .checklistDone(done)
                    .checklistTotal(checklists.size())
                    .checklistItems(lines)
                    .blockId(task.getBlock() != null ? task.getBlock().getId() : null)
                    .qaState(task.getQaState() != null ? task.getQaState().name() : null);
        }
    }

    /** 홈 카드에 붙는 "다른 스프린트로 보낸 줄" 요약 한 건. */
    @Getter
    @AllArgsConstructor
    @Builder
    public static class SliceCount {
        private String sprintId;
        private Integer sprintSeq;
        private int total;
        private int done;
    }

    /** 카드 안쪽에 나열되는 체크리스트 한 줄. 담기 대상이 아니라 표시·토글 대상이다. */
    @Getter
    @AllArgsConstructor
    @Builder
    public static class ChecklistLine {
        private String id;
        private String title;
        private boolean completed;
        private Integer position;
        private LocalDate dueDate;
        private AssigneeInfo assignee;
        private ContractorInfo contractor;
        // ── 줄의 스프린트 귀속 ──
        private String sprintId; // 실제 귀속(지정 ?? 태스크). 백로그면 null
        private Integer sprintSeq; // "S{n}" 표기용
        private boolean sprintOverridden; // true면 태스크와 다른 스프린트로 직접 보낸 줄

        public static ChecklistLine of(ChecklistItem c) {
            return of(c, Map.of());
        }

        public static ChecklistLine of(ChecklistItem c, Map<String, Integer> seqBySprintId) {
            Sprint eff = c.effectiveSprint();
            String sprintId = eff != null ? eff.getId() : null;
            Integer seq = sprintId == null ? null : seqBySprintId.get(sprintId);
            if (seq == null && eff != null && c.isSprintOverridden()) {
                // 지정 스프린트는 fetch join으로 이미 로드돼 있다 — 맵에 없으면 엔티티에서 읽는다.
                seq = eff.getSequenceNo();
            }
            return ChecklistLine.builder()
                    .id(c.getId())
                    .title(c.getTitle())
                    .completed(Boolean.TRUE.equals(c.getIsCompleted()))
                    .position(c.getPosition())
                    .dueDate(c.getDueDate())
                    .assignee(c.getAssignee() != null ? AssigneeInfo.of(c.getAssignee()) : null)
                    .contractor(c.getContractor() != null ? ContractorInfo.of(c.getContractor()) : null)
                    .sprintId(sprintId)
                    .sprintSeq(seq)
                    .sprintOverridden(c.isSprintOverridden())
                    .build();
        }
    }

    @Getter
    @AllArgsConstructor
    @Builder
    public static class AssigneeInfo {
        private String id;
        private String name;
        private String profileImage;

        public static AssigneeInfo of(User u) {
            return AssigneeInfo.builder()
                    .id(u.getId())
                    .name(u.getName())
                    .profileImage(u.getProfileImage())
                    .build();
        }
    }

    /**
     * 외주(BoardContractor) 담당 정보. 구성원 뷰에서 이 카드를 "관리 담당(내부 멤버)"의 컬럼으로
     * 라우팅하기 위해 managerUserId(관리자의 user id)를 함께 내려준다. 관리자 미지정이면 null → 미배정 폴백.
     */
    @Getter
    @AllArgsConstructor
    @Builder
    public static class ContractorInfo {
        private String id;
        private String name;
        private String color;
        private String managerUserId; // 관리 담당 내부 멤버의 user id (구성원 뷰 컬럼 라우팅 키)
        private String managerName;

        public static ContractorInfo of(BoardContractor c) {
            String managerUserId = null;
            String managerName = null;
            if (c.getManager() != null && c.getManager().getUser() != null) {
                managerUserId = c.getManager().getUser().getId();
                managerName = c.getManager().getUser().getName();
            }
            return ContractorInfo.builder()
                    .id(c.getId())
                    .name(c.getName())
                    .color(c.getColor())
                    .managerUserId(managerUserId)
                    .managerName(managerName)
                    .build();
        }
    }
}
