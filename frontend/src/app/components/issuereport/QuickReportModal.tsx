import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Inbox, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { MotionModal } from '../ui/MotionModal';
import { fileAPI, issueReportAPI } from '../../utils/api';
import type { IssueReport, IssueReportKind, IssueReportSeverity } from '../../types';
import { KIND_LABEL, SEVERITY_LABEL, errMessage } from './issueReportLabels';

const MAX_IMAGES = 5;

interface QuickReportModalProps {
  open: boolean;
  onClose: () => void;
  boardId: string;
  onCreated?: (report: IssueReport) => void;
}

interface PendingImage {
  tempKey: string;
  previewUrl: string;
}

/**
 * 보드 빠른 제보 — 제목만 필수. 피처·스프린트·담당자는 묻지 않는다(관리자가 제보함에서 정한다).
 * 스크린샷은 붙여넣기(⌘V) 또는 파일 선택으로 5장까지.
 */
export function QuickReportModal({ open, onClose, boardId, onCreated }: QuickReportModalProps) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [kind, setKind] = useState<IssueReportKind>('BUG');
  const [severity, setSeverity] = useState<IssueReportSeverity>('NORMAL');
  const [images, setImages] = useState<PendingImage[]>([]);
  const [uploading, setUploading] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 닫았다 다시 열면 빈 양식으로
  useEffect(() => {
    if (!open) return;
    setTitle('');
    setBody('');
    setKind('BUG');
    setSeverity('NORMAL');
    setImages([]);
  }, [open]);

  const addFiles = async (files: File[]) => {
    const room = MAX_IMAGES - images.length - uploading;
    const accepted = files.filter((f) => f.type.startsWith('image/')).slice(0, Math.max(0, room));
    if (files.length > 0 && accepted.length === 0) {
      toast.error(
        room <= 0
          ? `이미지는 ${MAX_IMAGES}장까지 첨부할 수 있어요`
          : '이미지 파일만 첨부할 수 있어요',
      );
      return;
    }
    setUploading((n) => n + accepted.length);
    await Promise.all(
      accepted.map(async (file) => {
        try {
          const res = await fileAPI.smartUpload(file);
          setImages((prev) => [...prev, { tempKey: res.tempKey, previewUrl: res.previewUrl }]);
        } catch (e) {
          toast.error(errMessage(e, '이미지 업로드에 실패했어요'));
        } finally {
          setUploading((n) => n - 1);
        }
      }),
    );
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const files = Array.from(e.clipboardData.files ?? []).filter((f) =>
      f.type.startsWith('image/'),
    );
    if (files.length === 0) return; // 텍스트 붙여넣기는 그대로
    e.preventDefault();
    addFiles(files);
  };

  const canSubmit = title.trim().length > 0 && !submitting && uploading === 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const created = await issueReportAPI.create(boardId, {
        title: title.trim(),
        body: body.trim() || undefined,
        kind,
        severity,
        fileKeys: images.length ? images.map((i) => i.tempKey) : undefined,
      });
      toast.success(`제보함에 담았어요 (#R-${created.report_number})`);
      onCreated?.(created);
      onClose();
    } catch (err) {
      toast.error(errMessage(err, '제보하지 못했어요'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MotionModal open={open} onClose={onClose} accentColor aria-label="빠른 제보">
      <form onSubmit={handleSubmit} onPaste={handlePaste}>
        <div className="flex items-center gap-3 px-5 pt-4 pb-3 border-b border-foreground/[0.08]">
          <div className="w-8 h-8 rounded-lg bg-bridge-accent/15 flex items-center justify-center">
            <Inbox size={16} className="text-bridge-accent" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-foreground">빠른 제보</h2>
            <p className="text-xs text-slate-500">
              제목만 써도 돼요. 보드 관리자가 확인한 뒤 태스크로 배분해요.
            </p>
          </div>
        </div>

        <div className="px-5 pb-5 pt-4 space-y-3">
          <div>
            <label
              htmlFor="quick-report-title"
              className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-1.5 block"
            >
              제목
            </label>
            <input
              id="quick-report-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 스토리 3-7 클리어 후 보상 팝업이 두 번 떠요"
              className="w-full bg-foreground/[0.03] border border-foreground/10 rounded-xl py-3 px-4 text-sm text-foreground placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-bridge-accent/50 transition-all"
              maxLength={200}
              autoFocus
            />
          </div>

          <div>
            <label
              htmlFor="quick-report-body"
              className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-1.5 block"
            >
              자세한 내용 <span className="normal-case tracking-normal font-normal">(선택)</span>
            </label>
            <textarea
              id="quick-report-body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="재현 방법, 기기, 기대한 동작 등"
              rows={3}
              maxLength={5000}
              className="w-full bg-foreground/[0.03] border border-foreground/10 rounded-xl p-3 text-sm text-foreground placeholder-slate-500 outline-none resize-none focus:outline-none focus:ring-2 focus:ring-bridge-accent/50 transition-all"
            />
          </div>

          {/* 스크린샷 */}
          <div className="flex flex-wrap items-center gap-2">
            {images.map((img) => (
              <div
                key={img.tempKey}
                className="relative w-16 h-16 rounded-lg overflow-hidden border border-foreground/[0.08]"
              >
                <img
                  src={img.previewUrl}
                  alt="첨부한 스크린샷"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  aria-label="스크린샷 빼기"
                  onClick={() => setImages((prev) => prev.filter((p) => p.tempKey !== img.tempKey))}
                  className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center"
                >
                  <X size={12} />
                </button>
              </div>
            ))}
            {uploading > 0 && (
              <div className="w-16 h-16 rounded-lg border border-dashed border-foreground/10 flex items-center justify-center">
                <Loader2 className="w-4 h-4 animate-spin text-bridge-accent" />
              </div>
            )}
            {images.length + uploading < MAX_IMAGES && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="h-16 px-3 rounded-lg border border-dashed border-foreground/10 text-xs text-slate-400 hover:text-foreground hover:bg-foreground/5 flex items-center gap-1.5 transition-colors"
              >
                <ImagePlus size={16} />
                스크린샷 추가 · ⌘V 붙여넣기
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                addFiles(Array.from(e.target.files ?? []));
                e.target.value = '';
              }}
            />
          </div>

          <div className="flex flex-wrap gap-x-6 gap-y-3">
            <Segmented<IssueReportKind>
              label="종류"
              value={kind}
              options={(Object.keys(KIND_LABEL) as IssueReportKind[]).map((k) => ({
                value: k,
                label: KIND_LABEL[k],
              }))}
              onChange={setKind}
            />
            <Segmented<IssueReportSeverity>
              label="심각도"
              value={severity}
              options={(Object.keys(SEVERITY_LABEL) as IssueReportSeverity[]).map((s) => ({
                value: s,
                label: SEVERITY_LABEL[s],
              }))}
              onChange={setSeverity}
            />
          </div>
        </div>

        <div className="flex items-center justify-between px-5 py-3 border-t border-foreground/[0.08]">
          <span className="text-xs text-slate-600">Esc 닫기</span>
          <button
            type="submit"
            disabled={!canSubmit}
            className="px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-bridge-accent hover:bg-bridge-accent/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-1.5"
          >
            {submitting && <Loader2 size={12} className="animate-spin" />}
            제보함에 넣기
          </button>
        </div>
      </form>
    </MotionModal>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex items-center gap-2">
      <span className="text-xs font-bold uppercase tracking-widest text-slate-400">{label}</span>
      <div className="flex gap-1">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={`px-2.5 py-1 rounded-full text-xs font-bold border transition-colors ${
              value === o.value
                ? 'bg-bridge-accent/15 text-bridge-accent border-bridge-accent/40'
                : 'text-slate-400 border-foreground/10 hover:text-foreground hover:bg-foreground/5'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
