import { Router } from 'express';
import * as c from '../controllers/request.controller.js';
import { approvedStudent } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { requestLimiter } from '../middleware/rateLimiters.js';
import { uuidParam } from '../validators/common.js';
import {
  cancelSchema,
  donationRequestSchema,
  exchangeRequestSchema,
  purchaseRequestSchema,
  requestListQuerySchema,
  respondSchema,
} from '../validators/request.validators.js';

// Module 4: only APPROVED students take part in transactions (admins cannot).
const r = Router();
r.use(approvedStudent);
const idParam = validate(uuidParam, 'params');

r.post('/purchase', requestLimiter, validate(purchaseRequestSchema), c.createPurchase);
r.post('/exchange', requestLimiter, validate(exchangeRequestSchema), c.createExchange);
r.post('/donation', requestLimiter, validate(donationRequestSchema), c.createDonation);

r.get('/my-requests', validate(requestListQuerySchema, 'query'), c.myRequests);
r.get('/incoming', validate(requestListQuerySchema, 'query'), c.incoming);
r.get('/summary', c.summary);
r.get('/:id', idParam, c.getOne);

r.patch('/:id/accept', idParam, validate(respondSchema), c.accept);
r.patch('/:id/reject', idParam, validate(respondSchema), c.reject);
r.patch('/:id/cancel', idParam, validate(cancelSchema), c.cancel);
r.post('/:id/confirm-handover', idParam, c.confirmHandover);

export default r;
