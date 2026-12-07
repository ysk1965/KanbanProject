package com.kanban.domain.issuereport.dto;

import com.kanban.domain.issuereport.IssueReportKind;
import com.kanban.domain.issuereport.IssueReportSeverity;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

public class IssueReportRequest {

    /** 빠른 제보 — 제목만 필수. */
    @Getter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Create {
        @NotBlank(message = "제보 제목은 필수입니다")
        @Size(max = 200, message = "제보 제목은 200자 이내여야 합니다")
        private String title;

        @Size(max = 5000, message = "내용은 5000자 이내여야 합니다")
        private String body;

        private IssueReportKind kind;

        private IssueReportSeverity severity;

        /** 미리 업로드한 이미지의 임시 키 (최대 5개) */
        @Size(max = 5, message = "이미지는 5장까지 첨부할 수 있습니다")
        private List<String> fileKeys;
    }

    /** 새 태스크로 전환. 담당자를 고르면 제보 제목으로 체크리스트 항목을 만들어 배정한다. */
    @Getter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Convert {
        @NotBlank(message = "피처를 선택해 주세요")
        private String featureId;

        /** 비우면 제보 제목 그대로 */
        @Size(max = 200, message = "Task 제목은 200자 이내여야 합니다")
        private String title;

        private String milestoneId;

        private String assigneeId;

        /** 마일스톤의 진행 중 스프린트에 바로 담기 */
        private boolean addToCurrentSprint;

        /** 이 스프린트에 담기 (스프린트 보드의 업무 리스트에서 담을 때). addToCurrentSprint 보다 우선한다. */
        private String sprintId;
    }

    @Getter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Merge {
        @NotBlank(message = "병합할 태스크를 선택해 주세요")
        private String taskId;
    }

    @Getter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Snooze {
        @Min(value = 1, message = "보류 기간은 1일 이상이어야 합니다")
        @Max(value = 90, message = "보류 기간은 90일 이하여야 합니다")
        private int days;
    }

    @Getter
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Decline {
        @NotBlank(message = "반려 사유를 적어 주세요")
        @Size(max = 500, message = "반려 사유는 500자 이내여야 합니다")
        private String reason;
    }
}
