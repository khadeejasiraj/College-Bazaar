// Module 7 — Admin & Trust Management. Real HTTP + PostgreSQL (+ a real Socket.IO
// server for the "suspended users are disconnected" checks). No mocks.
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { io as connect } from 'socket.io-client';
import { api, app, bearer, createUser, loginAs, prisma, resetDb, seedProduct, PASSWORD } from './helpers.js';
import { initSockets } from '../src/sockets/index.js';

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

const as = (t) => ({
  get: (p, q = {}) => api().get(p).query(q).set(bearer(t)),
  post: (p, body = {}) => api().post(p).set(bearer(t)).send(body),
  patch: (p, body = {}) => api().patch(p).set(bearer(t)).send(body),
  put: (p, body = {}) => api().put(p).set(bearer(t)).send(body),
  del: (p) => api().delete(p).set(bearer(t)),
});
/** Notifications are written by event listeners right after the commit: poll briefly. */
const waitFor = async (fn, ms = 3000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) return v;
    await new Promise((r) => setTimeout(r, 40));
  }
};
const notes = (userId, type) => prisma.notification.findMany({ where: { userId, ...(type ? { type } : {}) } });
const audit = (actionType) => prisma.adminAuditLog.findMany({ where: { actionType } });

let admin, adminT, seller, sellerT, buyer, buyerT, other, otherT, item;
beforeEach(async () => {
  await resetDb();
  admin = await createUser({ role: 'ADMIN', fullName: 'Ada Admin' });
  seller = await createUser({ fullName: 'Sana Seller' });
  buyer = await createUser({ fullName: 'Bala Buyer' });
  other = await createUser({ fullName: 'Olive Other' });
  [adminT, sellerT, buyerT, otherT] = await Promise.all([admin, seller, buyer, other].map(loginAs));
  item = await seedProduct(seller, { title: 'Casio fx-991 Calculator', category: 'electronics', sellingPrice: 600 });
});

describe('Admin authorization (7.1)', () => {
  test('students cannot reach any admin API; anonymous users get 401', async () => {
    const id = seller.id;
    const calls = [
      ['get', '/api/admin/dashboard'], ['get', '/api/admin/students'], ['get', `/api/admin/students/${id}`],
      ['patch', `/api/admin/students/${id}/suspend`], ['patch', `/api/admin/students/${id}/reactivate`],
      ['patch', `/api/admin/students/${id}/deactivate`], ['get', '/api/admin/products'], ['get', `/api/admin/products/${item.id}`],
      ['patch', `/api/admin/products/${item.id}/moderate`], ['get', '/api/admin/reports'], ['get', '/api/admin/audit-logs'],
      ['get', '/api/admin/analytics'], ['get', '/api/admin/reviews'],
    ];
    for (const [m, p] of calls) {
      const res = await as(buyerT)[m](p, m === 'get' ? {} : { reason: 'I want to be admin', action: 'REMOVE' });
      assert.equal(res.status, 403, `${m} ${p} should be 403 for a student`);
      assert.equal(res.body.error.code, 'FORBIDDEN');
      assert.equal((await api()[m](p)).status, 401, `${m} ${p} should be 401 anonymously`);
    }
    // Nothing was changed by the attempts.
    assert.equal((await prisma.user.findUnique({ where: { id } })).accountStatus, 'ACTIVE');
    assert.equal(await prisma.adminAuditLog.count(), 0);
  });

  test('a student cannot make themselves an administrator through the API', async () => {
    const res = await as(buyerT).put('/api/students/profile', { role: 'ADMIN', fullName: 'Bala Buyer' });
    assert.equal(res.status, 400); // strict validation: unknown field "role"
    const reg = await api().post('/api/auth/register').field('fullName', 'Eve Admin').field('email', 'eve@coet.in')
      .field('password', PASSWORD).field('confirmPassword', PASSWORD).field('departmentId', '1').field('academicYear', 'FIRST_YEAR')
      .field('role', 'ADMIN').field('acceptTerms', 'true');
    assert.equal(reg.status, 400);
    assert.equal((await prisma.user.findUnique({ where: { id: buyer.id } })).role, 'STUDENT');
    assert.equal(await prisma.user.count({ where: { email: 'eve@coet.in' } }), 0);
    // A student token is refused by the admin login portal too.
    const login = await api().post('/api/admin/login').send({ email: buyer.email, password: PASSWORD });
    assert.equal(login.status, 403);
    assert.equal(login.body.error.code, 'WRONG_PORTAL');
  });

  test('an admin who must change the seeded password cannot use admin APIs yet', async () => {
    const fresh = await createUser({ role: 'ADMIN', mustChangePassword: true });
    const t = await loginAs(fresh);
    const res = await as(t).get('/api/admin/dashboard');
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'PASSWORD_CHANGE_REQUIRED');
  });
});

