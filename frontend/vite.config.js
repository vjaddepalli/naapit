import { defineConfig } from 'vite';

export default defineConfig({
  server: { proxy: { '/api': process.env.NAAPIT_API_TARGET || 'http://127.0.0.1:8080' } },
  preview: { proxy: { '/api': process.env.NAAPIT_API_TARGET || 'http://127.0.0.1:8080' } },
});
