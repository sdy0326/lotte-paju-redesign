/* web-src/ 를 묶어 web/index.html 파일 하나로 만든다 (CSS 와 JS 를 안에 넣는다).
   파일 하나라서 서버 없이 열어도 되고, 그대로 다른 곳에 올려도 된다. */
import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = await build({
  entryPoints: [path.join(root, 'web-src/main.tsx')],
  bundle: true, minify: true, write: false, format: 'iife', target: 'es2019',
  jsx: 'automatic', legalComments: 'none',
  define: { 'process.env.NODE_ENV': '"production"' },
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = await readFile(path.join(root, 'web-src/styles.css'), 'utf8');
const template = await readFile(path.join(root, 'web-src/index.template.html'), 'utf8');
const html = template.replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
await writeFile(path.join(root, 'web/index.html'), html);
console.log(`web/index.html ${(html.length / 1024).toFixed(0)} KB`);
