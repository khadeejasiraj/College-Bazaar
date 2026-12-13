// Module 8 — Reviews, Notifications & Analytics. Real HTTP + PostgreSQL + a real
// Socket.IO server for live delivery. Every expected number is re-derived from
// the database rows the test created.
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { io as connect } from 'socket.io-client';
import { api, app, bearer, createUser, loginAs, prisma, resetDb, seedProduct, productFields, createProductReq } from './helpers.js';
import { initSockets } from '../src/sockets/index.js';
import { resetMessageRateLimits } from '../src/services/messageRateLimit.js';

let server, ioServer, url;
before(async () => {
  server = http.createServer(app);
  ioServer = initSockets(server);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${server.address().port}`;
});
const sockets = [];
after(async () => {
  while (sockets.length) sockets.pop().disconnect();
  ioServer.close();
  await new Promise((r) => server.close(r));
  await prisma.$disconnect();
});
const openSocket = (token) =>
  new Promise((resolve, reject) => {
    const s = connect(url, { auth: { token }, transports: ['websocket'], forceNew: true, reconnection: false });
    sockets.push(s);
    s.once('connect', () => resolve(s));
    s.once('connect_error', reject);
  });
const nextEvent = (s, event, ms = 3000) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), ms);
    s.once(event, (d) => { clearTimeout(t); resolve(d); });
  });

const as = (t) => ({
  get: (p, q = {}) => api().get(p).query(q).set(bearer(t)),
  post: (p, body = {}) => api().post(p).set(bearer(t)).send(body),
  patch: (p, body = {}) => api().patch(p).set(bearer(t)).send(body),
  del: (p) => api().delete(p).set(bearer(t)),
});
const waitFor = async (fn, ms = 3000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v || Date.now() > end) return v;
    await new Promise((r) => setTimeout(r, 40));
  }
};
const settle = () => new Promise((r) => setTimeout(r, 250)); // let async listeners finish before asserting "nothing"
const typesFor = async (userId) => (await prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } })).map((n) => n.type);

let admin, adminT, seller, sellerT, buyer, buyerT, other, otherT, book;
beforeEach(async () => {
  while (sockets.length) sockets.pop().disconnect();
  resetMessageRateLimits();
  await resetDb();
  admin = await createUser({ role: 'ADMIN' });
  seller = await createUser({ fullName: 'Sana Seller' });
  buyer = await createUser({ fullName: 'Bala Buyer', departmentId: 2 });
  other = await createUser({ fullName: 'Olive Other' });
  [adminT, sellerT, buyerT, otherT] = await Promise.all([admin, seller, buyer, other].map(loginAs));
  book = await seedProduct(seller, { title: 'Engineering Mechanics Textbook', sellingPrice: 300 });
});

/** Real Module 4 flow: request → accept → both confirm handover. */
const completePurchase = async (productId = book.id, t = buyerT, s = sellerT) => {
  const id = (await as(t).post('/api/requests/purchase', { productId })).body.data.request.id;
  await as(s).patch(`/api/requests/${id}/accept`, {});
  await as(t).post(`/api/requests/${id}/confirm-handover`);
  await as(s).post(`/api/requests/${id}/confirm-handover`);
  return id;
};
const review = (t, body) => as(t).post('/api/reviews', body);

describe('Reviews (8.1)', () => {
  test('both parties of a completed purchase review each other once; ratings aggregate', async () => {
    const tx = await completePurchase();
    const a = await review(buyerT, { transactionId: tx, rating: 5, comment: 'Book exactly as described, on time.' });
    assert.equal(a.status, 201);
    assert.equal(a.body.data.review.reviewee.id, seller.id); // derived from the transaction, not the client
    const b = await review(sellerT, { transactionId: tx, rating: 4 });
    assert.equal(b.status, 201);
    assert.equal(b.body.data.review.reviewee.id, buyer.id);

    const dup = await review(buyerT, { transactionId: tx, rating: 1 });
    assert.equal(dup.status, 409);
    assert.equal(dup.body.error.code, 'ALREADY_REVIEWED');
    assert.equal((await review(otherT, { transactionId: tx, rating: 1 })).status, 403);

    const pub = await as(otherT).get(`/api/reviews/user/${seller.id}`);
    assert.equal(pub.status, 200);
    assert.deepEqual(pub.body.data.summary, { average: 5, count: 1, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 1 } });
    assert.equal(pub.body.data.reviews[0].comment, 'Book exactly as described, on time.');
    // Second completed deal: average is recomputed from rows.
    const tx2 = await completePurchase(( await seedProduct(seller, { title: 'Lab Coat' })).id);
    await review(buyerT, { transactionId: tx2, rating: 2 });
    const pub2 = await as(otherT).get(`/api/reviews/user/${seller.id}`);
    assert.equal(pub2.body.data.summary.average, 3.5);
    assert.equal(pub2.body.data.summary.count, 2);
    // Visible on the public profile (no contact details).
    const profile = await as(otherT).get(`/api/students/${seller.id}/public-profile`);
    assert.equal(profile.body.data.profile.rating.average, 3.5);
    assert.equal(profile.body.data.profile.completedDeals, 2);
    assert.equal(profile.body.data.profile.email, undefined);
    assert.equal(profile.body.data.profile.phoneNumber, undefined);
    assert.ok(await waitFor(async () => (await typesFor(seller.id)).filter((t) => t === 'REVIEW_RECEIVED').length === 2));
  });

  test('pending, accepted, half-confirmed, rejected and cancelled transactions cannot be reviewed', async () => {
    const pending = (await as(buyerT).post('/api/requests/purchase', { productId: book.id })).body.data.request.id;
    let r = await review(buyerT, { transactionId: pending, rating: 5 });
    assert.equal(r.status, 409);
    assert.equal(r.body.error.code, 'TRANSACTION_NOT_COMPLETED');
    await as(sellerT).patch(`/api/requests/${pending}/accept`, {});
    // Only ONE side confirming does not complete the deal, so no review yet.
    await as(buyerT).post(`/api/requests/${pending}/confirm-handover`);
    assert.equal((await review(buyerT, { transactionId: pending, rating: 5 })).status, 409);
    assert.equal((await review(sellerT, { transactionId: pending, rating: 5 })).status, 409);

    const other2 = await seedProduct(seller, { title: 'Drawing Board' });
    const rej = (await as(otherT).post('/api/requests/purchase', { productId: other2.id })).body.data.request.id;
    await as(sellerT).patch(`/api/requests/${rej}/reject`, {});
    assert.equal((await review(otherT, { transactionId: rej, rating: 1 })).status, 409);
    const other3 = await seedProduct(seller, { title: 'Set Square' });
    const can = (await as(otherT).post('/api/requests/purchase', { productId: other3.id })).body.data.request.id;
    await as(otherT).patch(`/api/requests/${can}/cancel`, {});
    assert.equal((await review(otherT, { transactionId: can, rating: 1 })).status, 409);
    assert.equal(await prisma.review.count(), 0);
  });

  test('rating and body validation', async () => {
    const tx = await completePurchase();
    const bad = [
      { transactionId: tx, rating: 0 },
      { transactionId: tx, rating: 6 },
      { transactionId: tx, rating: 4.5 },
      { transactionId: tx, rating: '5' },
      { transactionId: tx },
      { transactionId: tx, rating: 5, comment: 'x'.repeat(1001) },
      { transactionId: tx, rating: 5, revieweeId: other.id }, // cannot choose the reviewee
      { transactionId: 'abc', rating: 5 },
    ];
    for (const body of bad) assert.equal((await review(buyerT, body)).status, 400, JSON.stringify(body).slice(0, 60));
    assert.equal((await review(buyerT, { transactionId: '00000000-0000-4000-8000-000000000000', rating: 5 })).status, 404);
    assert.equal(await prisma.review.count(), 0);
  });

  test('exchanges: each of the two parties reviews the other once', async () => {
    const swap = await seedProduct(seller, { title: 'Arduino Kit', listingType: 'FOR_EXCHANGE', sellingPrice: null });
    const mine = await seedProduct(buyer, { title: 'Raspberry Pi', listingType: 'FOR_EXCHANGE', sellingPrice: null });
    const id = (await as(buyerT).post('/api/requests/exchange', { productId: swap.id, offeredProductId: mine.id })).body.data.request.id;
    await as(sellerT).patch(`/api/requests/${id}/accept`, {});
    await as(buyerT).post(`/api/requests/${id}/confirm-handover`);
    await as(sellerT).post(`/api/requests/${id}/confirm-handover`);
    const t = await as(buyerT).get(`/api/reviews/transaction/${id}`);
    assert.equal(t.body.data.canReview, true);
    assert.equal((await review(buyerT, { transactionId: id, rating: 5 })).status, 201);
    assert.equal((await review(sellerT, { transactionId: id, rating: 5 })).status, 201);
    const t2 = await as(buyerT).get(`/api/reviews/transaction/${id}`);
    assert.equal(t2.body.data.canReview, false);
    assert.equal(t2.body.data.myReview.rating, 5);
    assert.equal(t2.body.data.reviewOfMe.reviewer.id, seller.id);
    assert.equal((await as(otherT).get(`/api/reviews/transaction/${id}`)).status, 403);
  });

  test('"to review" list shows completed deals until reviewed', async () => {
    const tx = await completePurchase();
    const p = await as(buyerT).get('/api/reviews/mine', { tab: 'pending' });
    assert.deepEqual(p.body.data.pending.map((x) => x.transactionId), [tx]);
    assert.equal(p.body.data.pending[0].otherParty.id, seller.id);
    await review(buyerT, { transactionId: tx, rating: 4 });
    assert.equal((await as(buyerT).get('/api/reviews/mine', { tab: 'pending' })).body.data.pending.length, 0);
    assert.equal((await as(buyerT).get('/api/reviews/mine')).body.data.reviews.length, 1);
  });
});

describe('Review moderation (8.2)', () => {
  test('students report abusive reviews; admins remove them with a reason (audited), restoring is audited too', async () => {
    const tx = await completePurchase();
    const rv = (await review(sellerT, { transactionId: tx, rating: 1, comment: 'Rude and insulting words here' })).body.data.review.id;
    const own = await as(sellerT).post(`/api/reviews/${rv}/report`, { category: 'HARASSMENT', description: 'Reporting my own review.' });
    assert.equal(own.status, 400);
    const rep = await as(buyerT).post(`/api/reviews/${rv}/report`, { category: 'HARASSMENT', description: 'This review insults me personally.' });
    assert.equal(rep.status, 201);
    assert.equal((await as(buyerT).post(`/api/reviews/${rv}/report`, { category: 'HARASSMENT', description: 'This review insults me personally.' })).status, 409);

    const listed = await as(adminT).get('/api/admin/reviews', { reported: 'true' });
    assert.deepEqual(listed.body.data.reviews.map((r) => r.id), [rv]);
    assert.equal(listed.body.data.reviews[0].openReports, 1);
    // The report detail shows the transaction the review belongs to.
    const reportId = rep.body.data.report.id;
    const detail = await as(adminT).get(`/api/admin/reports/${reportId}`);
    assert.equal(detail.body.data.reviewTransaction.id, tx);

    assert.equal((await as(adminT).patch(`/api/admin/reviews/${rv}/remove`, {})).status, 400);
    const res = await as(adminT).patch(`/api/admin/reports/${reportId}`, {
      status: 'RESOLVED', resolutionDetails: 'The review broke the respectful-language rule and was removed.', action: 'REVIEW_REMOVED',
    });
    assert.equal(res.status, 200);
    const summary = (await as(otherT).get(`/api/reviews/user/${buyer.id}`)).body.data;
    assert.equal(summary.summary.count, 0); // removed reviews do not count
    assert.equal(summary.reviews.length, 0);
    const logs = await prisma.adminAuditLog.findMany({ where: { actionType: 'REVIEW_REMOVED' } });
    assert.equal(logs.length, 1);
    assert.equal(logs[0].metadata.rating, 1);
    assert.equal(logs[0].metadata.reportId, reportId);

    const restored = await as(adminT).patch(`/api/admin/reviews/${rv}/restore`, { reason: 'Appeal accepted after review' });
    assert.equal(restored.body.data.review.status, 'VISIBLE');
    assert.equal((await as(otherT).get(`/api/reviews/user/${buyer.id}`)).body.data.summary.count, 1);
    assert.equal(await prisma.adminAuditLog.count({ where: { actionType: 'REVIEW_RESTORED' } }), 1);
    // There is no API to edit a rating: the only admin effect is remove/restore (both audited).
    assert.equal((await as(adminT).patch(`/api/admin/reviews/${rv}`, { rating: 5 })).status, 404);
  });
});

describe('Notifications (8.3)', () => {
  test('the request lifecycle notifies the right student at each step', async () => {
    const id = (await as(buyerT).post('/api/requests/purchase', { productId: book.id })).body.data.request.id;
    assert.ok(await waitFor(async () => (await typesFor(seller.id)).includes('REQUEST_RECEIVED')));
    await as(sellerT).patch(`/api/requests/${id}/accept`, {});
    assert.ok(await waitFor(async () => (await typesFor(buyer.id)).includes('REQUEST_ACCEPTED')));
    await as(buyerT).post(`/api/requests/${id}/confirm-handover`);
    assert.ok(await waitFor(async () => (await typesFor(seller.id)).includes('HANDOVER_CONFIRMED')));
    await as(sellerT).post(`/api/requests/${id}/confirm-handover`);
    await waitFor(async () => (await typesFor(buyer.id)).includes('TRANSACTION_COMPLETED'));
    await settle();
    assert.deepEqual(await typesFor(seller.id), ['REQUEST_RECEIVED', 'HANDOVER_CONFIRMED', 'TRANSACTION_COMPLETED']);
    assert.deepEqual(await typesFor(buyer.id), ['REQUEST_ACCEPTED', 'TRANSACTION_COMPLETED']);
    const n = await prisma.notification.findFirst({ where: { userId: seller.id, type: 'REQUEST_RECEIVED' } });
    assert.equal(n.relatedEntityType, 'REQUEST');
    assert.equal(n.relatedEntityId, id);
    assert.match(n.message, /Bala Buyer wants to buy “Engineering Mechanics Textbook”/);

    // Exchange offers, rejections and cancellations.
    const swap = await seedProduct(seller, { title: 'Arduino Kit', listingType: 'FOR_EXCHANGE', sellingPrice: null });
    const mine = await seedProduct(other, { title: 'Raspberry Pi', listingType: 'FOR_EXCHANGE', sellingPrice: null });
    const ex = (await as(otherT).post('/api/requests/exchange', { productId: swap.id, offeredProductId: mine.id })).body.data.request.id;
    assert.ok(await waitFor(async () => (await typesFor(seller.id)).includes('EXCHANGE_OFFER_RECEIVED')));
    await as(sellerT).patch(`/api/requests/${ex}/reject`, { responseMessage: 'Already promised to someone' });
    const rej = await waitFor(async () => prisma.notification.findFirst({ where: { userId: other.id, type: 'REQUEST_REJECTED' } }));
    assert.match(rej.title, /Exchange offer declined/);
    assert.match(rej.message, /Already promised to someone/);
    const book2 = await seedProduct(seller, { title: 'Workshop Apron' });
    const c = (await as(otherT).post('/api/requests/purchase', { productId: book2.id })).body.data.request.id;
    await as(otherT).patch(`/api/requests/${c}/cancel`, {});
    assert.ok(await waitFor(async () => prisma.notification.findFirst({ where: { userId: seller.id, type: 'REQUEST_CANCELLED' } })));
    assert.equal(await prisma.notification.count({ where: { userId: other.id, type: 'REQUEST_CANCELLED' } }), 0); // not to the person who cancelled
  });

  test('persisted across logins; read, read-all, dismiss and pagination; private to the owner', async () => {
    for (let i = 0; i < 3; i += 1) await as(buyerT).post('/api/requests/purchase', { productId: (await seedProduct(seller, { title: `Item ${i}` })).id });
    await waitFor(async () => (await prisma.notification.count({ where: { userId: seller.id } })) === 3);
    // "Log out and back in": a brand-new session sees the same stored notifications.
    const fresh = await loginAs(seller);
    const list = await as(fresh).get('/api/notifications', { limit: 2 });
    assert.equal(list.body.data.notifications.length, 2);
    assert.equal(list.body.meta.total, 3);
    assert.equal(list.body.meta.totalPages, 2);
    assert.equal(list.body.data.unreadCount, 3);
    const first = list.body.data.notifications[0];

    // Another student cannot read, mark or delete it (same 404 as a missing id).
    assert.equal((await as(buyerT).patch(`/api/notifications/${first.id}/read`)).status, 404);
    assert.equal((await as(buyerT).del(`/api/notifications/${first.id}`)).status, 404);
    assert.equal((await as(buyerT).get('/api/notifications')).body.data.notifications.length, 0);

    const read = await as(fresh).patch(`/api/notifications/${first.id}/read`);
    assert.equal(read.body.data.notification.isRead, true);
    assert.equal((await as(fresh).get('/api/notifications/unread-count')).body.data.unreadCount, 2);
    assert.equal((await as(fresh).get('/api/notifications', { status: 'UNREAD' })).body.meta.total, 2);
    const all = await as(fresh).patch('/api/notifications/read-all');
    assert.equal(all.body.data.updated, 2);
    assert.equal((await as(fresh).get('/api/notifications/unread-count')).body.data.unreadCount, 0);
    assert.equal((await as(fresh).del(`/api/notifications/${first.id}`)).status, 200);
    assert.equal((await as(fresh).get('/api/notifications')).body.meta.total, 2);
    assert.equal((await as(fresh).get('/api/notifications', { status: 'NOPE' })).status, 400);
    assert.equal((await as(adminT).get('/api/notifications')).status, 403); // students only
  });

  test('chat: one notification per conversation, muted chats stay quiet, reading the chat clears it', async () => {
    const conv = (await as(buyerT).post('/api/conversations', { productId: book.id })).body.data.conversation;
    await as(buyerT).post(`/api/conversations/${conv.id}/messages`, { content: 'Is the book still available?' });
    await as(buyerT).post(`/api/conversations/${conv.id}/messages`, { content: 'I can collect it today.' });
    const n = await waitFor(async () => {
      const rows = await prisma.notification.findMany({ where: { userId: seller.id, type: 'NEW_MESSAGE' } });
      return rows.length === 1 && rows[0].message.includes('collect it today') ? rows[0] : null;
    });
    assert.ok(n, 'second message updates the same unread notification');
    assert.equal(n.relatedEntityType, 'CONVERSATION');
    assert.equal(n.relatedEntityId, conv.id);
    assert.match(n.title, /Bala Buyer/);
    assert.equal(await prisma.notification.count({ where: { userId: buyer.id, type: 'NEW_MESSAGE' } }), 0); // never to the sender

    await as(sellerT).patch(`/api/conversations/${conv.id}/read`);
    assert.equal((await prisma.notification.findUnique({ where: { id: n.id } })).isRead, true);

    await as(sellerT).patch(`/api/conversations/${conv.id}/mute`, { muted: true });
    await as(buyerT).post(`/api/conversations/${conv.id}/messages`, { content: 'Hello again?' });
    await settle();
    assert.equal(await prisma.notification.count({ where: { userId: seller.id, type: 'NEW_MESSAGE', isRead: false } }), 0);
  });

  test('real-time: notifications arrive over Socket.IO with the unread count, and read updates sync', async () => {
    const s = await openSocket(sellerT);
    const incoming = nextEvent(s, 'notification_new');
    await as(buyerT).post('/api/requests/purchase', { productId: book.id });
    const evt = await incoming;
    assert.equal(evt.notification.type, 'REQUEST_RECEIVED');
    assert.equal(evt.unreadCount, 1);
    // It was persisted before it was pushed.
    assert.ok(await prisma.notification.findUnique({ where: { id: evt.notification.id } }));
    const updated = nextEvent(s, 'notifications_updated');
    await as(sellerT).patch('/api/notifications/read-all');
    assert.equal((await updated).unreadCount, 0);
    // The buyer's socket never receives the seller's notification.
    const b = await openSocket(buyerT);
    let leaked = false;
    b.on('notification_new', (e) => { if (e.notification.type === 'REQUEST_RECEIVED') leaked = true; });
    await as(otherT).post('/api/requests/purchase', { productId: (await seedProduct(seller, { title: 'Second Item' })).id });
    await settle();
    assert.equal(leaked, false);
  });

  test('new listings notify students who showed interest in the category (throttled, never the seller)', async () => {
    const calc = await seedProduct(seller, { title: 'Casio Calculator', category: 'electronics' });
    // Two real views by the buyer = interest in Electronics.
    await as(buyerT).get(`/api/marketplace/products/${calc.id}`);
    await as(buyerT).get(`/api/marketplace/products/${calc.id}`, { ref: 'search' });
    const elec = (await prisma.category.findUnique({ where: { slug: 'electronics' } })).id;
    const created = await createProductReq(otherT, productFields({ title: 'Scientific Calculator fx-82', categoryId: String(elec) }));
    assert.equal(created.status, 201);
    const n = await waitFor(async () => prisma.notification.findFirst({ where: { userId: buyer.id, type: 'NEW_LISTING_MATCH' } }));
    assert.ok(n);
    assert.equal(n.relatedEntityId, created.body.data.product.id);
    assert.equal(await prisma.notification.count({ where: { userId: other.id, type: 'NEW_LISTING_MATCH' } }), 0);
    // Throttled: a second listing within the cooldown does not notify again.
    await createProductReq(otherT, productFields({ title: 'Graphing Calculator', categoryId: String(elec) }));
    await settle();
    assert.equal(await prisma.notification.count({ where: { userId: buyer.id, type: 'NEW_LISTING_MATCH' } }), 1);
    // Unrelated category: nobody is notified.
    await createProductReq(otherT, productFields({ title: 'Hostel Chair', categoryId: String((await prisma.category.findUnique({ where: { slug: 'furniture' } })).id) }));
    await settle();
    assert.equal(await prisma.notification.count({ where: { type: 'NEW_LISTING_MATCH' } }), 1);
  });
});

describe('Notification preferences (8.4)', () => {
  test('defaults, validation, and server-side enforcement; essential notices cannot be turned off', async () => {
    const d = await as(sellerT).get('/api/notifications/preferences');
    assert.deepEqual(d.body.data.preferences, { transactionNotifications: true, chatNotifications: true, recommendationNotifications: true, reviewNotifications: true });
    assert.ok(d.body.data.alwaysOn.length >= 3);
    assert.equal((await as(sellerT).patch('/api/notifications/preferences', { chatNotifications: 'no' })).status, 400);
    assert.equal((await as(sellerT).patch('/api/notifications/preferences', { accountNotifications: false })).status, 400);
    assert.equal((await as(sellerT).patch('/api/notifications/preferences', {})).status, 400);
    const off = await as(sellerT).patch('/api/notifications/preferences', { chatNotifications: false, transactionNotifications: false, reviewNotifications: false });
    assert.equal(off.body.data.preferences.chatNotifications, false);
    assert.equal((await as(buyerT).get('/api/notifications/preferences')).body.data.preferences.chatNotifications, true); // per user

    const conv = (await as(buyerT).post('/api/conversations', { productId: book.id })).body.data.conversation;
    await as(buyerT).post(`/api/conversations/${conv.id}/messages`, { content: 'Hi!' });
    const tx = await completePurchase();
    await review(buyerT, { transactionId: tx, rating: 5 });
    await waitFor(async () => (await typesFor(buyer.id)).includes('TRANSACTION_COMPLETED'));
    await settle();
    // Essential (request received) still arrives; optional chat, progress and review notices do not.
    assert.deepEqual(await typesFor(seller.id), ['REQUEST_RECEIVED']);
    // Moderation is essential too.
    await as(adminT).patch(`/api/admin/students/${seller.id}/suspend`, { reason: 'Checking essential notices' });
    assert.ok(await waitFor(async () => (await typesFor(seller.id)).includes('ACCOUNT_SUSPENDED')));
  });
});

describe('Analytics (8.5) and personal dashboard (8.6)', () => {
  test('empty database: every range returns zeros and a zero-filled series (no errors)', async () => {
    await resetDb();
    const a = await createUser({ role: 'ADMIN' });
    const t = await loginAs(a);
    for (const range of ['7d', '30d', '90d', 'all']) {
      const res = await as(t).get('/api/admin/analytics', { range });
      assert.equal(res.status, 200, range);
      assert.equal(res.body.data.summary.totalListings, 0);
      assert.equal(res.body.data.summary.averageRating, null);
      assert.ok(res.body.data.series.listings.every((p) => p.count === 0));
    }
    assert.equal((await as(t).get('/api/admin/analytics', { range: '7d' })).body.data.series.listings.length, 7);
    assert.equal((await as(t).get('/api/admin/analytics', { range: '30d' })).body.data.series.listings.length, 30);
    assert.equal((await as(t).get('/api/admin/analytics', { range: '1y' })).status, 400);
  });

  test('numbers match the rows and date filters include/exclude old records', async () => {
    const old = new Date(Date.now() - 45 * 24 * 3600 * 1000);
    await seedProduct(seller, { title: 'Old Donation', listingType: 'FREE_DONATION', createdAt: old });
    await seedProduct(other, { title: 'Chair', category: 'furniture' });
    await completePurchase();
    await as(otherT).post('/api/requests/purchase', { productId: (await seedProduct(seller, { title: 'Pen Drive', category: 'electronics' })).id });

    const r30 = (await as(adminT).get('/api/admin/analytics', { range: '30d' })).body.data;
    const r90 = (await as(adminT).get('/api/admin/analytics', { range: '90d' })).body.data;
    const all = (await as(adminT).get('/api/admin/analytics', { range: 'all' })).body.data;
    assert.equal(r30.summary.totalListings, 3); // book, chair, pen drive (old donation excluded)
    assert.equal(r90.summary.totalListings, 4);
    assert.equal(all.summary.totalListings, await prisma.product.count());
    assert.equal(r30.summary.donationListings, 0);
    assert.equal(r90.summary.donationListings, 1);
    assert.equal(r30.summary.activeListings, await prisma.product.count({ where: { status: 'ACTIVE' } }));
    assert.equal(r30.summary.completedTransactions, 1);
    assert.equal(r30.summary.purchaseRequests, 2);
    assert.equal(r30.summary.exchangeRequests, 0);
    assert.equal(r30.summary.newStudents, 3);
    // Series sum = summary for the same window.
    assert.equal(r30.series.listings.reduce((s, p) => s + p.count, 0), 3);
    assert.equal(r30.series.transactions.reduce((s, p) => s + p.count, 0), 1);
    assert.equal(r90.series.listings.reduce((s, p) => s + p.count, 0), 4);
    assert.equal(r30.series.registrations.reduce((s, p) => s + p.count, 0), 3);
    // Top category = textbooks (2 listings incl. book… + requests); departments ranked by activity.
    const cat = Object.fromEntries(r30.categories.map((c) => [c.name, c]));
    assert.equal(cat['Textbooks and Notes'].listings, 1);
    assert.equal(cat['Textbooks and Notes'].requests, 1);
    assert.equal(cat.Electronics.listings, 1);
    assert.equal(cat.Electronics.requests, 1);
    const dep = Object.fromEntries(r30.departments.map((d) => [d.name, d]));
    assert.equal(dep['Computer Science Engineering'].listings, 3); // seller + other are in dept 1
    assert.equal(dep['Electronics and Communication Engineering'].requests, 1); // buyer is in dept 2
  });

  test('personal dashboard uses the student\'s own real data', async () => {
    const tx = await completePurchase();
    await review(buyerT, { transactionId: tx, rating: 4 });
    await seedProduct(seller, { title: 'Spare Listing' });
    await as(otherT).post('/api/requests/purchase', { productId: (await seedProduct(seller, { title: 'Another' })).id });
    await waitFor(async () => (await prisma.notification.count({ where: { userId: seller.id, type: 'REQUEST_RECEIVED' } })) === 2);
    const d = (await as(sellerT).get('/api/students/me/dashboard')).body.data;
    assert.equal(d.listings.ACTIVE, 2);
    assert.equal(d.listings.SOLD, 1);
    assert.equal(d.completedTransactions, 1);
    assert.equal(d.receivedRequestsPending, 1);
    assert.equal(d.pendingRequestsSent, 0);
    assert.deepEqual(d.rating, { average: 4, count: 1 });
    assert.equal(d.unreadNotifications, await prisma.notification.count({ where: { userId: seller.id, isRead: false } }));
    assert.equal(d.reviewsToWrite, 1); // the seller has not reviewed the buyer yet
    const b = (await as(otherT).get('/api/students/me/dashboard')).body.data;
    assert.equal(b.pendingRequestsSent, 1);
    assert.equal(b.listings.total, 0);
    assert.equal((await as(adminT).get('/api/students/me/dashboard')).status, 403);
  });
});
