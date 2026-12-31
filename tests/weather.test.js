import test from 'node:test';
import assert from 'node:assert/strict';
import { rainsAround, skyAt, firstRain } from '../src/weather.js';
const T0 = 1798700000000, DAYS = 20;
test('비와 비 사이는 30초~2분, 한 번에 40초~1분 30초', () => {
  const all = new Map(); for (let ms = T0; ms < T0 + DAYS * 864e5; ms += 100e3) for (const r of rainsAround(ms)) all.set(r[0], r);
  const list = [...all.values()].sort((a, b) => a[0] - b[0]), gaps = list.slice(1).map((r, i) => r[0] - list[i][1]), len = list.map(r => r[1] - r[0]), sum = a => a.reduce((x, y) => x + y, 0);
  assert.ok(Math.min(...gaps) >= 30e3 && Math.max(...gaps) <= 120e3, Math.min(...gaps) + '~' + Math.max(...gaps)); assert.ok(Math.min(...gaps) < 36e3 && Math.max(...gaps) > 114e3); assert.ok(Math.min(...len) >= 40e3 && Math.max(...len) <= 90e3);
  const share = sum(len) / (sum(len) + sum(gaps)); assert.ok(share > .44 && share < .49, String(share));
});
test('지금 내리는 비와 앞으로 10분 동안의 비를 빠짐없이 준다', () => { for (let ms = T0; ms < T0 + 864e5; ms += 7777) { const r = rainsAround(ms); assert.ok(r[0][1] <= ms); assert.ok(r[11][1] > ms + 1290e3); } });
test('흐려지고 개는 것이 끊기지 않고 이어진다', () => {
  let p = skyAt(T0); for (let ms = T0 + 100; ms < T0 + 36e5; ms += 100) { const q = skyAt(ms); for (const k of ['cloud', 'drop', 'wet', 'bow']) assert.ok(q[k] >= 0 && q[k] <= 1 && Math.abs(q[k] - p[k]) < .03, k + ' ' + ms); if (q.drop > 0) assert.ok(q.cloud > .5 && q.bow < .1); p = q; }
});
test('비가 그칠 때마다 무지개가 떴다가 사라진다', () => {
  for (let ms = T0; ms < T0 + 864e5; ms += 220e3) { const [, e] = rainsAround(ms)[2]; let top = 0; for (let t = e; t < e + 40e3; t += 500) top = Math.max(top, skyAt(t).bow); assert.ok(top > .15, String(top)); assert.ok(skyAt(e).bow === 0 && skyAt(e + 40e3).bow < .01); }
});
test('언제 들어와도 첫 비는 10초~1분 사이에 시작되고, 그다음부터는 모두와 같은 비다', () => {
  for (let t0 = T0; t0 < T0 + 864e5; t0 += 3331) {
    const [a, ...rest] = firstRain(rainsAround(t0), t0), all = rainsAround(t0); assert.ok(a[0] >= t0 + 10e3 && a[0] <= t0 + 60e3 && a[1] - a[0] >= 20e3 && a[1] - a[0] <= 90e3, (a[0] - t0) + ' ' + (a[1] - a[0]));
    const gap = rest[0][0] - a[1]; assert.ok(gap >= 30e3 && gap <= 120e3, '간격 ' + gap); for (const r of rest) assert.ok(all.some(q => q[0] === r[0] && q[1] === r[1]));
  }
  const t0 = T0, first = firstRain(rainsAround(t0), t0)[0]; for (let ms = t0; ms < first[1]; ms += 5e3) assert.deepEqual(firstRain(rainsAround(ms), t0)[0], first);      // 시간이 흘러도 첫 비가 바뀌지 않는다
  for (let k = 0; k < 40; k++) { const t = T0 + k * 7919, once = firstRain(rainsAround(t), t); for (let ms = t; ms < t + 600e3; ms += 1000) assert.deepEqual(skyAt(ms, firstRain(rainsAround(ms), t)), skyAt(ms, once)); }
});
