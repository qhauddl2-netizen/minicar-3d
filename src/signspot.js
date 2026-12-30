// 트랙 옆 현수막을 세울 자리 고르기 (three.js 의존 없음). 트랙과 겹치지 않고, 아기가 드나드는 길도 막지 않는다.
import { sampleAt, ROAD_HALF } from './track.js';

export const SIGN_HALF = 20.2, KID_CLEAR = 8;                 // 가운데에서 기둥 바깥까지 · 아기 몸(팔 벌린 폭)과 기둥 받침이 닿지 않는 거리
const OFF = ROAD_HALF + 24.7, WALK = 1e3;                     // 트랙 중심에서 띄우는 거리 · 아기 길은 펜스까지 곧게 이어진다

const ptSeg = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(ax + dx * t - px, az + dz * t - pz); };
/** 현수막과 아기 길(자리에서 바깥으로 곧게 뻗은 선) 사이의 거리. 서로 엇갈리면 0 */
export function signGap(sign, sp) {
  const tx = Math.cos(sign.yaw) * SIGN_HALF, tz = -Math.sin(sign.yaw) * SIGN_HALF, a = [sign.x - tx, sign.z - tz], b = [sign.x + tx, sign.z + tz], c = [sp.x, sp.z], d = [sp.x + sp.nx * WALK, sp.z + sp.nz * WALK];
  const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return 0;
  return Math.min(ptSeg(...a, ...c, ...d), ptSeg(...b, ...c, ...d), ptSeg(...c, ...a, ...b), ptSeg(...d, ...a, ...b));
}
export const signClear = (sign, spots) => spots.every(sp => signGap(sign, sp) >= KID_CLEAR);

/** 출발선 근처부터 트랙을 따라가며, 트랙 바깥쪽으로 띄운 자리 중 다른 구간과 spots(아기 자리)의 길에 걸리지 않는 곳을 고른다. 없으면 null */
export function findSignSpot(tr, spots = []) {
  let cx = 0, cz = 0; for (let i = 0; i < tr.n; i++) { cx += tr.X[i]; cz += tr.Z[i]; } cx /= tr.n; cz /= tr.n;
  const clear = (x, z) => { let mn = 1e9; for (let i = 0; i < tr.n; i += 2) mn = Math.min(mn, Math.hypot(tr.X[i] - x, tr.Z[i] - z)); return mn; };
  for (let s = 6; s < tr.Ltot; s += 5) {
    const p = sampleAt(tr, s); if (isNaN(p.h)) continue;
    const nx = p.tz, nz = -p.tx, out = Math.sign((p.x - cx) * nx + (p.z - cz) * nz) || 1;
    for (const sg of [out, -out]) {
      const x = p.x + nx * sg * OFF, z = p.z + nz * sg * OFF, spot = { x, z, yaw: Math.atan2(-p.tz, p.tx), y: 0 };
      if (Math.min(clear(x, z), clear(x + p.tx * SIGN_HALF, z + p.tz * SIGN_HALF), clear(x - p.tx * SIGN_HALF, z - p.tz * SIGN_HALF)) >= 18 && signClear(spot, spots)) return spot;
    }
  }
  return null;
}
