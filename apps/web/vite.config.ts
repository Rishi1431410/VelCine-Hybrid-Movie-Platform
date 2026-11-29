import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  optimizeDeps: {
    include: ['artplayer', 'hls.js', 'shaka-player', 'motion/react', 'lucide-react', 'zod'],
  },
  server: {
    port: 5173,
    host: true,
    allowedHosts: true,
    proxy: {
      '/api/engine': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
        rewrite: (path) => (path === '/api/engine/health' ? '/health' : path),
      },
      '/api/search': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/api/health': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/api/catalog': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/api/providers': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/api/parties': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/ws/party': {
        target: 'ws://127.0.0.1:8080',
        ws: true,
        changeOrigin: true,
      },
      '/api/proxy': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/api/admin': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/api/auth': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/api/reports': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/api/analytics': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/api/ads': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/api/ota': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/api/settings': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/api/live': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
      '/api/ml': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
      },
    },
  },
});
