// Module 4 — Buying, Selling & Exchange (runs against the real test PostgreSQL DB).
import { after, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { api, bearer, createUser, loginAs, prisma, resetDb, seedProduct } from './helpers.js';

after(() => prisma.$disconnect());

let seller, sellerT, buyer, buyerT, buyer2, buyer2T, outsider, outsiderT;
let sale, exch, don, buyerItem, sellerOther;

beforeEach(async () => {
  await resetDb();
  seller = await createUser({ fullName: 'Sana Seller' });
  buyer = await createUser({ fullName: 'Bala Buyer' });
  buyer2 = await createUser({ fullName: 'Second Buyer' });
  outsider = await createUser({ fullName: 'Olive Outsider' });
  [sellerT, buyerT, buyer2T, outsiderT] = await Promise.all([seller, buyer, buyer2, outsider].map(loginAs));
  await prisma.user.update({ where: { id: seller.id }, data: { phoneNumber: '+919876543210' } });

  sale = await seedProduct(seller, { title: 'Casio Calculator', category: 'electronics', sellingPrice: 600 });
  exch = await seedProduct(seller, { title: 'Mini Drafter', category: 'engineering-tools', listingType: 'FOR_EXCHANGE' });
  don = await seedProduct(seller, { title: 'Lab Coat', category: 'lab-equipment', listingType: 'FREE_DONATION' });
  sellerOther = await seedProduct(seller, { title: 'Seller second item', sellingPrice: 100 });
  buyerItem = await seedProduct(buyer, { title: 'Physics Textbook', sellingPrice: 250 });
});

const as = (t) => ({
  post: (p, body = {}) => api().post(p).set(bearer(t)).send(body),
  patch: (p, body = {}) => api().patch(p).set(bearer(t)).send(body),
  get: (p, q = {}) => api().get(p).query(q).set(bearer(t)),
});
const purchase = (t, productId = sale.id, extra = {}) => as(t).post('/api/requests/purchase', { productId, ...extra });
const exchange = (t, offeredProductId = buyerItem.id, productId = exch.id, extra = {}) =>
  as(t).post('/api/requests/exchange', { productId, offeredProductId, ...extra });
const donation = (t, productId = don.id) => as(t).post('/api/requests/donation', { productId, message: 'I need this for the chemistry lab.' });
const accept = (t, id, body) => as(t).patch(`/api/requests/${id}/accept`, body);
const confirm = (t, id) => as(t).post(`/api/requests/${id}/confirm-handover`);
const productStatus = async (id) => (await prisma.product.findUnique({ where: { id } })).status;

describe('Creating requests', () => {
  test('purchase request: created PENDING with server-derived buyer, seller and price', async () => {
    const res = await purchase(buyerT, sale.id, { message: 'Can I pick it up after class?' });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const r = res.body.data.request;
    assert.equal(r.status, 'PENDING');
    assert.equal(r.requestType, 'PURCHASE');
    assert.equal(r.agreedPrice, 600);
    assert.equal(r.requester.id, buyer.id);
    assert.equal(r.seller.id, seller.id);
    assert.equal(r.message, 'Can I pick it up after class?');
    assert.equal(r.seller.email, undefined, 'contact details hidden until accepted');
    const row = await prisma.transactionRequest.findUnique({ where: { id: r.id }, include: { history: true } });
    assert.equal(row.sellerId, seller.id);
    assert.equal(row.history.length, 1);
    assert.equal(row.history[0].newStatus, 'PENDING');
  });

  test('buyer/seller ids in the body are rejected (cannot be spoofed)', async () => {
    const res = await purchase(buyerT, sale.id, { sellerId: buyer.id, requesterId: seller.id });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });

  test('exchange request with one of my own active products', async () => {
    const res = await exchange(buyerT);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const r = res.body.data.request;
    assert.equal(r.requestType, 'EXCHANGE');
    assert.equal(r.offeredProduct.id, buyerItem.id);
    assert.equal(r.agreedPrice, null);
    const offer = await prisma.exchangeOffer.findUnique({ where: { requestId: r.id } });
    assert.equal(offer.offeredProductId, buyerItem.id);
  });

  test('donation request', async () => {
    const res = await donation(buyerT);
    assert.equal(res.status, 201);
    assert.equal(res.body.data.request.requestType, 'DONATION');
    assert.equal(res.body.data.request.message, 'I need this for the chemistry lab.');
  });

  test('prevents self-purchase and self-exchange', async () => {
    const self = await purchase(sellerT);
    assert.equal(self.status, 403);
    assert.equal(self.body.error.code, 'OWN_PRODUCT');
    const selfEx = await exchange(sellerT, sellerOther.id);
    assert.equal(selfEx.status, 403);
    assert.equal(selfEx.body.error.code, 'OWN_PRODUCT');
    assert.equal(await prisma.transactionRequest.count(), 0);
  });

  test('offered product must belong to the requester, be active and differ from the requested one', async () => {
    const notMine = await exchange(buyerT, sellerOther.id);
    assert.equal(notMine.status, 403);
    assert.equal(notMine.body.error.code, 'NOT_YOUR_PRODUCT');
    const archived = await seedProduct(buyer, { title: 'Old archived', status: 'ARCHIVED' });
    const inactive = await exchange(buyerT, archived.id);
    assert.equal(inactive.body.error.code, 'OFFERED_PRODUCT_UNAVAILABLE');
    const missing = await as(buyerT).post('/api/requests/exchange', { productId: exch.id });
    assert.equal(missing.status, 400);
  });

  test('request type must match the listing type', async () => {
    const res = await purchase(buyerT, exch.id);
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'WRONG_REQUEST_TYPE');
    assert.equal((await donation(buyerT, sale.id)).body.error.code, 'WRONG_REQUEST_TYPE');
    assert.equal((await exchange(buyerT, buyerItem.id, sale.id)).body.error.code, 'WRONG_REQUEST_TYPE');
  });

  test('SOLD and ARCHIVED products cannot receive requests', async () => {
    const sold = await seedProduct(seller, { title: 'Sold thing', status: 'SOLD' });
    const res = await purchase(buyerT, sold.id);
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'PRODUCT_UNAVAILABLE');
    const arch = await seedProduct(seller, { title: 'Archived thing', status: 'ARCHIVED' });
    assert.equal((await purchase(buyerT, arch.id)).status, 404);
  });

  test('prevents duplicate active requests; allowed again after cancelling', async () => {
    const first = await purchase(buyerT);
    assert.equal(first.status, 201);
    const dup = await purchase(buyerT);
    assert.equal(dup.status, 409);
    assert.equal(dup.body.error.code, 'DUPLICATE_REQUEST');
    await as(buyerT).patch(`/api/requests/${first.body.data.request.id}/cancel`);
    assert.equal((await purchase(buyerT)).status, 201);
  });

  test('simultaneous duplicate requests: exactly one succeeds', async () => {
    const results = await Promise.all(Array.from({ length: 6 }, () => purchase(buyerT)));
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.ok(results.filter((r) => r.status !== 201).every((r) => r.status === 409 && r.body.error.code === 'DUPLICATE_REQUEST'));
    assert.equal(await prisma.transactionRequest.count(), 1);
  });

  test('only approved students can create requests', async () => {
    assert.equal((await api().post('/api/requests/purchase').send({ productId: sale.id })).status, 401);
    const pending = await createUser({ status: 'PENDING' });
    const p = await purchase(await loginAs(pending));
    assert.equal(p.status, 403);
    assert.equal(p.body.error.code, 'ACCOUNT_PENDING');
    const admin = await createUser({ role: 'ADMIN' });
    assert.equal((await purchase(await loginAs(admin))).status, 403);
    assert.equal(await prisma.transactionRequest.count(), 0);
  });
});

