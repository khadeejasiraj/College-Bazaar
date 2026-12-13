// Module 3 — Product Discovery & Search (runs against the real test PostgreSQL DB).
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { api, bearer, createUser, loginAs, prisma, resetDb, seedProduct } from './helpers.js';

after(() => prisma.$disconnect());

let viewer, token, sellerA, sellerB, P;
const day = (n) => new Date(Date.now() - n * 86400000);

// Data is read-only in this file, so one fixture serves every test.
before(async () => {
  await resetDb();
  viewer = await createUser({ fullName: 'Viewer Student' });
  token = await loginAs(viewer);
  sellerA = await createUser({ fullName: 'Asha Seller', departmentId: 1 });
  sellerB = await createUser({ fullName: 'Binu Seller', departmentId: 2 });
  const pendingSeller = await createUser({ status: 'PENDING' });

  P = {
    maths: await seedProduct(sellerA, { title: 'Engineering Mathematics Textbook', condition: 'GOOD', sellingPrice: 350, productAgeMonths: 12, createdAt: day(5) }),
    laptop: await seedProduct(sellerB, {
      title: 'Dell Inspiron Laptop i5',
      description: 'Laptop with 8GB RAM and 512GB SSD, battery holds 3 hours.',
      category: 'electronics',
      condition: 'USED',
      sellingPrice: 18000,
      productAgeMonths: 30,
      createdAt: day(4),
    }),
    calc: await seedProduct(sellerA, {
      title: 'Casio Scientific Calculator fx-991ES',
      description: 'Works perfectly, allowed in university exams.',
      category: 'electronics',
      condition: 'LIKE_NEW',
      sellingPrice: 600,
      productAgeMonths: 3,
      createdAt: day(3),
    }),
    coat: await seedProduct(sellerB, {
      title: 'Lab Coat (Medium size)',
      description: 'White cotton lab coat, washed and ironed.',
      category: 'lab-equipment',
      listingType: 'FREE_DONATION',
      condition: 'GOOD',
      productAgeMonths: 8,
      createdAt: day(2),
    }),
    drafter: await seedProduct(sellerA, {
      title: 'Mini Drafter and Drawing Instruments Box',
      description: 'Complete engineering graphics kit, compass and scales included.',
      category: 'engineering-tools',
      listingType: 'FOR_EXCHANGE',
      condition: 'NEW',
      productAgeMonths: 0,
      createdAt: day(1),
    }),
    python: await seedProduct(sellerB, {
      title: 'Python Crash Course',
      description: 'Two programming books: Python Crash Course and Automate the Boring Stuff.',
      condition: 'GOOD',
      sellingPrice: 450,
      productAgeMonths: 20,
    }),
    // Must never appear in the viewer's marketplace:
    own: await seedProduct(viewer, { title: 'Data Structures Textbook (mine)', sellingPrice: 200 }),
    archived: await seedProduct(sellerA, { title: 'Archived Calculator', category: 'electronics', status: 'ARCHIVED' }),
    sold: await seedProduct(sellerA, { title: 'Sold Mathematics Guide', status: 'SOLD' }),
    pending: await seedProduct(pendingSeller, { title: 'Pending Seller Textbook' }),
  };
});

const get = (path, query = {}) => api().get(path).query(query).set(bearer(token));
const ids = (res) => res.body.data.products.map((p) => p.id);
const same = (res, keys) => assert.deepEqual(new Set(ids(res)), new Set(keys.map((k) => P[k].id)), JSON.stringify(res.body.data.products.map((p) => p.title)));

describe('Browsing', () => {
  test('lists only ACTIVE products of approved sellers, excluding my own', async () => {
    const res = await get('/api/marketplace/products', { limit: 48 });
    assert.equal(res.status, 200);
    same(res, ['maths', 'laptop', 'calc', 'coat', 'drafter', 'python']);
    assert.equal(res.body.meta.total, 6);
    for (const p of res.body.data.products) {
      assert.equal(p.status, 'ACTIVE');
      assert.ok(p.seller.fullName && p.category.name && p.primaryImage);
    }
  });

  test('requires authentication and an approved account', async () => {
    assert.equal((await api().get('/api/marketplace/products')).status, 401);
    const pending = await createUser({ status: 'PENDING' });
    const res = await api().get('/api/marketplace/products').set(bearer(await loginAs(pending)));
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'ACCOUNT_PENDING');
    for (const path of ['/api/marketplace/search?search=x', '/api/marketplace/categories', '/api/marketplace/featured', '/api/marketplace/recent']) {
      assert.equal((await api().get(path)).status, 401, path);
    }
  });

  test('pagination is server-side, pages are disjoint and complete', async () => {
    const seen = [];
    for (const page of [1, 2, 3]) {
      const res = await get('/api/marketplace/products', { limit: 2, page });
      assert.equal(res.body.data.products.length, 2);
      assert.deepEqual(res.body.meta, { page, limit: 2, total: 6, totalPages: 3 });
      seen.push(...ids(res));
    }
    assert.equal(new Set(seen).size, 6);
    const beyond = await get('/api/marketplace/products', { limit: 2, page: 4 });
    assert.equal(beyond.body.data.products.length, 0);
  });
});

