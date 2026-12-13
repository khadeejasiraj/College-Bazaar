import { after, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { NOT_AN_IMAGE, PNG, api, bearer, createProductReq, createUser, loginAs, prisma, productFields, resetDb } from './helpers.js';
import { uploadRoot } from '../src/services/storage.service.js';

after(() => prisma.$disconnect());

let seller, sellerToken, other, otherToken;
beforeEach(async () => {
  await resetDb();
  seller = await createUser();
  sellerToken = await loginAs(seller);
  other = await createUser();
  otherToken = await loginAs(other);
});

const create = async (fields, images = 1, token = sellerToken) => {
  const res = await createProductReq(token, productFields(fields), images);
  return res;
};

describe('Product creation', () => {
  test('creates a FOR_SALE listing with 3 images; first image is primary; persisted in DB', async () => {
    const res = await create({}, 3);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const p = res.body.data.product;
    assert.equal(p.status, 'ACTIVE');
    assert.equal(p.sellingPrice, 350);
    assert.equal(p.originalPrice, 800);
    assert.equal(p.currency, 'INR');
    assert.equal(p.images.length, 3);
    assert.equal(p.images.filter((i) => i.isPrimary).length, 1);
    assert.equal(p.primaryImage, p.images[0].imageUrl);
    assert.equal(p.seller.id, seller.id);
    const row = await prisma.product.findUnique({ where: { id: p.id }, include: { images: true } });
    assert.equal(row.images.length, 3);
    assert.equal(row.sellerId, seller.id);
    for (const img of row.images) assert.ok(fs.existsSync(path.join(uploadRoot, img.cloudinaryPublicId)));
  });

  test('sellerId in the body is rejected (mass assignment)', async () => {
    const res = await create({ sellerId: other.id });
    assert.equal(res.status, 400);
  });

  test('FOR_EXCHANGE: no selling price, optional expected value', async () => {
    const res = await create({ listingType: 'FOR_EXCHANGE', sellingPrice: undefined, expectedValue: '500' });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.data.product.sellingPrice, null);
    assert.equal(res.body.data.product.expectedValue, 500);
    const withPrice = await create({ listingType: 'FOR_EXCHANGE', sellingPrice: '100' });
    assert.equal(withPrice.body.error.code, 'INVALID_PRICE');
  });

  test('FREE_DONATION: price stored as 0, non-zero price rejected', async () => {
    const ok = await create({ listingType: 'FREE_DONATION', sellingPrice: undefined });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.data.product.sellingPrice, 0);
    const zero = await create({ listingType: 'FREE_DONATION', sellingPrice: '0' });
    assert.equal(zero.status, 201);
    const bad = await create({ listingType: 'FREE_DONATION', sellingPrice: '50' });
    assert.equal(bad.body.error.code, 'INVALID_PRICE');
  });

  for (const [name, fields, code] of [
    ['missing selling price for sale', { sellingPrice: undefined }, 'INVALID_PRICE'],
    ['zero selling price for sale', { sellingPrice: '0' }, 'INVALID_PRICE'],
    ['negative price', { sellingPrice: '-5' }, 'VALIDATION_ERROR'],
    ['price with 3 decimals', { sellingPrice: '10.123' }, 'VALIDATION_ERROR'],
    ['non-numeric price', { sellingPrice: 'abc' }, 'VALIDATION_ERROR'],
    ['missing title', { title: undefined }, 'VALIDATION_ERROR'],
    ['short description', { description: 'short' }, 'VALIDATION_ERROR'],
    ['invalid condition', { condition: 'BROKEN' }, 'VALIDATION_ERROR'],
    ['invalid listing type', { listingType: 'AUCTION' }, 'VALIDATION_ERROR'],
    ['invalid category', { categoryId: '999' }, 'INVALID_CATEGORY'],
    ['missing product age', { productAgeMonths: undefined }, 'VALIDATION_ERROR'],
  ]) {
    test(`rejects: ${name}`, async () => {
      const res = await create(fields);
      assert.equal(res.status, 400, JSON.stringify(res.body));
      assert.equal(res.body.error.code, code);
    });
  }

  test('rejects listing without images', async () => {
    const res = await create({}, 0);
    assert.equal(res.body.error.code, 'IMAGES_REQUIRED');
  });

  test('rejects more than the maximum image count', async () => {
    const res = await create({}, 6);
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'TOO_MANY_IMAGES');
  });

  test('rejects wrong file type and spoofed image content', async () => {
    const pdf = await createProductReq(sellerToken, productFields(), 0).attach('images', Buffer.from('%PDF-1.4'), { filename: 'x.pdf', contentType: 'application/pdf' });
    assert.equal(pdf.body.error.code, 'INVALID_IMAGE');
    const spoof = await createProductReq(sellerToken, productFields(), 0).attach('images', NOT_AN_IMAGE, { filename: 'x.png', contentType: 'image/png' });
    assert.equal(spoof.body.error.code, 'INVALID_IMAGE');
  });

  test('rejects oversize image', async () => {
    const big = Buffer.concat([PNG, Buffer.alloc(6 * 1024 * 1024)]);
    const res = await createProductReq(sellerToken, productFields(), 0).attach('images', big, { filename: 'big.png', contentType: 'image/png' });
    assert.equal(res.body.error.code, 'IMAGE_TOO_LARGE');
  });

  test('unauthenticated, pending and admin users cannot create products', async () => {
    const anon = await api().post('/api/products').field('title', 'x');
    assert.equal(anon.status, 401);
    const pending = await createUser({ status: 'PENDING' });
    const pt = await loginAs(pending);
    assert.equal((await create({}, 1, pt)).body.error.code, 'ACCOUNT_PENDING');
    const admin = await createUser({ role: 'ADMIN' });
    const at = await loginAs(admin);
    assert.equal((await create({}, 1, at)).status, 403);
    assert.equal(await prisma.product.count(), 0);
  });

  test('database CHECK constraint enforces price rules even outside the API', async () => {
    await assert.rejects(
      prisma.product.create({
        data: { title: 'x', description: 'xxxxxxxxxx', categoryId: 1, condition: 'NEW', listingType: 'FOR_SALE', sellingPrice: 0, productAgeMonths: 1, sellerId: seller.id },
      }),
      /check constraint/i,
    );
  });
});

