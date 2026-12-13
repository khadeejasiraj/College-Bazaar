import { Router } from 'express';
import * as stage4 from '../controllers/stage4.controller.js';
import { uuidParam } from '../validators/common.js';
import * as c from '../controllers/student.controller.js';
import * as products from '../controllers/product.controller.js';
import { approvedStudent } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { profileImageUpload } from '../middleware/upload.js';
import { updateProfileSchema } from '../validators/student.validators.js';
import { myListingsQuerySchema } from '../validators/product.validators.js';

const r = Router();
r.use(approvedStudent);

r.get('/profile', c.getProfile);
r.put('/profile', profileImageUpload, validate(updateProfileSchema), c.updateProfile);
r.get('/my-listings', validate(myListingsQuerySchema, 'query'), products.myListings);
// Module 8: personal dashboard (own data only) and another student's public profile (rating, no contact details).
r.get('/me/dashboard', stage4.myDashboard);
r.get('/:id/public-profile', validate(uuidParam, 'params'), stage4.publicProfile);

export default r;
