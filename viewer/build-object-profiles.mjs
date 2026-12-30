import { writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const { outputFiles } = await build({
  stdin: {
    contents: "export { CELESTIAL_REGISTRY } from './celestial-registry.mjs';",
    resolveDir: import.meta.dirname,
  },
  bundle: true,
  format: 'esm',
  define: { 'import.meta.url': JSON.stringify(import.meta.url) },
  write: false,
  minify: true,
});
const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64');
const { CELESTIAL_REGISTRY } = await import(moduleUrl);
const profiles = [...CELESTIAL_REGISTRY.values()].filter(item => item.category !== 'planet');
await writeFile(new URL('../ORBIT/assets/object-profiles.json', import.meta.url), JSON.stringify(profiles) + '\n');
