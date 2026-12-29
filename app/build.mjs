// 웹 코드를 앱용으로 묶는다 → www/. 인터넷에서 받던 three.js · Firebase · 글꼴을 모두 앱 안에 넣는다. 웹 쪽 파일은 고치지 않는다.
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const APP = dirname(fileURLToPath(import.meta.url)), WEB = resolve(APP, '..'), OUT = resolve(APP, 'www');
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });

const local = { name: 'local', setup(b) {
  const from = path => b.resolve(path, { kind: 'import-statement', resolveDir: APP, pluginData: 1 });      // pluginData 1 = 이미 한 번 거른 것(다시 거르면 끝없이 돈다)
  b.onResolve({ filter: /^https:\/\/www\.gstatic\.com\/firebasejs\// }, a => from('firebase/' + a.path.match(/firebase-(\w+)\.js$/)[1]));
  b.onResolve({ filter: /^three(\/addons\/.*)?$/ }, a => (a.pluginData === 1 || a.resolveDir.startsWith(resolve(APP, 'node_modules')) ? null : from(a.path === 'three' ? 'three' : a.path.replace('three/addons/', 'three/examples/jsm/'))));
  b.onResolve({ filter: /^https?:/ }, a => ({ errors: [{ text: '앱에 넣지 못한 외부 파일: ' + a.path }] }));
} };
await build({ entryPoints: { app: resolve(APP, 'native-entry.js') }, outdir: resolve(OUT, 'js'), bundle: true, splitting: true, format: 'esm', minify: true, target: 'chrome100', plugins: [local], logLevel: 'warning' });
await build({ stdin: { contents: "@import '@fontsource-variable/noto-sans-kr/wght.css';", loader: 'css', resolveDir: APP }, outfile: resolve(OUT, 'font/font.css'), bundle: true, minify: true, loader: { '.woff2': 'file' }, assetNames: '[name]-[hash]', logLevel: 'warning' });
const css = resolve(OUT, 'font/font.css'); writeFileSync(css, readFileSync(css, 'utf8').replaceAll('Noto Sans KR Variable', 'Noto Sans KR'));

let html = readFileSync(resolve(WEB, 'index.html'), 'utf8'); const swap = (re, to) => { if (!re.test(html)) throw new Error('index.html 에서 찾지 못함: ' + re); html = html.replace(re, to); };
swap(/<link rel="preconnect"[\s\S]*?<link rel="stylesheet" href="https:\/\/fonts[^>]*>/, '<link rel="stylesheet" href="font/font.css">');
swap(/<!-- 링크 미리보기\(OG\) -->[\s\S]*?(?=<style>)/, '');
swap(/<script type="importmap">[\s\S]*?<\/script>\s*<script type="module"[^>]*><\/script>/, '<script type="module" src="js/app.js"></script>');
// 불러오는 동안 빈 화면 대신 보여 줄 안내(앱에만). 다 불러오면 native-entry.js 가 지운다
swap(/<body[^>]*>/, m => m + `<div id="boot" style="position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#9ad0ff;color:#0a143c;font:700 17px sans-serif"><img src="boot.png" alt="" style="width:min(62vw,300px)">미니카를 준비하고 있어요…</div>`);
const left = html.match(/(src|href)="https?:[^"]*"/g); if (left) throw new Error('외부 주소가 남았습니다: ' + left);
writeFileSync(resolve(OUT, 'index.html'), html);
cpSync(resolve(APP, 'android/app/src/main/res/drawable-nodpi/splash_car.png'), resolve(OUT, 'boot.png'));
cpSync(resolve(WEB, 'privacy.html'), resolve(OUT, 'privacy.html'));
cpSync(resolve(WEB, 'assets/sounds'), resolve(OUT, 'assets/sounds'), { recursive: true });
console.log('www 준비 완료');
