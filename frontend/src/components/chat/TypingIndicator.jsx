/** "Sana is typing…" with animated dots. Typing state is never stored, only relayed over Socket.IO. */
export default function TypingIndicator({ name }) {
  return (
    <div className="flex items-center gap-2 px-1 py-1 text-xs text-muted" role="status" aria-live="polite">
      <span className="flex items-center gap-1 rounded-2xl rounded-bl-md bg-white px-3 py-2.5 shadow-sm ring-1 ring-line">
        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-brand-500" />
        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-brand-500" />
        <span className="typing-dot h-1.5 w-1.5 rounded-full bg-brand-500" />
      </span>
      <span>{name ? `${name.split(' ')[0]} is typing…` : 'Typing…'}</span>
    </div>
  );
}
