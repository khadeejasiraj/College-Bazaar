// Module 6: turns Module 4 request events into recommendation signals.
import { events } from './events.service.js';
import { recordInteraction, track } from './ai.service.js';

const TYPE = { PURCHASE: 'PURCHASE_REQUEST', EXCHANGE: 'EXCHANGE_REQUEST', DONATION: 'DONATION_REQUEST' };
let registered = false;
export const registerAiListeners = () => {
  if (registered) return;
  registered = true;
  events.on('request.created', (p) => track(recordInteraction(p.requesterId, p.productId, TYPE[p.type])));
};
