// Module 7 — students report listings and other students. (Reviews are reported via /reviews/:id/report.)
import { Router } from 'express';
import * as c from '../controllers/stage4.controller.js';
import { approvedStudent } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { reportLimiter } from '../middleware/rateLimiters.js';
import { createReportSchema, pageQuerySchema } from '../validators/stage4.validators.js';

const r = Router();
r.use(approvedStudent);
r.post('/', reportLimiter, validate(createReportSchema), c.createReport);
r.get('/my-reports', validate(pageQuerySchema, 'query'), c.myReports);
export default r;
