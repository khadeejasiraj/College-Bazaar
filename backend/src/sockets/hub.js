// Module 5: a tiny registry between the Socket.IO server and the services.
// Services call emitToUser() after a database commit; when no socket server is
// running (e.g. REST-only tests) the calls are harmless no-ops.
//
// Presence is kept in memory, which is correct for a single Node process. Running
// several API instances would need the Socket.IO Redis adapter and a shared store.

let io = null;
const connections = new Map(); // userId -> number of open sockets
const lastSeen = new Map(); // userId -> Date of last disconnect

export const setIo = (server) => { io = server; };
export const getIo = () => io;

export const userRoom = (userId) => `user:${userId}`;
export const conversationRoom = (conversationId) => `conversation:${conversationId}`;

export const emitToUser = (userId, event, payload) => {
  if (io && userId) io.to(userRoom(userId)).emit(event, payload);
};
export const emitToUsers = (userIds, event, payload) => {
  if (!io) return;
  const rooms = [...new Set(userIds.filter(Boolean))].map(userRoom);
  if (rooms.length) io.to(rooms).emit(event, payload);
};

/** Returns true when this is the user's first open connection (they just came online). */
export const addConnection = (userId) => {
  const n = (connections.get(userId) || 0) + 1;
  connections.set(userId, n);
  return n === 1;
};
/** Returns true when the user's last connection closed (they just went offline). */
export const removeConnection = (userId) => {
  const n = (connections.get(userId) || 1) - 1;
  if (n <= 0) {
    connections.delete(userId);
    lastSeen.set(userId, new Date());
    return true;
  }
  connections.set(userId, n);
  return false;
};
export const isOnline = (userId) => connections.has(userId);
export const getLastSeen = (userId) => lastSeen.get(userId) || null;

/** Module 7: tell a user's open tabs why, then close their sockets (e.g. account suspended). */
export const disconnectUser = (userId, event, payload) => {
  if (!io || !userId) return;
  if (event) io.to(userRoom(userId)).emit(event, payload);
  io.in(userRoom(userId)).disconnectSockets(true);
};
