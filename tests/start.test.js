import test from 'node:test';
import assert from 'node:assert/strict';
import { greenDelay, botReaction, judge, readGo, readFalse, readyState, LEAD, READY_MAX, nextSeed, setGo, advanceCar } from '../src/start.js';
import { makeCar } from '../src/sim.js';
import { buildTrack, PRESETS } from '../src/track.js';
import { KIT_PRESETS } from '../src/parts.js';

const tr = buildTrack(PRESETS['점프 서킷']), make = () => makeCar({ kit: KIT_PRESETS[4].kit, seed: 5 }, 0, 'a', 0);
/** fps 와 출발 값 도착 시점을 바꿔 가며 완주 기록을 구한다 */
function race({ fps, arrive, go = 300, first = null }) {
  const c = make(); if (first != null) setGo(c, first, make);
  let t = 0; while (!c.finished && t < 400) { t += 3 / fps; if (t >= arrive * 3) setGo(c, go, make); advanceCar(c, tr, t, 3, 60, null); }
  return [c.finishTime, c.crashes, c.bestLap];
}
test('프레임 속도와 출발 값 도착 시점이 달라도 기록이 같다', () => {
  const a = race({ fps: 60, arrive: 0 });
  assert.ok(a[0] > 0);
  for (const o of [{ fps: 30, arrive: 0 }, { fps: 144, arrive: 0.7 }, { fps: 60, arrive: 2 }]) assert.deepEqual(race(o), a);
});
test('다른 값으로 달리던 차도 뒤늦게 받은 값으로 다시 계산된다', () => {
  assert.deepEqual(race({ fps: 60, arrive: 4, first: 1000 }), race({ fps: 60, arrive: 0 }));
});
test('늦게 놓은 만큼 기록이 늦다', () => {
  const d = race({ fps: 60, arrive: 0, go: 900 })[0] - race({ fps: 60, arrive: 0, go: 100 })[0];
  assert.ok(Math.abs(d - 0.8 * 3) < 0.02, String(d));
});
test('판정', () => {
  assert.equal(judge(-1).r, null); assert.equal(judge(-1).grade, 'false'); assert.equal(judge(180).grade, 'perfect');
  assert.equal(judge(300).grade, 'good'); assert.equal(judge(5000).r, 5000); assert.equal(judge(5000).grade, 'slow'); assert.equal(judge(0).r, 0);
});
test('지난 경기의 값·이상한 값은 무시', () => {
  assert.equal(readGo({ go: { s: 1, r: 200 } }, 2), null); assert.equal(readGo({ go: { s: 2, r: 200 } }, 2), 200);
  assert.equal(readGo({ go: { s: 2, r: 'x' } }, 2), null); assert.equal(readGo({}, 2), null); assert.equal(readGo({ go: { s: 2, r: -500 } }, 2), 0);
});
test('신호 대기와 봇 반응은 범위 안에서 시드마다 다르다', () => {
  const g = new Set(), b = new Set();
  for (let s = 1; s < 200; s++) { const x = greenDelay(s * 99991), y = botReaction(s * 7919); assert.ok(x >= 0.6 && x <= 1.8); assert.ok(y >= 200 && y <= 550); g.add(x.toFixed(2)); b.add(y); }
  assert.ok(g.size > 60 && b.size > 60);
});
test('놓지 않으면 차는 계속 출발하지 않는다', () => {
  const c = make(); for (let t = 0; t < 900; t += 0.05) advanceCar(c, tr, t, 3, 60, null);
  assert.ok(c.t == null); assert.equal(c.s, make().s); assert.equal(readGo({ go: { s: 2, r: 95000 } }, 2), 95000);
});
test('부정 출발: 이번 판의 것만 읽고, 이미 다음 판으로 넘어간 사람이 있으면 따라간다', () => {
  assert.deepEqual(readFalse([{ uid: 'c', go: { s: 6, f: 1 } }, { uid: 'a', name: 'A', go: { s: 7, f: 1 } }], 7), { uid: 'a', name: 'A' });
  assert.equal(readFalse([{ uid: 'c', go: { s: 6, f: 1 } }, { go: null }, { go: { s: 7, r: 300, p: 1 } }], 7), null);
  assert.equal(readFalse([{ uid: 'b', name: 'B', go: { s: nextSeed(7), p: 5 } }], 7).uid, 'b');
});
test('출발 준비: 모두 누르면 시작, 안 누르는 사람이 있으면 15초 뒤 시작', () => {
  const p = (t, s = 7) => ({ go: { s, p: t } }), idle = { go: null }, bot = { bot: true };
  assert.equal(readyState([p(1000), bot], 7, 1000).at, 1000);                           // 혼자(봇 제외)면 바로
  assert.deepEqual(readyState([p(1000), idle], 7, 9000), { n: 1, all: 2, at: null });
  assert.equal(readyState([p(1000), p(4000)], 7, 4100).at, 4000 + LEAD); assert.equal(readyState([p(4000), { go: { s: 7, r: 200, p: 1000 } }], 7, 9999).at, 4000 + LEAD);
  assert.equal(readyState([p(1000), idle], 7, 1000 + READY_MAX).at, 1000 + READY_MAX); assert.equal(readyState([p(1000), p(1000 + READY_MAX)], 7, 99999).at, 1000 + READY_MAX);
  assert.equal(readyState([p(1000, 6)], 7, 5000).at, null); assert.equal(readyState([], 7, 5000).all, 0);      // 지난 판의 준비는 무시
});
test('다시 하는 판은 시드가 달라지고 되풀이되지 않는다', () => {
  let s = 12345; const seen = new Set([s]), g = new Set(); for (let i = 0; i < 200; i++) { s = nextSeed(s); assert.ok(!seen.has(s)); seen.add(s); g.add(greenDelay(s).toFixed(2)); } assert.ok(g.size > 60);
});
