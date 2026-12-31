// 관중: 머리가 크고 몸이 작은 귀여운 캐릭터 8종. 종류마다 그리기 1번(인스턴싱)이고 옷·피부·머리 색은 사람마다 다르다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* 도형은 키 100 기준으로 만들고 마지막에 SIZE 로 줄인다. 펜스(11) 위로 가슴부터 보이는 크기 */
const P = { FIX: 0, TOP: 1, BOT: 2, SKIN: 3, HAIR: 4, UMB: 5 }, SIZE = .3, LEG = 8;
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const TAU = Math.PI * 2;

/** 격자(줄 × 칸+1)로 면을 만든다. 이음새 노멀을 합쳐서 매끈하게 한다 */
function grid(rows, cols, at, { part = P.FIX, color = 0xffffff, wrap = true, arm = 0 } = {}) {
  const pos = [], uv = [], aP = [], c = new THREE.Color(color), col = [], idx = [], W = cols + 1, cen = [];
  for (let i = 0; i < rows; i++) { const m = V(0, 0, 0); for (let j = 0; j < W; j++) { const o = at(i, j / cols); pos.push(o.p.x, o.p.y, o.p.z); m.add(o.p); uv.push(o.u ?? 0, o.v ?? 0); aP.push(part, o.ao ?? 1, typeof arm === 'function' ? arm(o.p) : arm); col.push(c.r, c.g, c.b); } cen.push(m.divideScalar(W)); }
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols; j++) { const a = i * W + j; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  let n = g.attributes.normal, s = 0; for (let i = 0; i < rows; i++) for (let j = 0; j < W; j++) { const k = i * W + j; s += (pos[k * 3] - cen[i].x) * n.getX(k) + (pos[k * 3 + 1] - cen[i].y) * n.getY(k) + (pos[k * 3 + 2] - cen[i].z) * n.getZ(k); }
  if (s < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals(); n = g.attributes.normal; }      // 항상 바깥을 보게
  if (wrap) for (let i = 0; i < rows; i++) { const a = i * W, b = a + cols, v = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aP', new THREE.Float32BufferAttribute(aP, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
/** 관: [x, y, z, 가로 반지름, 앞뒤 반지름, 음영] 을 잇는다 */
function tube(st, seg, o = {}) {
  const pts = st.map(s => V(s[0], s[1], s[2]));
  const fr = pts.map((p, i) => { const t = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize(), ref = Math.abs(t.x) > .8 ? V(0, 0, 1) : V(1, 0, 0), u = ref.addScaledVector(t, -ref.dot(t)).normalize(); return [u, t.clone().cross(u)]; });
  return grid(st.length, seg, (i, f) => { const a = f * TAU, S = st[i], p = pts[i].clone().addScaledVector(fr[i][0], Math.cos(a) * S[3]).addScaledVector(fr[i][1], Math.sin(a) * (S[4] ?? S[3])); return { p, ao: S[5] ?? 1, ...(o.uv ? o.uv(p) : 0) }; }, o);
}
const ball = (x, y, z, rx, ry, rz, seg, o = {}) => { const n = Math.max(4, Math.round(seg * .6)); return grid(n + 1, seg, (i, f) => { const b = i / n * Math.PI, a = f * TAU; return { p: V(x + Math.sin(a) * Math.sin(b) * rx, y + Math.cos(b) * ry, z + Math.cos(a) * Math.sin(b) * rz), ao: lerp(1, .86, i / n) }; }, o); };
/** three 기본 도형에 같은 속성을 붙인다 */
function fix(g, color, arm = 0) { const n = g.attributes.position.count, c = new THREE.Color(color), a = [], b = []; for (let i = 0; i < n; i++) { a.push(0, 1, arm); b.push(c.r, c.g, c.b); } g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('aP', new THREE.Float32BufferAttribute(a, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b, 3)); return g; }

/* 그림 한 장(4 × 2 칸): 윗줄 얼굴 4종, 아랫줄 B 글자 · 체커 · 깃발 · 옷 그림. 그림이 없는 곳은 투명해 바탕색이 보인다 */
const cell = (k, u, v) => ({ u: (k % 4 + Math.min(.995, Math.max(.005, u))) / 4, v: ((k < 4 ? 1 : 0) + Math.min(.995, Math.max(.005, v))) / 2 });

/* 머리: 볼이 통통한 공. θ=0 이 정면 */
const HY = 63, RX = 26, RY = 23.5, RZ = 23.5;
const headAt = (b, th, k = 1) => { const y = Math.cos(b), cheek = 1 + .055 * Math.exp(-(((y + .32) / .4) ** 2)); return V(Math.sin(th) * Math.sin(b) * RX * cheek * k, HY + y * RY * k * (y < 0 ? .95 : 1), Math.cos(th) * Math.sin(b) * RZ * k); };
function head(seg, face) {
  const n = Math.round(seg * .62);
  return [grid(n + 1, seg, (i, f) => { const th = (f - .5) * TAU, p = headAt(i / n * Math.PI, th); return { p, ...cell(face, p.z < 0 ? (th > 0 ? 1 : 0) : .5 + p.x / 58, (p.y - 38) / 50), ao: lerp(.84, 1, ss(38, 52, p.y)) }; }, { part: P.SKIN }),
    ball(0, 56.4, RZ * .985, 1.5, 1.15, 1.2, 6, { part: P.SKIN }), ...[-1, 1].map(s => ball(s * 26.4, 58.5, -1, 3.4, 4.8, 3.2, 8, { part: P.SKIN }))];
}
/** 머리카락·모자: 정수리에서 low(θ) 높이까지 덮는 도톰한 껍질. long 이면 귀 아래로 곧게 내려온다 */
function shell(seg, rows, low, thick, o = {}) {
  return grid(rows + 2, seg, (i, f) => {
    const th = (f - .5) * TAU, lo = low(th), t = Math.min(1, i / rows), k = 1 + thick(th, t) / 25 * (i >= rows ? (i > rows ? -.2 : .55) : 1);
    let p; const c = (lo - HY) / RY / 1.06;
    if (!o.long || c > 0) p = headAt(t * Math.acos(Math.max(-.98, c)), th, k);
    else { const s = t * (Math.PI / 2 - c * 1.1), d = s - Math.PI / 2; p = headAt(Math.min(s, Math.PI / 2), th, k); if (d > 0) { const q = 1 + .07 * Math.sin(Math.min(1, d / 1.1) * Math.PI) - .12 * d; p.set(p.x * q, p.y - d * RY / 1.1, p.z * q); } }
    if (i > rows) p.y += 2.4;
    return { p, ao: lerp(1.06, .8, t) * (i > rows ? .6 : 1) * (1 + (o.strand ?? .07) * Math.sin(th * 13 + Math.sin(th * 4) * 2)), ...(o.uv ? o.uv(p) : 0) };
  }, { part: P.HAIR, ...o });
}
const wave = (th, n, a, ph = 0) => Math.abs(Math.sin(th * n + ph)) * a;      // 뭉툭한 머리 끝
const boyLow = th => { const a = Math.abs(th); return a < 1.12 ? 69 + wave(th, 3.1, 5.4, .5) - a * 1.2 : a < 1.42 ? lerp(68, 57, ss(1.12, 1.3, a)) : a < 1.85 ? lerp(57, 64, ss(1.42, 1.6, a)) : lerp(64, 47, ss(1.85, 2.3, a)) + wave(th, 4, 2); };
const girlLow = (side, back) => th => { const a = Math.abs(th); return a < .8 ? 68.5 + wave(th, 3.6, 4, 1.2) : lerp(68, lerp(side, back, ss(1.2, 2.2, a)), ss(.8, 1.12, a)) + (a > 1.1 ? wave(th, 5, 2.5) : 0); };
/** 도톰한 머리 한 가닥: 머리 표면을 따라 (θ0, b0) → (θ1, b1). b 는 정수리에서 잰 각 */
const lock = (t0, b0, t1, b1, r, seg, k = 1.09) => tube([0, .16, .36, .58, .78, .92, 1].map((t, i) => { const p = headAt(lerp(b0, b1, t), lerp(t0, t1, t * t * .5 + t * .5), k + Math.sin(t * Math.PI) * .05 - t * .035), w = [.5, .84, 1, .96, .7, .36, .03][i] * r; return [p.x, p.y, p.z, w, w * .72, lerp(1.08, .9, t)]; }), seg, { part: P.HAIR });

/* 팔 자세(오른팔 기준): [팔꿈치, 손] */
const UP = [[25, 43, 3], [35, 64, 5]], HIGH = [[27, 45, 2], [38, 70, 4]], CHEEK = [[21, 27, 12], [12.5, 38.5, 24]], SHOUT = [[25, 33, 14], [14.5, 48.5, 25.5]], CLAP = [[20, 24, 12], [4.4, 32, 25]], DOWN = [[19, 26, 3], [18, 16, 8]], WAIST = [[21, 25, 4], [13, 23, 16]], HOLD = [[24, 25, 12], [9.5, 14, 23]];
/* 이리 와: 두 팔을 앞으로 뻗고 손바닥을 까딱인다. 두 손 같이 · 번갈아 · 살짝 어긋나게 */
const COME = [[21.5, 34, 17], [14, 46, 33]], COME_ALT = [[21.5, 34, 17], [14.5, 46, 33]], COME_LAG = [[21.5, 33, 17], [13, 45, 34]], BECKON = new Set([COME, COME_ALT, COME_LAG]);
/* 우산 든 팔(왼팔). 우산은 이 손에서 머리 위로 비스듬히 뻗는다 */
const UMB = [[25, 32, 7], [34, 45, 12]], UMB_H = V(-34, 45, 12), UMB_AXIS = V(.27, .95, -.13).normalize();
/** 펼친 우산. 접힌 자리까지의 차이를 정점마다 aM 에 담아 두고 셰이더가 폈다 접는다 */
function umbrella(D) {
  const ax = UMB_AXIS, ux = V(1, 0, 0).addScaledVector(ax, -ax.x).normalize(), uz = ux.clone().cross(ax).normalize(), RAD = 43, RIM = 64, N = 8, out = [];
  const at = (r, h, a) => UMB_H.clone().addScaledVector(ax, h).addScaledVector(ux, Math.cos(a) * r).addScaledVector(uz, Math.sin(a) * r);
  const keep = (g, shut) => { const q = g.attributes.position, d = new Float32Array(q.count * 4); for (let i = 0; i < q.count; i++) { const v = V(q.getX(i), q.getY(i), q.getZ(i)), h = v.clone().sub(UMB_H).dot(ax), rad = v.clone().sub(UMB_H).addScaledVector(ax, -h), e = shut ? shut(h, rad.length()) : null; if (e) { const to = UMB_H.clone().addScaledVector(ax, e[0]).addScaledVector(rad, e[1]).sub(v); d.set([to.x * SIZE, to.y * SIZE, to.z * SIZE], i * 4); } d[i * 4 + 3] = 99; } g.userData.aM = d; out.push(g); };
  const TOP = RIM + 21, fold = (h, r) => [TOP - (r / RAD) * 46, .1 + .05 * (1 - r / RAD)], rows = D > .7 ? 5 : 4, cols = D > .7 ? 4 : 2;
  for (let k = 0; k < N; k++) keep(grid(rows, cols, (i, f) => {      // 여덟 폭: 한 폭씩 밝기를 번갈아, 살 사이는 안쪽으로 파인다
    const t = i / (rows - 1), a = (k + f) / N * TAU, sag = 1 - Math.sin(f * Math.PI) * .075 * t; return { p: at(Math.sin(t * 1.38) / Math.sin(1.38) * RAD * sag, RIM + 21 * (Math.cos(t * 1.38) - Math.cos(1.38)) / (1 - Math.cos(1.38)) + Math.sin(f * Math.PI) * 1.6 * t, a), ao: (k % 2 ? 1 : .8) * lerp(1, .94, t) };
  }, { part: P.UMB, wrap: false }), fold);
  const rod = (h0, h1, r, color, seg = 6) => { const a = at(0, h0, 0), b = at(0, h1, 0); return tube([[a.x, a.y, a.z, r], [b.x, b.y, b.z, r], [b.x, b.y, b.z, .05]], seg, { color }); };
  keep(rod(-13, TOP + 5, 1, 0xf3f1ee)); keep(rod(-15, -4, 2, 0x5b4a8a)); return out;
}
/* 응원 동작: 손이 움직이는 방향(오른손 기준 x, y, z)과 왼손·오른손의 박자 차이 */
const MOVE = new Map([[UP, [5, 3, 0, 0]], [HIGH, [1.5, 7, 1, 0]], [CHEEK, [2.2, 1.6, 0, 0]], [SHOUT, [2.4, .6, 3.4, 0]], [CLAP, [5.6, .8, 0, 0]], [DOWN, [2.5, 3, 1, 0]], [WAIST, [0, 6.5, 2, Math.PI]], [UMB, [0, 0, 0, 0]], [HOLD, [0, 0, 0, 0]], [COME, [1.6, 11, 7.5, 0]], [COME_ALT, [1.6, 11, 7.5, Math.PI]], [COME_LAG, [1.6, 11, 7.5, .9]]]);
const KINDS = [
  { face: 1, arms: [HIGH, DOWN], cap: 'navy', top: 0x2a3656, bot: 0x39425c, hood: 1 },                    // 남색 모자, 주먹 번쩍
  { face: 3, arms: [CHEEK, CHEEK], hair: 'bob', pin: 1, top: 0xf3e6d3, bot: 0xb99a86, knit: 1, hairC: 0x8a5539 },     // 단발머리, 두 손을 볼에
  { face: 2, arms: [SHOUT, SHOUT], hair: 'boy', top: 0x2f73ea, bot: 0x3a4a6d, hood: 1, marks: -1 },       // 손나팔로 응원
  { face: 1, arms: [UP, HIGH], cap: 'white', flag: 1, top: 0x7a4fe0, bot: 0x343b58, hood: 1, print: 1 },  // 흰 모자, 깃발
  { face: 3, arms: [CLAP, CLAP], hair: 'long', top: 0xc9ccd8, bot: 0x5b678a, hood: 1, hairC: 0x3a2a2a },  // 긴 머리, 손뼉
  { face: 0, arms: [HIGH, HIGH], hair: 'boy', top: 0x2f8f5f, bot: 0x4a4f63, hood: 1, marks: -1 },         // 만세
  { face: 0, arms: [WAIST, WAIST], hair: 'boy', glasses: 1, top: 0xb9c0d0, bot: 0x39425c, hood: 1 },      // 안경
  { face: 1, arms: [UP, HIGH], hair: 'long', beanie: 1, top: 0xf58fb0, bot: 0xf3ece4, hood: 1, open: 1, hairC: 0x4a2f2a },     // 털모자, 분홍 재킷
];
/** 한 사람. D 는 도형의 촘촘함(0~1) */
function person(o, D) {
  if (o.umb) o = { ...o, arms: [UMB, o.arms[1]], from: o.arms[0], marks: 0 };
  const g = [], sg = n => Math.max(6, Math.round(n * D)), TOP = { part: P.TOP }, hs = Math.round(20 * D) * 2;
  g.push(...head(Math.round(14 * D) * 2, o.face));
  // 다리와 신발
  for (const s of [-1, 1]) g.push(tube([[s * 6.2, 19, 0, 7, 7.6, .7], [s * 6.6, 10, 0, 6.4, 7, .95], [s * 6.6, 4.5, .4, 6, 6.4, .85]], sg(10), { part: P.BOT }), ball(s * 7, 3.4, 2.6, 5.8, 3.8, 8.4, sg(10), { color: 0xf6f4f2 }));
  // 몸통: 아래가 통통한 후드티
  const print = p => o.print ? cell(7, p.z > 2 ? .5 + p.x / 22 : p.x > 0 ? 1 : 0, (p.y - 15) / 15) : { u: 0, v: 0 };
  g.push(tube([[0, 13.6, 0, 11, 9.6, .6], [0, 14, 0, 14.6, 12, .82], [0, 17, 0, 15.6, 13], [0, 23, 0, 15.2, 12.8], [0, 30, -.2, 13.4, 11.3], [0, 36, -.4, 11, 9.4, .95], [0, 41, -.5, 8, 7.2, .7], [0, 43, -.5, 5, 5, .5]], sg(20), { ...TOP, uv: print }));
  if (o.hood) {
    g.push(tube([[0, 37.4, -2.6, 14.6, 12.4, .82], [0, 39.8, -2.8, 15.6, 13.4], [0, 42.4, -3, 14, 12.4], [0, 41.5, -3, 10, 9.4, .6]], sg(18), TOP));
    if (!o.open) for (const s of [-1, 1]) g.push(tube([[s * 3.6, 38, 10.4, .75], [s * 4, 33, 12, .75], [s * 3.8, 28.5, 12.9, .95], [s * 3.8, 28, 12.9, .1]], 5, { color: 0xf7f5fb }));
  }
  if (o.baby) {      // 불룩한 기저귀와 턱받이
    g.push(ball(0, 18.5, -1.2, 17.2, 8.6, 15.4, sg(20), { color: 0xffffff }));
    g.push(grid(6, sg(12), (i, f) => { const t = i / 5, a = (f - .5) * lerp(1.5, 1.1, t) * (i === 5 ? .7 : 1), r = lerp(8.6, 14.2, t); return { p: V(Math.sin(a) * r * 1.1, lerp(40, 25.5, t) - Math.cos(a * 1.6) * 1.2, Math.cos(a) * r * .98 + .9) }; }, { color: 0xfffaf4, wrap: false }));
  }
  if (o.knit) g.push(tube([[0, 37, -.6, 12, 10.6, .85], [0, 40, -.6, 12.4, 11], [0, 43, -.6, 10.6, 9.6], [0, 42.4, -.6, 7, 6.6, .6]], sg(16), TOP));
  if (o.open) { g.push(grid(8, sg(10), (i, f) => { const y = lerp(38.5, 16, i / 7), a = (f - .5) * lerp(.95, 1.25, i / 7), r = lerp(9.6, 13.4, ss(0, .7, i / 7)); return { p: V(Math.sin(a) * r * 1.1, y, Math.cos(a) * r + (i === 0 ? -1 : .4)) }; }, { color: 0xfffaf4, wrap: false })); }      // 열린 지퍼 사이로 보이는 흰 티
  // 팔과 동그란 주먹
  const moved = new Map();
  const addArm = (A0, i, g) => {
    const [E, H] = A0, from = g.length;
    const s = i ? 1 : -1, S = V(s * 10.5, 35, 0), e = V(E[0] * s, E[1], E[2]), h = V(H[0] * s, H[1], H[2]), w = e.clone().lerp(h, .74), arm = p => Math.min(1, p.distanceTo(S) / 36), mid = S.clone().lerp(e, .55), st = (p, r, a) => [p.x, p.y, p.z, r, r, a];
    g.push(tube([st(S, 5.6, .9), st(mid, 6), st(e.clone().lerp(S, .16), 5.9), st(e.clone().lerp(w, .22), 5.7), st(e.clone().lerp(w, .7), 5.3), st(w, 5.5, .92), st(w.clone().lerp(h, .12), 3.6, .6)], sg(11), { part: P.TOP, arm }));
    if (BECKON.has(A0)) {      // 쫙 편 손: 손끝으로 갈수록 크게 까딱인다
      const flap = p => Math.min(1.5, p.distanceTo(S) / 34);
      g.push(ball(h.x, h.y + .4, h.z + 3, 5.6, 3.6, 8, sg(15), { part: P.SKIN, arm: flap }), ball(h.x - s * 5, h.y + 1.2, h.z + .6, 2.2, 2.1, 3.8, 8, { part: P.SKIN, arm: flap }));
    } else g.push(ball(h.x, h.y, h.z, ...(A0 === HOLD ? [4.6, 4.2, 5] : [5.8, 6, 5.6]), sg(15), { part: P.SKIN, arm: arm(h) }));
    if (h.y > 60) g.push(ball(h.x - s * 2.6, h.y - .4, h.z + 3.6, 3, 1.9, 2.2, 8, { part: P.SKIN, arm: arm(h) }));      // 주먹 위에 접은 엄지
    if (o.flag && i) {                                                                       // 손깃발: 손에서 비스듬히 위로
      const A = arm(h), up = V(-.2, .98, 0), at = d => h.clone().addScaledVector(up, d);
      g.push(tube([st(at(-7), .8), st(at(42), .8), st(at(42.5), .1)], 6, { color: 0xf3f1ee, arm: A }), ball(at(43).x, at(43).y, at(43).z, 1.5, 1.5, 1.5, 6, { color: 0xffd76a, arm: A }));
      g.push(grid(5, 10, (r, f) => { const q = at(41 - r / 4 * 21), z = Math.sin(f * 7) * 2.6 * f; return { p: V(q.x + f * 31, q.y + Math.sin(f * 5) * 1.6 - f * 3, q.z + z), ...cell(6, f, 1 - r / 4), ao: 1 + Math.cos(f * 7) * .1 }; }, { color: 0x7a4fe0, wrap: false, arm: A * 1.15 }));
    }
    const [mx, my, mz, mp] = MOVE.get(A0), v = [mx * s * SIZE, my * SIZE, mz * SIZE, i ? 0 : mp]; for (let k = from; k < g.length; k++) moved.set(g[k], v);
  };
  o.arms.forEach((A0, i) => {
    const n = g.length; addArm(A0, i, g); if (A0 !== UMB || !o.from) return;
    const was = []; addArm(o.from, i, was);      // 우산을 들기 전 자세까지의 차이를 담아 두면 셰이더가 팔을 들었다 내린다
    for (let k = n; k < g.length; k++) { const q = g[k].attributes.position, p = was[k - n].attributes.position, d = new Float32Array(q.count * 4); if (p.count === q.count) for (let j = 0; j < q.count; j++) d.set([(p.getX(j) - q.getX(j)) * SIZE, (p.getY(j) - q.getY(j)) * SIZE, (p.getZ(j) - q.getZ(j)) * SIZE, 88], j * 4); g[k].userData.aM = d; }
    was.forEach(x => { moved.delete(x); x.dispose(); });
  });
  if (o.umb) g.push(...umbrella(D));
  // 머리 모양과 모자
  const puff = (a, n) => (th, t) => a + Math.abs(Math.sin(th * n + .6)) * .9 * ss(0, .4, t);
  if (o.cap) {
    const c = o.cap === 'white' ? 0xfbfaff : 0x2c3a60, logo = p => cell(o.cap === 'white' ? 4 : 5, p.z > 2 ? .5 + p.x / 24 : p.x > 0 ? 1 : 0, (p.y - 71) / 16);
    g.push(shell(hs, 7, th => { const a = Math.abs(th); return a < 1 ? 67 + wave(th, 3.4, 3.4, .7) : boyLow(th); }, puff(1.9, 4)));
    g.push(shell(Math.round(14 * D) * 2, 6, th => 71.5 - Math.max(0, -Math.cos(th)) * 5, () => 4.2, { part: P.FIX, color: c, strand: 0, uv: logo }), ball(0, 91, 0, 2, 1.3, 2, 6, { color: c }));
    g.push(grid(5, sg(14), (i, f) => { const a = (f - .5) * 2.35, t = [0, .55, 1, .55, 0][i], y = 73.4 - t * 2.2 - Math.sin(a) ** 2 * 1.8 * (.4 + t) - (i > 2 ? 1.5 : i === 2 ? .7 : 0); return { p: V(Math.sin(a) * (26.6 + t * 1.4), y, Math.cos(a) * (24.5 + t * 15.5)), ao: i > 2 ? .62 : 1 }; }, { color: o.cap === 'white' ? 0x7a4fe0 : 0x24304f, wrap: false }));
  } else if (o.hair === 'baby') {      // 보송보송한 짧은 머리와 정수리에 말린 한 가닥
    g.push(shell(hs, 6, th => lerp(77, 62, ss(.7, 1.9, Math.abs(th))) + wave(th, 4, 1.6), () => 1.3, { strand: .04 }));
    g.push(tube([[0, 85, 3, 3], [.5, 91, 4.5, 2.7], [3.4, 95.6, 6, 2.3], [7.2, 95, 7, 1.8], [8, 91.6, 7.4, 1.2], [6, 90.4, 7.4, .3]], sg(9), { part: P.HAIR }));
  } else if (o.hair === 'boy') {
    g.push(shell(hs, 8, boyLow, (th, t) => 2.2 + Math.abs(Math.sin(th * 3.5 + .6)) * 1.6 * ss(0, .5, t)));
    for (const [a, b, c, d, r] of [[.5, .3, -.95, 1.26, 8], [.6, .35, -.42, 1.3, 8.4], [.5, .4, .12, 1.27, 8], [.4, .35, .66, 1.3, 7.8], [.6, .3, 1.12, 1.34, 7], [-.2, .3, -1.35, 1.5, 7.4], [2.2, .15, 1.8, 1.3, 9], [-2.4, .15, -2, 1.3, 9], [3.1, .1, 3.3, 1.35, 9]]) g.push(lock(a, b, c, d, r, sg(9)));
    for (const [a, c, r] of [[-1.9, -1.2, 5], [1.2, 1.9, 4.6], [2.8, 2.2, 4.4]]) g.push(lock(a + 3.1, .3, c, .5, r, sg(8), 1.19));      // 정수리에 뜬 머리
  } else {
    const long = o.hair === 'long', L = girlLow(long ? 27 : 43, long ? 24 : 41);
    g.push(shell(hs, long ? 11 : 9, L, (th, t) => 2.7 + (long ? 1.3 : 3.4) * ss(.35, .8, t) * ss(.6, 1.2, Math.abs(th)), { long: true }));
    for (const [a, b, c, d, r] of [[.7, .3, -.62, 1.28, 9], [.6, .3, -.1, 1.33, 9], [.3, .3, .42, 1.31, 9], [.4, .3, .86, 1.3, 8]]) if (!o.beanie) g.push(lock(a, b, c, d, r, sg(9)));
    if (o.pin) for (const a of [.5, -.6]) g.push(fix(new THREE.CapsuleGeometry(1.1, 6, 3, 6).rotateZ(a).translate(-20, 74, 20.5), 0xff9fb4));
    if (o.beanie) {
      const rib = (th, t) => 4.4 + Math.sin(th * 17) * .5 * ss(.05, .4, t);
      g.push(shell(Math.round(26 * D) * 2, 7, () => 72, rib, { part: P.FIX, color: 0xfaf1e4, strand: .05 }), shell(Math.round(26 * D) * 2, 1, () => 72, () => 0, { part: P.FIX, color: 0xfaf1e4 }));
      g.push(tube([[0, 69.6, 0, 26.6, 24.4, .8], [0, 70.4, 0, 29.4, 27.2], [0, 75.6, 0, 29.2, 27], [0, 77, 0, 27, 25, .85]], Math.round(16 * D) * 2, { color: 0xfffaf0 }), ball(0, 93.6, 0, 6.4, 6, 6.4, sg(12), { color: 0xffffff }));
    }
  }
  if (o.glasses) { for (const s of [-1, 1]) g.push(fix(new THREE.TorusGeometry(7.2, .85, 6, sg(22)).scale(1, .96, 1).rotateY(s * .34).translate(s * 10.2, 59.6, 24), 0x2b3046), fix(new THREE.CylinderGeometry(.7, .7, 19, 5).rotateX(Math.PI / 2).rotateY(s * .22).translate(s * 20.2, 61, 13), 0x2b3046)); g.push(fix(new THREE.CylinderGeometry(.75, .75, 5, 5).rotateZ(Math.PI / 2).translate(0, 60.4, 26), 0x2b3046)); }
  if (o.marks) for (const [x, y, a, l] of [[-33, 82, .95, 7], [-26, 91, .45, 9]]) { const u = V(-Math.sin(a), Math.cos(a), 0); g.push(tube([[x, y, 0, .5], [x + u.x * l * .3, y + u.y * l * .3, 0, 1.4], [x + u.x * l, y + u.y * l, 0, 2.4, 1.6], [x + u.x * (l + 1.6), y + u.y * (l + 1.6), 0, .2]], 7, { color: 0x8a63f0, arm: 1 })); }      // 응원 소리 표시
  g.forEach(x => { const n = x.attributes.position.count, v = moved.get(x) || [0, 0, 0, 0], a = x.userData.aM || new Float32Array(n * 4); if (!x.userData.aM) for (let i = 0; i < n; i++) a.set(v, i * 4); x.setAttribute('aM', new THREE.BufferAttribute(a, 4)); });
  const m = mergeGeometries(g), q = m.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) + (o.baby ? 0 : LEG) * Math.min(1, Math.max(0, (q.getY(i) - 5) / 11)));      // 다리만 늘여 키를 키운다
  g.forEach(x => x.dispose()); m.scale(SIZE, SIZE, SIZE); return m;
}
/* 아기를 안아 주는 관중 3명. 아기가 트랙에 나가 있으면 worry 자세로 '이리 와' 손짓한다 */
const HOLDERS = [
  { face: 3, worry: [COME, COME], hair: 'bob', top: 0xf58fb0, bot: 0x5b678a, knit: 1, skin: 0xffdcc6, hairC: 0x8a5539 },
  { face: 1, worry: [COME_ALT, COME_ALT], hair: 'boy', glasses: 1, top: 0x2f73ea, bot: 0x39425c, hood: 1, skin: 0xffe3d2, hairC: 0x3a2a2a },
  { face: 3, worry: [COME_LAG, COME_LAG], hair: 'long', top: 0x7a4fe0, bot: 0x343b58, hood: 1, skin: 0xfdd2b8, hairC: 0x6e4433 },
];
const BABY = { face: 0, arms: [UP, UP], hair: 'baby', baby: 1, top: 0xffd45e, bot: 0xffd45e };
const glCol = h => { const c = new THREE.Color(h); return `vec3(${[c.r, c.g, c.b].map(v => v.toFixed(4)).join(', ')})`; }, UMB_C = [0xffd23f, 0xff7a8a, 0x4f9dff, 0x5fd3b4, 0xa98bf2, 0xffa552].map(glCol), glHand = leg => `vec3(${[UMB_H.x, UMB_H.y + leg, UMB_H.z].map(v => (v * SIZE).toFixed(3)).join(', ')})`;
const TOPS = [0x2a3656, 0xf3e6d3, 0x2f73ea, 0x7a4fe0, 0xc9ccd8, 0x2f8f5f, 0xf58fb0, 0x5fc3b8, 0xffc95c, 0x86b6f5], SKINS = [0xffdcc6, 0xfdd2b8, 0xffe3d2, 0xf2bd98, 0xc98a63], HAIRS = [0x2d2329, 0x3a2a2a, 0x4a2f2a, 0x33303c, 0x6e4433];

