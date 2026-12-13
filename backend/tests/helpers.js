import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { hashPassword } from '../src/utils/password.js';
import { DEFAULT_CATEGORIES, DEFAULT_DEPARTMENTS } from '../src/config/constants.js';

export const app = createApp();
export const api = () => request(app);
export { prisma };

export const PASSWORD = 'Str0ng!Pass';

// Smallest valid PNG (1×1) and a fake "image" with a PNG mimetype but wrong bytes.
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
export const NOT_AN_IMAGE = Buffer.from('this is definitely not an image file at all');

export const resetDb = async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "Notification","NotificationPreference","AdminAuditLog","Report","Review","PricePrediction","ProductInteraction","SearchActivity","AiModelVersion","Message","ConversationParticipant","Conversation","TransactionStatusHistory","TransactionConfirmation","ExchangeOffer","TransactionRequest","ProductImage","Product","RefreshToken","PasswordResetToken","User","Category","Department","CollegeDomain" RESTART IDENTITY CASCADE',
  );
  await prisma.department.createMany({ data: DEFAULT_DEPARTMENTS.map((name, i) => ({ name, sortOrder: i })) });
  await prisma.category.createMany({ data: DEFAULT_CATEGORIES.map((c, i) => ({ ...c, sortOrder: i })) });
  await prisma.collegeDomain.create({ data: { domain: 'coet.in' } });
};

let n = 0;
export const createUser = async ({ status = 'APPROVED', role = 'STUDENT', mustChangePassword = false, email, departmentId = 1, fullName } = {}) => {
  n += 1;
  return prisma.user.create({
    data: {
      fullName: fullName || `Test User ${n}`,
      email: email || `${role.toLowerCase()}${n}@coet.in`,
      passwordHash: await hashPassword(PASSWORD),
      role,
      verificationStatus: status,
      departmentId: role === 'STUDENT' ? departmentId : null,
      academicYear: role === 'STUDENT' ? 'THIRD_YEAR' : null,
      mustChangePassword,
    },
  });
};

export const loginAs = async (user) => {
  const path = user.role === 'ADMIN' ? '/api/admin/login' : '/api/auth/login';
  const res = await api().post(path).send({ email: user.email, password: PASSWORD });
  if (res.status !== 200) throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.accessToken;
};

export const bearer = (t) => ({ Authorization: `Bearer ${t}` });

export const productFields = (overrides = {}) => ({
  title: 'Engineering Mathematics Textbook',
  description: 'B.S. Grewal, 44th edition, a few pencil marks only.',
  categoryId: '1',
  condition: 'GOOD',
  listingType: 'FOR_SALE',
  sellingPrice: '350',
  originalPrice: '800',
  productAgeMonths: '12',
  pickupDetails: 'Main library entrance',
  ...overrides,
});

/** POST /api/products as multipart with N PNG images. */
export const createProductReq = (token, fields = productFields(), images = 1) => {
  let req = api().post('/api/products').set(bearer(token));
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) req = req.field(k, v);
  for (let i = 0; i < images; i += 1) req = req.attach('images', PNG, { filename: `img${i}.png`, contentType: 'image/png' });
  return req;
};

/**
 * Inserts a product directly (fast fixture for search/transaction tests; the
 * upload path itself is covered by products.test.js). Category by slug.
 */
export const seedProduct = async (seller, overrides = {}) => {
  const { category = 'textbooks-notes', createdAt, ...rest } = overrides;
  const cat = await prisma.category.findUnique({ where: { slug: category } });
  const listingType = rest.listingType || 'FOR_SALE';
  return prisma.product.create({
    data: {
      title: 'Engineering Mathematics Textbook',
      description: 'B.S. Grewal, 44th edition, a few pencil marks only.',
      condition: 'GOOD',
      productAgeMonths: 12,
      sellingPrice: listingType === 'FOR_SALE' ? 350 : listingType === 'FREE_DONATION' ? 0 : null,
      ...rest,
      listingType,
      categoryId: cat.id,
      sellerId: seller.id,
      ...(createdAt ? { createdAt } : {}),
      images: { create: [{ imageUrl: '/uploads/products/test.png', cloudinaryPublicId: 'products/test.png', storageProvider: 'LOCAL', isPrimary: true }] },
    },
  });
};
