import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuto } from '../src/autoquality.js';
const run = (a, ms, sec, idle = true) => { for (let t = 0; t < sec * 1000; t += ms) a.tick(ms, idle); };

test('빠른 휴대폰은 대기 화면에서 보통으로 올라가고 다음 실행에도 이어진다', () => {
  let s = null; const a = createAuto({ mobile: true, seen: null, save: v => { s = v; } }); assert.equal(a.level, 0);
  run(a, 16.7, 12); assert.equal(a.level, 1); run(a, 16.7, 4); assert.deepEqual(s, { ok: true, fail: 0, at: 0 });
  assert.equal(createAuto({ mobile: true, seen: s, save() {} }).level, 1);
});
test('경기 중에는 화질을 올리지 않는다', () => { const a = createAuto({ mobile: true, seen: null, save() {} }); run(a, 16.7, 30, false); assert.equal(a.level, 0); });
test('느린 휴대폰은 낮음에 머문다', () => { const a = createAuto({ mobile: true, seen: null, save() {} }); run(a, 30, 30); assert.equal(a.level, 0); });
test('올렸다가 느려지면 되돌리고, 두 번 실패하면 더 시도하지 않는다', () => {
  let s = null; for (let i = 0; i < 2; i++) { const a = createAuto({ mobile: true, seen: s, save: v => { s = v; } }); run(a, 16.7, 11); assert.equal(a.level, 1); run(a, 28, 15); assert.equal(a.level, 0); run(a, 16.7, 20); assert.equal(a.level, 0); }
  assert.equal(s.fail, 2); const a = createAuto({ mobile: true, seen: s, save() {} }); run(a, 16.7, 30); assert.equal(a.level, 0);
});
test('두 번 실패해도 일주일이 지나면 한 번 더 해 보고, 또 느리면 다시 일주일 쉰다', () => {
  const T = 1798700000000, day = 864e5; let s = { ok: false, fail: 2, at: T }; const open = d => createAuto({ mobile: true, seen: s, save: v => { s = v; }, now: () => T + d * day });
  let a = open(6.9); run(a, 16.7, 30); assert.equal(a.level, 0);
  a = open(7.1); run(a, 16.7, 11); assert.equal(a.level, 1); run(a, 28, 15); assert.equal(a.level, 0); assert.deepEqual(s, { ok: false, fail: 2, at: T + 7.1 * day });
  a = open(10); run(a, 16.7, 30); assert.equal(a.level, 0);
  a = open(14.2); run(a, 16.7, 16); assert.equal(a.level, 1); assert.equal(s.ok, true); assert.equal(open(15).level, 1);
});
test('PC 는 높음에서 시작해 느리면 내려가고, 한 번 튄 프레임에는 그대로다', () => {
  const a = createAuto({ mobile: false, seen: null, save() {} }); run(a, 16.7, 8); a.tick(300, false); run(a, 16.7, 3); assert.equal(a.level, 2); run(a, 45, 12, false); assert.ok(a.level < 2);
});
