import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECES, WAVE, MM, LANE_PITCH, WALL_H, WALL_T, REVERSE, stepPiece } from '../src/track.js';
import { laneBridgeLift, laneBridgeE, LANE_PROF } from '../src/sim.js';
import { laneChangerMesh, groundLat, bridgeLat, sharedWallTop, DECK } from '../src/lanechanger.js';
const mm = u => u / MM, near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} ≠ ${b}`);
const LEN = PIECES.lane.len, mesh = laneChangerMesh(t => ({ x: t * LEN, y: 0, z: 0, tx: 1, tz: 0 }), LEN);     // 왼쪽(+lat) = -z

test('웨이브: 한쪽으로 42mm 불룩하고 양 끝은 앞뒤 부품과 이어진다', () => {
  const zs = stepPiece('wave', 0, 0, 0, 0), z = zs.samples.map(p => p.z);
  near(mm(Math.max(...z)), 42, 0.5); assert.ok(Math.min(...z) >= 0); near(mm(PIECES.wave.len), 540, 0.01); near(mm(WAVE.amp), 42, 0.01);
  near(z[0], 0, 1e-9); near(zs.end.z, 0, 1e-9);
  const back = stepPiece('waveL', 0, 0, 0, 0).samples.map(p => p.z);        // 반대로 지나면 반대쪽으로 불룩
  assert.equal(REVERSE.wave, 'waveL'); z.slice(1).forEach((v, i) => near(back[back.length - 1 - i], -v, 1e-9));
});
test('레인체인저: 지상은 가운데 540mm 에서만 휘고 고가는 27° 로 건넌다', () => {
  near(groundLat(0.33), LANE_PITCH / 2, 1e-6); near(groundLat(0.67), -LANE_PITCH / 2, 1e-6);
  near(bridgeLat(0), -LANE_PITCH, 1e-9); near(bridgeLat(1), LANE_PITCH, 1e-9);
  near(Math.atan(2 * LANE_PITCH * (laneBridgeE(0.501) - laneBridgeE(0.499)) / (0.002 * LEN)) * 180 / Math.PI, 27, 1.5);
});
test('레인체인저: 고가가 겹쳐 지나는 곳에서 지상 벽을 뚫지 않는다', () => {
  for (let t = 0; t <= 1; t += 0.002) {
    const under = laneBridgeLift(t) - DECK, b = bridgeLat(t), hw = LANE_PITCH / 2 + WALL_T / 2;
    for (const [d, top] of [[0, WALL_H], [LANE_PITCH, t > 0.5 ? sharedWallTop(t) : WALL_H], [-LANE_PITCH, t < 0.5 ? sharedWallTop(t) : WALL_H]]) {
      const w = groundLat(t) + d; if (t <= LANE_PROF.bA || t >= LANE_PROF.bB || Math.abs(w - b) >= hw + WALL_T / 2) continue;
      assert.ok(under > top, `t=${t.toFixed(3)} 벽 ${top} 밑면 ${under}`);
    }
  }
});
test('레인체인저: 같은 평면에 같은 쪽을 보는 면이 겹치지 않는다 (반짝임 방지)', () => {
  const faces = [];
  for (const g of [mesh.ground, mesh.bridge]) for (let i = 0; i < g.idx.length; i += 3) {
    const v = [0, 1, 2].map(k => g.pos.slice(g.idx[i + k] * 3, g.idx[i + k] * 3 + 3)), a = v[1].map((q, k) => q - v[0][k]), b = v[2].map((q, k) => q - v[0][k]);
    const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...n); if (l < 1e-4) continue;
    faces.push({ v, n: n.map(q => q / l), c: [0, 1, 2].map(k => (v[0][k] + v[1][k] + v[2][k]) / 3) });
  }
  assert.ok(faces.length < 3000, '삼각형 ' + faces.length);
  let bad = 0;
  for (let i = 0; i < faces.length; i++) for (let j = 0; j < faces.length; j++) {
    if (i === j) continue; const A = faces[i], B = faces[j];
    if (Math.abs(A.c[0] - B.c[0]) > 4 || A.n[0] * B.n[0] + A.n[1] * B.n[1] + A.n[2] * B.n[2] < 0.999) continue;
    const d = A.c.map((q, k) => q - B.v[0][k]); if (Math.abs(d[0] * B.n[0] + d[1] * B.n[1] + d[2] * B.n[2]) > 0.004) continue;
    let ins = true;                                                      // A 의 중심이 B 삼각형 안쪽인가
    for (let k = 0; k < 3; k++) { const p = B.v[k], q = B.v[(k + 1) % 3], e = q.map((x, m) => x - p[m]), w = A.c.map((x, m) => x - p[m]); const cr = [e[1] * w[2] - e[2] * w[1], e[2] * w[0] - e[0] * w[2], e[0] * w[1] - e[1] * w[0]]; if (cr[0] * B.n[0] + cr[1] * B.n[1] + cr[2] * B.n[2] <= 1e-6) ins = false; }
    if (ins) { if (!bad++) console.log(A.c, A.n, B.c); }
  }
  assert.equal(bad, 0);
});
test('레인체인저: 바닥은 위를, 밑면은 아래를 본다 (뒷면 생략이 안전하다)', () => {
  for (const g of [mesh.ground, mesh.bridge]) {
    const [a, b, c] = [0, 1, 2].map(k => g.pos.slice(g.idx[k] * 3, g.idx[k] * 3 + 3));
    assert.ok((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0);
  }
});
