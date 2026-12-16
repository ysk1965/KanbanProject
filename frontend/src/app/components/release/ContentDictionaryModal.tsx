import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, FolderOpen, Hash, Loader2, Plus, Shapes, X } from 'lucide-react';
import { toast } from 'sonner';
import { MotionModal } from '../ui/MotionModal';
import { IconButton } from '../ui/IconButton';
import {
  ReleaseContent,
  ReleaseContentInput,
  ReleaseContentSuggestion,
  releaseAPI,
} from '../../utils/releaseApi';
import { CONTENT_COLORS, contentColor, parseAliases } from '../../utils/releaseContent';

interface Row {
  key: string;
  name: string;
  color: string;
  aliases: string;
}

let seq = 0;
const newKey = () => `row-${++seq}`;

function toRows(contents: ReleaseContent[]): Row[] {
  return contents.map((c, i) => ({
    key: newKey(),
    name: c.name,
    color: contentColor(c, i),
    aliases: c.aliases.join(', '),
  }));
}

interface ContentDictionaryModalProps {
  open: boolean;
  onClose: () => void;
  boardId: string;
  /** 지금 쓰는 사전 (저장된 것이 없으면 태스크 말머리로 만든 임시 사전) */
  contents: ReleaseContent[];
  suggestions: { tags: ReleaseContentSuggestion[]; folders: ReleaseContentSuggestion[] };
  onSaved: () => void;
}

/**
 * 업데이트 탭 「콘텐츠별」 분류의 콘텐츠 사전 — 콘텐츠 이름과 별칭.
 * 별칭은 태스크 말머리([신년 이벤트]), 폴더·파일 이름(Guild), 경로 일부(Contents/Guild/), 커밋 제목 단어와 맞춰 본다.
 */
