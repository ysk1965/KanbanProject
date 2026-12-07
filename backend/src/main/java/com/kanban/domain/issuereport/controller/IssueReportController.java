package com.kanban.domain.issuereport.controller;

import com.kanban.domain.issuereport.dto.IssueReportRequest;
import com.kanban.domain.issuereport.dto.IssueReportResponse;
import com.kanban.domain.issuereport.service.IssueReportService;
import com.kanban.domain.issuereport.service.IssueReportSuggestService;
import com.kanban.global.security.UserPrincipal;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** 보드 제보함 — 제보는 뷰어 이상, 분류(전환·병합·보류·반려·되돌리기)는 관리자 이상. */
@RestController
@RequestMapping("/api/v1/boards/{boardId}/issue-reports")
@RequiredArgsConstructor
public class IssueReportController {

    private final IssueReportService issueReportService;
    private final IssueReportSuggestService issueReportSuggestService;

    @GetMapping
    public ResponseEntity<IssueReportResponse.ListResponse> list(
            @AuthenticationPrincipal UserPrincipal principal, @PathVariable String boardId) {
        return ResponseEntity.ok(issueReportService.list(boardId, principal.getUserId()));
    }

    @PostMapping
    public ResponseEntity<IssueReportResponse.Item> create(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable String boardId,
            @Valid @RequestBody IssueReportRequest.Create request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(issueReportService.create(boardId, principal.getUserId(), request));
    }

    /** 받아들이기 — '{마일스톤명}_이슈' 태스크의 체크리스트 항목으로 */
    @PostMapping("/{reportId}/accept")
    public ResponseEntity<IssueReportResponse.AcceptResult> accept(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable String boardId,
            @PathVariable String reportId,
            @Valid @RequestBody IssueReportRequest.Accept request) {
        return ResponseEntity.ok(issueReportService.accept(boardId, reportId, principal.getUserId(), request));
    }

    @PostMapping("/{reportId}/merge")
    public ResponseEntity<IssueReportResponse.Item> merge(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable String boardId,
            @PathVariable String reportId,
            @Valid @RequestBody IssueReportRequest.Merge request) {
        return ResponseEntity.ok(issueReportService.merge(boardId, reportId, principal.getUserId(), request));
    }

    @PostMapping("/{reportId}/snooze")
    public ResponseEntity<IssueReportResponse.Item> snooze(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable String boardId,
            @PathVariable String reportId,
            @Valid @RequestBody IssueReportRequest.Snooze request) {
        return ResponseEntity.ok(issueReportService.snooze(boardId, reportId, principal.getUserId(), request));
    }

    @PostMapping("/{reportId}/decline")
    public ResponseEntity<IssueReportResponse.Item> decline(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable String boardId,
            @PathVariable String reportId,
            @Valid @RequestBody IssueReportRequest.Decline request) {
        return ResponseEntity.ok(issueReportService.decline(boardId, reportId, principal.getUserId(), request));
    }

    @PostMapping("/{reportId}/reopen")
    public ResponseEntity<IssueReportResponse.Item> reopen(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable String boardId,
            @PathVariable String reportId) {
        return ResponseEntity.ok(issueReportService.reopen(boardId, reportId, principal.getUserId()));
    }

    /** AI 추천 (피처·담당자·중복 태스크) — AI 크레딧 1 */
    @PostMapping("/{reportId}/suggest")
    public ResponseEntity<IssueReportResponse.Suggestion> suggest(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable String boardId,
            @PathVariable String reportId) {
        return ResponseEntity.ok(issueReportSuggestService.suggest(boardId, reportId, principal.getUserId()));
    }
}
