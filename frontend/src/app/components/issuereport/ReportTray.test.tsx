import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { IssueReport } from '../../types';

const accept = vi.fn();
vi.mock('../../utils/api', () => ({
  issueReportAPI: { accept: (...args: unknown[]) => accept(...args) },
}));
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

import { ReportTray } from './ReportTray';

const report: IssueReport = {
  id: 'r1',
  report_number: 7,
  title: '상점 탭 멈춤',
  kind: 'BUG',
  severity: 'HIGH',
  status: 'NEW',
  source: 'WEB',
  created_at: '2026-12-06T00:00:00',
};

describe('ReportTray', () => {
  it('제보가 없으면 아무것도 그리지 않는다', () => {
    const { container } = render(
      <ReportTray
        boardId="b"
        reports={[]}
        members={[]}
        sprintId={null}
        sprintName={null}
        milestoneId={null}
        onUpsert={vi.fn()}
        onOpenReport={vi.fn()}
      />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('담기 → 담당자 고르고 지금 스프린트의 이슈 태스크에 넣는다', async () => {
    const onUpsert = vi.fn();
    accept.mockResolvedValue({
      report: { ...report, status: 'ACCEPTED' },
      task_id: 't',
      task_title: '1차 업데이트_이슈',
      checklist_item_id: 'c',
      sprint_name: 'Sprint 1',
    });
    render(
      <ReportTray
        boardId="b"
        reports={[report]}
        members={[{ userId: 'u1', name: '민지' }] as never}
        sprintId="s1"
        sprintName="Sprint 1"
        milestoneId="m1"
        onUpsert={onUpsert}
        onOpenReport={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '상점 탭 멈춤 스프린트에 담기' }));
    fireEvent.change(screen.getByLabelText('담당자'), { target: { value: 'u1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sprint 1 이슈에 담기' }));
    await waitFor(() => expect(onUpsert).toHaveBeenCalled());
    expect(accept).toHaveBeenCalledWith('b', 'r1', {
      assigneeId: 'u1',
      milestoneId: undefined,
      sprintId: 's1',
    });
  });
});
