// Module 5 — Real-time communication. REST + real Socket.IO connections against
// the test PostgreSQL database (no mocks): a real HTTP server is started on a
// random port and real socket.io-client connections are made to it.
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { io as connect } from 'socket.io-client';
import { api, app, bearer, createUser, loginAs, prisma, resetDb, seedProduct } from './helpers.js';
import { initSockets } from '../src/sockets/index.js';
import { resetMessageRateLimits } from '../src/services/messageRateLimit.js';

let server, ioServer, url;
before(async () => {
  server = http.createServer(app);
  ioServer = initSockets(server);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  ioServer.close();
  await new Promise((r) => server.close(r));
  await prisma.$disconnect();
});

const sockets = [];
const openSocket = (token, opts = {}) =>
  new Promise((resolve, reject) => {
    const s = connect(url, { auth: { token }, transports: ['websocket'], forceNew: true, reconnection: false, ...opts });
    sockets.push(s);
    s.once('connect', () => resolve(s));
    s.once('connect_error', (err) => reject(err));
  });
const emit = (s, event, payload) => new Promise((resolve) => s.emit(event, payload, resolve));
const nextEvent = (s, event, ms = 3000) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), ms);
    s.once(event, (data) => { clearTimeout(t); resolve(data); });
  });
const noEvent = (s, event, ms = 400) =>
  new Promise((resolve, reject) => {
    const h = () => reject(new Error(`unexpected ${event}`));
    s.once(event, h);
    setTimeout(() => { s.off(event, h); resolve(); }, ms);
  });

let seller, sellerT, buyer, buyerT, outsider, outsiderT, pending, pendingT;
let calc, chair;

beforeEach(async () => {
  while (sockets.length) sockets.pop().disconnect();
  resetMessageRateLimits();
  await resetDb();
  seller = await createUser({ fullName: 'Sana Seller' });
  buyer = await createUser({ fullName: 'Bala Buyer' });
  outsider = await createUser({ fullName: 'Olive Outsider' });
  pending = await createUser({ status: 'PENDING', fullName: 'Pat Pending' });
  [sellerT, buyerT, outsiderT, pendingT] = await Promise.all([seller, buyer, outsider, pending].map(loginAs));
  calc = await seedProduct(seller, { title: 'Casio fx-991 Calculator', category: 'electronics', sellingPrice: 600 });
  chair = await seedProduct(seller, { title: 'Study Chair', category: 'furniture', sellingPrice: 900 });
});
after(() => { while (sockets.length) sockets.pop().disconnect(); });

const as = (t) => ({
  post: (p, body = {}) => api().post(p).set(bearer(t)).send(body),
  patch: (p, body = {}) => api().patch(p).set(bearer(t)).send(body),
  get: (p, q = {}) => api().get(p).query(q).set(bearer(t)),
  del: (p) => api().delete(p).set(bearer(t)),
});
const start = (t, body) => as(t).post('/api/conversations', body);
const send = (t, id, content, extra = {}) => as(t).post(`/api/conversations/${id}/messages`, { content, ...extra });
const startCalc = async () => (await start(buyerT, { productId: calc.id })).body.data.conversation;

