// 구글 광고(AdMob) 부품을 공식 저장소에서 android/ads-maven 으로 받아 둔다. 자바의 인터넷 연결이 막힌 PC 에서도 --offline 으로 빌드할 수 있게 한다.
//   node ads-lib.mjs                      처음 한 번 (필요한 것만 받는다)
//   node ads-lib.mjs 그룹:이름:버전 …      빌드가 더 달라고 한 것을 추가로 받는다
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = resolve(dirname(fileURLToPath(import.meta.url)), 'android/ads-maven'), CACHE = resolve(homedir(), '.gradle/caches/modules-2/files-2.1');
const REPOS = ['https://dl.google.com/dl/android/maven2/', 'https://repo1.maven.org/maven2/'];
const ADS = readFileSync(resolve(OUT, '../variables.gradle'), 'utf8').match(/playServicesAdsVersion = '([^']+)'/)[1];
const dir = m => `${m.g.replaceAll('.', '/')}/${m.a}/${m.v}/${m.a}-${m.v}`;
let bytes = 0;
/** 받아서 SHA-1 을 확인하고 저장한다. 없으면 null */
async function take(m, ext) {
  const to = resolve(OUT, dir(m) + '.' + ext); if (existsSync(to)) return readFileSync(to);
  for (const r of REPOS) {
    const res = await fetch(r + dir(m) + '.' + ext); if (!res.ok) continue;
    const b = Buffer.from(await res.arrayBuffer()), sum = await fetch(r + dir(m) + '.' + ext + '.sha1');
    if (!sum.ok || (await sum.text()).trim().slice(0, 40) !== createHash('sha1').update(b).digest('hex')) throw new Error('파일 검사값이 다릅니다: ' + dir(m) + '.' + ext);
    mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, b); bytes += b.length; return b;
  }
  return null;
}
// 빌드가 버전을 맞추면서 고르는 것들 (그레이들 저장소에 설명만 있고 본체가 없던 것)
const EXTRA = ['androidx.appcompat:appcompat-resources:1.7.1', 'androidx.fragment:fragment:1.8.9', 'androidx.lifecycle:lifecycle-service:2.6.2', 'androidx.webkit:webkit:1.14.0', 'com.google.errorprone:error_prone_annotations:2.11.0', 'com.google.j2objc:j2objc-annotations:1.3', 'org.checkerframework:checker-qual:3.12.0'];
const newer = (a, b) => { const x = a.split(/[.-]/), y = b.split(/[.-]/); for (let i = 0; i < Math.max(x.length, y.length); i++) { const p = +x[i] || 0, q = +y[i] || 0; if (p !== q) return p > q; } return false; };
const parse = s => { const [g, a, v] = s.split(':'); return { g, a, v }; }, more = process.argv.slice(2);
const queue = more.length ? more.map(parse) : [parse('com.google.android.gms:play-services-ads:' + ADS), ...EXTRA.map(e => ({ ...parse(e), must: true }))], seen = new Set(), best = new Map();
while (queue.length) {
  const m = queue.pop(), id = `${m.g}:${m.a}:${m.v}`; if (!m.v || m.v.includes('$') || seen.has(id)) continue; seen.add(id);
  if (!more.length && !m.must && existsSync(resolve(CACHE, m.g, m.a, m.v))) continue;    // 그레이들이 이미 아는 버전 (본체가 없으면 빌드가 알려 준다)
  const pom = await take(m, 'pom'); if (!pom) { console.log('찾지 못함:', id); continue; }
  const x = pom.toString(); if (x.includes('published-with-gradle-metadata')) await take(m, 'module');
  const tag = (s, t) => (s.match(new RegExp(`<${t}>\\s*(.*?)\\s*</${t}>`, 's')) || [])[1], ext = (tag(x, 'packaging') || 'jar').replace('bundle', 'jar');
  if (ext !== 'pom' && (!best.has(m.g + m.a) || newer(m.v, best.get(m.g + m.a).m.v))) best.set(m.g + m.a, { m, ext });
  const parent = x.match(/<parent>(.*?)<\/parent>/s); if (parent) queue.push({ g: tag(parent[1], 'groupId'), a: tag(parent[1], 'artifactId'), v: tag(parent[1], 'version') });
  for (const [, d] of x.replace(/<dependencyManagement>.*?<\/dependencyManagement>/gs, '').matchAll(/<dependency>(.*?)<\/dependency>/gs)) {
    if (/<scope>(test|provided)</.test(d) || /<optional>true</.test(d)) continue;
    if (!more.length && !m.must) queue.push({ g: tag(d, 'groupId'), a: tag(d, 'artifactId'), v: (tag(d, 'version') || '').replace(/[[\]]/g, '') });
  }
}
for (const { m, ext } of best.values()) { if (await take(m, ext)) console.log('받음', m.a, m.v); }
console.log(`새로 받은 용량 ${(bytes / 1e6).toFixed(1)}MB`);