describe('Viewing and ownership', () => {
  test('incoming (seller) and my-requests (buyer) lists with type tabs', async () => {
    await purchase(buyerT);
    await exchange(buyerT);
    await donation(buyer2T);
    const inc = await as(sellerT).get('/api/requests/incoming');
    assert.equal(inc.status, 200);
    assert.equal(inc.body.data.requests.length, 3);
    assert.deepEqual(inc.body.data.typeCounts, { ALL: 3, PURCHASE: 1, EXCHANGE: 1, DONATION: 1 });
    const incEx = await as(sellerT).get('/api/requests/incoming', { type: 'EXCHANGE' });
    assert.equal(incEx.body.data.requests.length, 1);
    assert.equal(incEx.body.data.requests[0].viewerRole, 'SELLER');
    const mine = await as(buyerT).get('/api/requests/my-requests');
    assert.equal(mine.body.data.requests.length, 2);
    assert.equal((await as(buyerT).get('/api/requests/incoming')).body.data.requests.length, 0);
    const summary = await as(sellerT).get('/api/requests/summary');
    assert.equal(summary.body.data.summary.incomingPending, 3);
  });

  test('only participants can view request details', async () => {
    const id = (await purchase(buyerT)).body.data.request.id;
    assert.equal((await as(buyerT).get(`/api/requests/${id}`)).status, 200);
    const s = await as(sellerT).get(`/api/requests/${id}`);
    assert.equal(s.status, 200);
    assert.deepEqual(s.body.data.request.allowedActions, ['ACCEPT', 'REJECT']);
    assert.equal(s.body.data.request.history.length, 1);
    const o = await as(outsiderT).get(`/api/requests/${id}`);
    assert.equal(o.status, 403);
    assert.equal(o.body.error.code, 'NOT_REQUEST_PARTICIPANT');
    assert.equal((await as(buyerT).get('/api/requests/00000000-0000-4000-8000-000000000000')).status, 404);
  });
});

