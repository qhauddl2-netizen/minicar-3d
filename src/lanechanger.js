// 레인체인저 형상 (three.js 의존 없음 → 테스트에서 그대로 검사한다).
/* 타미야 3레인 레인체인저(69506 세트)는 네모난 판이 아니라 물길 모양 채널 두 덩어리다.
 *   F 브리지 어프로치 ×2 : 양 끝 540mm. 지상 두 레인은 곧고, 바깥쪽 한 레인만 비탈로 올라간다
 *   D 언더브리지 ×1      : 가운데 540mm. 지상 두 레인이 나란히 붙은 채 한 칸 옆으로 휜다
 *   E 오버브리지 ×2      : 가운데에서 서로 맞물려, 지상 두 레인 위를 대각선으로 건너간다
 * 같은 자리에 면이 두 장 겹치지 않게 한다. 겹치면 깊이 값이 같아져 화면이 반짝거린다(z-fighting). */
import { LANE_PITCH, WALL_T, WALL_H } from './track.js';
import { laneGroundE, laneBridgeE, laneBridgeLift, LANE_PROF } from './sim.js';

const P = LANE_PITCH, HT = WALL_T / 2, FLOOR = 0.03, BODY = 0.35;
export const DECK = 0.3;                        // 고가 바닥판 두께 (8mm)
const GAP = 0.04;                               // 고가 밑면과 그 아래 벽 사이 틈 (1mm)
export const groundLat = t => P / 2 - P * laneGroundE(t);              // 지상 두 레인 묶음의 중심
export const bridgeLat = t => -P + 2 * P * laneBridgeE(t);             // 고가 레인의 중심
/** 고가와 나란히 붙어 있던 지상 벽의 높이. 고가가 비켜나며 그 위를 지나는 동안은 고가 밑면보다 낮다 */
export function sharedWallTop(t) {
  const { bA, bB } = LANE_PROF;
  return t <= bA || t >= bB ? WALL_H : Math.min(WALL_H, laneBridgeLift(t) - DECK - GAP);
}

/** at(t) → {x,y,z,tx,tz}: 구간 진행률 t 의 트랙 중심선, len: 구간 길이.
 *  반환: { ground, bridge } 각각 { pos, col, idx } (색은 밝기 배율) */
