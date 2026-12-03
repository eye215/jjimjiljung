import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';

// `import url from './x.glb?inline'` → a data: URI string (for hosts that cannot serve .glb).
const inlineGlb = (): Plugin => ({
  name: 'inline-glb', enforce: 'pre',
  load(id) {
    if (!id.endsWith('.glb?inline')) return null;
    const data = readFileSync(id.slice(0, -'?inline'.length)).toString('base64');
    return `export default "data:model/gltf-binary;base64,${data}";`;
  }
});
// Relative base so the build runs from any HTTPS path (Pages, an artifact, a CDN folder).
export default defineConfig({ base: './', plugins: [inlineGlb()], assetsInclude: ['**/*.glb'], build: { target: 'es2022', chunkSizeWarningLimit: 9000 } });
