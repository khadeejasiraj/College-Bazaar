import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.VITE_DEV_API_TARGET || 'http://localhost:5050';
  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      // Same-origin proxy in development so the httpOnly refresh cookie just works.
      proxy: {
        '/api': target,
        '/uploads': target,
        // Module 5: Socket.IO (WebSocket upgrade) goes to the same Node backend.
        '/socket.io': { target, ws: true },
      },
    },
  };
});
