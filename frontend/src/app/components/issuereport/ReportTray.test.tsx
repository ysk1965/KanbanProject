import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Feature, IssueReport } from '../../types';

const convert = vi.fn();
vi.mock('../../utils/api', () => ({
  issueReportAPI: { convert: (...args: unknown[]) => convert(...args) },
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
        features={[]}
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

  it('담기 → 피처 고르고 지금 스프린트에 담는다', async () => {
    const onUpsert = vi.fn();
    convert.mockResolvedValue({
      report: { ...report, status: 'ACCEPTED' },
      task_id: 't',
      task_key: 'AB-1',
      sprint_name: 'Sprint 1',
    });
    render(
      <ReportTray
        boardId="b"
        reports={[report]}
        features={[{ id: 'f1', title: '아웃게임' }] as Feature[]}
        members={[]}
        sprintId="s1"
        sprintName="Sprint 1"
        milestoneId="m1"
        onUpsert={onUpsert}
        onOpenReport={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '상점 탭 멈춤 스프린트에 담기' }));
    const submit = screen.getByRole('button', { name: 'Sprint 1에 담기' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('피처'), { target: { value: 'f1' } });
    fireEvent.click(submit);
    await waitFor(() => expect(onUpsert).toHaveBeenCalled());
    expect(convert).toHaveBeenCalledWith('b', 'r1', {
      featureId: 'f1',
      assigneeId: undefined,
      milestoneId: undefined,
      sprintId: 's1',
      addToCurrentSprint: false,
    });
  });
});
