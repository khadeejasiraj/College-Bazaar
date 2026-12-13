// Module 6 — AI-powered features (Node side).
//
// Node authenticates the student, validates input, reads/writes PostgreSQL and
// enforces business rules. The Flask service (ai-service/) only runs the trained
// scikit-learn models: Linear Regression for prices, TF-IDF + cosine similarity
// for recommendations. Nothing here invents a prediction: if Flask is down, the
// caller gets 503 AI_SERVICE_UNAVAILABLE.
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { callAi } from './aiClient.js';
import { marketplaceBase, tokenize } from './marketplace.service.js';
import { productInclude } from './product.service.js';

// ─── Price prediction ──────────────────────────────────────────────────────

const rememberModelVersion = async (modelVersion) => {
  const known = await prisma.aiModelVersion.findUnique({ where: { modelVersion } });
  if (known) return;
  try {
    const { model } = await callAi('GET', '/model-info');
    if (model?.model_version !== modelVersion) return;
    await prisma.aiModelVersion.upsert({
      where: { modelVersion },
      update: {},
      create: {
        modelVersion,
        algorithm: String(model.algorithm || '').slice(0, 120),
        datasetVersion: String(model.dataset_version || 'unknown').slice(0, 50),
        datasetType: String(model.dataset_type || 'unknown').slice(0, 50),
        trainedAt: model.trained_at ? new Date(model.trained_at) : null,
        metrics: model.metrics || {},
      },
    });
  } catch {
    /* metadata is best-effort; the prediction itself already succeeded */
  }
};

export const predictPrice = async (user, { originalPrice, productAgeMonths, condition, categoryId }) => {
  const category = await prisma.category.findFirst({ where: { id: categoryId, isActive: true } });
  if (!category) throw ApiError.badRequest('Please choose a valid category.', 'INVALID_CATEGORY');

  const ai = await callAi('POST', '/predict-price', {
    original_price: originalPrice,
    product_age_months: productAgeMonths,
    condition,
    // The model was trained on these category names; Flask also accepts the slug.
    category: category.slug,
  });
  if (typeof ai.predicted_price !== 'number' || ai.predicted_price < 0 || !ai.model_version) {
    throw new ApiError(503, 'AI_SERVICE_UNAVAILABLE', 'The AI service returned an invalid response.');
  }

  const saved = await prisma.pricePrediction.create({
    data: {
      userId: user.id,
      originalPrice,
      productAgeMonths,
      condition,
      categoryId: category.id,
      categoryName: category.name,
      predictedPrice: ai.predicted_price,
      rawPrediction: typeof ai.raw_prediction === 'number' ? ai.raw_prediction : null,
      modelVersion: String(ai.model_version).slice(0, 50),
    },
  });
  rememberModelVersion(saved.modelVersion).catch(() => {});
  return {
    predictionId: saved.id,
    predictedPrice: ai.predicted_price,
    currency: ai.currency || 'INR',
    modelVersion: saved.modelVersion,
    input: { originalPrice, productAgeMonths, condition, category: { id: category.id, name: category.name } },
    createdAt: saved.createdAt,
  };
};

/** Public model metadata for the UI (version, algorithm, dataset type, test metrics). */
export const modelInfo = async () => {
  const { model } = await callAi('GET', '/model-info');
  return {
    modelVersion: model.model_version,
    algorithm: model.algorithm,
    trainedAt: model.trained_at,
    datasetVersion: model.dataset_version,
    datasetType: model.dataset_type,
    trainingRows: model.training_rows,
    testRows: model.test_rows,
    metrics: model.metrics,
  };
};

// ─── Activity tracking (inputs for recommendations) ────────────────────────

export const INTERACTION_WEIGHT = { VIEW: 1, SEARCH_CLICK: 2, PURCHASE_REQUEST: 4, EXCHANGE_REQUEST: 4, DONATION_REQUEST: 4 };
export const RETENTION_DAYS = 180;
const REPEAT_WINDOW_MINUTES = 10;
const MAX_SEARCHES_KEPT = 30;

