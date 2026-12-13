import { Router } from 'express';
import * as c from '../controllers/product.controller.js';
import { approvedStudent, approvedUser } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { productImagesUpload } from '../middleware/upload.js';
import { uuidParam } from '../validators/common.js';
import {
  createProductSchema,
  myListingsQuerySchema,
  productStatusSchema,
  updateProductSchema,
} from '../validators/product.validators.js';

const r = Router();
const idParam = validate(uuidParam, 'params');

r.post('/', approvedStudent, productImagesUpload, validate(createProductSchema), c.create);
r.get('/', approvedUser, c.list);
r.get('/my-listings', approvedStudent, validate(myListingsQuerySchema, 'query'), c.myListings);
r.get('/:id', approvedUser, idParam, c.getOne);
r.put('/:id', approvedStudent, idParam, productImagesUpload, validate(updateProductSchema), c.update);
r.delete('/:id', approvedStudent, idParam, c.remove);
r.patch('/:id/status', approvedStudent, idParam, validate(productStatusSchema), c.setStatus);

export default r;
