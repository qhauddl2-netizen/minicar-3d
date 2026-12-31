import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { createDirector, LINES } from '../src/caster.js';

const L = { low: { p: 1, ttl: 500, cool: 5000, say: ['a'] }, mid: { p: 5, ttl: 1000, cool: 0, say: ['b', 'c'] }, top: { p: 9, ttl: 1000, cool: 0, say: ['d'] }, none: { p: 9, ttl: 1000, cool: 0, say: [] } };
const dur = () => 1000;

test('목록에 있는 말은 파일이 있고, 쓰지 않는 파일은 없다', () => {
  const ids = Object.values(LINES).flatMap(l => l.say), dir = new URL('../assets/sounds/caster/', import.meta.url);
  for (const id of ids) assert.ok(existsSync(new URL(id + '.mp3', dir)), id);
  assert.deepEqual(readdirSync(dir).map(f => f.replace('.mp3', '')).filter(f => !ids.includes(f)), []);
});
test('여러 상황이 겹치면 중요한 것부터 말하고, 말하는 동안에는 겹치지 않는다', () => {
  const d = createDirector(L); d.offer('mid', 0); d.offer('top', 0);
  assert.equal(d.tick(0, dur).id, 'd'); assert.equal(d.tick(500, dur), null); assert.equal(d.tick(1000, dur), null);      // 바로 붙여 말하지 않는다(350ms)
});
test('늦은 말은 버린다', () => {
  const d = createDirector(L); d.offer('top', 0); d.tick(0, dur); d.offer('low', 100); assert.equal(d.tick(5000, dur), null);
});
test('calm 이 있는 말은 한동안 조용한 뒤에만 한다', () => {
  const d = createDirector({ ...L, idle: { p: 3, ttl: 100, cool: 0, calm: 800, say: ['e'] } }); d.offer('mid', 0); d.tick(0, dur);
  d.offer('idle', 1500); assert.equal(d.tick(1500, dur), null); d.offer('idle', 1800); assert.equal(d.tick(1800, dur).id, 'e');
});
test('출발·골인만 하던 말을 끊는다. 거의 끝났거나 덜 급하면 끝까지 기다린다', () => {
  const f = createDirector({ ...L, kid: { p: 7, ttl: 1500, cool: 0, say: ['k'] } }); f.offer('low', 0); f.tick(0, dur); f.offer('kid', 100); assert.equal(f.tick(100, dur), null); assert.equal(f.tick(1100, dur).cut, false);
  const d = createDirector(L); d.offer('mid', 0); d.tick(0, dur); d.offer('top', 300); assert.deepEqual(d.tick(300, dur), { key: 'top', id: 'd', cut: true });
  const e = createDirector(L); e.offer('mid', 0); e.tick(0, dur); e.offer('top', 900); assert.equal(e.tick(900, dur), null); assert.equal(e.tick(1100, dur).cut, false);
});
test('골인 직전에는 골인만 받는다', () => {
  const d = createDirector(L); d.offer('mid', 0); d.hold = true; d.offer('low', 0); assert.equal(d.tick(0, dur), null); d.offer('top', 10); assert.equal(d.tick(10, dur).id, 'd');
  d.hold = false; d.offer('mid', 2000); assert.ok(d.tick(2000, dur));
});
test('같은 말을 연달아 하지 않고 돌아가며 한다', () => {
  const d = createDirector(L), said = []; for (let i = 0; i < 4; i++) { d.offer('mid', i * 3000); said.push(d.tick(i * 3000, dur).id); }
  assert.deepEqual(said, ['b', 'c', 'b', 'c']);
});
test('같은 상황은 cool 동안 다시 말하지 않고, 새 경기에서는 다시 말한다', () => {
  const d = createDirector(L); d.offer('low', 0); assert.ok(d.tick(0, dur)); d.offer('low', 4000); assert.equal(d.tick(4000, dur), null);
  d.reset(); d.offer('low', 4100); assert.ok(d.tick(4100, dur));
});
test('녹음이 없거나 아직 받지 못한 말은 조용히 넘어간다', () => {
  const d = createDirector(L); d.offer('none', 0); d.offer('모름', 0); assert.equal(d.tick(0, dur), null);
  d.offer('mid', 0); assert.equal(d.tick(0, () => 0), null); assert.equal(d.speaking, false); assert.equal(d.tick(200, dur).id, 'b');
});
