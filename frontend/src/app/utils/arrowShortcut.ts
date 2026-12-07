// 서비스 전역 화살표 단축 입력: `->` → , `<-` ← , `=>` ⇒ , `<->` ↔
// 일반 입력칸(textarea / text input)은 installArrowShortcut 이 한 곳에서 처리하고,
// 갈피 노트 편집기(contentEditable)는 editorCore 가 tailArrow 로 직접 처리한다.
// 바뀐 직후 ⌘Z(실행 취소) 한 번이면 친 그대로 돌아온다.

/** 커서 앞 글자가 화살표 단축으로 끝나면 바꿀 길이와 화살표 */
export function tailArrow(before: string): { len: number; arrow: string } | null {
  if (before.endsWith('←>')) return { len: 2, arrow: '↔' };
  if (before.endsWith('->')) return { len: 2, arrow: '→' };
  if (before.endsWith('=>')) return { len: 2, arrow: '⇒' };
  if (before.endsWith('<-')) return { len: 2, arrow: '←' };
  return null;
}

const TEXT_INPUT_TYPES = new Set(['text', 'search', '']);

function isTarget(el: EventTarget | null): el is HTMLTextAreaElement | HTMLInputElement {
  if (el instanceof HTMLTextAreaElement) return !el.closest('[data-no-arrow]');
  if (el instanceof HTMLInputElement) {
    return TEXT_INPUT_TYPES.has(el.getAttribute('type') ?? '') && !el.closest('[data-no-arrow]');
  }
  return false;
}

function onInput(e: Event) {
  const ie = e as InputEvent;
  if (ie.inputType !== 'insertText' || !ie.data || !/[>-]$/.test(ie.data)) return;
  const el = e.target;
  if (!isTarget(el) || el.readOnly || el.disabled) return;
  const end = el.selectionStart;
  if (end == null || end !== el.selectionEnd) return;
  const hit = tailArrow(el.value.slice(0, end));
  if (!hit) return;
  el.setSelectionRange(end - hit.len, end);
  // execCommand 는 실행 취소 기록을 남기고, React 가 듣는 input 이벤트도 다시 낸다
  if (!document.execCommand('insertText', false, hit.arrow)) el.setSelectionRange(end, end);
}

let installed = false;

/** 앱 시작 시 한 번. React 처리 뒤에 돌도록 window 버블 단계에서 듣는다. */
export function installArrowShortcut() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('input', onInput);
}