/**
 * One row per (student, product, type). A repeat within 10 minutes is ignored;
 * later repeats bump count/lastAt. Rows past the retention window are pruned.
 */
export const recordInteraction = async (userId, productId, type) => {
  await prisma.$executeRaw`
    INSERT INTO "ProductInteraction" ("id", "userId", "productId", "interactionType", "count", "firstAt", "lastAt")
    VALUES (gen_random_uuid(), ${userId}::uuid, ${productId}::uuid, ${type}::"InteractionType", 1, now(), now())
    ON CONFLICT ("userId", "productId", "interactionType") DO UPDATE
      SET "count" = "ProductInteraction"."count" + 1, "lastAt" = now()
      WHERE "ProductInteraction"."lastAt" < now() - make_interval(mins => ${REPEAT_WINDOW_MINUTES}::int)`;
  if (Math.random() < 0.05) {
    await prisma.productInteraction.deleteMany({ where: { userId, lastAt: { lt: new Date(Date.now() - RETENTION_DAYS * 864e5) } } });
  }
};

/** Stores the normalised keywords of a search (not the raw text); keeps the latest 30 per student. */
export const recordSearch = async (userId, phrase) => {
  const query = tokenize(phrase).join(' ').slice(0, 100);
  if (!query) return;
  await prisma.searchActivity.upsert({
    where: { userId_query: { userId, query } },
    update: { count: { increment: 1 }, lastAt: new Date() },
    create: { userId, query },
  });
  const extra = await prisma.searchActivity.findMany({
    where: { userId },
    orderBy: { lastAt: 'desc' },
    skip: MAX_SEARCHES_KEPT,
    select: { id: true },
  });
  if (extra.length) await prisma.searchActivity.deleteMany({ where: { id: { in: extra.map((e) => e.id) } } });
};

/** Fire-and-forget wrapper: tracking must never break the page that triggered it. */
export const track = (promise) => promise.catch((err) => console.error('[ai] activity tracking failed:', err.message));

// ─── Recommendations ───────────────────────────────────────────────────────

const CANDIDATE_POOL = 500;
const HISTORY_ITEMS = 60;
const HALF_LIFE_DAYS = 30;

const toAiItem = (p) => ({
  title: p.title,
  description: p.description.slice(0, 1000),
  category: p.category?.name,
  condition: p.condition,
  listing_type: p.listingType,
});

/** Builds the student's weighted activity profile from PostgreSQL. */
export const buildProfile = async (userId) => {
  const since = new Date(Date.now() - RETENTION_DAYS * 864e5);
  const [interactions, completed, searches] = await Promise.all([
    prisma.productInteraction.findMany({
      where: { userId, lastAt: { gte: since } },
      orderBy: { lastAt: 'desc' },
      take: HISTORY_ITEMS * 2,
      include: { product: { include: { category: true } } },
    }),
    // Completed transactions where the student received an item (purchase, donation or exchange).
    prisma.transactionRequest.findMany({
      where: { requesterId: userId, status: 'COMPLETED' },
      orderBy: { completedAt: 'desc' },
      take: 20,
      include: { product: { include: { category: true } } },
    }),
    prisma.searchActivity.findMany({ where: { userId }, orderBy: { lastAt: 'desc' }, take: 10 }),
  ]);

  const now = Date.now();
  const decay = (d) => 0.5 ** ((now - new Date(d).getTime()) / 864e5 / HALF_LIFE_DAYS);
  const byProduct = new Map();
  const add = (product, weight) => {
    const cur = byProduct.get(product.id);
    byProduct.set(product.id, { product, weight: (cur?.weight || 0) + weight });
  };
  for (const i of interactions) {
    add(i.product, INTERACTION_WEIGHT[i.interactionType] * (1 + Math.log(i.count)) * decay(i.lastAt));
  }
  for (const r of completed) add(r.product, 5 * decay(r.completedAt));

  const history = [...byProduct.values()]
    .sort((a, b) => b.weight - a.weight)
    .slice(0, HISTORY_ITEMS)
    .map(({ product, weight }) => ({ ...toAiItem(product), weight: Math.min(100, Math.max(0.01, Number(weight.toFixed(3)))) }));

  return {
    history,
    searchTerms: searches.map((s) => s.query),
    interactedIds: new Set(interactions.map((i) => i.productId)),
    requestedIds: new Set(interactions.filter((i) => i.interactionType.endsWith('_REQUEST')).map((i) => i.productId)),
    counts: { interactions: interactions.length, completed: completed.length, searches: searches.length },
  };
};

