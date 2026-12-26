import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';

// Each production build gets an id. It's baked into the client (__BUILD_ID__)
// and written to dist/version.json, which the server reports to every client
// (server/index.js). A phone still running an older build sees the mismatch
// and reloads, or offers to (client/src/hooks/useVersionCheck.js).
const BUILD_ID = Date.now().toString(36);

function writeVersionFile() {
  return {
    name: 'pb-version-file',
    apply: 'build',
    closeBundle() {
      fs.writeFileSync(path.resolve(__dirname, 'dist', 'version.json'), JSON.stringify({ build: BUILD_ID }));
    },
  };
}

export default defineConfig(({ command }) => ({
  plugins: [react(), writeVersionFile()],
  define: {
    __BUILD_ID__: JSON.stringify(command === 'build' ? BUILD_ID : 'dev'),
  },
  base: '/',
  server: {
    host: '0.0.0.0',
    port: 5174,
    proxy: {
      '/api': {
        target: 'http://localhost:3009',
        changeOrigin: true,
      },
      '/auth': {
        target: 'http://localhost:3009',
        changeOrigin: true,
      },
      '/socket.io': {
        target: 'http://localhost:3009',
        changeOrigin: true,
        ws: true,
      },
    },
  },
  build: {
    outDir: 'dist',
  },
}));
