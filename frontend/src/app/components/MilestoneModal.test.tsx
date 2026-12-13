import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Milestone, SprintItemCard } from '../types';

// i18n: defaultValue(또는 두 번째 인자 문자열)을 보간해서 돌려준다
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opt?: string | Record<string, unknown>) => {
      if (typeof opt === 'string') return opt;
      const tpl = (opt?.defaultValue as string | undefined) ?? key;
      return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => String(opt?.[k] ?? ''));
    },
    i18n: { language: 'ko' },
  }),
}));
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock('../utils/dateUtils', () => ({ getTodayDateString: () => '2026-12-13' }));

const getMilestoneConsole = vi.fn();
const createTask = vi.fn();
vi.mock('../utils/api', () => ({
  sprintAPI: { getMilestoneConsole: (...a: unknown[]) => getMilestoneConsole(...a) },
}));
vi.mock('../utils/services', () => ({
  taskService: { createTask: (...a: unknown[]) => createTask(...a) },
}));

import { MilestoneModal } from './MilestoneModal';

const ms = (over: Partial<Milestone>): Milestone => ({
  id: 'x',
  title: 'x',
  start_date: '2026-01-01',
  end_date: '2026-01-31',
  feature_count: 0,
  progress_percentage: 0,
  ...over,
});

const beta = ms({
  id: 'beta',
  title: '베타 운영',
  start_date: '2026-07-16',
  end_date: '2026-12-20',
  progress_percentage: 64,
  total_items: 66,
  completed_items: 42,
  features: [
    {
      id: 'f-pay',
      title: '결제 모듈 연동',
      color: '#6366F1',
      total_tasks: 2,
      completed_tasks: 0,
      total_items: 5,
      completed_items: 2,
      progress_percentage: 40,
      is_primary: true,
    },
  ],
});
const launch = ms({
  id: 'launch',
  title: '런칭 준비',
  start_date: '2026-06-01',
  end_date: '2026-07-15',
  progress_percentage: 100,
});
const qa = ms({
  id: 'qa',
  title: 'QA·안정화',
  start_date: '2026-11-20',
  end_date: '2026-12-31',
  progress_percentage: 20,
  features: [{ ...beta.features![0] }],
});
const all = [launch, beta, qa];

const card = (over: Partial<SprintItemCard>): SprintItemCard =>
  ({
    id: 't',
    title: 't',
    completed: false,
    sprint_column_id: null,
    position: 0,
    due_date: null,
    start_date: null,
    done_date: null,
    completed_at: null,
    feature_id: 'f-pay',
    feature_title: '결제 모듈 연동',
    feature_color: '#6366F1',
    feature_created_at: null,
    task_id: 't',
    task_title: 't',
    checklist_done: 0,
    checklist_total: 0,
    ...over,
  }) as SprintItemCard;

const consoleCards = [
  card({
    id: 'pg',
    task_id: 'pg',
    task_title: 'PG사 계약·심사',
    checklist_items: [
      {
        id: 'i1',
        title: 'a',
        completed: true,
        position: 0,
        due_date: null,
        assignee: { id: 'u1', name: '민지', profile_image: null },
      },
      {
        id: 'i2',
        title: 'b',
        completed: false,
        position: 1,
        due_date: '2026-12-08',
        assignee: { id: 'u1', name: '민지', profile_image: null },
      },
    ],
    assignee: { id: 'u1', name: '민지', profile_image: null },
  }),
  card({
    id: 'mail',
    task_id: 'mail',
    task_title: '영수증 메일 발송',
    checklist_items: [
      {
        id: 'i3',
        title: 'c',
        completed: false,
        position: 0,
        due_date: '2026-12-19',
        assignee: null,
      },
    ],
  }),
];

beforeAll(() => {
  window.matchMedia = ((q: string) => ({
    matches: false,
    media: q,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
  })) as never;
  Element.prototype.scrollTo = vi.fn() as never;
  Element.prototype.scrollBy = vi.fn() as never;
});

beforeEach(() => {
  getMilestoneConsole.mockReset().mockResolvedValue(consoleCards);
  createTask.mockReset().mockResolvedValue({ id: 'new' });
});

const setup = (over: Partial<Parameters<typeof MilestoneModal>[0]> = {}) => {
  const props = {
    isOpen: true,
    onClose: vi.fn(),
    milestone: beta,
    milestones: all,
    features: [],
    onSave: vi.fn().mockResolvedValue(undefined),
    onDelete: vi.fn().mockResolvedValue(undefined),
    onSelectMilestone: vi.fn(),
    onOpenTask: vi.fn(),
    boardId: 'b1',
    ...over,
  };
  const utils = render(<MilestoneModal {...props} />);
  return { ...utils, props };
};

