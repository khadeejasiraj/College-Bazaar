// Module 8 — reviews after COMPLETED transactions.
import { Router } from 'express';
import * as c from '../controllers/stage4.controller.js';
import { approvedStudent, approvedUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { reportLimiter, reviewLimiter } from '../middleware/rateLimiters.js';
import { uuidParam } from '../validators/common.js';
import {
  createReviewSchema,
  myReviewsQuerySchema,
  pageQuerySchema,
  reportReviewSchema,
  transactionIdParam,
  userIdParam,
} from '../validators/stage4.validators.js';

const r = Router();
r.post('/', approvedStudent, reviewLimiter, validate(createReviewSchema), c.createReview);
r.get('/mine', approvedStudent, validate(myReviewsQuerySchema, 'query'), c.myReviews);
r.get('/user/:userId', approvedUser, validate(userIdParam, 'params'), validate(pageQuerySchema, 'query'), c.userReviews);
r.get('/transaction/:transactionId', approvedUser, validate(transactionIdParam, 'params'), c.transactionReviews);
r.post('/:id/report', approvedStudent, validate(uuidParam, 'params'), reportLimiter, validate(reportReviewSchema), c.reportReview);
export default r;
