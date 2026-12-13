import { Router } from 'express';
import * as c from '../controllers/request.controller.js';
import { approvedStudent } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { historyQuerySchema } from '../validators/request.validators.js';

const r = Router();
r.get('/history', approvedStudent, validate(historyQuerySchema, 'query'), c.history);

export default r;