describe('Accept / reject / cancel', () => {
  test('only the seller can accept; contact details then shared with both', async () => {
    const id = (await purchase(buyerT)).body.data.request.id;
    const byBuyer = await accept(buyerT, id);
    assert.equal(byBuyer.status, 403);
    assert.equal(byBuyer.body.error.code, 'ONLY_SELLER');
    assert.equal((await accept(outsiderT, id)).status, 403);
    const ok = await accept(sellerT, id, { responseMessage: 'Sure, meet at the library at 4pm.' });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.data.request.status, 'ACCEPTED');
    const asBuyer = (await as(buyerT).get(`/api/requests/${id}`)).body.data.request;
    assert.equal(asBuyer.responseMessage, 'Sure, meet at the library at 4pm.');
    assert.equal(asBuyer.seller.email, seller.email);
    assert.equal(asBuyer.seller.phoneNumber, '+919876543210');
    assert.ok(asBuyer.allowedActions.includes('CONFIRM_HANDOVER'));
    assert.equal(await productStatus(sale.id), 'ACTIVE', 'accepting does not close the product');
    assert.equal((await accept(sellerT, id)).body.error.code, 'INVALID_STATUS_TRANSITION');
  });

  test('only one accepted request per product at a time', async () => {
    const a = (await purchase(buyerT)).body.data.request.id;
    const b = (await purchase(buyer2T)).body.data.request.id;
    assert.equal((await accept(sellerT, a)).status, 200);
    const second = await accept(sellerT, b);
    assert.equal(second.status, 409);
    assert.equal(second.body.error.code, 'ANOTHER_REQUEST_ACCEPTED');
  });

  test('simultaneous accepts of two requests for one product: only one wins', async () => {
    const a = (await purchase(buyerT)).body.data.request.id;
    const b = (await purchase(buyer2T)).body.data.request.id;
    const [ra, rb] = await Promise.all([accept(sellerT, a), accept(sellerT, b)]);
    assert.deepEqual([ra.status, rb.status].sort(), [200, 409]);
    assert.equal(await prisma.transactionRequest.count({ where: { status: 'ACCEPTED' } }), 1);
  });

  test('reject: seller only; rejected requests cannot be completed or cancelled', async () => {
    const id = (await purchase(buyerT)).body.data.request.id;
    assert.equal((await as(buyerT).patch(`/api/requests/${id}/reject`)).status, 403);
    const res = await as(sellerT).patch(`/api/requests/${id}/reject`, { responseMessage: 'Sorry, already promised to a friend.' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.request.status, 'REJECTED');
    const c = await confirm(buyerT, id);
    assert.equal(c.status, 409);
    assert.equal(c.body.error.code, 'REQUEST_NOT_ACCEPTED');
    assert.equal((await as(buyerT).patch(`/api/requests/${id}/cancel`)).body.error.code, 'INVALID_STATUS_TRANSITION');
    assert.equal((await accept(sellerT, id)).body.error.code, 'INVALID_STATUS_TRANSITION');
  });

  test('cancel: requester cancels pending; seller cannot cancel a pending request', async () => {
    const id = (await purchase(buyerT)).body.data.request.id;
    const bySeller = await as(sellerT).patch(`/api/requests/${id}/cancel`);
    assert.equal(bySeller.status, 403);
    assert.equal(bySeller.body.error.code, 'ONLY_REQUESTER');
    assert.equal((await as(outsiderT).patch(`/api/requests/${id}/cancel`)).status, 403);
    const res = await as(buyerT).patch(`/api/requests/${id}/cancel`, { reason: 'Found one elsewhere' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.request.status, 'CANCELLED');
    assert.equal(res.body.data.request.cancelledBy, 'REQUESTER');
    const hist = await prisma.transactionStatusHistory.findMany({ where: { requestId: id }, orderBy: { createdAt: 'asc' } });
    assert.deepEqual(hist.map((h) => h.newStatus), ['PENDING', 'CANCELLED']);
    assert.equal((await confirm(buyerT, id)).body.error.code, 'REQUEST_NOT_ACCEPTED');
  });

  test('an accepted deal can be called off by either participant', async () => {
    const id = (await purchase(buyerT)).body.data.request.id;
    await accept(sellerT, id);
    const res = await as(sellerT).patch(`/api/requests/${id}/cancel`, { reason: 'Buyer did not turn up' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.request.cancelledBy, 'SELLER');
    // product is free for another buyer
    const b = (await purchase(buyer2T)).body.data.request.id;
    assert.equal((await accept(sellerT, b)).status, 200);
  });
});

describe('Handover and completion', () => {
  test('purchase completes only after BOTH confirm; product SOLD; others auto-cancelled', async () => {
    const id = (await purchase(buyerT)).body.data.request.id;
    const otherReq = (await purchase(buyer2T)).body.data.request.id;
    assert.equal((await confirm(buyerT, id)).body.error.code, 'REQUEST_NOT_ACCEPTED');
    await accept(sellerT, id);

    const first = await confirm(buyerT, id);
    assert.equal(first.status, 200);
    assert.equal(first.body.data.completed, false);
    assert.equal(first.body.data.request.status, 'ACCEPTED');
    assert.ok(first.body.data.request.confirmations.requester);
    assert.equal(first.body.data.request.confirmations.seller, null);
    assert.equal(await productStatus(sale.id), 'ACTIVE');

    assert.equal((await confirm(buyerT, id)).body.error.code, 'ALREADY_CONFIRMED');
    assert.equal((await confirm(outsiderT, id)).status, 403);
    // after a confirmation, neither side can call the deal off
    const callOff = await as(sellerT).patch(`/api/requests/${id}/cancel`);
    assert.equal(callOff.status, 409);
    assert.equal(callOff.body.error.code, 'HANDOVER_CONFIRMED');
    assert.deepEqual((await as(sellerT).get(`/api/requests/${id}`)).body.data.request.allowedActions, ['CONFIRM_HANDOVER']);

    const second = await confirm(sellerT, id);
    assert.equal(second.status, 200);
    assert.equal(second.body.data.completed, true);
    assert.equal(second.body.data.request.status, 'COMPLETED');
    assert.ok(second.body.data.request.completedAt);

    const p = await prisma.product.findUnique({ where: { id: sale.id } });
    assert.equal(p.status, 'SOLD');
    assert.ok(p.soldAt);
    const other = await prisma.transactionRequest.findUnique({ where: { id: otherReq } });
    assert.equal(other.status, 'CANCELLED');
    assert.equal(other.cancelledById, null); // system
    assert.match(other.cancelReason, /no longer available/);

    // closed product: no new requests, no reopening, no deletion, no edits
    assert.equal((await purchase(outsiderT)).body.error.code, 'PRODUCT_UNAVAILABLE');
    const reopen = await as(sellerT).patch(`/api/products/${sale.id}/status`, { status: 'ACTIVE' });
    assert.equal(reopen.body.error.code, 'TRANSACTION_COMPLETED');
    assert.equal((await api().delete(`/api/products/${sale.id}`).set(bearer(sellerT))).status, 409);
    assert.equal((await confirm(sellerT, id)).body.error.code, 'ALREADY_COMPLETED');
  });

  test('exchange completion closes BOTH products as EXCHANGED and keeps records', async () => {
    const id = (await exchange(buyerT)).body.data.request.id;
    // someone else wanted the buyer's offered item → must be cancelled on completion
    const onOffered = (await purchase(buyer2T, buyerItem.id)).body.data.request.id;
    await accept(sellerT, id);
    await confirm(sellerT, id);
    const done = await confirm(buyerT, id);
    assert.equal(done.body.data.completed, true);
    assert.equal(await productStatus(exch.id), 'EXCHANGED');
    assert.equal(await productStatus(buyerItem.id), 'EXCHANGED');
    assert.equal((await prisma.transactionRequest.findUnique({ where: { id: onOffered } })).status, 'CANCELLED');
    const r = (await as(buyerT).get(`/api/requests/${id}`)).body.data.request;
    assert.equal(r.offeredProduct.status, 'EXCHANGED');
    assert.equal(r.product.title, 'Mini Drafter');
  });

  test('donation completion marks the product DONATED (accepting alone does not)', async () => {
    const id = (await donation(buyerT)).body.data.request.id;
    await accept(sellerT, id);
    assert.equal(await productStatus(don.id), 'ACTIVE');
    await confirm(buyerT, id);
    await confirm(sellerT, id);
    assert.equal(await productStatus(don.id), 'DONATED');
    const s = await as(sellerT).patch(`/api/products/${don.id}/status`, { status: 'ACTIVE' });
    assert.equal(s.body.error.code, 'INVALID_STATUS_TRANSITION');
  });

  test('simultaneous confirmations by both participants complete exactly once', async () => {
    const id = (await purchase(buyerT)).body.data.request.id;
    await accept(sellerT, id);
    const [a, b] = await Promise.all([confirm(buyerT, id), confirm(sellerT, id)]);
    assert.equal(a.status, 200, JSON.stringify(a.body));
    assert.equal(b.status, 200, JSON.stringify(b.body));
    assert.deepEqual([a.body.data.completed, b.body.data.completed].sort(), [false, true]);
    const row = await prisma.transactionRequest.findUnique({ where: { id }, include: { confirmations: true } });
    assert.equal(row.status, 'COMPLETED');
    assert.equal(row.confirmations.length, 2);
    assert.equal(await productStatus(sale.id), 'SOLD');
  });

  test('an offered product exchanged elsewhere cannot complete a second exchange', async () => {
    const exch2 = await seedProduct(outsider, { title: 'Outsider drafter', category: 'engineering-tools', listingType: 'FOR_EXCHANGE' });
    // buyer offers the same item to two different owners
    const r1 = (await exchange(buyerT)).body.data.request.id;
    const r2 = (await exchange(buyerT, buyerItem.id, exch2.id)).body.data.request.id;
    await accept(sellerT, r1);
    await accept(outsiderT, r2);
    await confirm(buyerT, r1);
    await confirm(sellerT, r1); // r1 completes → buyerItem EXCHANGED → r2 auto-cancelled
    const r2row = await prisma.transactionRequest.findUnique({ where: { id: r2 } });
    assert.equal(r2row.status, 'CANCELLED');
    assert.equal((await confirm(outsiderT, r2)).body.error.code, 'REQUEST_NOT_ACCEPTED');
    assert.equal(await productStatus(exch2.id), 'ACTIVE');
  });
});

describe('Consistency with listing management', () => {
  test('marking a product sold/archived manually cancels its open requests', async () => {
    const a = (await purchase(buyerT)).body.data.request.id;
    await as(sellerT).patch(`/api/products/${sale.id}/status`, { status: 'ARCHIVED' });
    const row = await prisma.transactionRequest.findUnique({ where: { id: a } });
    assert.equal(row.status, 'CANCELLED');
    assert.equal(row.cancelledById, seller.id);
    const d = (await donation(buyerT)).body.data.request.id;
    await as(sellerT).patch(`/api/products/${don.id}/status`, { status: 'SOLD' });
    assert.equal((await prisma.transactionRequest.findUnique({ where: { id: d } })).status, 'CANCELLED');
  });

  test('products with request history cannot be deleted; listing type locked while requests are open', async () => {
    await purchase(buyerT);
    const del = await api().delete(`/api/products/${sale.id}`).set(bearer(sellerT));
    assert.equal(del.status, 409);
    assert.equal(del.body.error.code, 'HAS_TRANSACTION_HISTORY');
    const edit = await api().put(`/api/products/${sale.id}`).set(bearer(sellerT)).field('listingType', 'FREE_DONATION');
    assert.equal(edit.status, 409);
    assert.equal(edit.body.error.code, 'OPEN_REQUESTS_EXIST');
    // a product without requests can still be deleted (Stage 1 behaviour preserved)
    assert.equal((await api().delete(`/api/products/${sellerOther.id}`).set(bearer(sellerT))).status, 200);
  });
});

describe('Transaction history', () => {
  test('shows completed transactions for both sides with roles, paginated', async () => {
    const p = (await purchase(buyerT)).body.data.request.id;
    await accept(sellerT, p);
    await confirm(buyerT, p);
    await confirm(sellerT, p);
    const d = (await donation(buyerT)).body.data.request.id;
    await accept(sellerT, d);
    await confirm(buyerT, d);
    await confirm(sellerT, d);
    await exchange(buyerT); // still pending → not in history

    const mine = await as(buyerT).get('/api/transactions/history');
    assert.equal(mine.status, 200);
    assert.equal(mine.body.meta.total, 2);
    const roles = Object.fromEntries(mine.body.data.transactions.map((t) => [t.requestType, t.role]));
    assert.deepEqual(roles, { PURCHASE: 'BUYER', DONATION: 'RECIPIENT' });
    assert.equal(mine.body.data.transactions[0].otherParty.fullName, 'Sana Seller');
    assert.ok(mine.body.data.transactions.every((t) => t.status === 'COMPLETED' && t.completedAt && t.product.primaryImage));

    const sellerSide = await as(sellerT).get('/api/transactions/history', { role: 'SELLER', limit: 1 });
    assert.equal(sellerSide.body.meta.totalPages, 2);
    assert.equal(sellerSide.body.data.transactions.length, 1);
    assert.ok(['SELLER', 'DONOR'].includes(sellerSide.body.data.transactions[0].role));
    assert.equal((await as(outsiderT).get('/api/transactions/history')).body.meta.total, 0);
    assert.equal((await api().get('/api/transactions/history')).status, 401);
  });
});
