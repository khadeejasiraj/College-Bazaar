import { config } from './config/env.js';
import { prisma } from './config/prisma.js';
import { createApp } from './app.js';
import { storageProvider } from './services/storage.service.js';
import { emailDeliveryMode } from './services/email.service.js';
import { initSockets } from './sockets/index.js';

const start = async () => {
  try {
    await prisma.$connect();
    await prisma.$queryRaw`SELECT 1`;
  } catch (err) {
    console.error('❌ Could not connect to PostgreSQL. Check DATABASE_URL and that the server is running.');
    console.error(`   ${err.message.split('\n').find(Boolean)}`);
    process.exit(1);
  }

  const app = createApp();
  const server = app.listen(config.PORT, () => {
    console.log(`✅ College Bazaar API listening on http://localhost:${config.PORT}`);
    console.log(`   Image storage: ${storageProvider}${storageProvider === 'LOCAL' ? ' (set CLOUDINARY_* to use Cloudinary)' : ''}`);
    console.log(`   Password-reset email: ${emailDeliveryMode}`);
    console.log(`   Real-time chat: Socket.IO on the same port`);
    console.log(`   AI service (internal): ${config.AI_SERVICE_URL}`);
  });
  // Module 5: Socket.IO shares the HTTP server (and port) with the REST API.
  const io = initSockets(server);

  const shutdown = async () => {
    io.close();
    server.close();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
};

start();
