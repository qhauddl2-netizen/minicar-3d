import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack, PRESETS, sampleAt } from '../src/track.js';
import { makeCar, LANE_LAT, TIME_SCALE } from '../src/sim.js';
import { setGo, advanceCar } from '../src/start.js';
import { planKids, kidSpots, visitOut, KIDS } from '../src/kids.js';
import { KIT_PRESETS } from '../src/parts.js';

const race = (tr, plan, l, kit, seed, step = 0.05, go = 250) => {
  const c = makeCar({ kit, seed }, LANE_LAT[l], 'x', 0), ev = []; c.kids = plan; setGo(c, go);
  for (let t = 0; t < 900 && !c.finished; t += step) advanceCar(c, tr, t, 3, 1e6, x => x.events.forEach(e => ev.push(e.type)));
  return { c, ev };
};
test('추천 코스마다 아기 3명이 바닥 구간에 떨어져 선다', () => {
  for (const [name, seq] of Object.entries(PRESETS)) {
    const tr = buildTrack(seq); assert.ok(kidSpots(tr).length >= KIDS, name);
    for (let seed = 1; seed < 40; seed++) { const p = planKids(tr, seed, 3); assert.equal(new Set(p.spots.map(s => s.s)).size, KIDS, name); p.spots.forEach(s => assert.ok(Math.abs(sampleAt(tr, s.s).h) < 0.05)); }
  }
});
test('시드가 같으면 계획도 같고, 다르면 달라진다', () => {
  const tr = buildTrack(PRESETS['입문 오벌']); assert.deepEqual(planKids(tr, 7, 3), planKids(tr, 7, 3)); assert.notDeepEqual(planKids(tr, 7, 3), planKids(tr, 8, 3));
});
test('아기에게 닿으면 느려지거나 이탈해 다시 출발하고, 모두 완주한다', () => {
  let slow = 0, out = 0, n = 0;
  for (const seq of Object.values(PRESETS)) { const tr = buildTrack(seq); for (let seed = 1; seed <= 6; seed++) { const plan = planKids(tr, seed * 991, 3); for (let l = 0; l < 3; l++) {
    const { c, ev } = race(tr, plan, l, KIT_PRESETS[1].kit, seed); assert.ok(c.finished); n++; slow += ev.filter(e => e === 'kidslow').length; out += ev.filter(e => e === 'kidout').length;
  } } }
  console.log(`# 차 ${n}대: 감속 ${slow} · 이탈 ${out} · 한 대당 ${((slow + out) / n).toFixed(2)}번`);
  assert.ok(slow > 0 && out > 0); assert.ok((slow + out) / n > 0.2 && (slow + out) / n < 1.6);
});
test('화면 갱신 속도나 소식이 늦은 정도가 달라도 결과가 같다', () => {
  const tr = buildTrack(PRESETS['점프 서킷']);
  for (let seed = 1; seed <= 8; seed++) { const plan = planKids(tr, seed, 3), a = race(tr, plan, seed % 3, KIT_PRESETS[1].kit, seed, 0.02), b = race(tr, plan, seed % 3, KIT_PRESETS[1].kit, seed, 0.31); assert.equal(a.c.finishTime, b.c.finishTime); assert.deepEqual(a.ev, b.ev);
    const make = () => makeCar({ kit: KIT_PRESETS[1].kit, seed }, LANE_LAT[seed % 3], 'x', 0), c = make(); c.kids = plan; setGo(c, 900); advanceCar(c, tr, 30, 3, 1e6); setGo(c, 250, make); advanceCar(c, tr, 900, 3, 1e6); assert.equal(c.finishTime, a.c.finishTime); }
});
test('들어왔다가 나간다', () => { const tr = buildTrack(PRESETS['입문 오벌']), p = planKids(tr, 3, 3), v = p.visits[0]; assert.ok(visitOut(p, v, v.t - TIME_SCALE) > 20); assert.ok(Math.abs(visitOut(p, v, v.t + 0.1)) < 5); assert.ok(visitOut(p, v, v.t + v.stay + TIME_SCALE * 2) > 40); });
test('비가 내리면 바로 돌아서고, 오는 동안에는 나오지 않고, 그치면 다시 나온다', () => {
  const tr = buildTrack(PRESETS['챔피언 서킷']), p = planKids(tr, 7, 3), v = p.visits[0], mid = v.t + v.stay / 2, stand = visitOut(p, v, mid);
  p.wet = [[mid, mid + 1]]; assert.equal(visitOut(p, v, mid), stand); assert.ok(visitOut(p, v, mid + 1) > stand + 15); assert.ok(visitOut(p, v, mid + 2) > visitOut(p, v, mid + 1));      // 서 있다가 돌아선다
  p.wet = [[v.t - 3, v.t + 50]]; const a = visitOut(p, v, v.t - 3); assert.ok(Math.abs(visitOut(p, v, v.t - 2.99) - a) < 1); assert.ok(visitOut(p, v, v.t) > a);      // 걸어오다가 돌아선다
  p.wet = [[-50, 1e4]]; for (const q of p.visits) for (let t = 0; t < 200; t++) assert.equal(visitOut(p, q, t), Infinity);
  p.wet = [[-9, -4], [mid, mid + 1]]; assert.equal(visitOut(p, v, mid), stand); assert.ok(visitOut(p, v, mid + 1) > stand + 15);      // 비가 두 번 와도 겹치는 비에만 돌아선다
  const last = p.visits.at(-1); p.wet = [[-50, last.t - 17]]; assert.ok(Math.abs(visitOut(p, last, last.t)) < 20); assert.equal(visitOut(p, v, v.t), Infinity);      // 그친 뒤의 난입은 그대로
});
test('비가 끼어들어도 다시 계산한 결과가 같다', () => {
  const tr = buildTrack(PRESETS['챔피언 서킷']); for (let seed = 1; seed <= 8; seed++) { const plan = planKids(tr, seed, 3); plan.wet = [[plan.visits[1].t + .3, plan.visits[1].t + 2], [plan.visits[3].t - 5, 1e9]]; const a = race(tr, plan, seed % 3, KIT_PRESETS[1].kit, seed, 0.02), b = race(tr, plan, seed % 3, KIT_PRESETS[1].kit, seed, 0.31); assert.equal(a.c.finishTime, b.c.finishTime); assert.deepEqual(a.ev, b.ev); }
});
