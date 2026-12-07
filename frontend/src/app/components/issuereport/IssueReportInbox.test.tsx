import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Feature, IssueReport, Task } from '../../types';

const convert = vi.fn();
const merge = vi.fn();
const suggest = vi.fn();
vi.mock('../../utils/api', () => ({
  issueReportAPI: {
    convert: (...args: unknown[]) => convert(...args),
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
    task_title: '팝업 수정',
  }),
];

const features = [{ id: 'f1', title: '스토리 모드' }] as Feature[];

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
      features={features}
      milestones={[]}
      members={[]}
      tasks={tasks}
      onOpenTask={vi.fn()}
      onOpenQuickReport={vi.fn()}
    />,
  );
}

describe('IssueReportInbox', () => {
  beforeEach(() => {
    convert.mockReset();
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

  it('피처를 골라야 전환 버튼이 켜지고, 전환하면 결과를 반영한다', async () => {
    const onUpsert = vi.fn();
    convert.mockResolvedValue({
      report: { ...reports[1], status: 'ACCEPTED' },
      task_id: 't9',
      task_key: 'AB-9',
    });
    renderInbox(true, onUpsert);
    const button = screen.getByRole('button', { name: '태스크로 전환' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('피처'), { target: { value: 'f1' } });
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    await waitFor(() => expect(onUpsert).toHaveBeenCalled());
    expect(convert).toHaveBeenCalledWith('board', 'b', {
      featureId: 'f1',
      title: undefined,
      milestoneId: undefined,
      assigneeId: undefined,
      addToCurrentSprint: true,
    });
  });

  it('관리자가 아니면 분류 폼 대신 안내만 보인다', () => {
    renderInbox(false);
    expect(screen.queryByRole('button', { name: '태스크로 전환' })).toBeNull();
    expect(screen.getByText('보드 관리자가 확인한 뒤 태스크로 배분해요.')).toBeTruthy();
  });

  it('처리됨 탭은 연결된 태스크를 보여 준다', () => {
    renderInbox(true);
    fireEvent.click(screen.getByRole('button', { name: /처리됨/ }));
    expect(screen.getByRole('button', { name: /AB-1 팝업 수정/ })).toBeTruthy();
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

  it('AI 추천을 받으면 피처를 채우고 중복 의심을 보여 준다', async () => {
    suggest.mockResolvedValue({
      feature_id: 'f1',
      feature_title: '스토리 모드',
      assignee_name: '민지',
      duplicates: [{ task_id: 't9', task_key: 'AB-9', title: '보상 팝업 닫기' }],
      reason: '스토리 보상 흐름',
    });
    renderInbox(true);
    fireEvent.click(screen.getByRole('button', { name: 'AI 추천' }));
    await waitFor(() => expect(screen.getByText(/중복 의심: AB-9/)).toBeTruthy());
    expect((screen.getByLabelText('피처') as HTMLSelectElement).value).toBe('f1');
    expect(screen.getByText('스토리 보상 흐름')).toBeTruthy();
  });
});