describe('Starting conversations', () => {
  test('Contact Seller creates a product-linked conversation with both participants', async () => {
    const res = await start(buyerT, { productId: calc.id });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const c = res.body.data.conversation;
    assert.equal(c.product.id, calc.id);
    assert.equal(c.productTitle, 'Casio fx-991 Calculator');
    assert.equal(c.otherParticipant.id, seller.id);
    assert.equal(c.otherParticipant.email, undefined, 'no contact details in chat');
    const parts = await prisma.conversationParticipant.findMany({ where: { conversationId: c.id } });
    assert.deepEqual(parts.map((p) => p.userId).sort(), [buyer.id, seller.id].sort());
  });

  test('no duplicate conversation for the same pair + product; separate one per product', async () => {
    const a = await start(buyerT, { productId: calc.id });
    const b = await start(buyerT, { productId: calc.id });
    assert.equal(b.status, 200);
    assert.equal(b.body.data.created, false);
    assert.equal(a.body.data.conversation.id, b.body.data.conversation.id);
    const parallel = await Promise.all([1, 2, 3, 4].map(() => start(buyerT, { productId: chair.id })));
    assert.equal(new Set(parallel.map((r) => r.body.data.conversation.id)).size, 1, 'concurrent clicks share one conversation');
    assert.notEqual(parallel[0].body.data.conversation.id, a.body.data.conversation.id);
    assert.equal(await prisma.conversation.count(), 2);
  });

  test('cannot message yourself', async () => {
    const res = await start(sellerT, { productId: calc.id });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'OWN_PRODUCT');
  });

  test('only approved students; admins and pending students are blocked', async () => {
    assert.equal((await start(pendingT, { productId: calc.id })).status, 403);
    assert.equal((await api().post('/api/conversations').send({ productId: calc.id })).status, 401);
    const admin = await createUser({ role: 'ADMIN' });
    const adminT = await loginAs(admin);
    assert.equal((await start(adminT, { productId: calc.id })).status, 403);
  });

  test('validation: exactly one of productId/requestId, unknown fields rejected', async () => {
    assert.equal((await start(buyerT, {})).status, 400);
    assert.equal((await start(buyerT, { productId: calc.id, requestId: calc.id })).status, 400);
    assert.equal((await start(buyerT, { productId: calc.id, sellerId: buyer.id })).status, 400);
    assert.equal((await start(buyerT, { productId: 'not-a-uuid' })).status, 400);
  });

  test('a new conversation needs an ACTIVE listing; an existing one stays available', async () => {
    const c = await startCalc();
    await prisma.product.update({ where: { id: calc.id }, data: { status: 'SOLD' } });
    assert.equal((await start(buyerT, { productId: calc.id })).body.data.conversation.id, c.id);
    const res = await start(outsiderT, { productId: calc.id });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'PRODUCT_UNAVAILABLE');
  });

  test('request-linked conversation: participants only, linked to the request and product', async () => {
    const req = (await as(buyerT).post('/api/requests/purchase', { productId: calc.id })).body.data.request;
    const res = await start(sellerT, { requestId: req.id });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const c = res.body.data.conversation;
    assert.equal(c.request.id, req.id);
    assert.equal(c.request.viewerRole, 'SELLER');
    assert.equal(c.product.id, calc.id);
    // The buyer's Contact Seller on the same product reuses it.
    assert.equal((await start(buyerT, { productId: calc.id })).body.data.conversation.id, c.id);
    const denied = await start(outsiderT, { requestId: req.id });
    assert.equal(denied.status, 403);
    assert.equal(denied.body.error.code, 'NOT_REQUEST_PARTICIPANT');
  });
});

