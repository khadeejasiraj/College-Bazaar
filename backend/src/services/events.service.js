import { EventEmitter } from 'node:events';

/**
 * In-process domain-event bus.
 *
 * Module 4 emits an event after every committed request change. Nothing
 * subscribes yet; Module 5 (real-time chat/sockets) and Module 8
 * (notifications) will subscribe here instead of being wired into the request
 * service. Listeners must never throw into the emitter: errors are caught and
 * logged so a failing notification can never undo a committed transaction.
 *
 * Event names: request.created, request.accepted, request.rejected,
 * request.cancelled, request.confirmed, request.completed
 * Payload: { requestId, actorId, requesterId, sellerId, productId, type }
 */
export const events = new EventEmitter();
events.setMaxListeners(50);

export const emitEvent = (name, payload) => {
  try {
    events.emit(name, { ...payload, at: new Date().toISOString() });
  } catch (err) {
    console.error(`[events] listener for ${name} failed:`, err);
  }
};