describe('MilestoneModal', () => {
  it('선택 마일스톤 상세·겹침·피처 블록 태스크를 보여 준다', async () => {
    setup();
    expect(screen.getByRole('button', { name: '베타 운영' })).toBeInTheDocument();
    expect(screen.getByText('7/16 – 12/20')).toBeInTheDocument();
    expect(screen.getByText('D-7')).toBeInTheDocument();
    expect(screen.getByText('QA·안정화과(와) 31일 겹침')).toBeInTheDocument();
    // 타임라인 막대 3개
    const timeline = screen.getByRole('group', { name: '마일스톤 타임라인' });
    expect(within(timeline).getAllByRole('button')).toHaveLength(3);
    expect(within(timeline).getAllByRole('button', { pressed: true })).toHaveLength(1);

    await waitFor(() => expect(screen.getByText('PG사 계약·심사')).toBeInTheDocument());
    expect(getMilestoneConsole).toHaveBeenCalledWith('b1', 'beta');
    expect(screen.getByText('5일 지남')).toBeInTheDocument();
    // 다른 마일스톤에도 걸친 피처 표시
    expect(screen.getByText('⇄ QA·안정화')).toBeInTheDocument();
  });

  it('지연 필터를 켜면 지연된 태스크만 남는다', async () => {
    setup();
    await waitFor(() => expect(screen.getByText('영수증 메일 발송')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /^지연/ }));
    expect(screen.getByText('PG사 계약·심사')).toBeInTheDocument();
    expect(screen.queryByText('영수증 메일 발송')).not.toBeInTheDocument();
  });

  it('제목을 바로 고치면 나머지 값은 그대로, feature_ids 없이 저장한다', async () => {
    const { props } = setup();
    fireEvent.click(screen.getByRole('button', { name: '베타 운영' }));
    const input = screen.getByRole('textbox', { name: 'milestone.titleLabel' });
    fireEvent.change(input, { target: { value: '베타 2차' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() =>
      expect(props.onSave).toHaveBeenCalledWith({
        title: '베타 2차',
        description: undefined,
        start_date: '2026-07-16',
        end_date: '2026-12-20',
      }),
    );
  });

  it('새 마일스톤: 선택을 비우고, 마지막 다음 날부터 4주로 만든다', async () => {
    const { props, rerender } = setup();
    fireEvent.click(screen.getByRole('button', { name: '새 마일스톤' }));
    expect(props.onSelectMilestone).toHaveBeenCalledWith(null);
    rerender(<MilestoneModal {...props} milestone={null} />);

    const dialog = await screen.findByRole('dialog', { name: '새 마일스톤' });
    expect(within(dialog).getByText("'27 1/1 – 1/28")).toBeInTheDocument();
    const name = within(dialog).getByRole('textbox');
    fireEvent.change(name, { target: { value: '정식 오픈' } });
    fireEvent.keyDown(name, { key: 'Enter' });
    await waitFor(() =>
      expect(props.onSave).toHaveBeenCalledWith({
        title: '정식 오픈',
        start_date: '2027-01-01',
        end_date: '2027-01-28',
      }),
    );
  });

  it('새 마일스톤을 오늘부터 시작하면 겹침 안내만 하고 만들 수 있다', async () => {
    const { props } = setup({ milestone: null });
    const dialog = await screen.findByRole('dialog', { name: '새 마일스톤' });
    fireEvent.click(within(dialog).getByRole('button', { name: '오늘' }));
    expect(within(dialog).getByText(/겹쳐요 · 그대로 만들 수 있어요/)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByRole('textbox'), { target: { value: '핫픽스' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /만들기/ }));
    await waitFor(() =>
      expect(props.onSave).toHaveBeenCalledWith({
        title: '핫픽스',
        start_date: '2026-12-13',
        end_date: '2027-01-09',
      }),
    );
  });

  it('생성 취소하면 보던 마일스톤으로 돌아간다', async () => {
    const { props, rerender } = setup();
    fireEvent.click(screen.getByRole('button', { name: '새 마일스톤' }));
    rerender(<MilestoneModal {...props} milestone={null} />);
    const dialog = await screen.findByRole('dialog', { name: '새 마일스톤' });
    fireEvent.click(within(dialog).getByRole('button', { name: '취소' }));
    expect(props.onSelectMilestone).toHaveBeenLastCalledWith(beta);
  });
});
