import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MILESTONE_VERSIONS_CHANGED,
  MilestoneVersion,
  MilestoneVersionInput,
  emitMilestoneVersionsChanged,
  releaseAPI,
} from '../utils/releaseApi';

/**
 * 보드의 마일스톤 버전 목록. 마일스톤 모달(입력)과 업데이트 탭(조회)이 같이 쓰고,
 * 한쪽에서 저장하면 이벤트로 다른 쪽도 다시 읽는다.
 */
export function useMilestoneVersions(boardId: string | undefined) {
  const [versions, setVersions] = useState<MilestoneVersion[]>([]);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    if (!boardId) return;
    try {
      const list = await releaseAPI.listVersions(boardId);
      setVersions(list ?? []);
    } catch {
      /* 권한 없음·네트워크 — 버전 없이 동작 */
    } finally {
      setLoaded(true);
    }
  }, [boardId]);

  useEffect(() => {
    setLoaded(false);
    refresh();
  }, [refresh]);

  useEffect(() => {
    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ boardId: string }>).detail;
      if (detail?.boardId === boardId) refresh();
    };
    window.addEventListener(MILESTONE_VERSIONS_CHANGED, onChanged);
    return () => window.removeEventListener(MILESTONE_VERSIONS_CHANGED, onChanged);
  }, [boardId, refresh]);

  const byMilestone = useMemo(() => {
    const map: Record<string, MilestoneVersion[]> = {};
    for (const v of versions) (map[v.milestone_id] ??= []).push(v);
    for (const list of Object.values(map)) list.sort((a, b) => a.position - b.position);
    return map;
  }, [versions]);

  const save = useCallback(
    async (milestoneId: string, inputs: MilestoneVersionInput[]) => {
      if (!boardId) return;
      const saved = await releaseAPI.replaceVersions(boardId, milestoneId, inputs);
      setVersions((prev) => [
        ...prev.filter((v) => v.milestone_id !== milestoneId),
        ...(saved ?? []),
      ]);
      emitMilestoneVersionsChanged(boardId);
    },
    [boardId],
  );

  return { versions, byMilestone, loaded, refresh, save };
}
