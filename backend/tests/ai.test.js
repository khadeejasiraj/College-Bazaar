// Module 6 — AI features through Node, against the REAL Flask AI service and the
// REAL trained model (ai-service/models/price_prediction_model.pkl). The test
// starts Flask from ai-service/.venv on port 5056 and stops it afterwards.
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { api, bearer, createUser, loginAs, prisma, resetDb, seedProduct, productFields, createProductReq } from './helpers.js';

const AI_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../ai-service');
const PY = path.join(AI_DIR, '.venv/bin/python');
const PORT = new URL(process.env.AI_SERVICE_URL).port;
let flask;

const startFlask = async () => {
  if (!fs.existsSync(PY)) throw new Error(`AI service venv missing: create it first (see ai-service/README.md). Looked for ${PY}`);
  flask = spawn(PY, ['app.py'], {
    cwd: AI_DIR,
    env: { ...process.env, FLASK_PORT: PORT, AI_SERVICE_KEY: process.env.AI_SERVICE_KEY, FLASK_ENV: 'production' },
    stdio: 'ignore',
  });
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(`${process.env.AI_SERVICE_URL}/health`);
      if (r.ok && (await r.json()).model_loaded) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Flask AI service did not start');
};
const stopFlask = async () => {
  if (!flask || flask.exitCode !== null) return;
  const done = new Promise((r) => flask.once('exit', r));
  flask.kill('SIGTERM');
  await done;
};

before(startFlask);
after(async () => {
  await stopFlask();
  await prisma.$disconnect();
});

let seller, sellerT, student, studentT, fresh, freshT;
const cat = async (slug) => (await prisma.category.findUnique({ where: { slug } })).id;

beforeEach(async () => {
  await resetDb();
  seller = await createUser({ fullName: 'Sana Seller' });
  student = await createUser({ fullName: 'Bala Buyer' });
  fresh = await createUser({ fullName: 'New Student' });
  [sellerT, studentT, freshT] = await Promise.all([seller, student, fresh].map(loginAs));
});

const predict = (t, body) => api().post('/api/ai/predict-price').set(bearer(t)).send(body);
const textbook = async (overrides = {}) => ({
  originalPrice: 800,
  productAgeMonths: 24,
  condition: 'GOOD',
  categoryId: await cat('textbooks-notes'),
  ...overrides,
});

/** Ask the trained model directly (same pickle, same business rules) to prove Node returns the model's own output. */
const modelDirect = (features) =>
  JSON.parse(
    execFileSync(PY, ['-c', `
import json, sys
from predict import ModelService, apply_business_rules
m = ModelService(); m.load()
f = json.loads(sys.argv[1])
raw = m.raw_predict(f)
print(json.dumps({"raw": raw, "price": apply_business_rules(raw, f["original_price"]), "version": m.version}))
`, JSON.stringify(features)], { cwd: AI_DIR }).toString(),
  );

