package com.kanban.domain.integration.slack.service;

import com.kanban.global.exception.BusinessException;
import com.kanban.global.exception.ErrorCode;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.*;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestTemplate;

@Slf4j
@Component
public class SlackApiClient {

    private static final String SLACK_API_BASE = "https://slack.com/api";
    private static final int MAX_RETRIES = 3;

    private final RestTemplate restTemplate;
    /** 대용량 파일 다운로드 전용(넉넉한 read timeout). 기본 restTemplate은 빠른 API 호출용. */
    private final RestTemplate fileDownloadRestTemplate;

    public SlackApiClient(
            RestTemplate restTemplate, @Qualifier("fileDownloadRestTemplate") RestTemplate fileDownloadRestTemplate) {
        this.restTemplate = restTemplate;
        this.fileDownloadRestTemplate = fileDownloadRestTemplate;
    }

    /**
     * Exchange OAuth code for bot token
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> exchangeCode(String clientId, String clientSecret, String code, String redirectUri) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);

        MultiValueMap<String, String> body = new LinkedMultiValueMap<>();
        body.add("client_id", clientId);
        body.add("client_secret", clientSecret);
        body.add("code", code);
        body.add("redirect_uri", redirectUri);

        HttpEntity<MultiValueMap<String, String>> request = new HttpEntity<>(body, headers);
        ResponseEntity<Map> response =
                restTemplate.postForEntity(SLACK_API_BASE + "/oauth.v2.access", request, Map.class);

        Map<String, Object> responseBody = response.getBody();
        if (responseBody == null || !Boolean.TRUE.equals(responseBody.get("ok"))) {
            String error = responseBody != null ? String.valueOf(responseBody.get("error")) : "unknown";
            log.error("Slack OAuth exchange failed: {}", error);
            throw new BusinessException(ErrorCode.SLACK_OAUTH_FAILED);
        }
        return responseBody;
    }

    /**
     * Post a message to a Slack channel
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> postMessage(String botToken, String channelId, List<Map<String, Object>> blocks) {
        return postMessage(botToken, channelId, blocks, null);
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> postMessage(
            String botToken, String channelId, List<Map<String, Object>> blocks, Map<String, Object> metadata) {
        Map<String, Object> body = new java.util.HashMap<>();
        body.put("channel", channelId);
        body.put("blocks", blocks);
        // 블록 안의 딥링크(보고서·태스크 링크)를 슬랙이 카드로 펼치지 않게 한다.
        // 끄지 않으면 메시지 하단에 서비스 OG 미리보기가 링크 수만큼 붙는다.
        body.put("unfurl_links", false);
        body.put("unfurl_media", false);
        if (metadata != null) {
            body.put("metadata", metadata);
        }
        return callSlackApi(botToken, "/chat.postMessage", body);
    }

    /**
     * 스레드 답장으로 메시지를 게시한다. 멘션에 대한 봇 응답 등 원 메시지의 스레드에 붙여야
     * 채널이 어지럽혀지지 않을 때 쓴다. {@code threadTs}는 부모 메시지의 ts.
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> postThreadReply(
            String botToken, String channelId, String threadTs, List<Map<String, Object>> blocks) {
        return postThreadReply(botToken, channelId, threadTs, blocks, null);
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> postThreadReply(
            String botToken,
            String channelId,
            String threadTs,
            List<Map<String, Object>> blocks,
            Map<String, Object> metadata) {
        Map<String, Object> body = new java.util.HashMap<>();
        body.put("channel", channelId);
        body.put("thread_ts", threadTs);
        body.put("blocks", blocks);
        body.put("unfurl_links", false);
        body.put("unfurl_media", false);
        if (metadata != null) {
            body.put("metadata", metadata);
        }
        return callSlackApi(botToken, "/chat.postMessage", body);
    }

    /**
     * 모달을 연다({@code views.open}). {@code triggerId}는 단축키·버튼 인터랙션에서 받은 값으로 3초 안에만 유효하다.
     */
    public Map<String, Object> viewsOpen(String botToken, String triggerId, Map<String, Object> view) {
        Map<String, Object> body = new java.util.HashMap<>();
        body.put("trigger_id", triggerId);
        body.put("view", view);
        return callSlackApi(botToken, "/views.open", body);
    }

