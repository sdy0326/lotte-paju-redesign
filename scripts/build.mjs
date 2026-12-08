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
// 글꼴: Noto Sans CJK KR(OFL)에서 사이트에 쓰는 글자만 잘라 낸 파일을 CSS 안에 넣는다.
// 외부 글꼴 서버를 쓰지 않으므로 어디에 올려도 같은 글꼴로 보인다. 글자를 새로 쓰면 scripts/subset_fonts.py 를 다시 돌린다.
let fonts = '';
for (const w of [400, 500, 700, 900]) {
  const b64 = (await readFile(path.join(root, `web-src/fonts/noto-kr-${w}.woff`))).toString('base64');
  fonts += `@font-face{font-family:"LC Sans";font-weight:${w};font-style:normal;font-display:swap;src:url(data:font/woff;base64,${b64}) format("woff")}\n`;
}
const css = fonts + await readFile(path.join(root, 'web-src/styles.css'), 'utf8');
const template = await readFile(path.join(root, 'web-src/index.template.html'), 'utf8');
const html = template.replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
await writeFile(path.join(root, 'web/index.html'), html);
console.log(`web/index.html ${(html.length / 1024).toFixed(0)} KB`);