/** 체커 로고: 비스듬한 네모 칸. (x, y) 가운데, s 칸 크기 */
export function checkerLogo(g, x, y, s, color) {
  g.save(); g.translate(x, y); g.transform(1, 0, -.28, 1, 0, 0); g.fillStyle = color; for (const [i, j] of [[1, 0], [3, 0], [0, 1], [2, 1], [1, 2], [3, 2]]) g.fillRect((i - 2) * s * 1.12, (j - 1.5) * s, s * 1.12 + .5, s + .5); g.restore();
}
/** 걱정하는 얼굴: 가운데가 치켜 올라간 눈썹, 커진 눈, 물결치는 입, 식은땀. (x, y) 는 머리 도형 단위 */
function worriedFace(g, X, Y, el, INK) {
  g.lineCap = g.lineJoin = 'round';
  for (const s of [-1, 1]) {
    const x = X(s * 10.2), y = Y(59.2); el(x, y, 32, 40, '#ffffff'); g.strokeStyle = INK; g.lineWidth = 7; g.stroke(); el(x - s * 2, y + 5, 19, 24, INK); el(x - s * 2 - 6, y - 5, 7, 8, '#fff'); el(x - s * 2 + 6, y + 13, 4, 4, 'rgba(255,255,255,.9)');
    g.strokeStyle = 'rgba(74,44,38,.95)'; g.lineWidth = 11; g.beginPath(); g.moveTo(X(s * 4.6), Y(69.4)); g.quadraticCurveTo(X(s * 10), Y(68.6), X(s * 15), Y(64.8)); g.stroke();
  }
  const mx = X(0), my = Y(49.6); g.fillStyle = '#8e2b32'; g.beginPath(); g.moveTo(mx - 40, my + 18); g.bezierCurveTo(mx - 34, my - 20, mx - 14, my - 16, mx, my - 6); g.bezierCurveTo(mx + 14, my - 16, mx + 34, my - 20, mx + 40, my + 18); g.bezierCurveTo(mx + 22, my + 6, mx + 12, my + 22, mx, my + 16); g.bezierCurveTo(mx - 12, my + 22, mx - 22, my + 6, mx - 40, my + 18); g.fill(); g.strokeStyle = 'rgba(96,34,36,.95)'; g.lineWidth = 6; g.stroke();
  for (const [x, y, k] of [[20, 66, 1], [-20.5, 61, .75]]) { const a = X(x), b = Y(y); g.fillStyle = '#7fd0ff'; g.beginPath(); g.moveTo(a, b - 34 * k); g.bezierCurveTo(a + 8 * k, b - 12 * k, a + 21 * k, b - 2 * k, a + 21 * k, b + 13 * k); g.arc(a, b + 13 * k, 21 * k, 0, Math.PI); g.bezierCurveTo(a - 21 * k, b - 2 * k, a - 8 * k, b - 12 * k, a, b - 34 * k); g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.stroke(); }
}
/** kid: 아기 표정(보통 · 활짝 웃음 · 울음)만 담은 작은 그림. worry: 걱정하는 어른 얼굴 하나 */
function sheet(kid = false, worry = false) {
  const c = document.createElement('canvas'), S = 512, q = kid ? .5 : 1; c.width = S * 4 * q; c.height = S * 2 * q; const g = c.getContext('2d'); g.scale(q, q);
  const el = (x, y, a, b, f, r = 0) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); }, INK = '#3a211f';
  if (worry) worriedFace(g, x => S / 2 + x * S / 58, y => S - (y - 38) * S / 50, el, INK);
  for (let k = 0; k < (worry ? 0 : kid ? 3 : 4); k++) {
    const cry = kid && k === 2; g.save(); g.translate(k * S, 0); const X = x => S / 2 + x * S / 58, Y = y => S - (y - 38) * S / 50, U = S / 58, happy = k === 1, shout = k === 2 && !cry, girl = k === 3;
    for (const s of [-1, 1]) { const gr = g.createRadialGradient(X(s * 16.5), Y(52.6), 2, X(s * 16.5), Y(52.6), 5.6 * U); gr.addColorStop(0, 'rgba(255,118,118,.62)'); gr.addColorStop(.5, 'rgba(255,124,124,.36)'); gr.addColorStop(1, 'rgba(255,130,130,0)'); g.fillStyle = gr; g.beginPath(); g.arc(X(s * 16.5), Y(52.6), 5.6 * U, 0, 7); g.fill(); }
    g.lineCap = g.lineJoin = 'round';
    for (const s of [-1, 1]) {
      const x = X(s * 10.2), y = Y(59.4);
      if (cry) {      // 질끈 감은 눈과 볼을 타고 흐르는 눈물
        g.fillStyle = 'rgba(120,205,255,.95)'; g.beginPath(); g.moveTo(x - 20, y + 10); g.bezierCurveTo(x - 24, y + 60, x - 26 + s * 8, y + 96, x + s * 10 - 20, y + 122); g.quadraticCurveTo(x + s * 10, y + 146, x + s * 10 + 20, y + 122); g.bezierCurveTo(x + 26 + s * 8, y + 96, x + 24, y + 60, x + 20, y + 10); g.fill(); g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 6; g.beginPath(); g.moveTo(x - 6, y + 34); g.quadraticCurveTo(x - 8 + s * 4, y + 76, x + s * 8 - 6, y + 108); g.stroke();
        g.strokeStyle = INK; g.lineWidth = 12; g.beginPath(); g.moveTo(x - 33, y - 8); g.quadraticCurveTo(x, y + 26, x + 33, y - 8); g.stroke();
      } else if (happy) { g.strokeStyle = INK; g.lineWidth = 11; g.beginPath(); g.moveTo(x - 35, y + 12); g.quadraticCurveTo(x, y - 34, x + 35, y + 12); g.stroke(); }
      else {
        el(x, y, 29, 38, INK); el(x, y + 14, 20, 18, 'rgba(150,84,58,.75)'); el(x - 9, y - 14, 10.5, 12.5, '#fff'); el(x + 10, y + 13, 5.4, 6, 'rgba(255,255,255,.9)');
        if (girl) { g.strokeStyle = INK; g.lineWidth = 8; for (const [a, l] of [[-.55, 13], [-.95, 12]]) { g.beginPath(); g.moveTo(x + s * 27 * Math.cos(a), y + 36 * Math.sin(a)); g.lineTo(x + s * (27 + l) * Math.cos(a), y + (36 + l) * Math.sin(a)); g.stroke(); } }
      }
      g.strokeStyle = 'rgba(74,44,38,.85)'; g.lineWidth = girl ? 7 : 10; const by = Y(67.6); g.beginPath(); if (cry) { g.moveTo(x - s * 24, by - 12); g.quadraticCurveTo(x, by - 6, x + s * 24, by + 14); } else { g.moveTo(x - 21, by + (s < 0 ? 5 : 0)); g.quadraticCurveTo(x, by - 11, x + 21, by + (s < 0 ? 0 : 5)); } g.stroke();
    }
    const mx = X(0), my = Y(shout ? 52 : 52.8), w = shout ? 27 : happy ? 44 : 38, h = shout ? 47 : happy ? 52 : 44;      // 활짝 웃는 입
    g.beginPath(); if (cry) { g.moveTo(mx - 40, my + 40); g.bezierCurveTo(mx - 44, my - 8, mx + 44, my - 8, mx + 40, my + 40); g.bezierCurveTo(mx + 30, my + 56, mx - 30, my + 56, mx - 40, my + 40); } else if (shout) g.ellipse(mx, my + h * .42, w, h * .62, 0, 0, 7); else { g.moveTo(mx - w, my); g.quadraticCurveTo(mx, my + 13, mx + w, my); g.bezierCurveTo(mx + w * .95, my + h * 1.12, mx - w * .95, my + h * 1.12, mx - w, my); }
    g.closePath(); g.fillStyle = '#8e2b32'; g.fill(); g.save(); g.clip(); el(mx, my + h * (shout ? .95 : .9), w * .72, h * .36, '#ff8a8a'); if (!shout && !cry) { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(mx - w * .66, my - 6, w * 1.32, 18, 7); g.fill(); } g.restore(); g.strokeStyle = 'rgba(96,34,36,.9)'; g.lineWidth = 4; g.stroke();
    g.restore();
  }
  if (!kid) {
  g.save(); g.translate(0, S); g.fillStyle = '#7a4fe0'; g.font = '900 330px "Noto Sans KR","Malgun Gothic",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('B', S / 2, S / 2 + 20); g.restore();
  checkerLogo(g, S * 1.5, S * 1.5, 76, '#eef2ff'); checkerLogo(g, S * 2.5, S * 1.5, 92, '#ffffff');
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(S * 3 + 70, S + 120, S - 140, S - 240, 40); g.fill(); checkerLogo(g, S * 3.5, S * 1.5, 62, '#a98bf2');
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export const MAX_PEOPLE = 96, KID_SCALE = .52;
export function createPeople(parent) {
  const uT = { value: 0 }, uUmb = { value: 0 }, uCheer = { value: 0 }, uFill = { value: .3 }, CAP = 20;
  const makeMat = (kid, still = false, worry = false) => { const mat = new THREE.MeshStandardMaterial({ map: sheet(kid || worry, worry), vertexColors: true, roughness: .72, side: THREE.DoubleSide });
  mat.customProgramCacheKey = () => (kid ? 'kid' : worry ? 'beckon' : still ? 'still' : 'people');
  mat.onBeforeCompile = s => {
    s.uniforms.uT = uT; s.uniforms.uCheer = uCheer; s.uniforms.uFill = uFill; s.uniforms.uUmb = uUmb;
    s.vertexShader = 'attribute vec3 aP, iTop, iBot, iSkin, iHair; attribute vec4 aM; uniform float uT, uCheer, uUmb; flat varying float vPh;\n' + s.vertexShader
      .replace('#include <color_vertex>', `#include <color_vertex>
        vColor = (aP.x < 0.5 ? color : aP.x < 1.5 ? iTop : aP.x < 2.5 ? iBot : aP.x < 3.5 ? iSkin : aP.x < 4.5 ? iHair : umbTint(fract(instanceMatrix[3][0] * 0.618 + instanceMatrix[3][2] * 0.377))) * aP.y;`)
      .replace('void main() {', `vec3 umbTint(float h) { h *= 6.0; return h < 1.0 ? ${UMB_C[0]} : h < 2.0 ? ${UMB_C[1]} : h < 3.0 ? ${UMB_C[2]} : h < 4.0 ? ${UMB_C[3]} : h < 5.0 ? ${UMB_C[4]} : ${UMB_C[5]}; }
      void main() {`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = fract(instanceMatrix[3][0] * 0.271 + instanceMatrix[3][2] * 0.366) * 6.2832; vPh = ph;
        vec3 mv = aM.xyz;
        if (aM.w > 50.0) {      // 팔을 들고(raise) → 손에서 우산이 쑥 올라와(rise) → 활짝 펴진다(open). 접을 때는 거꾸로. 사람마다 조금씩 늦게
          float s0 = clamp(uUmb * 1.6 - ph * 0.095, 0.0, 1.0), rise = smoothstep(0.26, 0.54, s0), q = clamp((s0 - 0.54) / 0.46, 0.0, 1.0), open = 1.0 + 1.9 * pow(q - 1.0, 3.0) + 0.9 * pow(q - 1.0, 2.0); mv = vec3(0.0);
          if (aM.w < 95.0) transformed += aM.xyz * (1.0 - smoothstep(0.0, 0.3, s0));
          else { transformed += aM.xyz * (1.0 - open); vec3 hd = ${glHand(LEG)}; transformed = hd + (transformed - hd) * rise; }
        }
        float go = max(uCheer, 0.62 * smoothstep(0.25, 0.7, sin(uT * 0.8 + ph * 3.0)));                       // 평소엔 번갈아, 환호할 땐 다 같이 뛴다
        float b = fract(uT * 1.75 + ph), air = 4.0 * b * (1.0 - b), land = pow(1.0 - air, 5.0);
        float sq = 1.0 + 0.02 * sin(uT * 3.1 + ph) + go * (0.05 * air - 0.09 * land); transformed.y = transformed.y * sq + go * air * 5.2; transformed.xz *= 2.0 - sq;      // 웅크렸다 폴짝
        float w = aP.z * aP.z; transformed += mv * w * sin(uT * (6.0 + 1.5 * sin(ph * 5.0)) + ph + aM.w) * (0.75 + 0.35 * uCheer);
        transformed.y += w * go * air * 1.2; transformed.x += sin(uT * 1.9 + ph) * 0.045 * position.y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>
      uniform float uFill, uT, uCheer; flat varying float vPh;
      /* 얼굴: 눈 높이만 납작하게 눌러 깜빡이고, 윗입술을 고정한 채 입을 여닫는다. 좌표는 머리 도형과 같은 단위 */
      vec4 faceAt(vec2 uv) {
        vec2 dx = dFdx(uv), dy = dFdy(uv); float shut = 0.0;
        float c = floor(uv.x * 4.0), x = (fract(uv.x * 4.0) - 0.5) * 58.0, y = (uv.y * 2.0 - 1.0) * 50.0 + 38.0;
        if (uv.y < 0.5) {}      // 모자·옷 그림은 그대로
        else if (abs(y - 59.4) < 4.9 && abs(abs(x) - 10.2) < 5.2) {
          float t = uT * 0.36 + vPh, n = floor(t), h = fract(sin(n * 12.99 + vPh * 78.2) * 437.58), f = fract(t) / 0.36;                 // 약 2.8초마다, 가끔 두 번
          float open = smoothstep(0.0, 0.09, f) * smoothstep(0.0, 0.07, 2.7778 - f);
          if (h > 0.7) open *= smoothstep(0.03, 0.09, abs(f - 0.3));
          shut = smoothstep(0.45, 0.2, open); y = 59.4 + clamp((y - 59.4) / max(open, 0.13), -4.9, 4.9); if (c == 1.0 && h < 0.45) c = 0.0;                                     // 웃는 눈은 이따금 동그랗게 뜬다
        } else if (y < 53.0 && y > 43.0 && abs(x) < 7.0) {
          float talk = 0.5 + 0.5 * sin(uT * (8.0 + 2.0 * sin(vPh * 7.0)) + vPh * 3.0), say = max(uCheer, smoothstep(-0.5, 0.2, sin(uT * 1.1 + vPh * 5.0)));
          y = max(43.5, 53.0 - (53.0 - y) / mix(0.8, mix(0.32, 1.2, talk), say));
        }
        vec4 o = textureGrad(map, uv.y < 0.5 ? uv : vec2((c + x / 58.0 + 0.5) / 4.0, ((y - 38.0) / 50.0 + 1.0) / 2.0), dx, dy); o.rgb = mix(o.rgb, vec3(0.042, 0.015, 0.014), shut * step(0.6, o.a)); return o;      // 감은 눈은 짙은 선만
      }
`).replace('#include <map_fragment>', '').replace('#include <color_fragment>', '#include <color_fragment>\n vec4 fc = faceAt(vMapUv); diffuseColor.rgb = mix(diffuseColor.rgb, fc.rgb, fc.a);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uFill;');      // 그늘진 얼굴도 화사하게
    /* 아기: 자리가 계속 바뀌므로 박자를 위치가 아니라 번호로 정하고, 제자리 뛰기 대신 두 발을 번갈아 내딛는다 (iWalk: 걸음 크기) */
    if (kid) s.vertexShader = s.vertexShader.replace('attribute vec3 aP,', 'attribute float iWalk; attribute vec3 aP,').replace(/float ph = fract\([^;]*;/, 'float ph = float(gl_InstanceID) * 2.1 + 0.6;').replace(/float go = max[^;]*;/, 'float go = 0.0;')
      .replace('transformed.y += w * go', 'if (position.y < 5.4) { float st = sin(uT * 17.0) * sign(position.x) * iWalk * (1.0 - position.y / 5.4); transformed.z += st * 3.2; transformed.y += max(0.0, st) * 1.6; }\n        transformed.y += w * go');
    /* 아기를 안고 있을 때는 뛰거나 흔들지 않는다 */
    if (still) s.vertexShader = s.vertexShader.replace(/float go = max[^;]*;/, 'float go = 0.0;').replace(/transformed\.x \+= sin\(uT \* 1\.9[^;]*;/, '');
    /* 이리 와 손짓: 손을 앞으로 들었다가 아래로 쓸어 당긴다 (앞뒤와 위아래의 박자가 어긋나 타원을 그린다) */
    if (worry) s.vertexShader = s.vertexShader.replace(/transformed \+= mv \* w \* sin[^;]*;/, 'float bq = uT * 7.5 + aM.w; transformed += w * vec3(mv.x * cos(bq), mv.y * sin(bq), mv.z * cos(bq - 0.5));');
    /* 아기 표정(iMood): 0 보통, 1 활짝 웃음, 2 울음. 웃거나 울 때는 깜빡이지 않는다 */
    if (kid) {
      s.vertexShader = s.vertexShader.replace('attribute float iWalk;', 'attribute float iWalk, iMood; flat varying float vMood;').replace('vPh = ph;', 'vPh = ph; vMood = iMood;');
      s.fragmentShader = s.fragmentShader.replace('flat varying float vPh;', 'flat varying float vPh, vMood;').replace('float c = floor(uv.x * 4.0),', 'float c = floor(vMood + 0.5),').replace('else if (abs(y - 59.4) < 4.9', 'else if (c < 0.5 && abs(y - 59.4) < 4.9').replace('say = max(uCheer,', 'say = max(max(uCheer, step(0.5, c)),');
    }
  }; return mat; }, mat = makeMat(false);
  const cache = {}, geo = (k, D, umb = false) => cache[k + ':' + D + umb] ||= person(umb ? { ...KINDS[k], umb } : KINDS[k], D), attr = () => new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
  const meshes = KINDS.map((k, i) => { const m = new THREE.InstancedMesh(geo(i, .6), mat, CAP); m.frustumCulled = false; m.count = 0; m.receiveShadow = true; m.userData = { inst: { iTop: attr(), iBot: attr(), iSkin: attr(), iHair: attr() }, n: 0 }; parent.add(m); return m; });
  let wet = false, dense = .6; const use = (m, i, D) => { const g = geo(i, D, wet); for (const k in m.userData.inst) g.setAttribute(k, m.userData.inst[k]); m.geometry = g; };
  meshes.forEach((m, i) => use(m, i, .6));
  /* 아기 3명: 크기는 어른 관중의 절반. 매 프레임 위치를 정한다 */
  const kids = new THREE.InstancedMesh(person(BABY, .8), makeMat(true), 3), kM = new THREE.Matrix4(), kQ = new THREE.Quaternion(), kE = new THREE.Euler(0, 0, 0, 'YXZ'), kP = V(0, 0, 0), kS = V(1, 1, 1).multiplyScalar(KID_SCALE);
  { const c = new THREE.Color(), at = (n, a) => kids.geometry.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(a.flatMap(h => { c.setHex(h); return [c.r, c.g, c.b]; })), 3));
    at('iTop', [0xffcf52, 0x7fd8c0, 0xffa3bd]); at('iBot', [0xffcf52, 0x7fd8c0, 0xffa3bd]); at('iSkin', [0xffdcc6, 0xffe3d2, 0xfdd2b8]); at('iHair', [0x6e4433, 0x3a2a2a, 0x8a5539]); }
  const walk = new THREE.InstancedBufferAttribute(new Float32Array(3), 1); walk.setUsage(THREE.DynamicDrawUsage); kids.geometry.setAttribute('iWalk', walk); kids.instanceMatrix.setUsage(THREE.DynamicDrawUsage); kids.frustumCulled = false; kids.castShadow = kids.receiveShadow = true;
  const mood = new THREE.InstancedBufferAttribute(new Float32Array(3), 1); mood.setUsage(THREE.DynamicDrawUsage); kids.geometry.setAttribute('iMood', mood);
  /* 안아 주는 관중: 한 사람마다 안은 모습과 '이리 와' 손짓하는 모습을 만들어 두고 바꿔 보여 준다 */
  const stillM = makeMat(false, true), worryM = makeMat(false, true, true), holders = HOLDERS.map(o => [true, false].map(hold => {
    const m = new THREE.InstancedMesh(person(hold ? { ...o, arms: [HOLD, HOLD] } : { ...o, face: 0, arms: o.worry }, .8), hold ? stillM : worryM, 1), c = new THREE.Color();
    for (const [n, h] of [['iTop', o.top], ['iBot', o.bot], ['iSkin', o.skin], ['iHair', o.hairC]]) { c.setHex(h); m.geometry.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array([c.r, c.g, c.b]), 3)); }
    m.frustumCulled = false; m.castShadow = m.receiveShadow = true; kids.add(m); return m;
  })), one = V(1, 1, 1);
  /* 펜스 너머로 아기를 안아 올리려고 딛고 선 발판. 안아 주는 관중과 자리가 겹치는 사람은 잠시 감춘다 */
  const steps = HOLDERS.map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(12, 1, 6), new THREE.MeshStandardMaterial({ color: 0x7a4fe0, roughness: .6 })); m.receiveShadow = true; kids.add(m); return m; });
  const stood = [], hAt = HOLDERS.map(() => V(1e6, 0, 1e6)), zero = new THREE.Matrix4().makeScale(0, 0, 0); let crowded = false;
  const clearSpots = () => { crowded = false; stood.forEach(o => { const x = o.x + parent.position.x, z = o.z + parent.position.z; o.m.setMatrixAt(o.n, hAt.some(h => Math.hypot(h.x - x, h.z - z) < 14) ? zero : o.at); o.m.instanceMatrix.needsUpdate = true; }); };
  /* 비 오는 날의 모습은 처음 비가 올 때(또는 한가할 때 미리) 만들어 두고 갈아 끼운다. 아기는 비가 오면 품으로 돌아가므로 우산이 없다 */
  const share2 = (from, to, names) => { for (const n of names) to.setAttribute(n, from.attributes[n]); return to; }, TINT = ['iTop', 'iBot', 'iSkin', 'iHair'];
  const wear = holders.flatMap((h, i) => h.map((m, j) => [m, () => person({ ...HOLDERS[i], ...(j ? { face: 0, arms: HOLDERS[i].worry } : { arms: [HOLD, HOLD] }), umb: 1 }, .8), TINT])).map(([m, make, names]) => { const dry = m.geometry; let g = null; return { m, dry, get wet() { return g ||= share2(dry, make(), names); }, get done() { return !!g; } }; });
  let share = 1, cheer = 0;
  const count = () => meshes.forEach(m => { m.count = Math.ceil(m.userData.n * share); });
  return {
    meshes, kids,
    /** 아기 i 의 자리: 바라보는 방향 ry, 걸음 w(0~1), 표정 m(0 보통 · 1 웃음 · 2 울음). 걸을 때 뒤뚱거린다 */
    setKid(i, x, y, z, ry, w, lean = 0, m = 0) {
      if (mood.getX(i) !== m) { mood.setX(i, m); mood.needsUpdate = true; }
      const b = Math.sin(uT.value * 17 + i); walk.setX(i, w); walk.needsUpdate = true; kE.set(lean + w * .08, ry, b * .13 * w);
      kids.setMatrixAt(i, kM.compose(kP.set(x, y + Math.abs(b) * .35 * w, z), kQ.setFromEuler(kE), kS)); kids.instanceMatrix.needsUpdate = true;
    },
    /** 아기 i 를 안아 주는 관중의 자리. hold: 안고 있나, lean: 앞으로 숙인 정도, side·turn: 천천히 움직이는 좌우·고개 돌림 */
    setHolder(i, x, y, z, ry, hold, lean = 0, side = 0, turn = 0) {
      if (Math.hypot(hAt[i].x - x, hAt[i].z - z) > .5) { hAt[i].set(x, 0, z); crowded = true; steps[i].position.set(x, y / 2, z); steps[i].scale.y = y; steps[i].rotation.y = Math.round(ry / (Math.PI / 2)) * Math.PI / 2; }      // 발판은 펜스와 나란히: 비스듬하면 모서리가 펜스를 뚫는다
      const [a, b] = holders[i], m = hold ? a : b; a.visible = hold; b.visible = !hold; kE.set(lean, ry + turn, -side * .05); m.setMatrixAt(0, kM.compose(kP.set(x + Math.cos(ry) * side, y, z - Math.sin(ry) * side), kQ.setFromEuler(kE), one)); m.instanceMatrix.needsUpdate = true;
    },
    /** spots: [{x, z, ry}] — 앞에서부터 고르게 섞여 있어야 한다(낮은 화질에서는 앞쪽 일부만 그린다) */
    place(spots) {
      const r = seeded(2024), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0), c = new THREE.Color(), pick = a => a[Math.floor(r() * a.length)]; meshes.forEach(m => { m.userData.n = 0; }); stood.length = 0; crowded = true;
      spots.slice(0, MAX_PEOPLE).forEach((p, i) => {
        let k = p.k ?? i % KINDS.length; while (meshes[k].userData.n >= CAP) k = (k + 1) % KINDS.length; const m = meshes[k], n = m.userData.n++, s = .92 + r() * .16, K = KINDS[k], own = r() < .5;
        m.setMatrixAt(n, m4.compose(V(p.x, p.y || 0, p.z), q.setFromAxisAngle(up, p.ry), V(s, s, s))); stood.push({ m, n, x: p.x, z: p.z, at: m4.clone() });
        const set = (a, hex) => { c.setHex(hex); m.userData.inst[a].setXYZ(n, c.r, c.g, c.b); };
        set('iTop', own ? K.top : pick(TOPS)); set('iBot', K.bot); set('iSkin', SKINS[Math.floor(r() ** 1.6 * SKINS.length)]); set('iHair', K.hairC && own ? K.hairC : pick(HAIRS));
      });
      meshes.forEach(m => { m.instanceMatrix.needsUpdate = true; for (const k in m.userData.inst) m.userData.inst[k].needsUpdate = true; }); count();
    },
    setNight(on) { uFill.value = on ? .1 : .3; },
    /** 우산을 편 정도 0~1. 0 보다 크면 우산을 든 모습으로, 0 이면 원래 모습으로 */
    openUmbrella(k) { uUmb.value = k; const on = k > 0; if (wet === on) return; wet = on; meshes.forEach((m, i) => use(m, i, dense)); wear.forEach(w => { w.m.geometry = on ? w.wet : w.dry; }); },
    /** 우산 든 모습을 하나만 미리 만든다. 더 만들 것이 없으면 false */
    warm() { for (let i = 0; i < KINDS.length; i++) if (!cache[i + ':' + dense + 'true']) { geo(i, dense, true); return true; } const w = wear.find(x => !x.done); return !!(w && w.wet); },
    setQuality(q) { share = [.6, .85, 1][q]; dense = q ? 1 : .6; meshes.forEach((m, i) => { use(m, i, dense); m.castShadow = q > 1; }); count(); },
    cheer(k) { cheer = Math.max(cheer, k); },
    tick(dt) { if (crowded) clearSpots(); uT.value += dt; cheer = Math.max(0, cheer - dt * .35); uCheer.value = Math.min(1, cheer); },
  };
}
