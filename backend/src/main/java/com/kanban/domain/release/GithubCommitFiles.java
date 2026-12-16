package com.kanban.domain.release;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.List;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** 커밋의 바뀐 파일 경로 캐시 — 커밋은 바뀌지 않으니 GitHub 상세 API 는 커밋당 한 번만 부른다. */
@Entity
@Table(name = "github_commit_files")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class GithubCommitFiles {

    /** "{repo}@{sha}" */
    @Id
    @Column(name = "id", length = 300)
    private String id;

    /** 줄바꿈으로 이은 경로. 파일이 없는 커밋이면 빈 문자열 */
    @Column(name = "files", columnDefinition = "TEXT")
    private String files;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;

    public GithubCommitFiles(String repo, String sha, List<String> files) {
        this.id = key(repo, sha);
        this.files = String.join("\n", files);
        this.createdAt = LocalDateTime.now(ZoneOffset.UTC);
    }

    public static String key(String repo, String sha) {
        return repo + "@" + sha;
    }

    public List<String> fileList() {
        if (files == null || files.isEmpty()) {
            return List.of();
        }
        return Arrays.asList(files.split("\n"));
    }
}
