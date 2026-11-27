/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // dev only: `docker run -p 8765:8000 …speech` then `npm run dev`
  server: { port: 8080, proxy: { '/api': 'http://127.0.0.1:8765' } },
  preview: { port: 8080 },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
