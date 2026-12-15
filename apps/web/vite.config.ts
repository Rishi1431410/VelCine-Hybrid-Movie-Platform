import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function resolveBridgeTarget(): string {
  if (process.env.BRIDGE_PORT) {
    return `http://127.0.0.1:${process.env.BRIDGE_PORT}`;
  }
  const portFile = path.resolve(__dirname, '..', '..', '.cache', 'bridge-port');
  if (fs.existsSync(portFile)) {
    const raw = fs.readFileSync(portFile, 'utf8').trim();
    if (/^\d+$/.test(raw)) return `http://127.0.0.1:${raw}`;
  }
  return 'http://127.0.0.1:8080';
}

const BRIDGE_HTTP = resolveBridgeTarget();
const BRIDGE_WS = BRIDGE_HTTP.replace(/^http/, 'ws');

export default defineConfig({
  envDir: path.resolve(__dirname, '../..'),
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
        target: BRIDGE_HTTP,
        changeOrigin: true,
      },
      '/api/health': {
        target: BRIDGE_HTTP,
        changeOrigin: true,
      },
      '/api/catalog': {
        target: BRIDGE_HTTP,
        changeOrigin: true,
      },
      '/api/providers': {
        target: BRIDGE_HTTP,
        changeOrigin: true,
      },
      '/api/pets': {
        target: BRIDGE_HTTP,
        changeOrigin: true,
      },
      '/api/parties': {
        target: BRIDGE_HTTP,
        changeOrigin: true,
      },
      '/ws/party': {
        target: BRIDGE_WS,
        ws: true,
        changeOrigin: true,
      },
      '/api/proxy': {
        target: BRIDGE_HTTP,
        changeOrigin: true,
      },
      '/api/admin': {
        target: BRIDGE_HTTP,
        changeOrigin: true,
      },
      '/api/auth': {
        target: BRIDGE_HTTP,
        changeOrigin: true,
      },
      '/api/reports': {
        target: BRIDGE_HTTP,
        changeOrigin: true,
      },
      '/api/analytics': {
        target: BRIDGE_HTTP,
        changeOrigin: true,
      },
      '/api/ads': {
        target: BRIDGE_HTTP,
        changeOrigin: true,
      },
      '/api/ota': {
        target: BRIDGE_HTTP,
        changeOrigin: true,
      },
      '/api/settings': {
        target: BRIDGE_HTTP,
        changeOrigin: true,
      },
      '/api/live': {
        target: BRIDGE_HTTP,
        changeOrigin: true,
      },
      '/api/ml': {
        target: BRIDGE_HTTP,
        changeOrigin: true,
      },
    },
  },
});