describe('Listing management', () => {
  test('My Listings returns only own products with status filter and counts', async () => {
    const a = (await create({ title: 'Mine A' })).body.data.product;
    await create({ title: 'Mine B' });
    await create({ title: 'Theirs' }, 1, otherToken);
    await api().patch(`/api/products/${a.id}/status`).set(bearer(sellerToken)).send({ status: 'ARCHIVED' });

    const all = await api().get('/api/products/my-listings').set(bearer(sellerToken));
    assert.equal(all.body.data.products.length, 2);
    assert.deepEqual(all.body.data.statusCounts, { ALL: 2, ACTIVE: 1, SOLD: 0, ARCHIVED: 1, DONATED: 0, EXCHANGED: 0 });
    const archived = await api().get('/api/products/my-listings?status=ARCHIVED').set(bearer(sellerToken));
    assert.equal(archived.body.data.products.length, 1);
    assert.equal(archived.body.data.products[0].title, 'Mine A');
    const alias = await api().get('/api/students/my-listings?status=ACTIVE').set(bearer(sellerToken));
    assert.equal(alias.body.data.products.length, 1);
  });

  test('edit keeps unchanged fields, validates, and persists', async () => {
    const p = (await create({}, 2)).body.data.product;
    const res = await api().put(`/api/products/${p.id}`).set(bearer(sellerToken)).field('title', 'Updated Title Here').field('sellingPrice', '299.50');
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const u = res.body.data.product;
    assert.equal(u.title, 'Updated Title Here');
    assert.equal(u.sellingPrice, 299.5);
    assert.equal(u.description, p.description);
    assert.equal(u.pickupDetails, p.pickupDetails);
    assert.equal(u.images.length, 2);
    const fresh = await api().get(`/api/products/${p.id}`).set(bearer(sellerToken));
    assert.equal(fresh.body.data.product.title, 'Updated Title Here');

    const bad = await api().put(`/api/products/${p.id}`).set(bearer(sellerToken)).field('sellingPrice', '0');
    assert.equal(bad.body.error.code, 'INVALID_PRICE');
  });

  test('edit: switching listing type drops old price; images can be removed and added', async () => {
    const p = (await create({}, 2)).body.data.product;
    const res = await api()
      .put(`/api/products/${p.id}`)
      .set(bearer(sellerToken))
      .field('listingType', 'FREE_DONATION')
      .field('removeImageIds', JSON.stringify([p.images[0].id]))
      .attach('images', PNG, { filename: 'n.png', contentType: 'image/png' });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const u = res.body.data.product;
    assert.equal(u.listingType, 'FREE_DONATION');
    assert.equal(u.sellingPrice, 0);
    assert.equal(u.images.length, 2);
    assert.equal(u.images[0].id, p.images[1].id);
    assert.ok(u.images[0].isPrimary);
    const removedFile = (await prisma.productImage.findUnique({ where: { id: p.images[0].id } }));
    assert.equal(removedFile, null);

    const none = await api().put(`/api/products/${p.id}`).set(bearer(sellerToken)).field('removeImageIds', JSON.stringify(u.images.map((i) => i.id)));
    assert.equal(none.body.error.code, 'IMAGES_REQUIRED');
  });

  test('ownership: other students cannot edit, delete or change status', async () => {
    const p = (await create()).body.data.product;
    const e = await api().put(`/api/products/${p.id}`).set(bearer(otherToken)).field('title', 'Hacked title');
    assert.equal(e.body.error.code, 'NOT_PRODUCT_OWNER');
    const d = await api().delete(`/api/products/${p.id}`).set(bearer(otherToken));
    assert.equal(d.status, 403);
    const s = await api().patch(`/api/products/${p.id}/status`).set(bearer(otherToken)).send({ status: 'SOLD' });
    assert.equal(s.status, 403);
    assert.equal((await prisma.product.findUnique({ where: { id: p.id } })).title, p.title);
  });

  test('status: mark sold, archive, reactivate; sold cannot be edited or deleted', async () => {
    const p = (await create()).body.data.product;
    const arch = await api().patch(`/api/products/${p.id}/status`).set(bearer(sellerToken)).send({ status: 'ARCHIVED' });
    assert.equal(arch.body.data.product.status, 'ARCHIVED');
    // archived products are hidden from others and from the marketplace list
    assert.equal((await api().get(`/api/products/${p.id}`).set(bearer(otherToken))).status, 404);
    assert.equal((await api().get('/api/products').set(bearer(otherToken))).body.data.products.length, 0);
    const bad = await api().patch(`/api/products/${p.id}/status`).set(bearer(sellerToken)).send({ status: 'SOLD' });
    assert.equal(bad.body.error.code, 'INVALID_STATUS_TRANSITION');
    await api().patch(`/api/products/${p.id}/status`).set(bearer(sellerToken)).send({ status: 'ACTIVE' }).expect(200);
    const sold = await api().patch(`/api/products/${p.id}/status`).set(bearer(sellerToken)).send({ status: 'SOLD' });
    assert.equal(sold.body.data.product.status, 'SOLD');
    assert.ok(sold.body.data.product.soldAt);
    assert.equal((await api().put(`/api/products/${p.id}`).set(bearer(sellerToken)).field('title', 'New title')).body.error.code, 'PRODUCT_SOLD');
    assert.equal((await api().delete(`/api/products/${p.id}`).set(bearer(sellerToken))).body.error.code, 'PRODUCT_SOLD');
    // sold listing data is retained and visible
    const view = await api().get(`/api/products/${p.id}`).set(bearer(otherToken));
    assert.equal(view.body.data.product.status, 'SOLD');
    assert.equal(view.body.data.isOwner, false);
  });

  test('delete removes the product, its image rows and stored files', async () => {
    const p = (await create({}, 2)).body.data.product;
    const rows = await prisma.productImage.findMany({ where: { productId: p.id } });
    const res = await api().delete(`/api/products/${p.id}`).set(bearer(sellerToken));
    assert.equal(res.status, 200);
    assert.equal(await prisma.product.count({ where: { id: p.id } }), 0);
    assert.equal(await prisma.productImage.count({ where: { productId: p.id } }), 0);
    for (const r of rows) assert.equal(fs.existsSync(path.join(uploadRoot, r.cloudinaryPublicId)), false);
    assert.equal((await api().get(`/api/products/${p.id}`).set(bearer(sellerToken))).status, 404);
  });

  test('product details include seller info; invalid / missing ids handled', async () => {
    const p = (await create()).body.data.product;
    const res = await api().get(`/api/products/${p.id}`).set(bearer(otherToken));
    assert.equal(res.body.data.product.seller.fullName, seller.fullName);
    assert.equal(res.body.data.product.seller.department, 'Computer Science Engineering');
    assert.equal(res.body.data.product.seller.email, undefined); // no private seller data leaked
    assert.equal((await api().get('/api/products/not-a-uuid').set(bearer(otherToken))).status, 400);
    assert.equal((await api().get('/api/products/00000000-0000-4000-8000-000000000000').set(bearer(otherToken))).body.error.code, 'PRODUCT_NOT_FOUND');
  });

  test('marketplace list is paginated and only contains ACTIVE listings', async () => {
    for (let i = 0; i < 3; i += 1) await create({ title: `Item number ${i}` });
    const res = await api().get('/api/products?limit=2&page=1').set(bearer(otherToken));
    assert.equal(res.body.data.products.length, 2);
    assert.deepEqual(res.body.meta, { page: 1, limit: 2, total: 3, totalPages: 2 });
  });
});

describe('Admin product overview', () => {
  test('admin lists all products and can hide/restore a listing', async () => {
    const admin = await createUser({ role: 'ADMIN' });
    const at = await loginAs(admin);
    const p = (await create()).body.data.product;
    const list = await api().get('/api/admin/products').set(bearer(at));
    assert.equal(list.body.data.products.length, 1);
    // Stage 4: the Stage 1 hide/restore endpoint became the audited /moderate endpoint.
    const hide = await api().patch(`/api/admin/products/${p.id}/moderate`).set(bearer(at)).send({ action: 'REMOVE', reason: 'Testing moderation' });
    assert.equal(hide.body.data.product.status, 'ARCHIVED');
    const sold = await api().patch(`/api/admin/products/${p.id}/moderate`).set(bearer(at)).send({ action: 'SOLD' });
    assert.equal(sold.status, 400);
    const st = await api().patch(`/api/admin/products/${p.id}/moderate`).set(bearer(sellerToken)).send({ action: 'RESTORE' });
    assert.equal(st.status, 403);
  });
});
