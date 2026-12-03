import { defineConfig } from 'vite';
// Relative base so the build runs from any HTTPS path (Pages, an artifact, a CDN folder).
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 900 } });