    /**
     * 인터랙션 페이로드의 {@code response_url}로 메시지를 보낸다. 토큰 인증이 필요 없고,
     * {@code replace_original}로 버튼·셀렉트가 달린 원 메시지를 결과 메시지로 갈아끼울 때 쓴다.
     */
    public void postToResponseUrl(String responseUrl, Map<String, Object> body) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        restTemplate.postForEntity(responseUrl, new HttpEntity<>(body, headers), String.class);
    }

    /**
     * 봇이 게시한 메시지를 갱신한다({@code chat.update}). 멘션 프롬프트에 AI 추천 버튼을
     * 뒤늦게 붙이는 식으로, 이미 올라간 메시지의 블록을 통째로 갈아끼울 때 쓴다.
     * {@code metadata}를 다시 넘기지 않으면 원 메시지의 metadata가 유지되지 않을 수 있으니
     * 인터랙션이 의존하는 metadata는 항상 함께 넘긴다.
     */
    public Map<String, Object> chatUpdate(
            String botToken,
            String channelId,
            String ts,
            List<Map<String, Object>> blocks,
            Map<String, Object> metadata) {
        Map<String, Object> body = new java.util.HashMap<>();
        body.put("channel", channelId);
        body.put("ts", ts);
        body.put("blocks", blocks);
        if (metadata != null) {
            body.put("metadata", metadata);
        }
        return callSlackApi(botToken, "/chat.update", body);
    }

    /**
     * 봇이 게시한 메시지를 회수한다({@code chat.delete}). 채널 + 메시지 ts로 특정한다.
     * 봇 자기 메시지 삭제는 {@code chat:write}로 되며 별도 스코프가 필요 없다.
     * 이미 지워졌거나 없는 메시지면 Slack이 {@code message_not_found}를 돌려주고
     * {@link #callSlackApi}가 예외를 던지므로, 호출부에서 best-effort로 감싼다.
     */
    public Map<String, Object> chatDelete(String botToken, String channelId, String ts) {
        Map<String, Object> body = new java.util.HashMap<>();
        body.put("channel", channelId);
        body.put("ts", ts);
        return callSlackApi(botToken, "/chat.delete", body);
    }

    /**
     * List conversations (channels) the bot can see
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> listConversations(String botToken, String types, String cursor, int limit) {
        String url =
                SLACK_API_BASE + "/conversations.list?types=" + types + "&limit=" + limit + "&exclude_archived=true";
        if (cursor != null && !cursor.isBlank()) {
            url += "&cursor=" + cursor;
        }
        return callSlackApiGet(botToken, url);
    }

    /**
     * Get a single conversation's info by channel ID. 목록에 없는(=워크스페이스가 커서
     * conversations.list 앞부분에 안 잡히는) 채널을 ID로 직접 조회·검증할 때 쓴다.
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> getConversationInfo(String botToken, String channelId) {
        return callSlackApiGet(botToken, SLACK_API_BASE + "/conversations.info?channel=" + channelId);
    }

    /**
     * 채널 메시지 이력을 한 페이지 읽어온다 ({@code conversations.history}).
     *
     * <p>{@code oldest}/{@code latest}는 Slack ts(유닉스 초). 구간은 [oldest, latest)로,
     * {@code inclusive=false}라 경계 메시지가 양쪽 보고서에 중복되지 않는다. 읽으려면 봇 토큰에
     * {@code channels:history}(공개)/{@code groups:history}(비공개) 스코프가 있어야 하고,
     * 봇이 그 채널에 초대돼 있어야 한다 — 없으면 Slack이 {@code missing_scope}/{@code not_in_channel}을 돌려준다.
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> conversationsHistory(
            String botToken, String channelId, long oldestEpochSec, long latestEpochSec, String cursor, int limit) {
        String url = SLACK_API_BASE + "/conversations.history?channel=" + channelId
                + "&oldest=" + oldestEpochSec + "&latest=" + latestEpochSec
                + "&inclusive=false&limit=" + limit;
        if (cursor != null && !cursor.isBlank()) {
            url += "&cursor=" + cursor;
        }
        return callSlackApiGet(botToken, url);
    }

    /**
     * 스레드 답글을 읽어온다 ({@code conversations.replies}). 반환 messages의 첫 항목은 부모 글이다.
     * {@code channels:history}/{@code groups:history} 스코프로 동작한다.
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> conversationsReplies(String botToken, String channelId, String threadTs, int limit) {
        String url =
                SLACK_API_BASE + "/conversations.replies?channel=" + channelId + "&ts=" + threadTs + "&limit=" + limit;
        return callSlackApiGet(botToken, url);
    }

    /**
     * 채널의 메시지 한 건을 ts 로 정확히 읽는다(최상위 메시지만). 스레드 답글은 {@link #conversationsReplies}로 찾는다.
     */
    public Map<String, Object> conversationsMessage(String botToken, String channelId, String ts) {
        String url = SLACK_API_BASE + "/conversations.history?channel=" + channelId + "&oldest=" + ts + "&latest=" + ts
                + "&inclusive=true&limit=1";
        return callSlackApiGet(botToken, url);
    }

    /**
     * 메시지에 봇 이름으로 리액션을 단다({@code reactions.add}, 스코프 {@code reactions:write}).
     * {@code name}은 콜론 없는 이모지 이름. 이미 달려 있으면 Slack 이 {@code already_reacted}로 실패하므로
     * 호출부에서 best-effort로 감싼다.
     */
    public Map<String, Object> addReaction(String botToken, String channelId, String ts, String name) {
        Map<String, Object> body = new java.util.HashMap<>();
        body.put("channel", channelId);
        body.put("timestamp", ts);
        body.put("name", name);
        return callSlackApi(botToken, "/reactions.add", body);
    }

    /** 봇이 단 리액션을 뗀다({@code reactions.remove}). 없으면 {@code no_reaction}으로 실패한다. */
    public Map<String, Object> removeReaction(String botToken, String channelId, String ts, String name) {
        Map<String, Object> body = new java.util.HashMap<>();
        body.put("channel", channelId);
        body.put("timestamp", ts);
        body.put("name", name);
        return callSlackApi(botToken, "/reactions.remove", body);
    }

    /** 메시지 퍼머링크 ({@code chat.getPermalink}). 실패하면 null. */
    public String getPermalink(String botToken, String channelId, String ts) {
        try {
            Map<String, Object> res = callSlackApiGet(
                    botToken, SLACK_API_BASE + "/chat.getPermalink?channel=" + channelId + "&message_ts=" + ts);
            Object link = res != null ? res.get("permalink") : null;
            return link != null ? String.valueOf(link) : null;
        } catch (Exception e) {
            return null;
        }
    }

    /** 다운로드한 파일의 바이트와 콘텐츠 타입 */
    public record FileContent(byte[] bytes, String contentType) {}

    /**
     * 슬랙에 올라온 파일을 봇 토큰으로 내려받는다. {@code url_private}는 Bearer 인증이 필요해
     * 페이지에 바로 못 박으므로, 받아서 우리 스토리지로 옮겨야 한다. {@code files:read} 스코프가 필요하다.
     */
    public FileContent downloadFile(String botToken, String urlPrivate) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(botToken);
        HttpEntity<Void> request = new HttpEntity<>(headers);
        ResponseEntity<byte[]> response =
                fileDownloadRestTemplate.exchange(urlPrivate, HttpMethod.GET, request, byte[].class);
        if (!response.getStatusCode().is2xxSuccessful() || response.getBody() == null) {
            throw new BusinessException(ErrorCode.SLACK_API_ERROR);
        }
        MediaType type = response.getHeaders().getContentType();
        return new FileContent(response.getBody(), type != null ? type.toString() : "application/octet-stream");
    }

    /**
     * Test authentication
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> authTest(String botToken) {
        return callSlackApi(botToken, "/auth.test", Map.of());
    }

    /**
     * Open a DM conversation with a Slack user (for sending DMs via bot)
     */
    @SuppressWarnings("unchecked")
    public String conversationsOpen(String botToken, String slackUserId) {
        Map<String, Object> body = Map.of("users", slackUserId);
        Map<String, Object> response = callSlackApi(botToken, "/conversations.open", body);
        Map<String, Object> channel = (Map<String, Object>) response.get("channel");
        if (channel == null || channel.get("id") == null) {
            throw new BusinessException(ErrorCode.SLACK_API_ERROR);
        }
        return String.valueOf(channel.get("id"));
    }

    /**
     * Get user identity using a user OAuth token (identity.basic scope)
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> usersIdentity(String userToken) {
        return callSlackApiGet(userToken, SLACK_API_BASE + "/users.identity");
    }

    /**
     * Exchange OAuth code for user token (Sign in with Slack)
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> exchangeCodeForUserToken(
            String clientId, String clientSecret, String code, String redirectUri) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_FORM_URLENCODED);

        MultiValueMap<String, String> body = new LinkedMultiValueMap<>();
        body.add("client_id", clientId);
        body.add("client_secret", clientSecret);
        body.add("code", code);
        body.add("redirect_uri", redirectUri);

        HttpEntity<MultiValueMap<String, String>> request = new HttpEntity<>(body, headers);
        ResponseEntity<Map> response =
                restTemplate.postForEntity(SLACK_API_BASE + "/oauth.v2.access", request, Map.class);

        Map<String, Object> responseBody = response.getBody();
        if (responseBody == null || !Boolean.TRUE.equals(responseBody.get("ok"))) {
            String error = responseBody != null ? String.valueOf(responseBody.get("error")) : "unknown";
            log.error("Slack user OAuth exchange failed: {}", error);
            throw new BusinessException(ErrorCode.SLACK_OAUTH_FAILED);
        }
        return responseBody;
    }

    /**
     * Revoke a token
     */
    @SuppressWarnings("unchecked")
    public void authRevoke(String botToken) {
        try {
            callSlackApi(botToken, "/auth.revoke", Map.of());
        } catch (Exception e) {
            log.warn("Failed to revoke Slack token: {}", e.getMessage());
        }
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> callSlackApi(String botToken, String method, Map<String, Object> body) {
        for (int attempt = 0; attempt < MAX_RETRIES; attempt++) {
            try {
                HttpHeaders headers = new HttpHeaders();
                headers.setContentType(MediaType.APPLICATION_JSON);
                headers.setBearerAuth(botToken);

                HttpEntity<Map<String, Object>> request = new HttpEntity<>(body, headers);
                ResponseEntity<Map> response = restTemplate.postForEntity(SLACK_API_BASE + method, request, Map.class);

                Map<String, Object> responseBody = response.getBody();
                if (responseBody != null && Boolean.TRUE.equals(responseBody.get("ok"))) {
                    return responseBody;
                }

                // Check for rate limiting
                if (response.getStatusCode().value() == 429) {
                    String retryAfter = response.getHeaders().getFirst("Retry-After");
                    long waitMs =
                            retryAfter != null ? Long.parseLong(retryAfter) * 1000 : (long) Math.pow(2, attempt) * 1000;
                    log.warn("Slack API rate limited. Retrying after {}ms (attempt {})", waitMs, attempt + 1);
                    Thread.sleep(waitMs);
                    continue;
                }

                String error = responseBody != null ? String.valueOf(responseBody.get("error")) : "unknown";
                log.error("Slack API call to {} failed: {}", method, error);
                throw new BusinessException(ErrorCode.SLACK_API_ERROR);
            } catch (BusinessException e) {
                throw e;
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new BusinessException(ErrorCode.SLACK_API_ERROR);
            } catch (Exception e) {
                if (attempt == MAX_RETRIES - 1) {
                    log.error("Slack API call to {} failed after {} retries: {}", method, MAX_RETRIES, e.getMessage());
                    throw new BusinessException(ErrorCode.SLACK_API_ERROR);
                }
                log.warn("Slack API call to {} failed (attempt {}): {}", method, attempt + 1, e.getMessage());
            }
        }
        throw new BusinessException(ErrorCode.SLACK_API_ERROR);
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> callSlackApiGet(String botToken, String url) {
        for (int attempt = 0; attempt < MAX_RETRIES; attempt++) {
            try {
                HttpHeaders headers = new HttpHeaders();
                headers.setBearerAuth(botToken);

                HttpEntity<Void> request = new HttpEntity<>(headers);
                ResponseEntity<Map> response = restTemplate.exchange(url, HttpMethod.GET, request, Map.class);

                Map<String, Object> responseBody = response.getBody();
                if (responseBody != null && Boolean.TRUE.equals(responseBody.get("ok"))) {
                    return responseBody;
                }

                if (response.getStatusCode().value() == 429) {
                    String retryAfter = response.getHeaders().getFirst("Retry-After");
                    long waitMs =
                            retryAfter != null ? Long.parseLong(retryAfter) * 1000 : (long) Math.pow(2, attempt) * 1000;
                    Thread.sleep(waitMs);
                    continue;
                }

                throw new BusinessException(ErrorCode.SLACK_API_ERROR);
            } catch (BusinessException e) {
                throw e;
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new BusinessException(ErrorCode.SLACK_API_ERROR);
            } catch (Exception e) {
                if (attempt == MAX_RETRIES - 1) {
                    throw new BusinessException(ErrorCode.SLACK_API_ERROR);
                }
            }
        }
        throw new BusinessException(ErrorCode.SLACK_API_ERROR);
    }
}
