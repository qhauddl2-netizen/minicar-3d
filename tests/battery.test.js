import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCar, LANE_LAT } from '../src/sim.js';
import { setGo, advanceCar, readBatt } from '../src/start.js';
import { buildTrack, PRESETS } from '../src/track.js';
import { KIT_PRESETS } from '../src/parts.js';
import { CELLS, EMPTY, battMul, readBattery, settle, canCharge, charge, addBolt, quit, level } from '../src/battery.js';

const tr = buildTrack(PRESETS['점프 서킷']), kit = KIT_PRESETS[2].kit;
function race(charge, seed = 5) {
  const make = () => makeCar({ kit, seed }, LANE_LAT[1], '', 0), c = make(), log = []; setGo(c, 300, make, charge);
  for (let t = 0; t < 600 && !c.finished; t += 0.5) advanceCar(c, tr, t, 3, 1e6, x => x.events.forEach(e => log.push(e.type)));
  return { c, log };
}
test('배터리가 적을수록 눈에 띄게 느리다', () => {
  const full = race(1).c, two = race(0.4).c, last = race(0.2).c;
  assert.ok(two.finishTime > full.finishTime * 1.15); assert.ok(last.finishTime > two.finishTime * 1.05); assert.ok(last.maxV < full.maxV * 0.8);
  assert.equal(battMul(1), 1); assert.ok(battMul(0.1) < 0.72);
});
test('모터·코스와 상관없이 한 판에 한 칸을 쓰고, 마지막 한 칸으로도 끝까지 간다', () => {
  for (const seq of Object.values(PRESETS)) for (const p of KIT_PRESETS) for (const q of [1, 0.2]) {
    const T = buildTrack(seq), c = makeCar({ kit: p.kit, seed: 3 }, 0, '', 0); setGo(c, 0, null, q); for (let t = 0; t < 300 && !c.finished; t += 1) advanceCar(c, T, t, 3, 1e6, null);
    assert.ok(c.finished); assert.ok(Math.abs(c.charge - Math.max(EMPTY, q - 1 / CELLS)) < 0.005);
  }
});
test('다 쓴 배터리는 1% 에서 멈추고, 아주 느리지만 어떤 코스·부품으로도 완주한다', () => {
  const { c, log } = race(0), last = race(0.2).c; assert.equal(c.charge, EMPTY); assert.equal(log.filter(e => e === 'empty').length, 1); assert.ok(c.finishTime > last.finishTime * 1.8);
  for (const seq of Object.values(PRESETS)) for (const p of KIT_PRESETS) {
    const T = buildTrack(seq), k = makeCar({ kit: p.kit, seed: 3 }, 0, '', 0); setGo(k, 0, null, EMPTY); for (let t = 0; t < 900 && !k.finished; t += 1) advanceCar(k, T, t, 3, 1e6, null); assert.ok(k.finished, p.name + ' ' + seq.length);
  }
});
test('늦게 받은 배터리 값으로도 모든 접속자가 같은 결과를 본다', () => {
  const make = () => makeCar({ kit, seed: 5 }, LANE_LAT[1], '', 0), a = race(0.42).c, b = make();
  setGo(b, 900, make, 1); advanceCar(b, tr, 12, 3, 1e6, null); setGo(b, 300, make, readBatt({ go: { s: 7, r: 300, b: 420 } }, 7)); advanceCar(b, tr, a.t, 3, 1e6, null);
  assert.equal(b.finishTime, a.finishTime); assert.equal(b.s, a.s); assert.equal(b.charge, a.charge);
});
test('방 데이터의 배터리: 없거나 지난 판이면 가득, 이상한 값은 범위 안으로', () => {
  assert.equal(readBatt({ go: { s: 1, r: 5 } }, 1), 1); assert.equal(readBatt({ go: { s: 2, b: 100 } }, 1), 1); assert.equal(readBatt(null, 1), 1);
  assert.equal(readBatt({ go: { s: 1, b: -5 } }, 1), EMPTY); assert.equal(readBatt({ go: { s: 1, b: 9999 } }, 1), 1);
});
test('1등은 번개 1개, 1등이 아니면 없다', () => {
  const q = { c: 5, z: 7, s: 2 }; assert.deepEqual(settle(q, { first: true }), { c: 4, z: 8, s: 2 }); assert.deepEqual(settle(q), { c: 4, z: 7, s: 2 });
});
test('혼자서는 5판을 완주할 때마다 번개 1개', () => {
  let q = readBattery(null); assert.deepEqual(q, { c: CELLS, z: 0, s: 0 });
  for (let i = 1; i <= 4; i++) { q = settle(q, { solo: true }); assert.deepEqual(q, { c: 5 - i, z: 0, s: i }); }
  q = settle(q, { solo: true }); assert.deepEqual(q, { c: 0, z: 1, s: 0 }); assert.equal(level(q), EMPTY); assert.deepEqual(charge(q), { c: CELLS, z: 0, s: 0 });
});
test('충전은 번개 1개를 쓰고, 번개는 제한 없이 모인다', () => {
  let q = readBattery(null); for (let i = 0; i < 50; i++) q = addBolt(q); assert.equal(q.z, 50); assert.ok(!canCharge(q)); assert.deepEqual(charge(q), q);
  assert.deepEqual(charge({ c: 2, z: 50, s: 3 }), { c: CELLS, z: 49, s: 3 }); assert.ok(!canCharge({ c: 0, z: 0, s: 0 })); assert.equal(readBattery({ c: 3, z: 1234 }).z, 1234);
});
test('중간에 나가면 한 칸만 줄고 번개와 혼자 달린 횟수는 그대로', () => { assert.deepEqual(quit({ c: 4, z: 2, s: 3 }), { c: 3, z: 2, s: 3 }); assert.deepEqual(quit({ c: 0, z: 0, s: 0 }), { c: 0, z: 0, s: 0 }); });
test('이상한 저장값은 범위 안으로', () => { assert.deepEqual(readBattery({ c: 'x', z: -3, s: 99 }), { c: CELLS, z: 0, s: 4 }); assert.deepEqual(readBattery({ c: 1, z: 5 }), { c: 1, z: 5, s: 0 }); });