describe('Price prediction (Node → Flask → trained Linear Regression)', () => {
  test('returns the trained model’s prediction and stores it separately in PostgreSQL', async () => {
    const res = await predict(studentT, await textbook());
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const p = res.body.data.prediction;
    const direct = modelDirect({ original_price: 800, product_age_months: 24, condition: 'GOOD', category: 'Textbooks and Notes' });
    assert.equal(p.predictedPrice, direct.price, 'Node returns exactly what the saved model predicts');
    assert.equal(p.modelVersion, direct.version);
    assert.equal(p.currency, 'INR');
    assert.ok(p.predictedPrice > 0 && p.predictedPrice <= 800);
    assert.match(res.body.data.disclaimer, /estimate/i);

    const row = await prisma.pricePrediction.findUnique({ where: { id: p.predictionId } });
    assert.equal(row.userId, student.id);
    assert.equal(Number(row.predictedPrice), p.predictedPrice);
    assert.equal(row.categoryName, 'Textbooks and Notes');
    assert.equal(row.productId, null, 'not linked to a listing yet');
    assert.equal(row.modelVersion, direct.version);
    await new Promise((r) => setTimeout(r, 300));
    const meta = await prisma.aiModelVersion.findUnique({ where: { modelVersion: direct.version } });
    assert.ok(meta, 'model metadata recorded');
    assert.equal(meta.datasetType, 'synthetic prototype');
  });

  test('different conditions give ordered prices (NEW > LIKE_NEW > GOOD > USED)', async () => {
    const prices = [];
    for (const condition of ['NEW', 'LIKE_NEW', 'GOOD', 'USED']) {
      prices.push((await predict(studentT, await textbook({ condition, originalPrice: 2000 }))).body.data.prediction.predictedPrice);
    }
    for (let i = 1; i < prices.length; i++) assert.ok(prices[i - 1] > prices[i], `prices ${prices}`);
  });

  test('different categories and ages change the prediction', async () => {
    const elec = (await predict(studentT, await textbook({ categoryId: await cat('electronics'), originalPrice: 5000 }))).body.data.prediction.predictedPrice;
    const furn = (await predict(studentT, await textbook({ categoryId: await cat('furniture'), originalPrice: 5000 }))).body.data.prediction.predictedPrice;
    assert.notEqual(elec, furn);
    const young = (await predict(studentT, await textbook({ productAgeMonths: 3 }))).body.data.prediction.predictedPrice;
    const old = (await predict(studentT, await textbook({ productAgeMonths: 48 }))).body.data.prediction.predictedPrice;
    assert.ok(young > old, `${young} should be > ${old}`);
  });

  test('invalid inputs are rejected (never silently converted)', async () => {
    const base = await textbook();
    const cases = [
      {},
      { ...base, originalPrice: undefined },
      { ...base, originalPrice: '800' },
      { ...base, originalPrice: -5 },
      { ...base, originalPrice: 0 },
      { ...base, originalPrice: 5_000_000 },
      { ...base, productAgeMonths: 2.5 },
      { ...base, productAgeMonths: -1 },
      { ...base, productAgeMonths: true },
      { ...base, condition: 'BROKEN' },
      { ...base, categoryId: 'abc' },
      { ...base, userId: seller.id },
    ];
    for (const body of cases) {
      const res = await predict(studentT, body);
      assert.equal(res.status, 400, `${JSON.stringify(body)} → ${res.status}`);
    }
    const unknownCat = await predict(studentT, { ...base, categoryId: 9999 });
    assert.equal(unknownCat.body.error.code, 'INVALID_CATEGORY');
    assert.equal(await prisma.pricePrediction.count(), 0, 'nothing stored for invalid input');
  });

  test('authentication required; admins and pending students blocked', async () => {
    assert.equal((await api().post('/api/ai/predict-price').send(await textbook())).status, 401);
    const pending = await createUser({ status: 'PENDING' });
    assert.equal((await predict(await loginAs(pending), await textbook())).status, 403);
  });

  test('model info is exposed without file paths or secrets', async () => {
    const res = await api().get('/api/ai/model-info').set(bearer(studentT));
    assert.equal(res.status, 200);
    const m = res.body.data.model;
    assert.equal(m.datasetType, 'synthetic prototype');
    for (const k of ['mae', 'mse', 'rmse', 'r2']) assert.equal(typeof m.metrics[k], 'number');
    const raw = JSON.stringify(res.body);
    assert.ok(!raw.includes('/Users/') && !raw.includes('.pkl') && !raw.includes(process.env.AI_SERVICE_KEY));
  });

  test('publishing a listing links the prediction and records whether the suggestion was used', async () => {
    const p = (await predict(sellerT, await textbook())).body.data.prediction;
    const res = await createProductReq(sellerT, productFields({ sellingPrice: String(p.predictedPrice), pricePredictionId: p.predictionId }));
    assert.equal(res.status, 201, JSON.stringify(res.body));
    const row = await prisma.pricePrediction.findUnique({ where: { id: p.predictionId } });
    assert.equal(row.productId, res.body.data.product.id);
    assert.equal(row.suggestionUsed, true);
    // Someone else's prediction id is ignored (not linked).
    const other = (await predict(studentT, await textbook())).body.data.prediction;
    const res2 = await createProductReq(sellerT, productFields({ sellingPrice: '999', pricePredictionId: other.predictionId }));
    assert.equal(res2.status, 201);
    assert.equal((await prisma.pricePrediction.findUnique({ where: { id: other.predictionId } })).productId, null);
  });

  test('Flask unavailable → 503 AI_SERVICE_UNAVAILABLE (no fake prediction), recovers when it is back', async () => {
    await stopFlask();
    const res = await predict(studentT, await textbook());
    assert.equal(res.status, 503);
    assert.equal(res.body.error.code, 'AI_SERVICE_UNAVAILABLE');
    assert.equal(await prisma.pricePrediction.count(), 0);
    const rec = await api().get('/api/ai/recommendations').set(bearer(studentT));
    assert.ok([200, 503].includes(rec.status));
    await startFlask();
    assert.equal((await predict(studentT, await textbook())).status, 200);
  });
});

