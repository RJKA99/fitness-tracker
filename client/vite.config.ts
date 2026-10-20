import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  define: {
    // Lets the running app detect a new deploy and reload itself — see the
    // visibilitychange check in App.tsx. Empty string locally (no Vercel env).
    __COMMIT_SHA__: JSON.stringify(process.env.VERCEL_GIT_COMMIT_SHA ?? ''),
  },
  server: {
    proxy: {
      '^/api/': 'http://localhost:4000',
    },
  },
});