describe('Messages over REST', () => {
  test('send → persisted in PostgreSQL → visible to the other participant', async () => {
    const c = await startCalc();
    const res = await send(buyerT, c.id, '  Is the calculator still available?  ');
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.data.message.content, 'Is the calculator still available?', 'trimmed');
    assert.equal(res.body.data.message.senderId, buyer.id);
    const row = await prisma.message.findUnique({ where: { id: res.body.data.message.id } });
    assert.equal(row.content, 'Is the calculator still available?');
    const list = await as(sellerT).get(`/api/conversations/${c.id}/messages`);
    assert.equal(list.body.data.messages.length, 1);
    assert.equal(list.body.data.messages[0].id, row.id);
  });

  test('sender id cannot be spoofed; empty, too long and non-text messages rejected', async () => {
    const c = await startCalc();
    assert.equal((await send(buyerT, c.id, 'hi', { senderId: seller.id })).status, 400);
    assert.equal((await send(buyerT, c.id, '   ')).status, 400);
    assert.equal((await send(buyerT, c.id, 'x'.repeat(2001))).status, 400);
    assert.equal((await as(buyerT).post(`/api/conversations/${c.id}/messages`, { content: 42 })).status, 400);
    assert.equal((await send(buyerT, c.id, 'x'.repeat(2000))).status, 201);
  });

  test('HTML is stored as plain text (rendered escaped by React), control characters stripped', async () => {
    const c = await startCalc();
    const res = await send(buyerT, c.id, '<script>alert(1)</script>\u0007ok');
    assert.equal(res.body.data.message.content, '<script>alert(1)</script>ok');
  });

  test('outsiders cannot read, send, mark read, mute or hide', async () => {
    const c = await startCalc();
    await send(buyerT, c.id, 'hello');
    for (const r of [
      await as(outsiderT).get(`/api/conversations/${c.id}`),
      await as(outsiderT).get(`/api/conversations/${c.id}/messages`),
      await send(outsiderT, c.id, 'let me in'),
      await as(outsiderT).patch(`/api/conversations/${c.id}/read`),
      await as(outsiderT).patch(`/api/conversations/${c.id}/mute`, { muted: true }),
      await as(outsiderT).del(`/api/conversations/${c.id}`),
    ]) {
      assert.equal(r.status, 403, JSON.stringify(r.body));
      assert.equal(r.body.error.code, 'NOT_CONVERSATION_PARTICIPANT');
    }
    assert.equal((await as(outsiderT).get('/api/conversations')).body.data.conversations.length, 0);
    assert.equal((await as(buyerT).get('/api/conversations/00000000-0000-4000-8000-000000000000')).status, 404);
  });

  test('history pagination (older pages with `before`, catch-up with `after`) in order', async () => {
    const c = await startCalc();
    const ids = [];
    for (let i = 1; i <= 25; i++) {
      const t = i % 2 ? buyerT : sellerT;
      ids.push((await send(t, c.id, `message ${i}`)).body.data.message.id);
    }
    const p1 = (await as(buyerT).get(`/api/conversations/${c.id}/messages`, { limit: 10 })).body.data;
    assert.deepEqual(p1.messages.map((m) => m.content), Array.from({ length: 10 }, (_, i) => `message ${16 + i}`));
    assert.equal(p1.hasMore, true);
    const p2 = (await as(buyerT).get(`/api/conversations/${c.id}/messages`, { limit: 10, before: p1.messages[0].id })).body.data;
    assert.equal(p2.messages[0].content, 'message 6');
    const p3 = (await as(buyerT).get(`/api/conversations/${c.id}/messages`, { limit: 10, before: p2.messages[0].id })).body.data;
    assert.equal(p3.messages.length, 5);
    assert.equal(p3.hasMore, false);
    const all = [...p3.messages, ...p2.messages, ...p1.messages].map((m) => m.id);
    assert.deepEqual(all, ids, 'no gaps, no duplicates, correct order');
    const caught = (await as(buyerT).get(`/api/conversations/${c.id}/messages`, { after: ids[19] })).body.data;
    assert.deepEqual(caught.messages.map((m) => m.id), ids.slice(20));
  });

  test('retrying with the same clientMessageId never duplicates', async () => {
    const c = await startCalc();
    const a = await send(buyerT, c.id, 'once', { clientMessageId: 'retry-abc-123' });
    const b = await send(buyerT, c.id, 'once', { clientMessageId: 'retry-abc-123' });
    assert.equal(a.status, 201);
    assert.equal(b.status, 200);
    assert.equal(b.body.data.duplicate, true);
    assert.equal(a.body.data.message.id, b.body.data.message.id);
    assert.equal(await prisma.message.count(), 1);
  });

  test('unread counts, mark as read and read receipts', async () => {
    const c = await startCalc();
    await send(buyerT, c.id, 'one');
    await send(buyerT, c.id, 'two');
    let list = (await as(sellerT).get('/api/conversations')).body.data.conversations;
    assert.equal(list[0].unreadCount, 2);
    assert.equal(list[0].lastMessage.content, 'two');
    assert.deepEqual((await as(sellerT).get('/api/conversations/unread-count')).body.data, { unreadConversations: 1, unreadMessages: 2 });
    assert.equal((await as(buyerT).get('/api/conversations')).body.data.conversations[0].unreadCount, 0, 'own messages are not unread');

    const read = await as(sellerT).patch(`/api/conversations/${c.id}/read`);
    assert.equal(read.status, 200);
    assert.equal(read.body.data.markedCount, 2);
    list = (await as(sellerT).get('/api/conversations')).body.data.conversations;
    assert.equal(list[0].unreadCount, 0);
    const msgs = (await as(buyerT).get(`/api/conversations/${c.id}/messages`)).body.data.messages;
    assert.ok(msgs.every((m) => m.readAt), 'buyer sees read receipts');
  });

  test('mute excludes from the unread badge; hide removes from my list until a new message', async () => {
    const c = await startCalc();
    await send(buyerT, c.id, 'ping');
    await as(sellerT).patch(`/api/conversations/${c.id}/mute`, { muted: true });
    assert.equal((await as(sellerT).get('/api/conversations/unread-count')).body.data.unreadMessages, 0);
    assert.equal((await as(sellerT).get('/api/conversations')).body.data.conversations[0].isMuted, true);

    assert.equal((await as(sellerT).del(`/api/conversations/${c.id}`)).status, 200);
    assert.equal((await as(sellerT).get('/api/conversations')).body.data.conversations.length, 0);
    assert.equal((await as(buyerT).get('/api/conversations')).body.data.conversations.length, 1, 'other side keeps it');
    await send(buyerT, c.id, 'are you there?');
    assert.equal((await as(sellerT).get('/api/conversations')).body.data.conversations.length, 1, 'new message un-hides');
    assert.equal(await prisma.message.count(), 2, 'messages are never deleted');
  });

  test('a conversation with no messages is visible only to the student who opened it', async () => {
    await startCalc();
    assert.equal((await as(buyerT).get('/api/conversations')).body.data.conversations.length, 1);
    assert.equal((await as(sellerT).get('/api/conversations')).body.data.conversations.length, 0);
  });

  test('search conversations by other student name or product title', async () => {
    const c1 = await startCalc();
    await send(buyerT, c1.id, 'hi');
    const c2 = (await start(outsiderT, { productId: chair.id })).body.data.conversation;
    await send(outsiderT, c2.id, 'hello');
    const q = (search) => as(sellerT).get('/api/conversations', { search }).then((r) => r.body.data.conversations.map((c) => c.id));
    assert.deepEqual(await q('olive'), [c2.id]);
    assert.deepEqual(await q('CASIO'), [c1.id]);
    assert.equal((await q('')).length, 2);
    assert.deepEqual(await q('nobody'), []);
  });

  test('deactivated (no longer approved) recipient cannot receive messages', async () => {
    const c = await startCalc();
    await prisma.user.update({ where: { id: seller.id }, data: { verificationStatus: 'REJECTED' } });
    const res = await send(buyerT, c.id, 'hello?');
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'RECIPIENT_UNAVAILABLE');
    const conv = (await as(buyerT).get(`/api/conversations/${c.id}`)).body.data.conversation;
    assert.equal(conv.canSend, false);
    assert.equal(conv.otherParticipant.isActive, false);
  });

  test('per-student message rate limit', async () => {
    const c = await startCalc();
    for (let i = 0; i < 30; i++) assert.equal((await send(buyerT, c.id, `m${i}`)).status, 201);
    const res = await send(buyerT, c.id, 'one too many');
    assert.equal(res.status, 429);
    assert.equal(res.body.error.code, 'RATE_LIMITED');
  });
});

