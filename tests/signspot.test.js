import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack, PRESETS } from '../src/track.js';
import { kidSpots, planKids } from '../src/kids.js';
import { findSignSpot, signGap, signClear, SIGN_HALF, KID_CLEAR } from '../src/signspot.js';

test('현수막이 아기가 드나드는 길을 막지 않는다', () => {
  for (const [name, seq] of Object.entries(PRESETS)) for (let r = 0; r < seq.length; r++) {
    const tr = buildTrack([...seq.slice(r), ...seq.slice(0, r)]), at = findSignSpot(tr, kidSpots(tr)); assert.ok(at, `${name} ${r}`);
    // 실제로 걸어 보며 기둥과 천에서 떨어진 거리를 잰다
    for (let seed = 1; seed <= 3; seed++) for (const sp of planKids(tr, seed, 3).spots) for (let d = 0; d < 400; d += 1) {
      const dx = sp.x + sp.nx * d - at.x, dz = sp.z + sp.nz * d - at.z, u = dx * Math.cos(at.yaw) - dz * Math.sin(at.yaw), w = dx * Math.sin(at.yaw) + dz * Math.cos(at.yaw);
      assert.ok(Math.hypot(Math.max(0, Math.abs(u) - SIGN_HALF), w) >= KID_CLEAR - 1e-6, `${name} ${r}`);
    }
  }
});
test('길을 가로막은 현수막을 알아본다', () => {
  const sp = { x: 0, z: 0, nx: 0, nz: 1 };
  assert.equal(signGap({ x: 5, z: 40, yaw: 0 }, sp), 0); assert.ok(Math.abs(signGap({ x: SIGN_HALF + 3, z: 40, yaw: 0 }, sp) - 3) < 1e-9);
  assert.ok(signClear({ x: SIGN_HALF + 9, z: 40, yaw: 0 }, [sp])); assert.ok(!signClear({ x: SIGN_HALF + 3, z: 40, yaw: 0 }, [sp]));
});
