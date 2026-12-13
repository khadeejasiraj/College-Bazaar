// Module 8 — the authenticated student's own notifications (never anyone else's).
import { Router } from 'express';
import * as c from '../controllers/stage4.controller.js';
import { approvedStudent } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { uuidParam } from '../validators/common.js';
import { notificationQuerySchema, preferencesSchema } from '../validators/stage4.validators.js';

const r = Router();
r.use(approvedStudent);
const idParam = validate(uuidParam, 'params');
r.get('/', validate(notificationQuerySchema, 'query'), c.listNotifications);
r.get('/unread-count', c.unreadCount);
r.get('/preferences', c.getPreferences);
r.patch('/preferences', validate(preferencesSchema), c.updatePreferences);
r.patch('/read-all', c.markAllRead);
r.patch('/:id/read', idParam, c.markRead);
r.delete('/:id', idParam, c.deleteNotification);
export default r;
