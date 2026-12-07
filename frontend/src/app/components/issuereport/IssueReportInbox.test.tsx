import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { IssueReport, Task } from '../../types';

const accept = vi.fn();
const merge = vi.fn();
const suggest = vi.fn();
vi.mock('../../utils/api', () => ({
  issueReportAPI: {
    accept: (...args: unknown[]) => accept(...args),
    merge: (...args: unknown[]) => merge(...args),
    suggest: (...args: unknown[]) => suggest(...args),
    snooze: vi.fn(),
    decline: vi.fn(),
    reopen: vi.fn(),
  },
}));
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), message: vi.fn() }),
}));

import { IssueReportInbox } from './IssueReportInbox';

// jsdom 에는 matchMedia 가 없다 (useReducedMotion)
window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener: () => {},
  removeEventListener: () => {},
  addListener: () => {},
  removeListener: () => {},
  dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia;

const report = (over: Partial<IssueReport>): IssueReport => ({
  id: over.id ?? 'r',
  report_number: 1,
  title: '제보',
  kind: 'BUG',
  severity: 'NORMAL',
  status: 'NEW',
  source: 'WEB',
  reporter_name: '민지',
  created_at: '2026-12-06T00:00:00',
  ...over,
});

const reports: IssueReport[] = [
  report({
    id: 'a',
    report_number: 1,
    title: '덱 저장 버튼',
    severity: 'LOW',
    created_at: '2026-12-05T00:00:00',
  }),
  report({
    id: 'b',
    report_number: 2,
    title: '보상 팝업 중복',
    severity: 'HIGH',
    created_at: '2026-12-06T00:00:00',
  }),
  report({
    id: 'c',
    report_number: 3,
    title: '이미 처리',
    status: 'ACCEPTED',
    task_id: 't1',
    task_key: 'AB-1',
    task_title: '1차 업데이트_이슈',
    checklist_item_id: 'c1',
  }),
];

const milestones = [{ id: 'm1', title: '1차 업데이트' }];
const onOpenChecklistItem = vi.fn();

function renderInbox(canTriage: boolean, onUpsert = vi.fn(), tasks: Task[] = []) {
  return render(
    <IssueReportInbox
      boardId="board"
      reports={reports}
      loading={false}
      error={false}
      onRefresh={vi.fn()}
      onUpsert={onUpsert}
      canTriage={canTriage}
      milestones={milestones}
      members={[{ userId: 'u1', name: '민지' }] as never}
      tasks={tasks}
      onOpenTask={vi.fn()}
      onOpenChecklistItem={onOpenChecklistItem}
      onOpenQuickReport={vi.fn()}
    />,
  );
}

describe('IssueReportInbox', () => {
  beforeEach(() => {
    accept.mockReset();
    merge.mockReset();
    suggest.mockReset();
  });

  it('새 제보만 긴급 먼저 보여 주고, 첫 항목을 상세로 연다', () => {
    renderInbox(true);
    const list = screen.getByRole('region', { name: '제보 목록' });
    const items = list.querySelectorAll('li');
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain('보상 팝업 중복');
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('보상 팝업 중복');
  });

  it('마일스톤을 고르면 그 마일스톤의 이슈 태스크로 보내고 결과를 반영한다', async () => {
    const onUpsert = vi.fn();
    accept.mockResolvedValue({
      report: { ...reports[1], status: 'ACCEPTED' },
      task_id: 't9',
      task_title: '1차 업데이트_이슈',
      checklist_item_id: 'c9',
    });
    renderInbox(true, onUpsert);
    expect(screen.getByText('미지정_이슈')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('마일스톤'), { target: { value: 'm1' } });
    expect(screen.getByText('1차 업데이트_이슈')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '이슈에 추가' }));
    await waitFor(() => expect(onUpsert).toHaveBeenCalled());
    expect(accept).toHaveBeenCalledWith('board', 'b', {
      title: undefined,
      milestoneId: 'm1',
      assigneeId: undefined,
    });
  });

  it('관리자가 아니면 분류 폼 대신 안내만 보인다', () => {
    renderInbox(false);
    expect(screen.queryByRole('button', { name: '태스크로 전환' })).toBeNull();
    expect(screen.getByText('보드 관리자가 확인한 뒤 이슈로 배분해요.')).toBeTruthy();
  });

  it('처리됨 탭은 이슈 체크리스트 항목을 열어 준다', () => {
    renderInbox(true);
    fireEvent.click(screen.getByRole('button', { name: /처리됨/ }));
    fireEvent.click(screen.getByRole('button', { name: /1차 업데이트_이슈 체크리스트에서 보기/ }));
    expect(onOpenChecklistItem).toHaveBeenCalledWith('t1', 'c1');
  });

  it('J 키로 다음 제보로 넘어간다', () => {
    renderInbox(true);
    fireEvent.keyDown(window, { code: 'KeyJ', key: 'j' });
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('덱 저장 버튼');
  });

  it('제목이 비슷한 열린 태스크를 보여 주고 바로 병합할 수 있다', async () => {
    const onUpsert = vi.fn();
    merge.mockResolvedValue({ ...reports[1], status: 'MERGED' });
    const tasks = [
      { id: 't1', title: '보상 팝업 중복 노출', task_key: 'AB-3', completed: false },
      { id: 't2', title: '덱 저장 버튼', task_key: 'AB-4', completed: false },
      { id: 't3', title: '보상 팝업 중복', task_key: 'AB-5', completed: true },
    ] as unknown as Task[];
    renderInbox(true, onUpsert, tasks);
    const buttons = screen.getAllByRole('button', { name: /여기에 병합/ });
    expect(buttons).toHaveLength(1); // 완료된 태스크·관련 없는 태스크는 빠진다
    fireEvent.click(buttons[0]);
    await waitFor(() => expect(merge).toHaveBeenCalledWith('board', 'b', 't1'));
  });

  it('AI 추천을 받으면 담당자를 채우고 중복 의심을 보여 준다', async () => {
    suggest.mockResolvedValue({
      feature_title: '스토리 모드',
      assignee_id: 'u1',
      assignee_name: '민지',
      duplicates: [{ task_id: 't9', task_key: 'AB-9', title: '보상 팝업 닫기' }],
      reason: '스토리 보상 흐름',
    });
    renderInbox(true);
    fireEvent.click(screen.getByRole('button', { name: 'AI 추천' }));
    await waitFor(() => expect(screen.getByText(/중복 의심: AB-9/)).toBeTruthy());
    expect((screen.getByLabelText('담당자') as HTMLSelectElement).value).toBe('u1');
    expect(screen.getByText('스토리 보상 흐름')).toBeTruthy();
  });
});
