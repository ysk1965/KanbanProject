import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import { BarChart3, Copy, Loader2, Trophy, Users } from 'lucide-react';
import { MotionModal } from '../ui/MotionModal';
import { imageVoteAPI } from '../../utils/api';
import { formatRelativeTime } from '../../utils/dateUtils';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import type { ImageVoteSummary } from '../../types';

/**
 * 노트에서 만든 Top3 이미지 투표 목록.
 * 투표 링크 재복사 + 결과(관리) 페이지 열기.
 */
export function ImageVoteListModal({
  open,
  onClose,
  boardId,
  noteId,
}: {
  open: boolean;
  onClose: () => void;
  boardId: string;
  noteId: string;
}) {
  const { t } = useTranslation();
  const reducedMotion = useReducedMotion();
  const [votes, setVotes] = useState<ImageVoteSummary[] | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      setVotes(await imageVoteAPI.listByNote(boardId, noteId));
    } catch {
      setError(true);
      setVotes([]);
    }
  }, [boardId, noteId]);

  useEffect(() => {
    if (open) {
      setVotes(null);
      load();
    }
  }, [open, load]);

  const copyVoteLink = async (token: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/vote/${token}`);
      toast.success(t('flow.voteUrlCopied', '투표 링크를 복사했습니다'));
    } catch {
      toast.error(t('flow.copyFailed', '복사에 실패했습니다'));
    }
  };

  return (
    <MotionModal
      open={open}
      onClose={onClose}
      className="w-full sm:max-w-lg"
      aria-label={t('flow.voteList', '투표 목록')}
    >
      <div className="flex items-center gap-3 px-5 pt-4 pb-3 border-b border-foreground/[0.08]">
        <div className="w-8 h-8 rounded-xl bg-bridge-accent/15 flex items-center justify-center flex-shrink-0">
          <Trophy className="w-4 h-4 text-bridge-accent" />
        </div>
        <div className="min-w-0">
          <h2 className="text-xs md:text-sm font-bold text-foreground">
            {t('flow.voteList', '투표 목록')}
          </h2>
          <p className="text-xs text-slate-500">
            {t('flow.voteListDesc', '이 노트에서 만든 Top3 투표')}
          </p>
        </div>
      </div>

      <div className="px-5 pb-5 pt-4 max-h-[60vh] overflow-y-auto custom-scrollbar">
        {votes === null ? (
          <div className="flex justify-center py-10">
            <Loader2 className="w-6 h-6 animate-spin text-bridge-accent" />
          </div>
        ) : error ? (
          <div className="py-10 text-center space-y-3">
            <p className="text-xs text-slate-500">
              {t('flow.voteListFailed', '투표 목록을 불러오지 못했습니다')}
            </p>
            <button
              type="button"
              onClick={() => {
                setVotes(null);
                load();
              }}
              className="px-4 py-1.5 bg-foreground/5 border border-foreground/10 text-foreground rounded-xl text-xs font-medium hover:bg-foreground/10 transition-all"
            >
              {t('common.retry', '다시 시도')}
            </button>
          </div>
        ) : votes.length === 0 ? (
          <div className="py-10 text-center space-y-1">
            <p className="text-xs font-bold text-foreground">
              {t('flow.voteListEmpty', '아직 만든 투표가 없습니다')}
            </p>
            <p className="text-xs text-slate-500">
              {t(
                'flow.voteListEmptyHint',
                '편집 모드에서 이미지를 3개 이상 선택하면 투표를 만들 수 있어요',
              )}
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {votes.map((v, index) => (
              <motion.li
                key={v.id}
                initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.04 }}
                className="flex items-center gap-3 p-3 rounded-xl border border-foreground/[0.08] hover:border-foreground/[0.12] transition-colors"
              >
                <div className="flex -space-x-3 flex-shrink-0">
                  {v.preview_image_urls.map((url, i) => (
                    <img
                      key={i}
                      src={url}
                      alt=""
                      draggable={false}
                      className="w-9 h-12 rounded-lg object-cover bg-black border-2 border-bridge-obsidian"
                    />
                  ))}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-sm font-bold text-foreground truncate">{v.title}</span>
                    {v.closed ? (
                      <span className="flex-shrink-0 text-xs font-bold px-1.5 py-0.5 rounded-full bg-slate-500/15 text-slate-500 dark:text-slate-400">
                        {t('flow.voteClosed', '종료')}
                      </span>
                    ) : (
                      <span className="flex-shrink-0 text-xs font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                        {t('flow.voteOpen', '진행 중')}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 flex items-center gap-1.5 truncate">
                    <span className="flex items-center gap-0.5">
                      <Users className="w-3 h-3" />
                      {t('flow.voteBallotCount', '{{count}}명 참여', { count: v.total_ballots })}
                    </span>
                    <span>·</span>
                    <span>
                      {t('flow.voteCandidateCount', '{{count}}개 이미지', {
                        count: v.candidate_count,
                      })}
                    </span>
                    <span>·</span>
                    <span className="truncate">
                      {v.created_by_name ? `${v.created_by_name} · ` : ''}
                      {formatRelativeTime(v.created_at)}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-1 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => copyVoteLink(v.token)}
                    aria-label={t('flow.voteCopyLink', '투표 링크 복사')}
                    title={t('flow.voteCopyLink', '투표 링크 복사')}
                    className="w-11 h-11 flex items-center justify-center rounded-lg text-slate-400 hover:text-foreground hover:bg-foreground/5 transition-colors"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <a
                    href={`/vote-results/${v.admin_token}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t('flow.voteOpenResults', '결과 보기')}
                    title={t('flow.voteOpenResults', '결과 보기')}
                    className="w-11 h-11 flex items-center justify-center rounded-lg text-slate-400 hover:text-foreground hover:bg-foreground/5 transition-colors"
                  >
                    <BarChart3 className="w-4 h-4" />
                  </a>
                </div>
              </motion.li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex items-center justify-between px-5 py-3 border-t border-foreground/[0.08]">
        <span className="text-xs text-slate-600">Esc 닫기</span>
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-bridge-accent"
        >
          {t('common.close', '닫기')}
        </button>
      </div>
    </MotionModal>
  );
}
