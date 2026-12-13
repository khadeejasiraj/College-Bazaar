import { useEffect, useRef, useState } from 'react';
import { SendHorizontal } from 'lucide-react';

export const MESSAGE_MAX = 2000;

/** Auto-growing textarea. Enter sends, Shift+Enter adds a new line. Emits typing start/stop. */
export default function MessageInput({ onSend, onTyping, disabled, disabledReason }) {
  const [text, setText] = useState('');
  const ref = useRef(null);
  const typing = useRef(false);
  const stopTimer = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [text]);
  useEffect(() => () => clearTimeout(stopTimer.current), []);

  const setTyping = (on) => {
    if (typing.current === on) return;
    typing.current = on;
    onTyping?.(on);
  };

  const change = (e) => {
    setText(e.target.value);
    setTyping(e.target.value.trim().length > 0);
    clearTimeout(stopTimer.current);
    stopTimer.current = setTimeout(() => setTyping(false), 3000);
  };

  const submit = (e) => {
    e?.preventDefault();
    const value = text.trim();
    if (!value || value.length > MESSAGE_MAX || disabled) return;
    onSend(value);
    setText('');
    setTyping(false);
    ref.current?.focus();
  };

  if (disabled) {
    return <p className="border-t border-line bg-gray-50 px-4 py-4 text-center text-sm text-muted">{disabledReason}</p>;
  }
  const over = text.length > MESSAGE_MAX;
  return (
    <form onSubmit={submit} className="border-t border-line bg-white p-3 sm:p-4">
      <div className="flex items-end gap-2">
        <label htmlFor="chat-message" className="sr-only">Type a message</label>
        <textarea
          id="chat-message"
          ref={ref}
          rows={1}
          value={text}
          onChange={change}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e);
          }}
          placeholder="Type a message…"
          className="max-h-36 min-h-11 flex-1 resize-none rounded-2xl border border-line bg-gray-50 px-4 py-2.5 text-sm text-ink placeholder:text-muted focus:border-brand-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-100"
        />
        <button
          type="submit"
          disabled={!text.trim() || over}
          aria-label="Send message"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-secondary text-white shadow-md transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <SendHorizontal className="h-5 w-5" aria-hidden />
        </button>
      </div>
      {text.length > MESSAGE_MAX - 200 && (
        <p className={`mt-1 px-2 text-right text-xs ${over ? 'text-red-600' : 'text-muted'}`}>{text.length}/{MESSAGE_MAX}</p>
      )}
    </form>
  );
}
