package com.kanban.domain.issuereport.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.kanban.domain.issuereport.dto.IssueReportResponse;
import java.util.List;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

@DisplayName("제보 AI 추천 — 번호 응답을 실제 항목으로")
class IssueReportSuggestParseTest {

    private final IssueReportSuggestService service =
            new IssueReportSuggestService(null, null, null, null, null, null, null, null, new ObjectMapper(), null);

    private final IssueReportSuggestService.Catalog catalog = new IssueReportSuggestService.Catalog(
            "보상 팝업 중복",
            List.of(
                    new IssueReportSuggestService.Option("f1", "스토리 모드"),
                    new IssueReportSuggestService.Option("f2", "텍틱스 모드")),
            List.of(new IssueReportSuggestService.Option("u1", "민지"), new IssueReportSuggestService.Option("u2", "준")),
            List.of(
                    new IssueReportSuggestService.DupOption("t1", "AB-1", "보상 팝업 닫기 안 됨"),
                    new IssueReportSuggestService.DupOption("t2", "AB-2", "덱 저장")),
            "");

    @Test
    @DisplayName("코드펜스·잡설이 섞여도 JSON 을 찾아 매핑한다")
    void mapsNumbers() {
        IssueReportResponse.Suggestion s = service.parse(
                "```json\n{\"feature\":1,\"assignee\":2,\"duplicates\":[1,1,9],\"reason\":\"스토리 보상 흐름\"}\n```",
                catalog);
        assertThat(s.getFeatureId()).isEqualTo("f1");
        assertThat(s.getAssigneeName()).isEqualTo("준");
        assertThat(s.getDuplicates())
                .extracting(IssueReportResponse.DuplicateTask::getTaskKey)
                .containsExactly("AB-1");
        assertThat(s.getReason()).isEqualTo("스토리 보상 흐름");
    }

    @Test
    @DisplayName("범위 밖·null·깨진 응답은 비워 둔다")
    void ignoresInvalid() {
        IssueReportResponse.Suggestion s =
                service.parse("{\"feature\":7,\"assignee\":null,\"duplicates\":[]}", catalog);
        assertThat(s.getFeatureId()).isNull();
        assertThat(s.getAssigneeId()).isNull();
        assertThat(s.getDuplicates()).isEmpty();
        assertThat(service.parse("잘 모르겠어요", catalog).getDuplicates()).isEmpty();
    }
}
