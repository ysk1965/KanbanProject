package com.kanban.domain.release.service;

import com.kanban.domain.board.Board;
import com.kanban.domain.board.BoardRepository;
import com.kanban.domain.board.service.BoardPermissionService;
import com.kanban.domain.release.ReleaseContent;
import com.kanban.domain.release.ReleaseContentRepository;
import com.kanban.domain.release.dto.ReleaseDto;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 업데이트 탭 「콘텐츠별」 분류의 콘텐츠 사전 저장. */
@Service
@RequiredArgsConstructor
public class ReleaseContentService {

    private final BoardPermissionService boardPermissionService;
    private final BoardRepository boardRepository;
    private final ReleaseContentRepository contentRepository;

    @Transactional(readOnly = true)
    public List<ReleaseDto.Content> list(String boardId, String userId) {
        boardPermissionService.checkViewerOrAbove(boardId, userId);
        return contentRepository.findByBoardIdOrderByPositionAsc(boardId).stream()
                .map(ReleaseDto.Content::of)
                .toList();
    }

    /** 통째 교체. 같은 자리의 행은 id 를 유지해 고친다. 이름 중복·빈 별칭은 버린다. */
    @Transactional
    public List<ReleaseDto.Content> replace(String boardId, String userId, ReleaseDto.ReplaceContents request) {
        boardPermissionService.checkMemberOrAbove(boardId, userId);
        Board board = boardRepository.getReferenceById(boardId);

        List<ReleaseDto.ContentInput> inputs = new ArrayList<>();
        Set<String> names = new HashSet<>();
        for (ReleaseDto.ContentInput in : request.contents()) {
            String name = in.name() == null ? "" : in.name().trim();
            if (name.isEmpty() || !names.add(name.toLowerCase(Locale.ROOT))) {
                continue;
            }
            Set<String> aliases = new LinkedHashSet<>();
            for (String a : in.aliases()) {
                String t = a == null ? "" : a.trim();
                if (!t.isEmpty() && !t.equalsIgnoreCase(name)) {
                    aliases.add(t);
                }
            }
            String color = in.color() == null || in.color().isBlank()
                    ? null
                    : in.color().trim();
            inputs.add(new ReleaseDto.ContentInput(name, color, List.copyOf(aliases)));
        }

        List<ReleaseContent> existing = contentRepository.findByBoardIdOrderByPositionAsc(boardId);
        List<ReleaseContent> result = new ArrayList<>();
        for (int i = 0; i < inputs.size(); i++) {
            ReleaseDto.ContentInput in = inputs.get(i);
            if (i < existing.size()) {
                ReleaseContent c = existing.get(i);
                c.update(in.name(), in.color(), in.aliases(), i);
                result.add(c);
            } else {
                result.add(contentRepository.save(ReleaseContent.builder()
                        .board(board)
                        .name(in.name())
                        .color(in.color())
                        .aliases(in.aliases())
                        .position(i)
                        .build()));
            }
        }
        if (existing.size() > inputs.size()) {
            contentRepository.deleteAll(existing.subList(inputs.size(), existing.size()));
        }
        return result.stream().map(ReleaseDto.Content::of).toList();
    }
}
