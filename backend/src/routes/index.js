import { Router } from 'express';
import authRoutes from './auth.routes.js';
import studentRoutes from './student.routes.js';
import productRoutes from './product.routes.js';
import adminRoutes from './admin.routes.js';
import marketplaceRoutes from './marketplace.routes.js';
import requestRoutes from './request.routes.js';
import transactionRoutes from './transaction.routes.js';
import conversationRoutes from './conversation.routes.js';
import aiRoutes from './ai.routes.js';
import reportRoutes from './report.routes.js';
import reviewRoutes from './review.routes.js';
import notificationRoutes from './notification.routes.js';
import * as meta from '../controllers/meta.controller.js';

const r = Router();
r.get('/health', meta.health);
r.get('/meta/options', meta.options);
r.use('/auth', authRoutes);
r.use('/students', studentRoutes);
r.use('/products', productRoutes);
r.use('/admin', adminRoutes);
r.use('/marketplace', marketplaceRoutes); // Module 3
r.use('/requests', requestRoutes); // Module 4
r.use('/transactions', transactionRoutes); // Module 4
r.use('/conversations', conversationRoutes); // Module 5 (REST; real-time events use Socket.IO)
r.use('/ai', aiRoutes); // Module 6 (Node → internal Flask AI service)
r.use('/reports', reportRoutes); // Module 7 (admin side lives under /admin)
r.use('/reviews', reviewRoutes); // Module 8
r.use('/notifications', notificationRoutes); // Module 8 (real-time push via Socket.IO)

export default r;
