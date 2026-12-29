import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECES, PRESETS, ROAD_HALF, WALL_T, WALL_H, MM, buildTrack } from '../src/track.js';
import { LANE_LAT, WALL, BRIDGE_H } from '../src/sim.js';
import { layoutFromSeq, traverse, collides } from '../src/layout.js';
const mm = u => Math.round(u / MM);

test('타미야 3레인 코스의 실제 치수', () => {
  assert.equal(mm(WALL.DIV_LAT * 2 - WALL.DIV_T), 115);                       // 가운데 레인 안쪽 폭
  assert.equal(mm(ROAD_HALF - WALL.DIV_LAT - WALL.DIV_T / 2), 115);           // 바깥 레인 안쪽 폭
  assert.equal(mm(WALL_H), 50); assert.equal(mm(PIECES.straight.len), 540); assert.equal(mm(PIECES.c45L.R), 540);
  assert.equal(mm(PIECES.up.dh), 110); assert.equal(mm(PIECES.lane.len), 1620);
  assert.ok(Math.abs(LANE_LAT[0] - (WALL.DIV_LAT + ROAD_HALF + WALL.DIV_T / 2) / 2) < 1e-9);
});
test('직선 3칸 타원을 조립하면 공식 조립 크기 306×144cm', () => {
  const S = 'straight', L = 'c45L', tr = buildTrack([S, S, S, L, L, L, L, S, S, S, L, L, L, L]), half = ROAD_HALF + WALL_T;
  const ext = a => (Math.max(...a) - Math.min(...a) + half * 2) / MM / 10;
  assert.ok(tr.closed); assert.ok(Math.abs(ext(tr.X) - 306) < 1.5, ext(tr.X)); assert.ok(Math.abs(ext(tr.Z) - 144) < 1.5, ext(tr.Z));
});
test('추천 코스는 모두 닫히고 스스로 겹치지 않는다', () => {
  for (const [name, seq] of Object.entries(PRESETS)) {
    const ps = layoutFromSeq(seq); assert.ok(traverse(ps).valid, name);
    if (!name.includes('윈터컵')) for (const p of ps) assert.ok(!collides(p, ps), name + ' ' + p.type);      // 윈터컵은 고가 교차가 있는 8자 코스
  }
});
test('고가 밑으로 차(규정 최고 높이 70mm)가 지나갈 수 있다', () => { assert.ok(mm(PIECES.up.dh - WALL.BODY) > 45 + 50); assert.ok(mm(BRIDGE_H) - 8 > 70); });
