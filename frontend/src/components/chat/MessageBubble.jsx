import { AlertCircle, Check, CheckCheck, Clock, Info, RotateCw } from 'lucide-react';
import { formatTime } from '../../utils/format';

/**
 * One message. Sent → right (purple), received → left (white), SYSTEM → centred note.
 * Content is rendered as plain text (React escapes it), so HTML in messages is never executed.
 * status: 'sending' | 'failed' | 'sent' | 'seen' (own messages only).
 */
export default function MessageBubble({ message, mine, status, onRetry }) {
  if (message.messageType === 'SYSTEM') {
    return (
      <div className="my-2 flex justify-center px-4">
        <p className="flex max-w-md items-start gap-1.5 rounded-xl bg-brand-50 px-3 py-2 text-center text-xs text-brand-800 ring-1 ring-brand-100">
          <Info className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{message.content}</span>
        </p>
      </div>
    );
  }
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`} data-testid="message" data-mine={mine ? 'true' : 'false'}>
      <div className={`max-w-[85%] sm:max-w-[70%] ${mine ? 'items-end' : 'items-start'} flex flex-col`}>
        <div
          className={`whitespace-pre-wrap break-words px-3.5 py-2 text-sm leading-relaxed shadow-sm ${
            mine
              ? 'rounded-2xl rounded-br-md bg-gradient-to-br from-brand-600 to-secondary text-white'
              : 'rounded-2xl rounded-bl-md bg-white text-ink ring-1 ring-line'
          } ${status === 'failed' ? 'opacity-70' : ''}`}
        >
          {message.content}
        </div>
        <div className={`mt-0.5 flex items-center gap-1 px-1 text-[11px] ${status === 'failed' ? 'text-red-600' : 'text-muted'}`}>
          <time dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
          {mine && status === 'sending' && <Clock className="h-3 w-3" aria-label="Sending" />}
          {mine && status === 'sent' && <Check className="h-3.5 w-3.5" aria-label="Sent" />}
          {mine && status === 'seen' && (
            <span className="flex items-center gap-0.5 text-brand-600"><CheckCheck className="h-3.5 w-3.5" aria-hidden />Seen</span>
          )}
          {mine && status === 'failed' && (
            <button type="button" onClick={onRetry} className="flex items-center gap-1 font-medium hover:underline">
              <AlertCircle className="h-3.5 w-3.5" aria-hidden /> Not sent · <RotateCw className="h-3 w-3" aria-hidden /> Retry
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