describe('Search', () => {
  for (const [phrase, expected] of [
    ['scientific calculator', ['calc']],
    ['CALC', ['calc']], // case-insensitive + partial
    ['Engineering mathematics textbook', ['maths']],
    ['Used laptop', ['laptop']],
    ['lab coat', ['coat']],
    ['drawing instruments', ['drafter']],
    ['programming books', ['python']],
    ['8gb ram', ['laptop']], // description
    ['electronics', ['laptop', 'calc']], // category name
  ]) {
    test(`"${phrase}"`, async () => same(await get('/api/marketplace/search', { search: phrase }), expected));
  }

  test('q is an alias of search; GET /products accepts search too', async () => {
    same(await get('/api/marketplace/search', { q: 'drafter' }), ['drafter']);
    same(await get('/api/marketplace/products', { search: 'drafter' }), ['drafter']);
  });

  test('no results returns an empty list, not an error', async () => {
    const res = await get('/api/marketplace/search', { search: 'unicorn hoverboard' });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.products.length, 0);
    assert.equal(res.body.meta.total, 0);
  });

  test('SQL-looking input is treated as plain text', async () => {
    const res = await get('/api/marketplace/search', { search: `'; DROP TABLE "Product"; --` });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.products.length, 0);
    assert.ok((await prisma.product.count()) > 0);
  });

  test('search endpoint requires a search term', async () => {
    const res = await get('/api/marketplace/search');
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });

  test('never returns my own, archived, sold or pending-seller listings', async () => {
    same(await get('/api/marketplace/search', { search: 'textbook' }), ['maths', 'python']); // python via category "Textbooks and Notes"
    same(await get('/api/marketplace/search', { search: 'calculator' }), ['calc']);
  });
});

describe('Filters', () => {
  test('category by slug (single and multiple)', async () => {
    same(await get('/api/marketplace/products', { category: 'textbooks-notes' }), ['maths', 'python']);
    same(await get('/api/marketplace/products', { category: 'textbooks-notes,electronics' }), ['maths', 'python', 'laptop', 'calc']);
  });

  test('condition', async () => {
    same(await get('/api/marketplace/products', { condition: 'GOOD' }), ['maths', 'coat', 'python']);
    same(await get('/api/marketplace/products', { condition: 'NEW,LIKE_NEW' }), ['drafter', 'calc']);
  });

  test('listing type', async () => {
    same(await get('/api/marketplace/products', { listingType: 'FOR_EXCHANGE' }), ['drafter']);
    same(await get('/api/marketplace/products', { listingType: 'FREE_DONATION' }), ['coat']);
  });

  test('price range applies to paid listings', async () => {
    same(await get('/api/marketplace/products', { minPrice: 400, maxPrice: 1000 }), ['calc', 'python']);
    same(await get('/api/marketplace/products', { maxPrice: 500 }), ['maths', 'python']);
    // other explicitly selected types are kept, unaffected by price
    same(await get('/api/marketplace/products', { maxPrice: 500, listingType: 'FOR_SALE,FREE_DONATION' }), ['maths', 'python', 'coat']);
  });

  test('invalid price filters are rejected', async () => {
    assert.equal((await get('/api/marketplace/products', { minPrice: 900, maxPrice: 100 })).status, 400);
    assert.equal((await get('/api/marketplace/products', { minPrice: -5 })).status, 400);
    assert.equal((await get('/api/marketplace/products', { maxPrice: 'abc' })).status, 400);
    assert.equal((await get('/api/marketplace/products', { maxPrice: 100, listingType: 'FREE_DONATION' })).status, 400);
  });

  test('seller department', async () => {
    same(await get('/api/marketplace/products', { department: 2 }), ['laptop', 'coat', 'python']);
  });

  test('product age', async () => {
    same(await get('/api/marketplace/products', { productAge: 'UNDER_6M' }), ['calc', 'drafter']);
    same(await get('/api/marketplace/products', { productAge: '6_12M' }), ['maths', 'coat']);
    same(await get('/api/marketplace/products', { productAge: 'OVER_2Y' }), ['laptop']);
  });

  test('filters combine: "textbook" + Good + max ₹500', async () => {
    const res = await get('/api/marketplace/products', { search: 'textbook', condition: 'GOOD', maxPrice: 500 });
    same(res, ['maths', 'python']);
    assert.equal(res.body.data.filters.maxPrice, 500);
    same(await get('/api/marketplace/products', { search: 'textbook', condition: 'GOOD', maxPrice: 400 }), ['maths']);
    same(await get('/api/marketplace/products', { category: 'electronics', condition: 'USED', department: 1 }), []);
  });

  test('unknown filter values are rejected', async () => {
    for (const q of [{ condition: 'BROKEN' }, { listingType: 'AUCTION' }, { sort: 'random' }, { productAge: '100Y' }, { category: 'DROP TABLE' }]) {
      const res = await get('/api/marketplace/products', q);
      assert.equal(res.status, 400, JSON.stringify(q));
    }
  });
});