export function ContentDictionaryModal({
  open,
  onClose,
  boardId,
  contents,
  suggestions,
  onSaved,
}: ContentDictionaryModalProps) {
  const [rows, setRows] = useState<Row[]>([]);
  const [target, setTarget] = useState<string>('new');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setRows(toRows(contents));
      setTarget('new');
    }
  }, [open, contents]);

  const usedNames = new Set(
    rows.flatMap((r) => [r.name, ...parseAliases(r.aliases)].map((s) => s.toLowerCase())),
  );
  const tagSuggestions = suggestions.tags.filter((s) => !usedNames.has(s.name.toLowerCase()));
  const folderSuggestions = suggestions.folders.filter((s) => !usedNames.has(s.name.toLowerCase()));

  const update = (key: string, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const move = (index: number, dir: -1 | 1) =>
    setRows((prev) => {
      const next = [...prev];
      const j = index + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[index], next[j]] = [next[j], next[index]];
      return next;
    });

  const addRow = (name = '', aliases = '') =>
    setRows((prev) => [
      ...prev,
      {
        key: newKey(),
        name,
        color: CONTENT_COLORS[prev.length % CONTENT_COLORS.length],
        aliases,
      },
    ]);

  const applySuggestion = (name: string) => {
    if (target === 'new') {
      addRow(name);
      return;
    }
    setRows((prev) =>
      prev.map((r) =>
        r.key === target ? { ...r, aliases: parseAliases(`${r.aliases}, ${name}`).join(', ') } : r,
      ),
    );
  };

  const save = async () => {
    const inputs: ReleaseContentInput[] = rows
      .map((r) => ({ name: r.name.trim(), color: r.color, aliases: parseAliases(r.aliases) }))
      .filter((r) => r.name);
    setSaving(true);
    try {
      await releaseAPI.replaceContents(boardId, inputs);
      toast.success('콘텐츠 사전을 저장했어요');
      onSaved();
      onClose();
    } catch {
      toast.error('콘텐츠 사전을 저장하지 못했어요');
    } finally {
      setSaving(false);
    }
  };

  const isAuto = contents.length > 0 && contents.every((c) => c.auto);

  return (
    <MotionModal
      open={open}
      onClose={onClose}
      accentColor
      aria-label="콘텐츠 사전"
      className="sm:max-w-2xl"
    >
      <div className="flex items-center gap-3 border-b border-foreground/[0.08] px-5 pb-3 pt-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-bridge-accent/15">
          <Shapes size={16} className="text-bridge-accent" />
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-foreground">콘텐츠 사전</h2>
          <p className="text-xs text-slate-500">
            커밋을 콘텐츠별로 나누는 기준이에요. 위에 있을수록 먼저 적용돼요.
          </p>
        </div>
      </div>

      <div className="custom-scrollbar max-h-[65vh] space-y-4 overflow-y-auto px-5 pb-5 pt-4">
        {isAuto && (
          <p className="rounded-xl bg-bridge-accent/15 px-3 py-2 text-xs text-bridge-accent">
            아직 저장된 사전이 없어 태스크 말머리로 임시로 나눴어요. 비슷한 것끼리 합치고(예: 신년
            이벤트·크리스마스 이벤트 → 이벤트) 저장하면 그 기준으로 나눠요.
          </p>
        )}

        <ul className="space-y-2">
          {rows.map((r, i) => (
            <li
              key={r.key}
              className="rounded-xl border border-foreground/[0.08] bg-foreground/[0.03] p-3"
            >
              <div className="flex items-center gap-2">
                <label
                  className="relative h-5 w-5 shrink-0 cursor-pointer rounded-full border border-foreground/10"
                  style={{ background: r.color }}
                  title="색 바꾸기"
                >
                  <select
                    aria-label={`${r.name || '콘텐츠'} 색`}
                    value={r.color}
                    onChange={(e) => update(r.key, { color: e.target.value })}
                    className="absolute inset-0 cursor-pointer opacity-0"
                  >
                    {CONTENT_COLORS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <input
                  value={r.name}
                  onChange={(e) => update(r.key, { name: e.target.value })}
                  placeholder="콘텐츠 이름 (예: 길드)"
                  aria-label="콘텐츠 이름"
                  maxLength={50}
                  className="h-9 min-w-0 flex-1 rounded-xl border border-foreground/10 bg-foreground/[0.03] px-3 text-sm font-bold text-foreground placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-bridge-accent/50"
                />
                <IconButton
                  aria-label="위로"
                  size="sm"
                  onClick={() => move(i, -1)}
                  disabled={i === 0}
                  className="text-slate-400 hover:bg-foreground/5 hover:text-foreground disabled:opacity-30"
                >
                  <ArrowUp />
                </IconButton>
                <IconButton
                  aria-label="아래로"
                  size="sm"
                  onClick={() => move(i, 1)}
                  disabled={i === rows.length - 1}
                  className="text-slate-400 hover:bg-foreground/5 hover:text-foreground disabled:opacity-30"
                >
                  <ArrowDown />
                </IconButton>
                <IconButton
                  aria-label="이 콘텐츠 빼기"
                  size="sm"
                  onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))}
                  className="text-slate-400 hover:bg-foreground/5 hover:text-foreground"
                >
                  <X />
                </IconButton>
              </div>
              <input
                value={r.aliases}
                onChange={(e) => update(r.key, { aliases: e.target.value })}
                placeholder="별칭 — 쉼표로 구분 (예: Guild, 길드전, Contents/Guild/)"
                aria-label="별칭"
                className="mt-2 h-9 w-full rounded-xl border border-foreground/10 bg-foreground/[0.03] px-3 text-xs text-foreground placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-bridge-accent/50"
              />
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={() => addRow()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-foreground/20 px-3 py-1.5 text-xs text-slate-400 transition-colors hover:bg-foreground/5 hover:text-foreground"
        >
          <Plus className="h-3.5 w-3.5" />
          콘텐츠 추가
        </button>

        {(tagSuggestions.length > 0 || folderSuggestions.length > 0) && (
          <div className="rounded-xl border border-foreground/[0.08] p-3">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-widest text-slate-400">
                제안
              </span>
              <span className="text-xs text-slate-500">누르면</span>
              <select
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                aria-label="제안을 넣을 곳"
                className="h-8 rounded-lg border border-foreground/10 bg-foreground/[0.03] px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-bridge-accent/50"
              >
                <option value="new">새 콘텐츠로</option>
                {rows
                  .filter((r) => r.name.trim())
                  .map((r) => (
                    <option key={r.key} value={r.key}>
                      「{r.name}」 별칭으로
                    </option>
                  ))}
              </select>
            </div>
            {tagSuggestions.length > 0 && (
              <SuggestionLine
                icon={<Hash className="h-3 w-3" />}
                label="태스크 말머리"
                items={tagSuggestions}
                onPick={applySuggestion}
              />
            )}
            {folderSuggestions.length > 0 && (
              <SuggestionLine
                icon={<FolderOpen className="h-3 w-3" />}
                label="분류 안 된 커밋의 폴더"
                items={folderSuggestions}
                onPick={applySuggestion}
              />
            )}
          </div>
        )}

        <p className="text-xs text-slate-500">
          판단 순서: 연결 태스크의 말머리·제목 → 바뀐 파일의 폴더·파일 이름 → 커밋 제목 단어. 영문
          별칭은 파일 이름 안에서도 찾아요(Guild → GuildCreatPopup). 「/」가 든 별칭은 경로 일부로
          맞춰요.
        </p>
      </div>

      <div className="flex items-center justify-between border-t border-foreground/[0.08] px-5 py-3">
        <span className="text-xs text-slate-600">Esc 닫기</span>
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-lg bg-bridge-accent px-4 py-1.5 text-xs font-bold text-white disabled:opacity-50"
        >
          {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          저장
        </button>
      </div>
    </MotionModal>
  );
}

function SuggestionLine({
  icon,
  label,
  items,
  onPick,
}: {
  icon: React.ReactNode;
  label: string;
  items: ReleaseContentSuggestion[];
  onPick: (name: string) => void;
}) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      <span className="mr-1 inline-flex items-center gap-1 text-xs text-slate-500">
        {icon}
        {label}
      </span>
      {items.map((s) => (
        <button
          key={s.name}
          type="button"
          onClick={() => onPick(s.name)}
          className="inline-flex items-center gap-1 rounded-full border border-dashed border-bridge-accent/50 px-2 py-0.5 text-xs text-bridge-accent transition-colors hover:bg-bridge-accent/15"
        >
          + {s.name}
          <span className="text-slate-500">{s.count}</span>
        </button>
      ))}
    </div>
  );
}
