// Module 6: server-to-server client for the Python/Flask AI service.
// The browser never talks to Flask; its URL and shared key stay in backend/.env.
import { config } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const unavailable = () =>
  new ApiError(503, 'AI_SERVICE_UNAVAILABLE', 'The AI service is not available right now. Please try again later or enter your own price.');

/** Calls the AI service. Network errors/timeouts → 503; AI validation errors → 400 with details. */
export const callAi = async (method, path, body) => {
  let res;
  try {
    res = await fetch(new URL(path, config.AI_SERVICE_URL), {
      method,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(config.AI_SERVICE_KEY ? { 'X-Internal-Key': config.AI_SERVICE_KEY } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(config.AI_SERVICE_TIMEOUT_MS),
    });
  } catch {
    throw unavailable();
  }
  let json = null;
  try {
    json = await res.json();
  } catch {
    throw unavailable();
  }
  if (res.ok && json?.success) return json;
  if (res.status === 400) {
    throw ApiError.badRequest(json?.error?.message || 'Invalid input for the AI model.', 'VALIDATION_ERROR', json?.error?.details);
  }
  if (res.status === 401) console.error('[ai] AI service rejected the internal key (check AI_SERVICE_KEY in both .env files).');
  throw unavailable();
};

export const aiHealth = async () => {
  try {
    const r = await fetch(new URL('/health', config.AI_SERVICE_URL), { signal: AbortSignal.timeout(2000) });
    const j = await r.json();
    return { available: Boolean(r.ok && j.model_loaded), modelVersion: j.model_version ?? null };
  } catch {
    return { available: false, modelVersion: null };
  }
};