export function laneChangerMesh(at, len) {
  const { bA, bB, uA } = LANE_PROF;
  // 곧은 양 끝은 성기게, 휘는 곳만 촘촘하게 나눈다. bA·bB 는 벽 모양이 바뀌는 자리라 앞뒤 값으로 두 줄을 둔다
  const ts = [0]; for (let t = 0.04; t < 0.9601; t += 0.02) ts.push(t); ts.push(1);
  const list = ts.filter(t => Math.abs(t - bA) > 0.006 && Math.abs(t - bB) > 0.006); list.push(bA, bB); list.sort((a, b) => a - b);
  const E = 1e-6, rows = [];
  for (const t of list) { if (t === bA || t === bB) rows.push(t - E, t + E); else rows.push(t); }

  const out = () => ({ pos: [], col: [], idx: [] }), ground = out(), bridge = out();
  /** 진행률 t, 중심 이동 곡선 f 에서 곡선에 직각으로 d 만큼 떨어진 점 (실물처럼 휘는 곳에서도 레인 폭 115mm 유지) */
  const pt = (t, f, d, y) => {
    const e = 1e-3, k = (f(Math.min(1, t + e)) - f(Math.max(0, t - e))) / ((Math.min(1, t + e) - Math.max(0, t - e)) * len), q = Math.hypot(1, k);
    const p = at(t), lat = f(t) + d / q, al = -d * k / q, nx = p.tz, nz = -p.tx;
    return [p.x + nx * lat + p.tx * al, p.y + y, p.z + nz * lat + p.tz * al];
  };
  /** 띠 하나: 줄마다 두 점 (a, b). 겉면이 (b-a)×진행 방향을 보게 감는다 */
  const band = (g, f, a, b, k = 1, k2 = k, from = 0, to = 1) => {
    const base = g.pos.length / 3; let n = 0;
    for (const t of rows) {
      if (t < from - 2 * E || t > to + 2 * E) continue;
      const A = a(t), B = b(t); g.pos.push(...pt(t, f, A[0], A[1]), ...pt(t, f, B[0], B[1])); g.col.push(k, k2); n++;
    }
    for (let i = 0; i < n - 1; i++) { const o = base + i * 2; g.idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
  };
  const quad = (g, v, k) => { const o = g.pos.length / 3; for (const q of v) g.pos.push(...q); g.col.push(k, k, k, k); g.idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  /** 끝 단면 막음 (다른 부품이 붙지 않은 편집 화면에서 속이 비어 보이지 않게) */
  const cap = (g, f, t, d0, d1, y0, y1) => { const v = [pt(t, f, d0, y0), pt(t, f, d0, y1), pt(t, f, d1, y1), pt(t, f, d1, y0)]; quad(g, t < 0.5 ? v : v.reverse(), 0.9); };
  const wall = (g, f, d, y0, y1, bot = false, from = 0, to = 1, tops = [[from, to]]) => {
    band(g, f, t => [d + HT, y0(t)], t => [d + HT, y1(t)], 0.94, 0.94, from, to);                  // 왼쪽 면
    band(g, f, t => [d - HT, y1(t)], t => [d - HT, y0(t)], 0.94, 0.94, from, to);                  // 오른쪽 면
    for (const [a, b] of tops) band(g, f, t => [d + HT, y1(t)], t => [d - HT, y1(t)], 1, 1, a, b);   // 윗면
    if (bot) band(g, f, t => [d - HT, y0(t)], t => [d + HT, y0(t)], 0.7, 0.7, from, to);
    for (const t of [0, 1]) if (t >= from && t <= to) cap(g, f, t, d - HT, d + HT, y0(t), y1(t));
  };
  /** 레인 바닥: 벽 밑에 고이는 옅은 그늘까지 정점 색으로 넣는다 (텍스처 없이) */
  const floor = (g, f, c, y) => {
    const w = P / 2 - HT, s = 0.42;
    band(g, f, t => [c + w, y(t)], t => [c + w - s, y(t)], 0.74, 0.97); band(g, f, t => [c + w - s, y(t)], t => [c - w + s, y(t)], 0.97, 0.97); band(g, f, t => [c - w + s, y(t)], t => [c - w, y(t)], 0.97, 0.74);
  };
  const c0 = () => 0, cb = () => -BODY, cw = () => WALL_H, cf = () => FLOOR;

  // 지상 두 레인: 바닥 2 + 벽 3 + 밑면
  floor(ground, groundLat, P / 2, cf); floor(ground, groundLat, -P / 2, cf);
  wall(ground, groundLat, 0, c0, cw);
  // 고가와 맞닿은 벽은 비탈 구간(uA~bA)에서 고가 난간이 그대로 위로 이어지므로 윗면을 만들지 않는다
  wall(ground, groundLat, P, cb, t => (t > 0.5 ? sharedWallTop(t) : WALL_H), false, 0, 1, [[0, bB], [1 - uA, 1]]);
  wall(ground, groundLat, -P, cb, t => (t < 0.5 ? sharedWallTop(t) : WALL_H), false, 0, 1, [[0, uA], [bA, 1]]);
  band(ground, groundLat, t => [-P, -BODY], t => [P, -BODY], 0.7);
  for (const t of [0, 1]) cap(ground, groundLat, t, -P + HT, P - HT, -BODY, FLOOR);

  // 고가 한 레인: 상판 + 밑면 + 양쪽 난간. 지상과 맞닿은 난간은 지상 벽이 끝나는 높이부터 시작한다 (한 벽을 둘이 나눠 갖는다)
  const lift = t => laneBridgeLift(t), under = t => lift(t) - DECK, rail = t => lift(t) + WALL_H;
  floor(bridge, bridgeLat, 0, t => lift(t) + FLOOR);
  band(bridge, bridgeLat, t => [-P / 2 + HT, under(t)], t => [P / 2 - HT, under(t)], 0.7);
  wall(bridge, bridgeLat, P / 2, t => (t < bA ? WALL_H : under(t)), rail, true, uA, 1);
  wall(bridge, bridgeLat, -P / 2, t => (t > bB ? WALL_H : under(t)), rail, true, 0, 1 - uA);
  for (const t of [0, 1]) cap(bridge, bridgeLat, t, -P / 2 + HT, P / 2 - HT, -DECK, FLOOR);

  // 받침: 어프로치 끝의 다리 2개 + 교차점 양옆의 기둥과 선반
  const box = (t, l0, l1, s0, s1, y0, y1) => {
    const p = at(t), nx = p.tz, nz = -p.tx, v = (l, s, y) => [p.x + nx * l + p.tx * s, p.y + y, p.z + nz * l + p.tz * s];
    quad(ground, [v(l1, s0, y1), v(l0, s0, y1), v(l0, s1, y1), v(l1, s1, y1)], 0.95); quad(ground, [v(l0, s0, y0), v(l1, s0, y0), v(l1, s1, y0), v(l0, s1, y0)], 0.7);
    quad(ground, [v(l1, s0, y0), v(l1, s0, y1), v(l1, s1, y1), v(l1, s1, y0)], 0.88); quad(ground, [v(l0, s0, y1), v(l0, s0, y0), v(l0, s1, y0), v(l0, s1, y1)], 0.88);
    quad(ground, [v(l0, s0, y0), v(l0, s0, y1), v(l1, s0, y1), v(l1, s0, y0)], 0.88); quad(ground, [v(l1, s1, y0), v(l1, s1, y1), v(l0, s1, y1), v(l0, s1, y0)], 0.88);
  };
  const legTop = lift(bA) - DECK - GAP, top = lift(0.5) - DECK - GAP;
  box(bA, -P * 1.5 - HT, -P * 1.5 + 0.5, -0.25, 0.25, -BODY, legTop); box(bB, P * 1.5 - 0.5, P * 1.5 + HT, -0.25, 0.25, -BODY, legTop);
  for (const sg of [1, -1]) {
    const e = P + HT + 0.1, o = sg * 1.4;                                              // 고가가 지상 묶음의 가장자리를 넘는 쪽으로 조금 치우친다
    const a = sg * e, b = sg * (e + 0.6), c = sg * 1.2;
    box(0.5, Math.min(a, b), Math.max(a, b), o - 0.8, o + 0.8, -BODY, top); box(0.5, Math.min(a, c), Math.max(a, c), o - 0.8, o + 0.8, top - 0.22, top);
  }
  return { ground, bridge };
}