describe('User management: suspension (7.3)', () => {
  test('search by name/email/department, filter by verification and account status, view details', async () => {
    await createUser({ status: 'PENDING', fullName: 'Pat Pending', departmentId: 2 });
    const byDept = await as(adminT).get('/api/admin/students', { search: 'Electronics and Communication' });
    assert.deepEqual(byDept.body.data.students.map((s) => s.fullName), ['Pat Pending']);
    const byEmail = await as(adminT).get('/api/admin/students', { search: seller.email });
    assert.equal(byEmail.body.data.students[0].id, seller.id);
    const pending = await as(adminT).get('/api/admin/students', { status: 'PENDING' });
    assert.equal(pending.body.meta.total, 1);

    await as(buyerT).post('/api/requests/purchase', { productId: item.id });
    const d = await as(adminT).get(`/api/admin/students/${seller.id}`);
    assert.equal(d.status, 200);
    assert.equal(d.body.data.student.accountStatus, 'ACTIVE');
    assert.equal(d.body.data.listings.length, 1);
    assert.equal(d.body.data.transactions.length, 1);
    assert.equal(d.body.data.transactions[0].status, 'PENDING');
    assert.deepEqual(d.body.data.rating, { average: null, count: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } });
    assert.equal(d.body.data.student.passwordHash, undefined);
  });

  test('suspension needs a reason, blocks every marketplace action, hides listings and cancels open deals', async () => {
    const reqRes = await as(buyerT).post('/api/requests/purchase', { productId: item.id });
    const requestId = reqRes.body.data.request.id;

    const noReason = await as(adminT).patch(`/api/admin/students/${seller.id}/suspend`, {});
    assert.equal(noReason.status, 400);
    const res = await as(adminT).patch(`/api/admin/students/${seller.id}/suspend`, { reason: 'Selling a prohibited item repeatedly' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.student.accountStatus, 'SUSPENDED');
    assert.equal(res.body.data.student.suspensionReason, 'Selling a prohibited item repeatedly');
    const again = await as(adminT).patch(`/api/admin/students/${seller.id}/suspend`, { reason: 'Second time' });
    assert.equal(again.status, 409);

    // The suspended student can still sign in and see WHY, but cannot do anything else.
    const me = await as(sellerT).get('/api/auth/me');
    assert.equal(me.body.data.user.accountStatus, 'SUSPENDED');
    assert.equal(me.body.data.user.suspensionReason, 'Selling a prohibited item repeatedly');
    const blocked = [
      await as(sellerT).get('/api/marketplace/products'),
      await as(sellerT).post('/api/requests/purchase', { productId: (await seedProduct(other)).id }),
      await as(sellerT).post('/api/conversations', { productId: item.id }),
      await as(sellerT).get('/api/conversations'),
      await as(sellerT).get('/api/students/profile'),
      await api().post('/api/products').set(bearer(sellerT)).field('title', 'x'),
    ];
    for (const b of blocked) {
      assert.equal(b.status, 403);
      assert.equal(b.body.error.code, 'ACCOUNT_SUSPENDED');
    }
    // Listings are hidden from other students while suspended.
    const browse = await as(buyerT).get('/api/marketplace/products');
    assert.ok(!browse.body.data.products.some((p) => p.sellerId === seller.id));
    assert.equal((await as(buyerT).get(`/api/marketplace/products/${item.id}`)).status, 404);
    // Open deals are cancelled (history kept) so the buyer is not left waiting, and told why.
    const r = await prisma.transactionRequest.findUnique({ where: { id: requestId }, include: { history: true } });
    assert.equal(r.status, 'CANCELLED');
    assert.equal(r.history.at(-1).newStatus, 'CANCELLED');
    assert.ok(await waitFor(async () => (await notes(buyer.id, 'REQUEST_CANCELLED')).length === 1));
    assert.ok(await waitFor(async () => (await notes(seller.id, 'ACCOUNT_SUSPENDED')).length === 1));
    // Audit trail.
    const logs = await audit('USER_SUSPENDED');
    assert.equal(logs.length, 1);
    assert.equal(logs[0].adminId, admin.id);
    assert.equal(logs[0].targetId, seller.id);
    assert.equal(logs[0].reason, 'Selling a prohibited item repeatedly');
    assert.equal(logs[0].metadata.cancelledRequests, 1);
  });

  test('suspended students are refused by Socket.IO and their open sockets are closed', async () => {
    const s = await openSocket(sellerT);
    const kicked = new Promise((resolve) => s.once('account_suspended', resolve));
    const closed = new Promise((resolve) => s.once('disconnect', resolve));
    await as(adminT).patch(`/api/admin/students/${seller.id}/suspend`, { reason: 'Harassing other students in chat' });
    assert.equal((await kicked).reason, 'Harassing other students in chat');
    await closed;
    await assert.rejects(openSocket(sellerT), (err) => err.data?.code === 'ACCOUNT_SUSPENDED');
    // Chat with the suspended student is disabled for the other side as well.
    const conv = await prisma.conversation.create({
      data: {
        productId: item.id, productTitle: item.title, participantKey: [seller.id, buyer.id].sort().join(':'),
        participants: { create: [{ userId: seller.id }, { userId: buyer.id }] },
      },
    });
    const send = await as(buyerT).post(`/api/conversations/${conv.id}/messages`, { content: 'Hello?' });
    assert.equal(send.status, 403);
    assert.equal(send.body.error.code, 'RECIPIENT_UNAVAILABLE');
  });

  test('reactivation restores access and visibility, is audited and notifies the student', async () => {
    await as(adminT).patch(`/api/admin/students/${seller.id}/suspend`, { reason: 'Temporary suspension for review' });
    const notSuspended = await as(adminT).patch(`/api/admin/students/${buyer.id}/reactivate`, {});
    assert.equal(notSuspended.status, 409);
    const res = await as(adminT).patch(`/api/admin/students/${seller.id}/reactivate`, { reason: 'Reviewed, no further issues' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.student.accountStatus, 'ACTIVE');
    assert.equal((await as(sellerT).get('/api/marketplace/products')).status, 200);
    assert.equal((await as(buyerT).get(`/api/marketplace/products/${item.id}`)).status, 200);
    assert.equal((await audit('USER_REACTIVATED')).length, 1);
    assert.ok(await waitFor(async () => (await notes(seller.id, 'ACCOUNT_REACTIVATED')).length === 1));
  });

  test('permanent deactivation is a separate, confirmed step that keeps the user row and history', async () => {
    const reqRes = await as(buyerT).post('/api/requests/purchase', { productId: item.id });
    const direct = await as(adminT).patch(`/api/admin/students/${seller.id}/deactivate`, { reason: 'Fraud confirmed', confirm: 'DEACTIVATE' });
    assert.equal(direct.status, 409);
    assert.equal(direct.body.error.code, 'NOT_SUSPENDED');
    await as(adminT).patch(`/api/admin/students/${seller.id}/suspend`, { reason: 'Fraud under investigation' });
    const noConfirm = await as(adminT).patch(`/api/admin/students/${seller.id}/deactivate`, { reason: 'Fraud confirmed', confirm: 'yes' });
    assert.equal(noConfirm.status, 400);
    const res = await as(adminT).patch(`/api/admin/students/${seller.id}/deactivate`, { reason: 'Fraud confirmed', confirm: 'DEACTIVATE' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.student.accountStatus, 'DEACTIVATED');

    const login = await api().post('/api/auth/login').send({ email: seller.email, password: PASSWORD });
    assert.equal(login.status, 403);
    assert.equal(login.body.error.code, 'ACCOUNT_DEACTIVATED');
    assert.equal(await prisma.refreshToken.count({ where: { userId: seller.id, revokedAt: null } }), 0);
    // Row, listing and transaction history are preserved; the listing is archived.
    assert.ok(await prisma.user.findUnique({ where: { id: seller.id } }));
    assert.equal((await prisma.product.findUnique({ where: { id: item.id } })).status, 'ARCHIVED');
    assert.equal((await prisma.transactionRequest.findUnique({ where: { id: reqRes.body.data.request.id } })).status, 'CANCELLED');
    const re = await as(adminT).patch(`/api/admin/students/${seller.id}/reactivate`, {});
    assert.equal(re.status, 409);
    assert.equal((await audit('USER_DEACTIVATED')).length, 1);
  });

  test('admins cannot be suspended through the student endpoints', async () => {
    const other = await createUser({ role: 'ADMIN' });
    const res = await as(adminT).patch(`/api/admin/students/${other.id}/suspend`, { reason: 'Trying to lock out admin' });
    assert.equal(res.status, 404);
    assert.equal((await prisma.user.findUnique({ where: { id: other.id } })).accountStatus, 'ACTIVE');
  });
});

describe('Product moderation (7.4)', () => {
  test('remove needs a reason, cancels open requests, informs buyer and seller, and locks the listing', async () => {
    const reqRes = await as(buyerT).post('/api/requests/purchase', { productId: item.id });
    const noReason = await as(adminT).patch(`/api/admin/products/${item.id}/moderate`, { action: 'REMOVE' });
    assert.equal(noReason.status, 400);
    const res = await as(adminT).patch(`/api/admin/products/${item.id}/moderate`, { action: 'REMOVE', reason: 'Exam papers are prohibited' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.product.status, 'ARCHIVED');
    assert.equal(res.body.data.product.removedByAdmin, true);
    assert.equal(res.body.data.product.moderationReason, 'Exam papers are prohibited');

    const r = await prisma.transactionRequest.findUnique({ where: { id: reqRes.body.data.request.id } });
    assert.equal(r.status, 'CANCELLED'); // request kept, not deleted
    assert.match(r.cancelReason, /administrator removed/);
    assert.ok(await waitFor(async () => (await notes(buyer.id, 'REQUEST_CANCELLED')).length === 1));
    const sellerNote = await waitFor(async () => (await notes(seller.id, 'PRODUCT_REMOVED'))[0]);
    assert.match(sellerNote.message, /Exam papers are prohibited/);

    // The seller cannot undo it or destroy the evidence.
    const restore = await as(sellerT).patch(`/api/products/${item.id}/status`, { status: 'ACTIVE' });
    assert.equal(restore.status, 403);
    assert.equal(restore.body.error.code, 'PRODUCT_REMOVED_BY_ADMIN');
    assert.equal((await as(sellerT).del(`/api/products/${item.id}`)).status, 409);
    assert.equal((await as(buyerT).get(`/api/marketplace/products/${item.id}`)).status, 404);
    const again = await as(adminT).patch(`/api/admin/products/${item.id}/moderate`, { action: 'REMOVE', reason: 'Exam papers are prohibited' });
    assert.equal(again.status, 409);

    // Restore → visible again, seller told.
    // A listing the seller archived themselves is not the admin's to restore.
    const own = await seedProduct(seller, { title: 'Self-archived lamp', status: 'ARCHIVED' });
    const ownRestore = await as(adminT).patch(`/api/admin/products/${own.id}/moderate`, { action: 'RESTORE', reason: 'Trying to restore' });
    assert.equal(ownRestore.status, 409);
    assert.equal(ownRestore.body.error.code, 'NOT_REMOVED');
    const back = await as(adminT).patch(`/api/admin/products/${item.id}/moderate`, { action: 'RESTORE', reason: 'Seller replaced the listing text' });
    assert.equal(back.body.data.product.status, 'ACTIVE');
    assert.equal(back.body.data.product.removedByAdmin, false);
    assert.equal((await as(buyerT).get(`/api/marketplace/products/${item.id}`)).status, 200);
    assert.ok(await waitFor(async () => (await notes(seller.id, 'PRODUCT_RESTORED')).length === 1));
    const logs = await prisma.adminAuditLog.findMany({ where: { targetType: 'PRODUCT', targetId: item.id }, orderBy: { createdAt: 'asc' } });
    assert.deepEqual(logs.map((l) => l.actionType), ['PRODUCT_REMOVED', 'PRODUCT_RESTORED']);
    assert.equal(logs[0].metadata.cancelledRequests, 1);
  });

  test('completed listings cannot be moderated away; admin list filters and detail view work', async () => {
    const sold = await seedProduct(seller, { title: 'Old Drafter', status: 'SOLD' });
    const res = await as(adminT).patch(`/api/admin/products/${sold.id}/moderate`, { action: 'REMOVE', reason: 'Testing completed listing' });
    assert.equal(res.status, 409);
    await as(otherT).post('/api/reports', { targetType: 'PRODUCT', productId: item.id, category: 'FRAUD_OR_SCAM', description: 'Price is fake and seller asks for advance payment.' });
    const reported = await as(adminT).get('/api/admin/products', { reported: 'true' });
    assert.deepEqual(reported.body.data.products.map((p) => p.id), [item.id]);
    assert.equal(reported.body.data.products[0].openReports, 1);
    const search = await as(adminT).get('/api/admin/products', { search: 'drafter' });
    assert.deepEqual(search.body.data.products.map((p) => p.title), ['Old Drafter']);
    const detail = await as(adminT).get(`/api/admin/products/${item.id}`);
    assert.equal(detail.body.data.seller.id, seller.id);
    assert.equal(detail.body.data.sellerListings.length, 1); // the sold drafter
    assert.equal(detail.body.data.reports.length, 1);
  });
});

describe('Reports (7.5)', () => {
  const report = (t, body) => as(t).post('/api/reports', body);
  const productReport = { targetType: 'PRODUCT', category: 'PROHIBITED_ITEM', description: 'This listing is selling leaked exam papers.' };

  test('students report listings and users; duplicates, self-reports and invalid input are refused', async () => {
    const ok = await report(buyerT, { ...productReport, productId: item.id });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.data.report.status, 'PENDING');
    assert.equal(ok.body.data.report.adminNotes, undefined); // internal fields never sent to students
    const row = await prisma.report.findUnique({ where: { id: ok.body.data.report.id } });
    assert.equal(row.reporterId, buyer.id);
    assert.equal(row.reportedUserId, seller.id); // the seller is linked automatically

    const dup = await report(buyerT, { ...productReport, productId: item.id });
    assert.equal(dup.status, 409);
    assert.equal(dup.body.error.code, 'DUPLICATE_REPORT');
    assert.equal((await report(sellerT, { ...productReport, productId: item.id })).status, 400); // own listing
    assert.equal((await report(buyerT, { targetType: 'USER', userId: buyer.id, category: 'SPAM', description: 'Reporting myself for testing.' })).status, 400);
    const user = await report(buyerT, { targetType: 'USER', userId: other.id, category: 'HARASSMENT', description: 'Sent me rude messages after I declined.' });
    assert.equal(user.status, 201);

    const invalid = [
      { ...productReport, productId: item.id, description: 'short' },
      { ...productReport, productId: item.id, category: 'NOT_A_CATEGORY' },
      { ...productReport, productId: item.id, userId: other.id },
      { ...productReport },
      { ...productReport, productId: item.id, reporterId: other.id },
      { ...productReport, productId: 'not-a-uuid' },
    ];
    for (const body of invalid) assert.equal((await report(otherT, body)).status, 400, JSON.stringify(body));
    assert.equal((await report(otherT, { ...productReport, productId: '00000000-0000-4000-8000-000000000000' })).status, 404);

    const mine = await as(buyerT).get('/api/reports/my-reports');
    assert.equal(mine.body.data.reports.length, 2);
    assert.equal((await as(otherT).get('/api/reports/my-reports')).body.data.reports.length, 0);
  });

  test('admin reviews, notes, resolves with a moderation action, and the reporter is told the outcome', async () => {
    const id = (await report(buyerT, { ...productReport, productId: item.id })).body.data.report.id;
    const list = await as(adminT).get('/api/admin/reports');
    assert.equal(list.body.data.reports[0].reporter.id, buyer.id);
    assert.equal(list.body.data.counts.PENDING, 1);

    const review = await as(adminT).patch(`/api/admin/reports/${id}`, { status: 'UNDER_REVIEW', adminNotes: 'Checked the photos; looks like a real question paper.' });
    assert.equal(review.body.data.report.status, 'UNDER_REVIEW');
    assert.equal(review.body.data.report.adminNotes, 'Checked the photos; looks like a real question paper.');
    const noDetails = await as(adminT).patch(`/api/admin/reports/${id}`, { status: 'RESOLVED' });
    assert.equal(noDetails.status, 400);
    const wrongAction = await as(adminT).patch(`/api/admin/reports/${id}`, { status: 'RESOLVED', resolutionDetails: 'Removed.', action: 'REVIEW_REMOVED' });
    // A moderation action needs a real reason (≥ 5 chars), as on the direct endpoints.
    const shortReason = await as(adminT).patch(`/api/admin/reports/${id}`, { status: 'RESOLVED', resolutionDetails: 'Ok', action: 'PRODUCT_REMOVED' });
    assert.equal(shortReason.status, 400);
    assert.equal(shortReason.body.error.details[0].field, 'actionReason');
    assert.equal(wrongAction.status, 400);

    const done = await as(adminT).patch(`/api/admin/reports/${id}`, {
      status: 'RESOLVED',
      resolutionDetails: 'The listing broke the prohibited items rule and was removed.',
      action: 'PRODUCT_REMOVED',
    });
    assert.equal(done.status, 200);
    assert.equal(done.body.data.report.status, 'RESOLVED');
    assert.equal(done.body.data.report.actionTaken, 'PRODUCT_REMOVED');
    assert.equal(done.body.data.report.resolvedBy.id, admin.id);
    const p = await prisma.product.findUnique({ where: { id: item.id } });
    assert.equal(p.status, 'ARCHIVED');
    assert.ok(p.removedByAdminAt);

    const outcome = await waitFor(async () => (await notes(buyer.id, 'REPORT_UPDATE'))[0]);
    assert.match(outcome.message, /prohibited items rule/);
    const mine = await as(buyerT).get('/api/reports/my-reports');
    assert.equal(mine.body.data.reports[0].resolutionDetails, 'The listing broke the prohibited items rule and was removed.');
    assert.equal(mine.body.data.reports[0].adminNotes, undefined);

    // Closed reports are final; the reporter may file a new one later.
    assert.equal((await as(adminT).patch(`/api/admin/reports/${id}`, { status: 'UNDER_REVIEW' })).status, 409);
    // Both the report change and the product removal are audited, linked to the report.
    const logs = await prisma.adminAuditLog.findMany({ orderBy: { createdAt: 'asc' } });
    assert.deepEqual(logs.map((l) => l.actionType), ['REPORT_UPDATED', 'PRODUCT_REMOVED', 'REPORT_RESOLVED']);
    assert.equal(logs[1].metadata.reportId, id);
    const detail = await as(adminT).get(`/api/admin/reports/${id}`);
    assert.equal(detail.body.data.audit.length, 3);
  });

  test('reject without action; suspend the reported student from a user report', async () => {
    const a = (await report(buyerT, { ...productReport, productId: item.id })).body.data.report.id;
    const rej = await as(adminT).patch(`/api/admin/reports/${a}`, { status: 'REJECTED', resolutionDetails: 'The item is allowed on campus.' });
    assert.equal(rej.body.data.report.status, 'REJECTED');
    assert.equal((await prisma.product.findUnique({ where: { id: item.id } })).status, 'ACTIVE');
    // After closure the same student may report again.
    assert.equal((await report(buyerT, { ...productReport, productId: item.id })).status, 201);

    const b = (await report(buyerT, { targetType: 'USER', userId: other.id, category: 'FRAUD_OR_SCAM', description: 'Took my money and never handed over the book.' })).body.data.report.id;
    const res = await as(adminT).patch(`/api/admin/reports/${b}`, { status: 'RESOLVED', resolutionDetails: 'Account suspended pending investigation.', action: 'USER_SUSPENDED' });
    assert.equal(res.status, 200);
    assert.equal((await prisma.user.findUnique({ where: { id: other.id } })).accountStatus, 'SUSPENDED');
  });

  test('report submissions are rate-limited per student', async () => {
    const products = [];
    for (let i = 0; i < 11; i += 1) products.push(await seedProduct(seller, { title: `Listing ${i}` }));
    const codes = [];
    for (const p of products) codes.push((await report(otherT, { ...productReport, productId: p.id })).status);
    assert.deepEqual(codes.slice(0, 10), Array(10).fill(201));
    assert.equal(codes[10], 429);
  });
});

describe('Audit logs & admin dashboard (7.2, 7.6)', () => {
  test('every admin action is logged (including approvals and domains) and the log is filterable', async () => {
    const pending = await createUser({ status: 'PENDING' });
    await as(adminT).patch(`/api/admin/students/${pending.id}/approve`);
    await as(adminT).post('/api/admin/domains', { domain: 'cet.ac.in' });
    await as(adminT).patch(`/api/admin/students/${buyer.id}/suspend`, { reason: 'Spamming requests' });
    const all = await as(adminT).get('/api/admin/audit-logs');
    assert.deepEqual(all.body.data.logs.map((l) => l.actionType), ['USER_SUSPENDED', 'DOMAIN_ADDED', 'STUDENT_APPROVED']);
    assert.equal(all.body.data.logs[0].admin.id, admin.id);
    const filtered = await as(adminT).get('/api/admin/audit-logs', { actionType: 'STUDENT_APPROVED' });
    assert.equal(filtered.body.data.logs.length, 1);
    assert.equal(filtered.body.data.logs[0].targetId, pending.id);
    const byTarget = await as(adminT).get('/api/admin/audit-logs', { targetType: 'USER', targetId: buyer.id });
    assert.equal(byTarget.body.data.logs.length, 1);
    assert.equal((await as(adminT).get('/api/admin/audit-logs', { actionType: 'HACK' })).status, 400);
    // A failed action leaves no audit row (same DB transaction).
    await as(adminT).patch(`/api/admin/students/${buyer.id}/suspend`, { reason: 'Already suspended' });
    assert.equal(await prisma.adminAuditLog.count(), 3);
  });

  test('dashboard statistics are the real database counts', async () => {
    await createUser({ status: 'PENDING' });
    await as(buyerT).post('/api/reports', { targetType: 'PRODUCT', productId: item.id, category: 'SPAM', description: 'Same listing posted many times.' });
    await as(otherT).post('/api/reports', { targetType: 'USER', userId: buyer.id, category: 'SPAM', description: 'Keeps sending the same message.' });
    await as(adminT).patch(`/api/admin/students/${other.id}/suspend`, { reason: 'Testing dashboard counts' });
    const d = (await as(adminT).get('/api/admin/dashboard')).body.data;
    assert.equal(d.students.TOTAL, await prisma.user.count({ where: { role: 'STUDENT' } }));
    assert.equal(d.students.APPROVED, 3);
    assert.equal(d.students.PENDING, 1);
    assert.equal(d.students.SUSPENDED, 1);
    assert.equal(d.products.ACTIVE, 1);
    assert.equal(d.reports.PENDING, 2);
    assert.equal(d.reports.OPEN_PRODUCT, 1);
    assert.equal(d.reports.RESOLVED, 0);
    assert.equal(d.reportedUsers, 2); // seller (via the listing) and buyer
    assert.equal(d.transactions.COMPLETED, 0);
    assert.ok(d.recentActivity.length > 0);
    assert.ok(d.recentActivity.some((a) => a.kind === 'REPORT_SUBMITTED'));
    assert.ok(d.recentActivity.some((a) => a.kind === 'ADMIN_ACTION'));
  });
});