describe('Module 4 integration', () => {
  test('request events post system messages into the existing conversation (status unchanged by chat)', async () => {
    const c = await startCalc();
    await send(buyerT, c.id, 'Interested!');
    const req = (await as(buyerT).post('/api/requests/purchase', { productId: calc.id })).body.data.request;
    await as(sellerT).patch(`/api/requests/${req.id}/accept`, {});
    await new Promise((r) => setTimeout(r, 300)); // listeners run after the commit
    const msgs = (await as(buyerT).get(`/api/conversations/${c.id}/messages`)).body.data.messages;
    const sys = msgs.filter((m) => m.messageType === 'SYSTEM').map((m) => m.content);
    assert.equal(sys.length, 2, JSON.stringify(msgs));
    assert.match(sys[0], /sent a purchase request/);
    assert.match(sys[1], /accepted the purchase request/);
    const conv = (await as(buyerT).get(`/api/conversations/${c.id}`)).body.data.conversation;
    assert.equal(conv.request.id, req.id);
    assert.equal(conv.request.status, 'ACCEPTED');
    assert.equal(conv.requests.length, 1);
    assert.equal(conv.unreadCount, 0, 'system messages do not count as unread');
    // Chat messages never change request status.
    await send(buyerT, c.id, 'I confirm, deal done, mark it complete');
    assert.equal((await prisma.transactionRequest.findUnique({ where: { id: req.id } })).status, 'ACCEPTED');
  });

  test('donation accepted → donor and recipient can coordinate collection', async () => {
    const don = await seedProduct(seller, { title: 'Lab Coat', category: 'lab-equipment', listingType: 'FREE_DONATION' });
    const req = (await as(buyerT).post('/api/requests/donation', { productId: don.id })).body.data.request;
    await as(sellerT).patch(`/api/requests/${req.id}/accept`, {});
    const c = (await start(buyerT, { requestId: req.id })).body.data.conversation;
    assert.equal(c.request.status, 'ACCEPTED');
    assert.equal((await send(sellerT, c.id, 'Collect it from the lab at 3 pm.')).status, 201);
  });
});

