// Module 8 — analytics. Every number is computed from PostgreSQL rows at request
// time (no cached or sample figures). Time buckets use APP_TIMEZONE so a "day"
// means a day on campus, not a UTC day.
import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { config } from '../config/env.js';
import { ratingSummary, pendingReviews } from './review.service.js';
import { unreadCount } from './notification.service.js';
import { unreadSummary } from './chat.service.js';

export const RANGES = {
  '7d': { days: 7, unit: 'day' },
  '30d': { days: 30, unit: 'day' },
  '90d': { days: 90, unit: 'week' },
  all: { days: null, unit: 'month' },
};

const TZ = config.APP_TIMEZONE;
const local = (col) => Prisma.sql`((${Prisma.raw(col)} AT TIME ZONE 'UTC') AT TIME ZONE ${TZ})`;

/** Start of the range as a local timestamp (first day 00:00) — or the first record ever for "all". */
const startLocal = (days) =>
  days
    ? Prisma.sql`(date_trunc('day', now() AT TIME ZONE ${TZ}) - make_interval(days => ${days - 1}::int))`
    : Prisma.sql`date_trunc('day', COALESCE(
        (SELECT min(m) FROM (SELECT min("createdAt") AS m FROM "User" WHERE "role" = 'STUDENT'
                             UNION ALL SELECT min("createdAt") FROM "Product") x) AT TIME ZONE 'UTC' AT TIME ZONE ${TZ},
        now() AT TIME ZONE ${TZ}))`;

/**
 * Zero-filled time series: one row per bucket from the start of the range to now.
 * `table`/`col`/`where` are fixed identifiers from this file — never user input.
 */
const series = async (range, table, col, where = Prisma.empty) => {
  const { days, unit } = RANGES[range];
  const step = `1 ${unit}`;
  const rows = await prisma.$queryRaw`
    WITH s AS (SELECT ${startLocal(days)} AS start),
    g AS (
      SELECT generate_series(date_trunc(${unit}, s.start), date_trunc(${unit}, now() AT TIME ZONE ${TZ}), ${step}::interval) AS b FROM s
    ),
    d AS (
      SELECT date_trunc(${unit}, ${local(`t."${col}"`)}) AS b, count(*)::int AS n
      FROM ${Prisma.raw(`"${table}"`)} t, s
      WHERE t."${Prisma.raw(col)}" IS NOT NULL AND ${local(`t."${col}"`)} >= s.start ${where}
      GROUP BY 1
    )
    SELECT to_char(g.b, 'YYYY-MM-DD') AS bucket, COALESCE(d.n, 0)::int AS count
    FROM g LEFT JOIN d ON d.b = g.b
    ORDER BY g.b`;
  return rows.map((r) => ({ bucket: r.bucket, count: Number(r.count) }));
};

/** UTC instant where the range starts (null = all time). */
const sinceInstant = async (range) => {
  const { days } = RANGES[range];
  if (!days) return null;
  const [row] = await prisma.$queryRaw`SELECT (${startLocal(days)} AT TIME ZONE ${TZ}) AS since`;
  return row.since;
};

