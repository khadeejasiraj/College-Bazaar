import { MessageCircle, Search, WifiOff, X } from 'lucide-react';
import Skeleton from '../common/Skeleton';
import ConversationCard from './ConversationCard';

export default function ChatSidebar({ conversations, loading, error, search, onSearch, activeId, onOpen, presenceOf, connected }) {
  return (
    <aside className="flex h-full min-h-0 flex-col" aria-label="Conversations">
      <div className="border-b border-line p-4">
        <div className="mb-3 flex items-center justify-between">
          <h1 className="text-lg font-bold text-ink">Messages</h1>
          {!connected && (
            <span className="flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200">
              <WifiOff className="h-3 w-3" aria-hidden /> Reconnecting…
            </span>
          )}
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search by name or product"
            aria-label="Search conversations"
            className="h-10 w-full rounded-xl border border-line bg-gray-50 pl-9 pr-9 text-sm focus:border-brand-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-100"
          />
          {search && (
            <button type="button" onClick={() => onSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink" aria-label="Clear conversation search">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
        {loading && !conversations.length &&
          Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 px-3 py-3">
              <Skeleton className="h-12 w-12 rounded-full" />
              <div className="flex-1 space-y-2"><Skeleton className="h-3 w-2/3" /><Skeleton className="h-3 w-1/2" /></div>
            </div>
          ))}
        {error && <p className="px-3 py-6 text-center text-sm text-red-600">{error}</p>}
        {!loading && !error && !conversations.length && (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><MessageCircle className="h-6 w-6" aria-hidden /></div>
            <p className="text-sm font-semibold text-ink">{search ? 'No conversations match your search' : 'No conversations yet'}</p>
            <p className="mt-1 text-xs text-muted">{search ? 'Try another name or product.' : 'Use “Contact Seller” on a product to start chatting.'}</p>
          </div>
        )}
        {conversations.map((c) => (
          <ConversationCard key={c.id} conversation={c} active={c.id === activeId} online={presenceOf(c.otherParticipant).online} onClick={() => onOpen(c.id)} />
        ))}
      </div>
    </aside>
  );
}