describe('Socket.IO real-time', () => {
  test('rejects missing, invalid and non-approved tokens', async () => {
    await assert.rejects(openSocket(undefined), (e) => e.data?.code === 'UNAUTHORIZED');
    await assert.rejects(openSocket('garbage'), (e) => e.data?.code === 'INVALID_TOKEN');
    await assert.rejects(openSocket(pendingT), (e) => e.data?.code === 'ACCOUNT_PENDING');
    await openSocket(buyerT);
  });

  test('message is saved, acknowledged and delivered instantly to the other participant', async () => {
    const c = await startCalc();
    const [b, s] = await Promise.all([openSocket(buyerT), openSocket(sellerT)]);
    const received = nextEvent(s, 'receive_message');
    const ack = await emit(b, 'send_message', { conversationId: c.id, content: 'Real-time hello', clientMessageId: 'sock-msg-0001' });
    assert.equal(ack.ok, true, JSON.stringify(ack));
    const inDb = await prisma.message.findUnique({ where: { id: ack.message.id } });
    assert.ok(inDb, 'persisted before ack');
    const got = await received;
    assert.equal(got.message.id, ack.message.id);
    assert.equal(got.message.content, 'Real-time hello');
    assert.equal(got.conversationId, c.id);
  });

  test('cannot join or send to a conversation you are not part of', async () => {
    const c = await startCalc();
    const o = await openSocket(outsiderT);
    const join = await emit(o, 'join_conversation', { conversationId: c.id });
    assert.equal(join.ok, false);
    assert.equal(join.error.code, 'NOT_CONVERSATION_PARTICIPANT');
    const sendAck = await emit(o, 'send_message', { conversationId: c.id, content: 'sneaky' });
    assert.equal(sendAck.ok, false);
    assert.equal(await prisma.message.count(), 0);
    const typing = await emit(o, 'typing_start', { conversationId: c.id });
    assert.equal(typing.error.code, 'NOT_JOINED');
    const bad = await emit(o, 'send_message', { conversationId: c.id, content: 'x', senderId: buyer.id });
    assert.equal(bad.error.code, 'VALIDATION_ERROR');
  });

  test('outsiders never receive messages of other conversations', async () => {
    const c = await startCalc();
    const [b, o] = await Promise.all([openSocket(buyerT), openSocket(outsiderT)]);
    const silent = noEvent(o, 'receive_message');
    await emit(b, 'send_message', { conversationId: c.id, content: 'private' });
    await silent;
  });

  test('typing indicators reach only the joined room and are not stored', async () => {
    const c = await startCalc();
    const [b, s] = await Promise.all([openSocket(buyerT), openSocket(sellerT)]);
    assert.equal((await emit(b, 'join_conversation', { conversationId: c.id })).ok, true);
    assert.equal((await emit(s, 'join_conversation', { conversationId: c.id })).ok, true);
    const typing = nextEvent(s, 'typing_start');
    await emit(b, 'typing_start', { conversationId: c.id });
    assert.deepEqual(await typing, { conversationId: c.id, userId: buyer.id });
    const stop = nextEvent(s, 'typing_stop');
    await emit(b, 'typing_stop', { conversationId: c.id });
    await stop;
    assert.equal(await prisma.message.count(), 0);
  });

  test('read receipts are pushed to the sender', async () => {
    const c = await startCalc();
    const [b, s] = await Promise.all([openSocket(buyerT), openSocket(sellerT)]);
    await emit(b, 'send_message', { conversationId: c.id, content: 'did you see this?' });
    const receipt = nextEvent(b, 'message_read');
    const ack = await emit(s, 'mark_read', { conversationId: c.id });
    assert.equal(ack.ok, true);
    const r = await receipt;
    assert.equal(r.conversationId, c.id);
    assert.equal(r.readerId, seller.id);
  });

  test('offline recipient gets the stored message when they come back', async () => {
    const c = await startCalc();
    const b = await openSocket(buyerT);
    await emit(b, 'send_message', { conversationId: c.id, content: 'sent while you were offline' });
    // Seller connects later and loads history over REST.
    const s = await openSocket(sellerT);
    assert.ok(s.connected);
    const list = (await as(sellerT).get('/api/conversations')).body.data.conversations;
    assert.equal(list[0].unreadCount, 1);
    const msgs = (await as(sellerT).get(`/api/conversations/${c.id}/messages`)).body.data.messages;
    assert.equal(msgs[0].content, 'sent while you were offline');
  });

  test('reconnect + resend of the same clientMessageId does not duplicate', async () => {
    const c = await startCalc();
    let b = await openSocket(buyerT);
    const first = await emit(b, 'send_message', { conversationId: c.id, content: 'maybe lost?', clientMessageId: 'client-xyz-0001' });
    b.disconnect();
    b = await openSocket(buyerT); // reconnect
    const again = await emit(b, 'send_message', { conversationId: c.id, content: 'maybe lost?', clientMessageId: 'client-xyz-0001' });
    assert.equal(again.ok, true);
    assert.equal(again.duplicate, true);
    assert.equal(again.message.id, first.message.id);
    assert.equal(await prisma.message.count(), 1);
  });

  test('online/offline presence is pushed to conversation partners', async () => {
    const c = await startCalc();
    await send(buyerT, c.id, 'hi');
    const s = await openSocket(sellerT);
    const online = nextEvent(s, 'user_online');
    const b = await openSocket(buyerT);
    assert.equal((await online).userId, buyer.id);
    assert.equal((await as(sellerT).get(`/api/conversations/${c.id}`)).body.data.conversation.otherParticipant.online, true);
    const offline = nextEvent(s, 'user_offline');
    b.disconnect();
    assert.equal((await offline).userId, buyer.id);
  });

  test('message ordering: rapid sends arrive and are stored in order', async () => {
    const c = await startCalc();
    const [b, s] = await Promise.all([openSocket(buyerT), openSocket(sellerT)]);
    const got = [];
    s.on('receive_message', (d) => got.push(d.message.content));
    for (let i = 0; i < 8; i++) await emit(b, 'send_message', { conversationId: c.id, content: `n${i}` });
    await new Promise((r) => setTimeout(r, 200));
    const expected = Array.from({ length: 8 }, (_, i) => `n${i}`);
    assert.deepEqual(got, expected);
    const stored = (await as(sellerT).get(`/api/conversations/${c.id}/messages`)).body.data.messages.map((m) => m.content);
    assert.deepEqual(stored, expected);
  });
});
