import { Router } from 'express';
import * as c from '../controllers/admin.controller.js';
import { adminLogin } from '../controllers/auth.controller.js';
import { adminOnly } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { adminActionLimiter, authLimiter } from '../middleware/rateLimiters.js';
import { uuidParam } from '../validators/common.js';
import {
  adminLoginSchema,
  adminProductListSchema,
  adminReportQuerySchema,
  adminReportUpdateSchema,
  adminReviewQuerySchema,
  analyticsQuerySchema,
  auditQuerySchema,
  deactivateSchema,
  domainSchema,
  domainToggleSchema,
  moderateProductSchema,
  reactivateSchema,
  rejectStudentSchema,
  reviewModerationSchema,
  studentAdminQuerySchema,
  suspendSchema,
} from '../validators/admin.validators.js';

const r = Router();
const idParam = validate(uuidParam, 'params');

r.post('/login', authLimiter, validate(adminLoginSchema), adminLogin);

// Everything below: ADMIN role (read from the database on every request, never from the
// token or the client) + password already changed. Students get 403 FORBIDDEN.
r.use(adminOnly);
r.get('/dashboard', c.dashboard);

// Module 1 + 7 — students (user management)
r.get('/students', validate(studentAdminQuerySchema, 'query'), c.listStudents);
r.get('/students/pending', c.listPending);
r.get('/students/:id', idParam, c.getStudent);
r.patch('/students/:id/approve', idParam, adminActionLimiter, c.approve);
r.patch('/students/:id/reject', idParam, adminActionLimiter, validate(rejectStudentSchema), c.reject);
r.patch('/students/:id/suspend', idParam, adminActionLimiter, validate(suspendSchema), c.suspend);
r.patch('/students/:id/reactivate', idParam, adminActionLimiter, validate(reactivateSchema), c.reactivate);
r.patch('/students/:id/deactivate', idParam, adminActionLimiter, validate(deactivateSchema), c.deactivate);

// Module 2 + 7 — product moderation
r.get('/products', validate(adminProductListSchema, 'query'), c.listProducts);
r.get('/products/:id', idParam, c.getProduct);
r.patch('/products/:id/moderate', idParam, adminActionLimiter, validate(moderateProductSchema), c.moderateProduct);

// Module 7 — reports
r.get('/reports', validate(adminReportQuerySchema, 'query'), c.listReports);
r.get('/reports/:id', idParam, c.getReport);
r.patch('/reports/:id', idParam, adminActionLimiter, validate(adminReportUpdateSchema), c.updateReport);

// Module 8 — review moderation
r.get('/reviews', validate(adminReviewQuerySchema, 'query'), c.listReviews);
r.patch('/reviews/:id/remove', idParam, adminActionLimiter, validate(reviewModerationSchema), c.removeReview);
r.patch('/reviews/:id/restore', idParam, adminActionLimiter, validate(reviewModerationSchema), c.restoreReview);

// Module 7 + 8 — audit trail and analytics
r.get('/audit-logs', validate(auditQuerySchema, 'query'), c.auditLogs);
r.get('/analytics', validate(analyticsQuerySchema, 'query'), c.analytics);

r.get('/domains', c.listDomains);
r.post('/domains', adminActionLimiter, validate(domainSchema), c.addDomain);
r.patch('/domains/:id', adminActionLimiter, validate(domainToggleSchema), c.toggleDomain);

export default r;
