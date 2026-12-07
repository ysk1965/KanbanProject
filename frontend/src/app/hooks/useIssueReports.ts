import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { issueReportAPI } from '../utils/api';
import { wsManager } from '../utils/websocket';
import type { BoardWebSocketEvent, IssueReport } from '../types';

/**
 * 보드 제보함 목록 + 대기 수. 탭 배지에 쓰이므로 제보함 화면이 아니어도 칸반 탭에 있는 동안 유지한다.
 * 다른 사용자가 제보·분류하면 ISSUE_REPORT_CHANGED 를 받아 목록을 다시 받는다.
 * 대기 수는 목록에서 센다 — 서버가 기한 지난 보류를 이미 NEW 로 내려주므로 open_count 와 같다.
 */
export function useIssueReports(boardId: string) {
  const [reports, setReports] = useState<IssueReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const aliveRef = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const res = await issueReportAPI.list(boardId);
      if (!aliveRef.current) return;
      setReports(res.reports ?? []);
      setError(false);
    } catch {
      if (aliveRef.current) setError(true);
    } finally {
      if (aliveRef.current) setLoading(false);
    }
  }, [boardId]);

  useEffect(() => {
    aliveRef.current = true;
    setLoading(true);
    refresh();
    return () => {
      aliveRef.current = false;
    };
  }, [refresh]);

  useEffect(() => {
    if (!boardId) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const sub = wsManager.subscribe(`/topic/board/${boardId}`, (message) => {
      try {
        const event = JSON.parse(message.body) as BoardWebSocketEvent;
        if (event.type !== 'ISSUE_REPORT_CHANGED') return;
        // 연속 분류(J/K 로 몰아서 처리) 때 요청이 몰리지 않게 묶는다
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => refresh(), 300);
      } catch {
        /* ignore */
      }
    });
    return () => {
      if (timer) clearTimeout(timer);
      sub.unsubscribe();
    };
  }, [boardId, refresh]);

  /** 서버 응답으로 받은 항목을 목록에 바로 반영 (웹소켓 왕복 전에 화면이 따라오게) */
  const upsert = useCallback((report: IssueReport) => {
    setReports((prev) => {
      const idx = prev.findIndex((r) => r.id === report.id);
      if (idx === -1) return [report, ...prev];
      const next = [...prev];
      next[idx] = report;
      return next;
    });
  }, []);

  const openCount = useMemo(() => reports.filter((r) => r.status === 'NEW').length, [reports]);

  return { reports, openCount, loading, error, refresh, upsert };
}
