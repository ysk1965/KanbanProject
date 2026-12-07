import { describe, expect, it } from 'vitest';
import { tailArrow } from './arrowShortcut';

describe('tailArrow', () => {
  it('화살표 단축을 바꾼다', () => {
    expect(tailArrow('믿음 ->')).toEqual({ len: 2, arrow: '→' });
    expect(tailArrow('<-')).toEqual({ len: 2, arrow: '←' });
    expect(tailArrow('은혜 =>')).toEqual({ len: 2, arrow: '⇒' });
    expect(tailArrow('a ←>')).toEqual({ len: 2, arrow: '↔' });
  });
  it('해당 없으면 null', () => {
    expect(tailArrow('-')).toBeNull();
    expect(tailArrow('> 인용')).toBeNull();
    expect(tailArrow('')).toBeNull();
  });
});

describe('installArrowShortcut', () => {
  it('textarea 에서 -> 를 → 로 바꾼다', async () => {
    const { installArrowShortcut } = await import('./arrowShortcut');
    installArrowShortcut();
    const ta = document.createElement('textarea');
    document.body.appendChild(ta);
    ta.value = '은혜 ->';
    ta.setSelectionRange(5, 5);
    // jsdom 은 execCommand 가 없어 흉내낸다
    document.execCommand = ((_c: string, _u: boolean, v: string) => {
      ta.setRangeText(v, ta.selectionStart!, ta.selectionEnd!, 'end');
      return true;
    }) as typeof document.execCommand;
    ta.dispatchEvent(
      new InputEvent('input', { bubbles: true, inputType: 'insertText', data: '>' }),
    );
    expect(ta.value).toBe('은혜 →');
    expect(ta.selectionStart).toBe(4);
  });
});
