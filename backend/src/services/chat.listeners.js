// Module 5 ↔ Module 4 bridge. Subscribes to the request events emitted by
// request.service.js (after each commit) and:
//   • posts a SYSTEM message into the two students' existing conversation, and
//   • pushes `request_updated` to both students so badges refresh live.
// Errors are logged and swallowed: chat must never break a committed transaction.
import { events } from './events.service.js';
import { postRequestSystemMessage } from './chat.service.js';
import { emitToUsers } from '../sockets/hub.js';

const TYPE = { PURCHASE: 'purchase', EXCHANGE: 'exchange', DONATION: 'donation' };

const TEXT = {
  'request.created': (r) => `${r.requester.fullName} sent a ${TYPE[r.requestType]} request for “${r.productTitle}”.`,
  'request.accepted': (r) =>
    `${r.seller.fullName} accepted the ${TYPE[r.requestType]} request. Use this chat to arrange the handover, then both confirm it on the request page.`,
  'request.rejected': (r) => `${r.seller.fullName} declined the ${TYPE[r.requestType]} request.`,
  'request.cancelled': (r) =>
    r.cancelledById
      ? `${r.cancelledById === r.requesterId ? r.requester.fullName : r.seller.fullName} cancelled the ${TYPE[r.requestType]} request.`
      : `The ${TYPE[r.requestType]} request was cancelled automatically${r.cancelReason ? `: ${r.cancelReason}` : '.'}`,
  'request.completed': (r) => `Both of you confirmed the handover. The ${TYPE[r.requestType]} of “${r.productTitle}” is complete.`,
};

let registered = false;
export const registerChatListeners = () => {
  if (registered) return;
  registered = true;
  for (const [name, build] of Object.entries(TEXT)) {
    events.on(name, (p) => {
      emitToUsers([p.requesterId, p.sellerId], 'request_updated', { requestId: p.requestId, event: name });
      postRequestSystemMessage(p.requestId, build).catch((err) => console.error(`[chat] system message for ${name} failed:`, err.message));
    });
  }
};
