// 아기 난입: 관중석의 아기들이 경기 중에 트랙으로 아장아장 들어온다 (three.js 의존 없음).
// 언제·어디로·어느 레인에 들어오는지는 판의 시드와 코스로만 정해지고, 부딪힘도 차마다 자기 시계로 따로 판정한다.
// 그래서 다른 사람의 출발을 늦게 받아 다시 계산해도 모든 접속자에서 결과가 같다.
import { sampleAt, ROAD_HALF } from './track.js';
import { TIME_SCALE, LANE_LAT, laneLatAt, bumpCar } from './sim.js';

export const KIDS = 3;
export const KID_V = 12;                    // 걷는 속도 (시뮬레이션 초당)
const KID_RUN = 21, KID_LEAD = 16;           // 비를 만나 서둘러 돌아가는 속도 · 레인에 닿기 몇 초 전에 관중석을 나서나
const CAR_HL = 2.6, CAR_HW = 1.5, KID_R = 1.9;
const KID_OUT = 0.45;                       // 부딪혔을 때 트랙 밖으로 나갈 확률. 나머지는 속도만 뚝 떨어진다

const frac = (seed, k) => { let t = (Math.imul((seed >>> 0) ^ Math.imul(k + 1, 0x9E3779B1), 0x6D2B79F5) ^ 0x51ED270B) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** 아기가 걸어 들어올 수 있는 자리: 바닥 높이의 직선(모자라면 코너)이고, 바깥에서 곧장 들어올 때 다른 구간을 가로지르지 않는 곳 */
export function kidSpots(tr) {
  const L = tr.Ltot, out = [];
  for (const curve of [false, true]) {
    tr.seq.forEach((type, pi) => {
      if (curve ? !/^c45/.test(type) : type !== 'straight') return;
      const end = pi + 1 < tr.seq.length ? tr.pieceStart[pi + 1] : L, s = (tr.pieceStart[pi] + end) / 2, p = sampleAt(tr, s);
      if (s < 30 || s > L - 30 || !(Math.abs(p.h) < 0.05)) return;                       // 출발선 근처와 높은 구간은 뺀다
      for (let d = 0; d <= 50; d += 2) if (tr.seq[sampleAt(tr, s + d).piece] === 'jump') return;      // 점프 바로 앞에서 막으면 속도가 모자라 무조건 떨어진다
      for (const side of [1, -1]) {
        const nx = p.tz * side, nz = -p.tx * side; let ok = true;
        for (let j = 0; j < tr.n && ok; j++) {
          const gap = Math.abs(tr.S[j] - s); if (Math.min(gap, L - gap) < 14) continue;
          const dx = tr.X[j] - p.x, dz = tr.Z[j] - p.z, along = dx * nx + dz * nz, off = Math.abs(dx * nz - dz * nx);
          if (along > -ROAD_HALF * 2 && off < ROAD_HALF + 6) ok = false;
        }
        if (ok) { out.push({ s, side, x: p.x, z: p.z, nx, nz, h: p.h }); break; }
      }
    });
    if (out.length >= KIDS) break;
  }
  return out.sort((a, b) => a.s - b.s);
}

/** 이번 판의 난입 계획. t: 레인에 도착하는 시각, stay: 서 있는 시간 (모두 시뮬레이션 초), lat: 서 있을 레인.
 *  wet: 이 판에서 비가 오는 구간들 [[시작, 끝], …](시뮬레이션 초, 이른 순서) 또는 null — 출발 시각이 정해진 뒤 채운다 */
export function planKids(tr, seed, laps) {
  const all = kidSpots(tr), n = Math.min(KIDS, all.length), spots = [], visits = [];
  for (let i = 0; i < n; i++) { const a = Math.floor(i * all.length / n), b = Math.floor((i + 1) * all.length / n); spots.push(all[a + Math.floor(frac(seed, i) * (b - a))]); }      // 코스를 나눠 한 명씩 떨어져 선다
  if (!n) return { spots, visits, wet: null };
  const est = tr.Ltot * laps / 30, m = Math.max(3, Math.min(9, Math.round(est / (5 * TIME_SCALE)))), first = 3 * TIME_SCALE, span = Math.max(12, est * 0.92 - first);
  const turn = Math.floor(frac(seed, 50) * n);
  for (let k = 0; k < m; k++) visits.push({ kid: (turn + k) % n, t: first + span * (k + 0.85 * frac(seed, 10 + k)) / m, stay: (1.1 + 0.9 * frac(seed, 20 + k)) * TIME_SCALE, lat: LANE_LAT[Math.floor(frac(seed, 30 + k) * 3)], dice: Math.floor(frac(seed, 40 + k) * 4294967296) });
  return { spots, visits, wet: null };
}
/** 이 난입과 겹치는 첫 비가 시작하는 시각. 아기는 이때 바로 돌아서고, 나서기 전부터 오고 있었다면 아예 나서지 않는다. 겹치는 비가 없으면 Infinity */
export function recallAt(plan, v) {
  if (plan.wet) for (const [a, b] of plan.wet) if (a < v.t + v.stay && b > v.t - KID_LEAD) return a;
  return Infinity;
}
/** 이 난입에서 시각 t 에 아기가 트랙 중심선에서 바깥쪽으로 얼마나 떨어져 있나 (트랙 안쪽 반대편이면 음수, 관중석에 있으면 Infinity) */
export function visitOut(plan, v, t) {
  const stand = v.lat * plan.spots[v.kid].side, out = x => stand + KID_V * Math.max(0, v.t - x, x - v.t - v.stay), r = recallAt(plan, v);
  if (r <= v.t - KID_LEAD) return Infinity;
  return t <= r ? out(t) : out(r) + KID_RUN * (t - r);
}
/** 화면용: 아기 i 의 위치. home 은 평소 서 있는 곳까지의 거리. dir: 1 들어가는 중, -1 돌아가는 중, 0 서 있음 */
export function kidAt(plan, i, t, home) {
  let out = home, dir = 0, visit = -1;
  plan.visits.forEach((v, k) => { if (v.kid !== i) return; const o = visitOut(plan, v, t); if (o < out) { out = o; visit = k; dir = t > recallAt(plan, v) ? -1 : t < v.t ? 1 : t > v.t + v.stay ? -1 : 0; } });
  return { out, dir, visit };
}
/** 차 한 스텝 뒤에 부른다. 난입 한 번에 차마다 한 번만 부딪힌다 */
export function touchKids(car, tr) {
  const plan = car.kids; if (!plan || car.state !== 'ground' || car.invul > 0 || car.finished) return;
  for (let k = 0; k < plan.visits.length; k++) {
    if (car.kidMask & (1 << k)) continue;
    const v = plan.visits[k], sp = plan.spots[v.kid], L = tr.Ltot; let x = (((car.s - sp.s) % L) + L) % L; if (x > L / 2) x -= L;
    if (Math.abs(x) > CAR_HL + KID_R || Math.abs(laneLatAt(car, tr, car.s) - visitOut(plan, v, car.t) * sp.side) > CAR_HW + KID_R) continue;
    car.kidMask |= 1 << k; bumpCar(car, tr, k, frac(v.dice, car.laneIdx0) < KID_OUT, -sp.side); return;
  }
}
