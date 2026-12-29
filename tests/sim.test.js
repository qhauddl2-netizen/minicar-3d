import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCar, stepCar, launchSpeed, LANE_LAT, LEAN_OUT } from '../src/sim.js';
import { buildTrack, PRESETS } from '../src/track.js';
import { KIT_PRESETS, DEFAULT_KIT, deriveSpec } from '../src/parts.js';

const H = 1 / 120;
function run(seq, kit, lane = 1, seed = 7, limit = 300) {
  const tr = buildTrack(seq), c = makeCar({ kit, seed }, LANE_LAT[lane], '', 0), log = [];
  c.v = launchSpeed(c, tr); let t = 0, maxLean = 0;
  while (!c.finished && t < limit) { t += H; stepCar(c, tr, H, t, 3); maxLean = Math.max(maxLean, c.lean); c.events.forEach(e => log.push(e.type)); }
  return { c, log, maxLean };
}
const FAST = { ...DEFAULT_KIT, motor: 'mach', gear: 'g35', bearing: 'b620', tire: 'hard', dia: 'd31' };

test('같은 시드면 코스아웃까지 완전히 같은 결과', () => {
  const pick = r => JSON.stringify([r.c.finishTime, r.c.crashes, r.c.c, r.log]);
  const a = run(PRESETS['입문 오벌'], FAST);
  assert.ok(a.c.crashes > 0, '코스아웃이 있어야 의미 있는 비교');
  assert.equal(pick(a), pick(run(PRESETS['입문 오벌'], FAST)));
});
test('추천 코스 전부에서 기본 세팅이 코스아웃 없이 완주한다', () => {
  for (const [name, seq] of Object.entries(PRESETS)) for (let l = 0; l < 3; l++) { const r = run(seq, DEFAULT_KIT, l); assert.ok(r.c.finished, name); assert.equal(r.c.crashes, 0, name); }
});
test('한계를 넘으면 기운 뒤에 코스아웃한다 (즉시 아님)', () => {
  const r = run(PRESETS['입문 오벌'], FAST);
  assert.ok(r.log.includes('lift')); assert.ok(r.log.indexOf('lift') < r.log.indexOf('flyoff')); assert.ok(r.maxLean > LEAN_OUT * 0.8);
});
test('한계를 조금 넘으면 기울었다가 버텨 낸다', () => {
  let saves = 0;
  for (const seq of Object.values(PRESETS)) for (const p of KIT_PRESETS) for (let s = 1; s < 5; s++) saves += run(seq, p.kit, 1, s).log.filter(e => e === 'save').length;
  assert.ok(saves > 0);
});
test('점프 중 앞이 숙여지고 착지한다', () => {
  const tr = buildTrack(PRESETS['점프 서킷']), c = makeCar({ kit: KIT_PRESETS[1].kit, seed: 3 }, 0, '', 0); c.v = 20;
  let up = null, end = null;
  for (let t = 0; t < 60 && end == null; t += H) { stepCar(c, tr, H, t, 3); if (c.state === 'air') { up ??= c.pitch; end = null; c._p = c.pitch; } else if (up != null) end = c._p; }
  assert.ok(up > 0.1); assert.ok(end < up);
});
test('센 모터가 배터리를 더 빨리 쓴다', () => {
  const m = run(PRESETS['슬로프 챌린지'], KIT_PRESETS[4].kit).c, n = run(PRESETS['슬로프 챌린지'], KIT_PRESETS[1].kit).c;
  assert.ok(m.sag / m.finishTime > n.sag / n.finishTime); assert.ok(m.sag < 0.12); assert.ok(n.charge < 1 && n.charge > 0);
});
test('댐퍼는 차체가 기우는 것을 억제한다', () => {
  assert.ok(deriveSpec({ ...DEFAULT_KIT, damper: 'rotary' }).rollDamp > deriveSpec(DEFAULT_KIT).rollDamp);
});