describe('Sorting', () => {
  test('recently added / oldest first', async () => {
    const newest = ids(await get('/api/marketplace/products', { sort: 'newest' }));
    assert.equal(newest[0], P.python.id);
    assert.equal(newest.at(-1), P.maths.id);
    const oldest = ids(await get('/api/marketplace/products', { sort: 'oldest' }));
    assert.deepEqual(oldest, [...newest].reverse());
  });

  test('price low→high and high→low (exchange listings last)', async () => {
    const asc = (await get('/api/marketplace/products', { sort: 'price_asc', listingType: 'FOR_SALE' })).body.data.products.map((p) => p.sellingPrice);
    assert.deepEqual(asc, [350, 450, 600, 18000]);
    const desc = (await get('/api/marketplace/products', { sort: 'price_desc', listingType: 'FOR_SALE' })).body.data.products.map((p) => p.sellingPrice);
    assert.deepEqual(desc, [18000, 600, 450, 350]);
    const all = (await get('/api/marketplace/products', { sort: 'price_asc' })).body.data.products;
    assert.equal(all[0].sellingPrice, 0); // free donation is the cheapest
    assert.equal(all.at(-1).listingType, 'FOR_EXCHANGE');
  });

  test('sorting works across pages (not just within a page)', async () => {
    const p1 = (await get('/api/marketplace/products', { sort: 'price_desc', listingType: 'FOR_SALE', limit: 2, page: 1 })).body.data.products;
    const p2 = (await get('/api/marketplace/products', { sort: 'price_desc', listingType: 'FOR_SALE', limit: 2, page: 2 })).body.data.products;
    assert.deepEqual([...p1, ...p2].map((p) => p.sellingPrice), [18000, 600, 450, 350]);
  });
});

describe('Homepage sections, categories, details, similar', () => {
  test('categories with available product counts', async () => {
    const res = await get('/api/marketplace/categories');
    assert.equal(res.status, 200);
    const by = Object.fromEntries(res.body.data.categories.map((c) => [c.slug, c.productCount]));
    assert.equal(res.body.data.categories.length, 9);
    assert.equal(by['textbooks-notes'], 2); // own, sold and pending-seller excluded
    assert.equal(by.electronics, 2); // archived excluded
    assert.equal(by.furniture, 0);
  });

  test('recent: newest first, excludes my own listings', async () => {
    const res = await get('/api/marketplace/recent', { limit: 3 });
    assert.deepEqual(ids(res), [P.python.id, P.drafter.id, P.coat.id]);
  });

  test('featured: real active listings, most-requested first, one per category first', async () => {
    const other = await createUser();
    await prisma.transactionRequest.create({
      data: { requestType: 'PURCHASE', productId: P.laptop.id, requesterId: other.id, sellerId: sellerB.id, productTitle: P.laptop.title, agreedPrice: 18000 },
    });
    const res = await get('/api/marketplace/featured');
    const list = res.body.data.products;
    assert.equal(list[0].id, P.laptop.id);
    assert.equal(list.length, 6);
    assert.ok(list.every((p) => p.status === 'ACTIVE' && p.sellerId !== viewer.id));
    // 4 distinct categories are available; they all appear before any repeat.
    assert.equal(new Set(list.slice(0, 4).map((p) => p.category.slug)).size, 4);
    await prisma.transactionRequest.deleteMany();
  });

  test('details: owner flag, request eligibility, hidden archived listings', async () => {
    const mine = await get(`/api/marketplace/products/${P.own.id}`);
    assert.equal(mine.body.data.isOwner, true);
    assert.equal(mine.body.data.canRequest, false);
    assert.ok(mine.body.data.cannotRequestReasons.includes('OWN_PRODUCT'));

    const other = await get(`/api/marketplace/products/${P.maths.id}`);
    assert.equal(other.status, 200);
    assert.equal(other.body.data.canRequest, true);
    assert.equal(other.body.data.product.seller.department, 'Computer Science Engineering');
    assert.equal(other.body.data.product.seller.academicYear, 'THIRD_YEAR');

    const sold = await get(`/api/marketplace/products/${P.sold.id}`);
    assert.equal(sold.status, 200);
    assert.equal(sold.body.data.canRequest, false);
    assert.ok(sold.body.data.cannotRequestReasons.includes('UNAVAILABLE'));

    assert.equal((await get(`/api/marketplace/products/${P.archived.id}`)).status, 404);
    assert.equal((await get(`/api/marketplace/products/${P.pending.id}`)).status, 404);
    assert.equal((await get('/api/marketplace/products/not-a-uuid')).status, 400);
  });

  test('similar products: same category, excludes current and my own', async () => {
    const res = await get(`/api/marketplace/similar/${P.maths.id}`);
    assert.equal(res.status, 200);
    assert.deepEqual(ids(res), [P.python.id]);
    const elec = await get(`/api/marketplace/similar/${P.calc.id}`);
    assert.deepEqual(ids(elec), [P.laptop.id]);
    const none = await get(`/api/marketplace/similar/${P.drafter.id}`);
    assert.deepEqual(ids(none), []);
  });
});
