package com.kanban.domain.integration.slack.service;

import com.kanban.domain.integration.slack.SlackInstallation;
import com.kanban.domain.integration.slack.SlackInstallationRepository;
import com.kanban.domain.issuereport.event.IssueReportSlackCreatedEvent;
import com.kanban.domain.issuereport.service.IssueReportService;
import com.kanban.global.service.FileUploadService;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * 슬랙 출처 제보의 원문 이미지를 우리 스토리지로 옮겨 제보 첨부로 붙인다.
 *
 * <p>{@code url_private}는 봇 토큰 인증이 필요해 화면에 바로 못 박으므로 내려받아 다시 올린다
 * ({@code files:read} 스코프). 커밋 뒤 별도 스레드에서 돌며, 실패해도 제보 자체에는 영향이 없다.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class SlackIssueReportImageImporter {

    static final int MAX_IMAGES = 5;
    static final long MAX_IMAGE_BYTES = 15L * 1024 * 1024;

    private final SlackInstallationRepository installationRepository;
    private final SlackOAuthService slackOAuthService;
    private final SlackApiClient slackApiClient;
    private final SlackIssueReportService slackIssueReportService;
    private final IssueReportService issueReportService;
    private final FileUploadService fileUploadService;

    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onSlackReportCreated(IssueReportSlackCreatedEvent event) {
        try {
            List<SlackInstallation> installations = installationRepository.findActiveByTeamId(event.slackTeamId());
            if (installations.isEmpty()) return;
            String botToken = slackOAuthService.decryptBotToken(installations.get(0));

            Map<String, Object> message =
                    slackIssueReportService.fetchMessage(botToken, event.channelId(), event.messageTs());
            if (message == null) return;

            List<Map<String, Object>> stored = new ArrayList<>();
            for (Map<?, ?> file : imageFiles(message)) {
                if (stored.size() >= MAX_IMAGES) break;
                String url = str(file.get("url_private_download"));
                if (url == null) url = str(file.get("url_private"));
                if (url == null) continue;
                try {
                    SlackApiClient.FileContent content = slackApiClient.downloadFile(botToken, url);
                    if (content == null || content.bytes() == null || content.bytes().length == 0) continue;
                    String mime = str(file.get("mimetype"));
                    String contentType = mime != null ? mime : content.contentType();
                    String key = "issue-reports/" + event.reportId() + "/slack_" + str(file.get("id")) + "."
                            + ext(contentType);
                    fileUploadService.uploadDirect(content.bytes(), key, contentType);
                    Map<String, Object> entry = new LinkedHashMap<>();
                    entry.put("s3_key", key);
                    entry.put("content_type", contentType);
                    stored.add(entry);
                } catch (Exception e) {
                    log.debug("Skip Slack image for issue report {}: {}", event.reportId(), e.getMessage());
                }
            }
            if (!stored.isEmpty()) {
                issueReportService.appendAttachments(event.reportId(), stored);
                log.info("Imported {} Slack image(s) into issue report {}", stored.size(), event.reportId());
            }
        } catch (Exception e) {
            log.warn("Slack image import failed for issue report {}: {}", event.reportId(), e.getMessage());
        }
    }

    /** 메시지 첨부 중 이미지이면서 크기 상한 안인 것만 */
    static List<Map<?, ?>> imageFiles(Map<String, Object> message) {
        List<Map<?, ?>> out = new ArrayList<>();
        if (!(message.get("files") instanceof List<?> files)) return out;
        for (Object f : files) {
            if (!(f instanceof Map<?, ?> file)) continue;
            String mime = str(file.get("mimetype"));
            if (mime == null || !mime.startsWith("image/")) continue;
            if (file.get("size") instanceof Number n && n.longValue() > MAX_IMAGE_BYTES) continue;
            out.add(file);
        }
        return out;
    }

    private static String ext(String contentType) {
        if (contentType == null || !contentType.contains("/")) return "bin";
        String sub = contentType.substring(contentType.indexOf('/') + 1);
        int semi = sub.indexOf(';');
        if (semi >= 0) sub = sub.substring(0, semi);
        return "jpeg".equals(sub) ? "jpg" : sub.replaceAll("[^a-z0-9]", "");
    }

    private static String str(Object o) {
        return o == null || "null".equals(String.valueOf(o)) ? null : String.valueOf(o);
    }
}