/**
 * Personalised recommendations for the logged-in student (the id always comes from the token).
 * Returns { personalized:false } when there is not enough activity — the UI then shows the
 * clearly-labelled popular listings instead of pretending they are personal.
 */
export const recommendations = async (user, limit = 12) => {
  const profile = await buildProfile(user.id);
  const base = { algorithm: null, basedOn: profile.counts, products: [] };
  if (!profile.history.length && !profile.searchTerms.length) return { ...base, personalized: false, reason: 'NO_ACTIVITY' };

  const candidates = await prisma.product.findMany({
    where: {
      ...marketplaceBase(user), // ACTIVE only, approved sellers, never the student's own listings
      ...(profile.requestedIds.size ? { id: { notIn: [...profile.requestedIds] } } : {}), // already requested → in My Requests
    },
    include: productInclude,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: CANDIDATE_POOL,
  });
  if (!candidates.length) return { ...base, personalized: false, reason: 'NO_CANDIDATES' };

  const ai = await callAi('POST', '/recommendations', {
    candidates: candidates.map((p) => ({ id: p.id, ...toAiItem(p) })),
    history: profile.history,
    search_terms: profile.searchTerms,
    limit: Math.min(100, limit * 2),
  });
  if (!ai.personalized) return { ...base, personalized: false, reason: 'NO_ACTIVITY' };

  const byId = new Map(candidates.map((p) => [p.id, p]));
  const seen = new Set();
  const ranked = [];
  for (const r of ai.recommendations || []) {
    const p = byId.get(r.id);
    if (!p || seen.has(r.id)) continue; // only known, still-eligible ids; no duplicates
    seen.add(r.id);
    ranked.push({ product: p, score: r.score, reasons: (r.reasons || []).slice(0, 3), viewed: profile.interactedIds.has(r.id) });
  }
  // Things the student has not opened yet come first; already-viewed items stay as a top-up.
  ranked.sort((a, b) => Number(a.viewed) - Number(b.viewed));
  return {
    ...base,
    personalized: ranked.length > 0,
    reason: ranked.length ? null : 'NO_MATCHES',
    algorithm: ai.algorithm,
    products: ranked.slice(0, limit),
  };
};

/**
 * "Popular in your campus" — NOT personalised and labelled as such.
 * Score over the last 30 days: 3 × requests received + distinct students who viewed it;
 * ties broken by recency. Active listings of approved sellers, excluding the viewer's own.
 */
export const popularProducts = async (user, limit = 8) => {
  const since = new Date(Date.now() - 30 * 864e5);
  const pool = await prisma.product.findMany({
    where: marketplaceBase(user),
    include: {
      ...productInclude,
      _count: {
        select: {
          requests: { where: { createdAt: { gte: since } } },
          interactions: { where: { interactionType: 'VIEW', lastAt: { gte: since } } },
        },
      },
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 300,
  });
  return pool
    .map((p, i) => ({ p, score: 3 * p._count.requests + p._count.interactions, i }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit)
    .map(({ p, score }) => ({ product: p, popularity: score }));
};

