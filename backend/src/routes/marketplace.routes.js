import { Router } from 'express';
import * as c from '../controllers/marketplace.controller.js';
import { approvedUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { uuidParam } from '../validators/common.js';
import { limitQuerySchema, marketplaceQuerySchema, productIdParam, searchQuerySchema } from '../validators/marketplace.validators.js';

// Module 3: every route requires an authenticated, APPROVED account.
const r = Router();
r.use(approvedUser);

r.get('/products', validate(marketplaceQuerySchema, 'query'), c.products);
r.get('/products/:id', validate(uuidParam, 'params'), c.productDetails);
r.get('/search', validate(searchQuerySchema, 'query'), c.products);
r.get('/categories', c.categories);
r.get('/featured', validate(limitQuerySchema, 'query'), c.featured);
r.get('/recent', validate(limitQuerySchema, 'query'), c.recent);
r.get('/similar/:productId', validate(productIdParam, 'params'), validate(limitQuerySchema, 'query'), c.similar);

export default r;
