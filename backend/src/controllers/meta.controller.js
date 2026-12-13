import { prisma } from '../config/prisma.js';
import { config } from '../config/env.js';
import { sendSuccess } from '../utils/response.js';
import { ACADEMIC_YEARS, ALLOWED_IMAGE_MIME, LISTING_TYPES, PRODUCT_AGE_BUCKETS, PRODUCT_CONDITIONS, SORT_OPTIONS } from '../config/constants.js';
import { storageProvider } from '../services/storage.service.js';
import { emailDeliveryMode } from '../services/email.service.js';
import { getAllowedDomains } from '../services/domain.service.js';

/** Public option lists used by forms. */
export const options = async (_req, res) => {
  const [departments, categories, domains] = await Promise.all([
    prisma.department.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: { id: true, name: true } }),
    prisma.category.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: { id: true, name: true, slug: true, description: true } }),
    getAllowedDomains(),
  ]);
  return sendSuccess(res, {
    data: {
      departments,
      categories,
      academicYears: ACADEMIC_YEARS,
      conditions: PRODUCT_CONDITIONS,
      listingTypes: LISTING_TYPES,
      sortOptions: SORT_OPTIONS,
      productAgeBuckets: PRODUCT_AGE_BUCKETS.map(({ value, label }) => ({ value, label })),
      collegeDomains: domains,
      uploads: {
        maxProductImages: config.MAX_PRODUCT_IMAGES,
        maxImageSizeMb: config.MAX_IMAGE_SIZE_MB,
        allowedTypes: ALLOWED_IMAGE_MIME,
        storage: storageProvider,
      },
      emailDelivery: emailDeliveryMode,
    },
  });
};

export const health = async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  return sendSuccess(res, { data: { status: 'ok', database: 'connected', time: new Date().toISOString() } });
};
