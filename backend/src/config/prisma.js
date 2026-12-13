import { PrismaClient } from '@prisma/client';
import { config } from './env.js';

export const prisma = new PrismaClient({
  log: config.isProduction || config.isTest ? ['error'] : ['warn', 'error'],
});
