import { config } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

// Per-STUDENT (not per-IP) sliding window for chat messages, shared by the REST
// endpoint and the Socket.IO send_message event, so neither path bypasses it.
const WINDOW_MS = 60 * 1000;
const hits = new Map(); // userId -> timestamps (ms) within the window

export const assertCanSendMessage = (userId, now = Date.now()) => {
  const recent = (hits.get(userId) || []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= config.MESSAGE_RATE_LIMIT_MAX) {
    hits.set(userId, recent);
    throw new ApiError(429, 'RATE_LIMITED', 'You are sending messages too quickly. Please wait a moment.');
  }
  recent.push(now);
  hits.set(userId, recent);
};

// Drop idle entries so the map cannot grow without bound.
setInterval(() => {
  const now = Date.now();
  for (const [id, ts] of hits) if (!ts.some((t) => now - t < WINDOW_MS)) hits.delete(id);
}, WINDOW_MS).unref();

export const resetMessageRateLimits = () => hits.clear();
