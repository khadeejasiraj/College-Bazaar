import { io } from 'socket.io-client';
import { getAccessToken, refreshSession } from './api';

// One Socket.IO connection per browser tab, authenticated with the same short-lived
// access token as the REST API. The token is read on every (re)connect attempt, so
// after a refresh the next reconnect uses the new one.
const apiBase = import.meta.env.VITE_API_URL || '/api';
const socketUrl = import.meta.env.VITE_SOCKET_URL || (/^https?:\/\//.test(apiBase) ? new URL(apiBase).origin : undefined);

let socket = null;
const AUTH_ERRORS = ['TOKEN_EXPIRED', 'INVALID_TOKEN', 'TOKEN_REVOKED', 'UNAUTHORIZED'];

export const getSocket = () => {
  if (socket) return socket;
  socket = io(socketUrl, {
    autoConnect: false,
    withCredentials: true,
    auth: (cb) => cb({ token: getAccessToken() }),
    reconnectionDelay: 1000,
    reconnectionDelayMax: 8000,
    transports: ['websocket', 'polling'], // WebSocket first; long-polling only as a fallback
  });

  const refreshAndReconnect = async () => {
    try {
      await refreshSession();
      socket.connect();
    } catch {
      /* session is over; AuthContext handles logout on the next REST call */
    }
  };
  // The server rejects expired tokens at the handshake…
  socket.on('connect_error', (err) => {
    if (AUTH_ERRORS.includes(err?.data?.code)) refreshAndReconnect();
  });
  // …and drops a socket when its token expires ("io server disconnect" is not retried automatically).
  socket.on('session_expired', () => {});
  socket.on('disconnect', (reason) => {
    if (reason === 'io server disconnect') refreshAndReconnect();
  });
  return socket;
};

export const connectSocket = () => {
  const s = getSocket();
  if (!s.connected && getAccessToken()) s.connect();
  return s;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
};

/** emit with acknowledgement + timeout → Promise<{ ok, ... }> */
export const emitWithAck = (event, payload, timeoutMs = 8000) =>
  new Promise((resolve) => {
    const s = getSocket();
    if (!s.connected) return resolve({ ok: false, error: { code: 'OFFLINE', message: 'Not connected.' } });
    s.timeout(timeoutMs).emit(event, payload, (err, res) => {
      if (err) resolve({ ok: false, error: { code: 'TIMEOUT', message: 'The server did not respond.' } });
      else resolve(res);
    });
  });
