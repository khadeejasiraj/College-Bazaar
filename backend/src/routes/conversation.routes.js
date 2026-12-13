import { Router } from 'express';
import * as c from '../controllers/chat.controller.js';
import { approvedStudent } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { uuidParam } from '../validators/common.js';
import {
  conversationListQuerySchema,
  messagesQuerySchema,
  muteSchema,
  sendMessageSchema,
  startConversationSchema,
} from '../validators/chat.validators.js';

// Module 5: only APPROVED students can chat. Participation is checked per conversation in chat.service.js.
const r = Router();
r.use(approvedStudent);
const idParam = validate(uuidParam, 'params');

r.post('/', validate(startConversationSchema), c.start);
r.get('/', validate(conversationListQuerySchema, 'query'), c.list);
r.get('/unread-count', c.unread);
r.get('/:id', idParam, c.getOne);
r.get('/:id/messages', idParam, validate(messagesQuerySchema, 'query'), c.messages);
r.post('/:id/messages', idParam, validate(sendMessageSchema), c.send);
r.patch('/:id/read', idParam, c.markRead);
r.patch('/:id/mute', idParam, validate(muteSchema), c.mute);
r.delete('/:id', idParam, c.hide);

export default r;