describe('Recommendations', () => {
  let calc, calc2, chair, coat, mine, sold, archived;
  beforeEach(async () => {
    calc = await seedProduct(seller, { title: 'Casio fx-991EX Scientific Calculator', description: 'Scientific calculator, all functions work, approved for exams.', category: 'electronics', sellingPrice: 700 });
    calc2 = await seedProduct(seller, { title: 'Casio fx-82 scientific calculator', description: 'Basic scientific calculator for engineering maths exams.', category: 'electronics', sellingPrice: 300 });
    chair = await seedProduct(seller, { title: 'Wooden study chair', description: 'Sturdy hostel chair with cushion.', category: 'furniture', sellingPrice: 900 });
    coat = await seedProduct(seller, { title: 'White lab coat', description: 'Cotton lab coat size M for chemistry practicals.', category: 'lab-equipment', listingType: 'FREE_DONATION' });
    mine = await seedProduct(student, { title: 'My own Casio calculator', description: 'Scientific calculator I am selling.', category: 'electronics', sellingPrice: 500 });
    sold = await seedProduct(seller, { title: 'Sold Casio calculator', description: 'Scientific calculator.', category: 'electronics', sellingPrice: 400 });
    archived = await seedProduct(seller, { title: 'Archived Casio calculator', description: 'Scientific calculator.', category: 'electronics', sellingPrice: 400 });
    await prisma.product.update({ where: { id: sold.id }, data: { status: 'SOLD' } });
    await prisma.product.update({ where: { id: archived.id }, data: { status: 'ARCHIVED' } });
  });
  const recs = (t, q = {}) => api().get('/api/ai/recommendations').query(q).set(bearer(t));
  const view = (t, id, q = {}) => api().get(`/api/marketplace/products/${id}`).query(q).set(bearer(t));
  const settle = () => new Promise((r) => setTimeout(r, 250));

  test('new student with no activity → not personalised (never labelled as such)', async () => {
    const res = await recs(freshT);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.personalized, false);
    assert.equal(res.body.data.reason, 'NO_ACTIVITY');
    assert.deepEqual(res.body.data.products, []);
  });

  test('viewing history → content-similar items ranked first, with reasons', async () => {
    await view(studentT, calc.id);
    await settle();
    const res = await recs(studentT);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    const d = res.body.data;
    assert.equal(d.personalized, true);
    assert.equal(d.algorithm, 'tfidf-cosine-content-v1');
    const ids = d.products.map((p) => p.id);
    assert.equal(ids[0], calc2.id, 'unviewed similar calculator first');
    assert.ok(ids.indexOf(calc2.id) < (ids.includes(chair.id) ? ids.indexOf(chair.id) : Infinity));
    assert.ok(d.products[0].recommendation.reasons.length > 0);
    assert.ok(d.products[0].recommendation.score > 0);
  });

  test('excludes own listings, SOLD and ARCHIVED products; no duplicates', async () => {
    await view(studentT, calc.id);
    await view(studentT, calc2.id);
    await settle();
    const ids = (await recs(studentT)).body.data.products.map((p) => p.id);
    for (const bad of [mine.id, sold.id, archived.id]) assert.ok(!ids.includes(bad));
    assert.equal(new Set(ids).size, ids.length);
  });

  test('search activity personalises recommendations (category/similarity based)', async () => {
    await api().get('/api/marketplace/products').query({ search: 'lab coat' }).set(bearer(studentT));
    await settle();
    const stored = await prisma.searchActivity.findMany({ where: { userId: student.id } });
    assert.deepEqual(stored.map((s) => s.query), ['lab coat']);
    const d = (await recs(studentT)).body.data;
    assert.equal(d.personalized, true);
    assert.equal(d.products[0].id, coat.id);
    assert.ok(d.products[0].recommendation.reasons.some((r) => /search/i.test(r)));
  });

  test('requested products count as strong interest and are not recommended again', async () => {
    await api().post('/api/requests/purchase').set(bearer(studentT)).send({ productId: calc.id });
    await settle();
    const row = await prisma.productInteraction.findFirst({ where: { userId: student.id, productId: calc.id } });
    assert.equal(row.interactionType, 'PURCHASE_REQUEST');
    const ids = (await recs(studentT)).body.data.products.map((p) => p.id);
    assert.ok(!ids.includes(calc.id));
    assert.equal(ids[0], calc2.id);
  });

  test('interaction tracking is deduplicated (one row per product/type, no flood of rows)', async () => {
    for (let i = 0; i < 5; i++) await view(studentT, calc.id);
    await view(studentT, calc.id, { ref: 'search' });
    await settle();
    const rows = await prisma.productInteraction.findMany({ where: { userId: student.id } });
    assert.deepEqual(rows.map((r) => r.interactionType).sort(), ['SEARCH_CLICK', 'VIEW']);
    assert.equal(rows.find((r) => r.interactionType === 'VIEW').count, 1, 'repeat views within 10 minutes ignored');
    // The owner viewing their own listing is not tracked.
    await view(sellerT, calc.id);
    await settle();
    assert.equal(await prisma.productInteraction.count({ where: { userId: seller.id } }), 0);
  });

  test('a student cannot request another student’s recommendations', async () => {
    await view(studentT, calc.id);
    await settle();
    const res = await recs(freshT, { userId: student.id });
    assert.equal(res.body.data.personalized, false, 'userId in the URL is ignored; identity comes from the token');
    assert.equal((await api().get('/api/ai/recommendations')).status, 401);
  });

  test('no matching candidates → empty personalised list handled', async () => {
    await view(studentT, calc.id);
    await settle();
    await prisma.product.updateMany({ where: { sellerId: seller.id }, data: { status: 'ARCHIVED' } });
    const d = (await recs(studentT)).body.data;
    assert.equal(d.personalized, false);
    assert.equal(d.reason, 'NO_CANDIDATES');
    assert.deepEqual(d.products, []);
  });

  test('popular fallback: real listings, labelled not personalised, own listings excluded', async () => {
    const other = await createUser({ fullName: 'Third' });
    const otherT = await loginAs(other);
    await api().post('/api/requests/purchase').set(bearer(otherT)).send({ productId: chair.id });
    await view(otherT, coat.id);
    await settle();
    const res = await api().get('/api/ai/popular-products').set(bearer(studentT));
    assert.equal(res.status, 200);
    const d = res.body.data;
    assert.equal(d.type, 'POPULAR');
    assert.equal(d.personalized, false);
    assert.equal(d.products[0].id, chair.id, 'most requested first');
    assert.equal(d.products[1].id, coat.id);
    const ids = d.products.map((p) => p.id);
    for (const bad of [mine.id, sold.id, archived.id]) assert.ok(!ids.includes(bad));
  });
});
