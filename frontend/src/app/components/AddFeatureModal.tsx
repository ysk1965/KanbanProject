import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { X, CheckCircle2, ChevronDown } from 'lucide-react';
import { MotionModal } from './ui/MotionModal';
import { formatPeriodDay } from '../utils/featurePeriod';
import type { Milestone } from '../types';

interface AddFeatureModalProps {
  open: boolean;
  onClose: () => void;
  onAdd: (data: {
    title: string;
    description?: string;
    startDate?: string;
    dueDate?: string;
    milestoneId?: string;
  }) => void;
  milestones?: Milestone[];
  defaultMilestoneId?: string;
}

export function AddFeatureModal({
  open,
  onClose,
  onAdd,
  milestones = [],
  defaultMilestoneId,
}: AddFeatureModalProps) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [milestoneId, setMilestoneId] = useState('');

  // 모달 열릴 때 기본 소속 결정 — 지정된 마일스톤(활성 탭) 우선, 없으면 첫 마일스톤(=보드 기본)
  // Model C: 피처는 항상 마일스톤에 소속된 상태로 시작하되, "없음"으로 뗄 수 있다.
  useEffect(() => {
    if (open) {
      const initial =
        defaultMilestoneId && defaultMilestoneId !== 'all'
          ? defaultMilestoneId
          : (milestones[0]?.id ?? '');
      setMilestoneId(initial);
    }
    // milestones는 deps에서 제외 — 모달이 열린 중 마일스톤 목록이 갱신돼도 유저 선택을 리셋하지 않기 위함
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultMilestoneId]);

  // 선택된 마일스톤
  const selectedMilestone = milestones.find((m) => m.id === milestoneId);

  const handleSubmit = () => {
    if (title.trim()) {
      onAdd({
        title: title.trim(),
        description: description.trim() || undefined,
        // 피처 기간은 입력하지 않는다 — 태스크·마일스톤에서 계산(utils/featurePeriod)
        milestoneId: milestoneId || undefined,
      });
      setTitle('');
      setDescription('');
      setMilestoneId('');
      onClose();
    }
  };

  return (
    <MotionModal
      open={open}
      onClose={onClose}
      className="sm:max-w-lg bg-bridge-obsidian p-0 overflow-hidden"
    >
      {/* 헤더 */}
      <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-foreground/[0.08] bg-foreground/[0.03]">
        <h2 className="text-lg font-bold text-foreground">{t('feature.addTitle')}</h2>
        <button
          onClick={onClose}
          className="p-2 text-slate-400 hover:text-foreground transition-colors"
          aria-label="닫기"
        >
          <X size={20} />
        </button>
      </div>

      {/* 콘텐츠 */}
      <div className="px-5 pb-5 pt-4 space-y-6">
        <div className="space-y-2">
          <label className="kanban-label block">{t('feature.titleLabel')} *</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('feature.titlePlaceholder')}
            className="w-full bg-bridge-obsidian border border-foreground/10 rounded-xl p-3 text-foreground placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-bridge-accent/50 transition-all text-sm"
            autoFocus
          />
        </div>

        <div className="space-y-2">
          <label className="kanban-label block">{t('feature.descriptionLabel')}</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('feature.descriptionPlaceholder')}
            rows={3}
            className="w-full bg-bridge-obsidian border border-foreground/10 rounded-xl p-3 text-foreground placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-bridge-accent/50 transition-all resize-none text-sm"
          />
        </div>

        {milestones.length > 0 && (
          <div className="space-y-2">
            <label className="kanban-label block">{t('milestone.titleLabel', '마일스톤')}</label>
            <div className="relative">
              <select
                value={milestoneId}
                onChange={(e) => setMilestoneId(e.target.value)}
                className="w-full appearance-none bg-bridge-surface-hover border border-foreground/10 rounded-lg px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-bridge-accent/50 text-xs font-bold text-foreground cursor-pointer"
              >
                <option value="">{t('kanban.noMilestone', '없음')}</option>
                {milestones.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                size={14}
              />
            </div>
            <p className="text-xs text-slate-500">
              {selectedMilestone?.start_date && selectedMilestone?.end_date
                ? t(
                    'feature.periodFollowsMilestoneRange',
                    '마일스톤 기간 {{range}} · 피처 기간은 태스크 일정에 맞춰 자동으로 계산돼요.',
                    {
                      range: `${formatPeriodDay(selectedMilestone.start_date.slice(0, 10))} ~ ${formatPeriodDay(selectedMilestone.end_date.slice(0, 10))}`,
                    },
                  )
                : t(
                    'feature.periodAutoHint',
                    '기간은 태스크 일정과 마일스톤에서 자동으로 계산돼요.',
                  )}
            </p>
          </div>
        )}
      </div>

      {/* 푸터 */}
      <div className="px-5 py-3 border-t border-foreground/[0.08] bg-foreground/[0.03] flex justify-end items-center gap-4">
        <button
          onClick={onClose}
          className="text-xs font-bold text-slate-400 hover:text-foreground transition-all tracking-wider"
        >
          {t('common.cancel')}
        </button>
        <button
          onClick={handleSubmit}
          disabled={!title.trim()}
          className="px-6 py-2.5 bg-white text-black font-bold text-xs rounded-lg tracking-widest hover:bg-slate-200 transition-all flex items-center gap-2 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {t('common.add')}
          <CheckCircle2 size={14} className="text-indigo-600" />
        </button>
      </div>
    </MotionModal>
  );
}
