import test from 'node:test';
import assert from 'node:assert/strict';
import { fitDistance, ROOM_EL } from '../src/roomcam.js';
/** 실제로 투영해 화면에서 차지하는 최대 비율을 잰다 */
function extent(pts, dir, d, tanY, aspect) {
  const c = dir.map(v => v * d), hl = Math.hypot(dir[0], dir[2]), r = [dir[2] / hl, 0, -dir[0] / hl], u = [dir[1] * r[2], dir[2] * r[0] - dir[0] * r[2], -dir[1] * r[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let w = 0, h = 0; for (const p of pts) { const q = p.map((v, i) => v - c[i]), z = -dot(q, dir); assert.ok(z > 0); w = Math.max(w, Math.abs(dot(q, r)) / z / tanY / aspect); h = Math.max(h, Math.abs(dot(q, u)) / z / tanY); } return [w, h];
}
test('어느 방향·화면 비율에서도 트랙이 정한 크기에 딱 맞게 들어온다', () => {
  const pts = [[-120, 0, -40], [120, 0, -40], [120, 14, 40], [-120, 0, 40]], tanY = Math.tan(55 / 114.59);
  for (const aspect of [.46, 1, 1.8, 2.2]) for (let az = 0; az < 6.3; az += .7) {
    const dir = [Math.sin(az) * Math.cos(ROOM_EL), Math.sin(ROOM_EL), Math.cos(az) * Math.cos(ROOM_EL)], [w, h] = extent(pts, dir, fitDistance(pts, dir, tanY, aspect, .7, .6), tanY, aspect);
    assert.ok(w < .7001 && h < .6001); assert.ok(w > .699 || h > .599);
  }
});