export const adminAnalytics = async (range = '30d') => {
  const since = await sinceInstant(range);
  const created = since ? { createdAt: { gte: since } } : {};
  const sinceSql = since ? Prisma.sql`AND x."createdAt" >= ${since}` : Prisma.empty;

  const [
    totalListings,
    activeListings,
    donationListings,
    completedTransactions,
    requestsByType,
    newStudents,
    reportsSubmitted,
    reviewAgg,
    categories,
    departments,
    listingSeries,
    transactionSeries,
    requestSeries,
    registrationSeries,
  ] = await Promise.all([
    prisma.product.count({ where: created }),
    prisma.product.count({ where: { status: 'ACTIVE' } }),
    prisma.product.count({ where: { ...created, listingType: 'FREE_DONATION' } }),
    prisma.transactionRequest.count({ where: { status: 'COMPLETED', ...(since ? { completedAt: { gte: since } } : {}) } }),
    prisma.transactionRequest.groupBy({ by: ['requestType'], where: created, _count: { _all: true } }),
    prisma.user.count({ where: { role: 'STUDENT', ...created } }),
    prisma.report.count({ where: created }),
    prisma.review.aggregate({ where: { status: 'VISIBLE', ...created }, _avg: { rating: true }, _count: { _all: true } }),
    prisma.$queryRaw`
      SELECT * FROM (SELECT c.name, c."sortOrder",
             (SELECT count(*) FROM "Product" x WHERE x."categoryId" = c.id ${sinceSql})::int AS listings,
             (SELECT count(*) FROM "TransactionRequest" x JOIN "Product" p ON p.id = x."productId"
               WHERE p."categoryId" = c.id ${sinceSql})::int AS requests
      FROM "Category" c) q ORDER BY q.listings + q.requests DESC, q.listings DESC, q."sortOrder"`,
    prisma.$queryRaw`
      SELECT * FROM (SELECT d.name, d."sortOrder",
             (SELECT count(*) FROM "Product" x JOIN "User" u ON u.id = x."sellerId" WHERE u."departmentId" = d.id ${sinceSql})::int AS listings,
             (SELECT count(*) FROM "TransactionRequest" x JOIN "User" u ON u.id = x."requesterId" WHERE u."departmentId" = d.id ${sinceSql})::int AS requests,
             (SELECT count(*) FROM "User" u WHERE u."departmentId" = d.id AND u."role" = 'STUDENT' AND u."verificationStatus" = 'APPROVED')::int AS students
      FROM "Department" d) q ORDER BY q.listings + q.requests DESC, q.students DESC, q."sortOrder"`,
    series(range, 'Product', 'createdAt'),
    series(range, 'TransactionRequest', 'completedAt', Prisma.sql`AND t."status" = 'COMPLETED'`),
    series(range, 'TransactionRequest', 'createdAt'),
    series(range, 'User', 'createdAt', Prisma.sql`AND t."role" = 'STUDENT'`),
  ]);
  const byType = Object.fromEntries(requestsByType.map((r) => [r.requestType, r._count._all]));
  const num = (rows) =>
    rows.map(({ sortOrder: _s, ...r }) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'bigint' ? Number(v) : v])));
  return {
    range,
    since,
    bucket: RANGES[range].unit,
    timezone: TZ,
    summary: {
      totalListings,
      activeListings,
      donationListings,
      completedTransactions,
      purchaseRequests: byType.PURCHASE || 0,
      exchangeRequests: byType.EXCHANGE || 0,
      donationRequests: byType.DONATION || 0,
      newStudents,
      reportsSubmitted,
      reviews: reviewAgg._count._all,
      averageRating: reviewAgg._avg.rating === null ? null : Math.round(reviewAgg._avg.rating * 10) / 10,
    },
    categories: num(categories),
    departments: num(departments),
    series: { listings: listingSeries, transactions: transactionSeries, requests: requestSeries, registrations: registrationSeries },
  };
};

// ─── Personal dashboard (Module 8.6) — reuses existing tables, no copies ───
export const studentDashboard = async (user) => {
  const id = user.id;
  const party = { OR: [{ requesterId: id }, { sellerId: id }] };
  const [listings, completed, sentPending, inProgress, receivedPending, rating, unread, chat, toReview] = await Promise.all([
    prisma.product.groupBy({ by: ['status'], where: { sellerId: id }, _count: { _all: true } }),
    prisma.transactionRequest.count({ where: { ...party, status: 'COMPLETED' } }),
    prisma.transactionRequest.count({ where: { requesterId: id, status: 'PENDING' } }),
    prisma.transactionRequest.count({ where: { ...party, status: 'ACCEPTED' } }),
    prisma.transactionRequest.count({ where: { sellerId: id, status: 'PENDING' } }),
    ratingSummary(id),
    unreadCount(id),
    unreadSummary(user),
    pendingReviews(id, { limit: 50 }),
  ]);
  const byStatus = { ACTIVE: 0, SOLD: 0, ARCHIVED: 0, DONATED: 0, EXCHANGED: 0 };
  for (const r of listings) byStatus[r.status] = r._count._all;
  return {
    listings: { ...byStatus, total: Object.values(byStatus).reduce((a, b) => a + b, 0) },
    completedTransactions: completed,
    pendingRequestsSent: sentPending,
    receivedRequestsPending: receivedPending,
    dealsInProgress: inProgress,
    rating: { average: rating.average, count: rating.count },
    unreadNotifications: unread,
    unreadConversations: chat.unreadConversations,
    reviewsToWrite: toReview.length,
  };
};
