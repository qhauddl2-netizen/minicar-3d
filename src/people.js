// 관중: 실제 인체 비율(cm)로 만든 사람 6종. 종류마다 그리기 1번(인스턴싱)이고 옷·피부·머리 색은 사람마다 다르다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MM } from './track.js';

const P = { FIX: 0, TOP: 1, BOT: 2, SKIN: 3, HAIR: 4 }, CM = 10 * MM;
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const V = (x, y, z) => new THREE.Vector3(x, y, z), lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

/** 격자(줄 × 칸+1)로 면을 만든다. 이음새 노멀을 합쳐서 매끈하게 한다 */
function grid(rows, cols, at, { part = P.FIX, color = 0xffffff, wrap = true, arm = 0 } = {}) {
  const pos = [], uv = [], aP = [], c = new THREE.Color(color), col = [], idx = [], W = cols + 1, cen = [];
  for (let i = 0; i < rows; i++) { const m = V(0, 0, 0); for (let j = 0; j < W; j++) { const o = at(i, j / cols); pos.push(o.p.x, o.p.y, o.p.z); m.add(o.p); uv.push(o.u ?? 0, o.v ?? 0); aP.push(o.part ?? part, o.ao ?? 1, typeof arm === 'function' ? arm(o.p) : arm); col.push(c.r, c.g, c.b); } cen.push(m.divideScalar(W)); }
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols; j++) { const a = i * W + j; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  let n = g.attributes.normal, s = 0; for (let i = 0; i < rows; i++) for (let j = 0; j < W; j++) { const k = i * W + j; s += (pos[k * 3] - cen[i].x) * n.getX(k) + (pos[k * 3 + 1] - cen[i].y) * n.getY(k) + (pos[k * 3 + 2] - cen[i].z) * n.getZ(k); }
  if (s < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals(); n = g.attributes.normal; }      // 항상 바깥을 보게
  if (wrap) for (let i = 0; i < rows; i++) { const a = i * W, b = a + cols, v = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aP', new THREE.Float32BufferAttribute(aP, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
/** 관: [x, y, z, 가로 반지름, 앞뒤 반지름, 음영] 을 잇는다. sq 가 클수록 단면이 네모지다 */
function tube(st, seg, o = {}) {
  const pts = st.map(s => V(s[0], s[1], s[2])), sq = 2 / (o.sq || 2), wr = o.wrinkle || 0;
  const fr = pts.map((p, i) => { const t = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize(), ref = o.ref || V(1, 0, 0), u = ref.clone().addScaledVector(t, -ref.dot(t)).normalize(); return [u, t.cross(u)]; });
  return grid(st.length, seg, (i, f) => {
    const a = f * Math.PI * 2 + Math.PI / 2, c = Math.cos(a), s = Math.sin(a), q = v => Math.sign(v) * Math.abs(v) ** sq, k = 1 + wr * Math.sin(i * 2.3 + a * 2 + Math.sin(i * 1.1 + a * 3) * 1.4), S = st[i];
    return { p: pts[i].clone().addScaledVector(fr[i][0], q(c) * S[3] * k).addScaledVector(fr[i][1], q(s) * S[4] * k), ao: (S[5] ?? 1) * (1 + (k - 1) * 3.2) };
  }, o);
}
/* 머리: 턱(149) ~ 정수리(172). θ=0 이 얼굴 정면 */
const HEAD = [[148.6, 1.6, 2, 5.6], [149.6, 3.7, 4, 4.7], [151.5, 5.1, 6, 3.4], [154, 6.1, 7.7, 2.1], [157, 6.8, 8.7, 1.1], [160, 7.2, 9.3, .5], [163, 7.5, 9.7, .1], [166, 7.5, 9.6, -.2], [168.7, 6.8, 8.6, -.4], [170.7, 5, 6.4, -.5], [171.8, 2.8, 3.6, -.5], [172.2, .1, .1, -.5]];
function headAt(y, th, off = 0) {
  y = Math.min(172.2, Math.max(148.6, y)); let i = 0; while (i < HEAD.length - 2 && HEAD[i + 1][0] < y) i++;
  const a = HEAD[i], b = HEAD[i + 1], t = (y - a[0]) / (b[0] - a[0]), rx = lerp(a[1], b[1], t), rz = lerp(a[2], b[2], t), z = lerp(a[3], b[3], t);
  return V(Math.sin(th) * (rx * 1.06 + off), y, Math.cos(th) * (rz + off) + z);
}
function head(seg, tile) {
  const ys = [148.6, 149.6, 151, 152.6, 154, 155.4, 156.8, 158, 159.2, 160.6, 162, 163.2, 164.6, 166.5, 169, 171, 172.2];
  const f = grid(ys.length, seg, (i, u) => {
    const th = (u - .5) * Math.PI * 2, y = ys[i], p = headAt(y, th), g = (w, t) => Math.exp(-((th / w) ** 2)) * t;
    p.z += g(.19, 2.5 * ss(163.6, 158.6, y) * ss(156.9, 158.2, y)) + g(.3, .45 * Math.exp(-(((y - 155) / 1.3) ** 2))) + g(.35, .35 * Math.exp(-(((y - 150.6) / 1.4) ** 2)));      // 코 · 입술 · 턱
    const eye = Math.exp(-(((Math.abs(th) - .4) / .2) ** 2) - ((y - 162) / 1.4) ** 2); p.z -= eye * .75;
    return { p, u, v: (tile + (y - 148) / 25) / 4, ao: (1 - eye * .12) * lerp(.72, 1, ss(148, 153, y)) };
  }, { part: P.SKIN });
  const ear = s => tube([[s * 7.4, 158.4, -.6, .5, .9, .8], [s * 8, 159.6, -.8, .8, 1.5, .9], [s * 8.5, 161.6, -1, .9, 1.9], [s * 8.4, 163, -1.1, .7, 1.5], [s * 7.8, 163.8, -1, .2, .4]], 6, { part: P.SKIN });
  return [f, ear(1), ear(-1)];
}
/** 머리카락: 정수리에서 헤어라인 low(θ)까지 머리를 덮는 껍질 */
function shell(seg, rows, low, thick, o = {}) {
  return grid(rows + 1, seg, (i, u) => {
    const th = (u - .5) * Math.PI * 2, t = i / rows, lo = low(th), y = lerp(172.2, lo, t < 1 ? t : .985), k = i === 0 ? 0 : thick(th, y) * (t < 1 ? 1 : .12) + (o.rough || 0) * Math.sin(th * 9 + i * 1.7) * (t < 1 ? 1 : 0);
    const p = headAt(y, th, k); p.y += (1 - t) ** 2 * (o.top ?? 1.5);
    if (y < 158 && o.long) { const d = 158 - y; p.x = Math.sin(th) * (8.4 + k * .4 + d * .06); p.z = Math.cos(th) * (8.6 - d * .06) - 1.4 - d * .05; p.y = y; }
    return { p, ao: lerp(1, .68, t) * (1 + Math.sin(th * 17 + Math.sin(th * 5) * 2) * .13) };
  }, { part: P.HAIR, ...o });
}
const male = th => { const a = Math.abs(th); return a < .85 ? 167.2 - a * .5 : a < 1.25 ? lerp(166.7, 161, ss(.85, 1.25, a)) : a < 1.75 ? lerp(161, 164.2, ss(1.3, 1.7, a)) : lerp(164.2, 153, ss(1.75, 2.3, a)); };
const cylinder = (a, b, r, seg, o) => tube([[...a, .01, .01], [...a, r, r], [...b, r, r], [...b, .01, .01]], seg, o);
function boxG(w, h, d, x, y, z, color, arm, rx = 0) { const g = new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), n = g.attributes.position.count, c = new THREE.Color(color), a = [], b = []; for (let i = 0; i < n; i++) { a.push(0, 1, arm); b.push(c.r, c.g, c.b); } g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('aP', new THREE.Float32BufferAttribute(a, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b, 3)); return g; }

/** 한 사람. o: { fem, arms: [왼, 오른] 각 [팔꿈치, 손목, 손끝], hair, sleeve, skirt, cap, phone, face, knee } */
function person(o, D) {
  const g = [], sg = n => Math.max(6, Math.round(n * D)), F = o.fem ? 1 : 0, sw = F ? 15.2 : 17.8, sy = 133;
  g.push(...head(Math.round(12 * D) * 2, o.face));
  g.push(tube([[0, 138, -1.5, 7.5, 6.5, .75], [0, 142, -1, 5.9 - F, 5.9 - F, .72], [0, 147, .2, 5.3 - F, 5.6 - F, .55], [0, 152, .8, 5.2 - F, 5.8 - F, .5]], sg(12), { part: P.SKIN }));
  // 상의
  const T = F ? [[83, 17.3, 12, .7], [86, 17.2, 12, 1], [93, 15.7, 11.4], [101, 13.4, 10], [109, 13.6, 10.3], [117, 15, 12.6], [122, 15.5, 13], [128, 15.8, 11.3], [134.6, 15, 9.2], [139.6, 11.8, 8, .97], [142.8, 8.2, 6.9, .92], [144.2, 6.6, 6.3, .8], [142.8, 5.8, 5.6, .5]].filter(t => !o.skirt || t[0] > 100)
    : [[82, 18.2, 12.4, .7], [85, 18.1, 12.4, 1], [93, 17.3, 12], [101, 16.5, 11.5], [109, 16.8, 11.9], [117, 17.9, 12.5], [124, 18.6, 12.6], [130, 18.7, 11.6], [136, 17.2, 9.9], [140.8, 13, 8.5, .97], [144.2, 9, 7.5, .92], [145.8, 7.3, 6.9, .8], [144.2, 6.4, 6, .5]];
  if (!o.jacket) g.push(tube(T.map(([y, rx, rz, a]) => [0, y, y > 134 ? -.8 : 0, rx, rz, a ?? 1]), sg(20), { part: P.TOP, sq: 2.35, wrinkle: .013 }));
  else {
    g.push(tube(T.map(([y, rx, rz, a], i) => [0, y, y > 134 ? -.8 : 0, rx, rz, a ?? 1]), sg(16), { color: 0xe9e9e6, sq: 2.3 }));                      // 안에 받쳐 입은 티
    g.push(grid(T.length - 1, sg(20), (i, u) => { const [y, rx, rz, a] = T[i], open = lerp(.16, .5, ss(100, 143, y)), th = lerp(open, Math.PI * 2 - open, u), q = v => Math.sign(v) * Math.abs(v) ** .86, k = 1 + .012 * Math.sin(i * 2.3 + th * 3); return { p: V(q(Math.sin(th)) * (rx + 1.3) * k, y - (i ? 0 : 3), q(Math.cos(th)) * (rz + 1.5) * k - (y > 134 ? .8 : 0)), ao: a ?? 1 }; }, { part: P.TOP, wrap: false }));
    g.push(tube([[0, 139, -3.4, 10, 7, .8], [0, 143.5, -2.6, 8.4, 7.6, .9], [0, 145.6, -2.6, 8.2, 7.6, 1], [0, 143, -2.4, 7, 6.6, .5]], sg(12), { part: P.TOP }));
  }
  // 하의와 다리
  const [kl, kr] = o.knee || [[9.4, 47, 1.5], [10.6, 47, 1]], hipX = F ? 8.4 : 8.7;
  if (!o.skirt) g.push(tube([[0, 79, 0, 11, 8.6, .45], [0, 82, 0, 14.6, 9.8, .6], [0, 90, 0, 14.2, 9.6, .7], [0, 96, 0, 12, 8.6, .7]], sg(14), { part: P.BOT, sq: 2.3 }));
  if (o.skirt) g.push(grid(6, sg(28), (i, u) => { const t = i / 5, th = u * Math.PI * 2, y = lerp(103, 56, t), r = 1 + Math.cos(th * 11) * .055 * t; return { p: V(Math.sin(th) * lerp(14, 21.5, t ** .8) * r, y, Math.cos(th) * lerp(10.6, 17, t ** .8) * r), ao: 1 + Math.cos(th * 11) * .16 * t }; }, { part: P.BOT }));
  for (const s of [-1, 1]) {
    const k = s < 0 ? kl : kr, ax = s * (Math.abs(k[0]) + .6), hx = s * hipX, kx = s * Math.abs(k[0]), bare = o.skirt || o.shorts;
    if (bare) {
      if (o.shorts) g.push(tube([[hx * .9, 86, 0, 8.2, 9.5, .7], [lerp(hx, kx, .4), 70, .5, 8.7, 9.3, .95], [lerp(hx, kx, .85), 53, 1, 8.6, 9], [lerp(hx, kx, .8), 54.5, 1, 7.4, 7.8, .5]], sg(12), { part: P.BOT, wrinkle: .02 }));
      g.push(tube([[lerp(hx, kx, .5), 66, .5, 7.4, 8, .6], [lerp(hx, kx, .8), 54, 1, 6.4, 6.8, .8], [kx, 47, k[2], 5.4, 5.9], [kx, 42, k[2] - .4, 5, 5.4], [lerp(kx, ax, .4), 33, -.6, 5.3, 6.1], [lerp(kx, ax, .7), 22, -.8, 4.1, 4.6], [ax, 11, -.6, 3.1, 3.7], [ax, 6, 0, 3.4, 4.2, .8]], sg(12), { part: P.SKIN }));
      g.push(tube([[ax, 15, -.7, 3.6, 4.2], [ax, 11, -.6, 3.7, 4.4], [ax, 6, 0, 3.9, 4.8, .8]], sg(10), { color: 0xf2f2f2 }));
    } else {
      const w = F ? -.7 : .4;
      g.push(tube([[hx * .9, 87, 0, 8, 9.6, .6], [hx, 80, 0, 8.5 + w * .5, 9.7, .72], [lerp(hx, kx, .35), 70, .6, 8.2 + w, 9.2 + w, .9], [lerp(hx, kx, .7), 58, 1, 7.3 + w, 8 + w], [kx, 49, k[2], 6.5 + w, 7.1 + w, .93], [kx, 44, k[2] - .3, 6.4 + w, 6.9 + w, 1.05], [lerp(kx, ax, .4), 33, -.4, 6.2 + w, 6.8 + w], [lerp(kx, ax, .7), 21, -.6, 5.6 + w, 6.3 + w, 1], [ax, 11, -.2, 5.5 + w, 6.3 + w, .92], [ax, 7.4, .2, 5.7 + w, 6.8 + w, .85], [ax, 5, .3, 5.6 + w, 6.7 + w, .6]], sg(12), { part: P.BOT, wrinkle: .028 }));
    }
    const shoe = (y0, y1, c, wd) => grid(8, sg(12), (i, u) => { const t = i / 7, z = lerp(-6.6, 19.4, t), a = u * Math.PI * 2, e = Math.sqrt(Math.max(.02, 1 - Math.abs(t * 2 - 1) ** 3.4)), rx = (3.5 + 1.2 * ss(.2, .75, t)) * e + wd, top = lerp(y0, y1 === null ? lerp(9.4, 4.6, ss(.2, .72, t)) * lerp(.55, 1, e) : y1, 1), h = (top - y0) / 2, q = v => Math.sign(v) * Math.abs(v) ** .75; return { p: V(ax + s * t * 2.6 + q(Math.cos(a)) * rx, y0 + h + q(Math.sin(a)) * h, z), ao: lerp(.8, 1, ss(-1, 1, Math.sin(a))) }; }, { color: c });
    g.push(shoe(1.6, null, o.shoe ?? 0x2a2d33, 0), shoe(0, 2.6, 0xe8e8e4, .5));
  }
  // 팔: 소매 · 맨팔 · 손
  o.arms.forEach(([E, W, H], i) => {
    const s = i ? 1 : -1, m = v => V(v[0] * s, v[1], v[2]), S = V(s * sw, sy - F, -.8), e = m(E), w = m(W), h = m(H), mix = (a, b, t) => a.clone().lerp(b, t), st = (p, r, r2 = r, a = 1) => [p.x, p.y, p.z, r, r2, a], armW = p => Math.min(1, p.distanceTo(S) / 55), ref = Math.abs(e.clone().sub(S).normalize().x) > .75 ? V(0, 0, 1) : V(1, 0, 0), th = F ? .84 : 1;
    const sh = [st(V(s * (sw - 7), sy + 1, -.8), 4.6, 5.6, .85), st(V(s * (sw - 3), sy + .6, -.8), 5.7 * th, 6.6 * th), st(mix(S, e, .06), 6.2 * th, 6.7 * th), st(mix(S, e, .2), 6.3 * th, 6.5 * th)];
    if (o.sleeve || o.jacket) g.push(tube([...sh, st(mix(S, e, .5), 5.7 * th), st(mix(S, e, .88), 5.2 * th), st(mix(e, w, .08), 5.2 * th, 5.2 * th, .92), st(mix(e, w, .4), 5 * th), st(mix(e, w, .8), 4.3 * th), st(mix(e, w, .97), 4.1 * th, 4.1 * th, .95), st(mix(e, w, .93), 3 * th, 3 * th, .5)], sg(11), { part: P.TOP, ref, arm: armW, wrinkle: .035 }));
    else {
      g.push(tube([...sh, st(mix(S, e, .4), 6.2 * th), st(mix(S, e, .64), 6.2 * th, 6.2 * th, .97), st(mix(S, e, .6), 4.8 * th, 4.8 * th, .5)], sg(11), { part: P.TOP, ref, arm: armW, wrinkle: .025 }));
      g.push(tube([st(mix(S, e, .5), 4.5 * th, 4.5 * th, .7), st(mix(S, e, .78), 4.3 * th), st(e, 3.9 * th), st(mix(e, w, .25), 4.2 * th), st(mix(e, w, .6), 3.5 * th), st(w, 2.6 * th, 2.4 * th)], sg(10), { part: P.SKIN, ref, arm: armW }));
    }
    if (o.pocket !== i) {
      const f = o.fist, L = h.clone().sub(w), at = t => w.clone().addScaledVector(L, t), side = V(0, 0, 1);
      g.push(tube(f ? [st(at(-.1), 2.4), st(at(.12), 3.2, 3), st(at(.32), 4.3, 3.7), st(at(.5), 4.3, 3.8), st(at(.62), 3, 2.6), st(at(.66), .3)] : [st(at(-.1), 2.3 * th, 2.1 * th), st(at(.12), 2.9 * th, 1.8 * th), st(at(.38), 4 * th, 1.7 * th), st(at(.55), 3.9 * th, 1.5 * th, .95), st(at(.8), 3.5 * th, 1.4 * th), st(at(.96), 2.6 * th, 1.1 * th), st(at(1), .2)], sg(9), { part: P.SKIN, ref: side, arm: armW }));
      const a = at(.14), b = at(.5); b.z += f ? 3.4 : 5; b.x -= s * 1; g.push(tube([st(a, 1.4, 1.4, .9), st(mix(a, b, .55), 1.4), st(b, 1.05), st(mix(a, b, 1.08), .2)], 6, { part: P.SKIN, arm: armW }));
    }
  });
  // 머리 모양
  const hs = Math.round(16 * D) * 2;
  if (o.hair === 'long') g.push(shell(hs, 12, th => { const a = Math.abs(th); return a < .5 ? 166.6 - a * 2 : a < 1.02 ? lerp(165.6, 150, ss(.5, 1.02, a)) : lerp(142, 131, ss(1.02, 2, a)); }, () => 1.5, { long: true }));
  else if (o.hair === 'tail') { g.push(shell(hs, 8, th => { const a = Math.abs(th); return a < .7 ? 167.3 - a : a < 1.3 ? lerp(166.6, 162, ss(.7, 1.3, a)) : lerp(162, 155, ss(1.5, 2.3, a)); }, () => .95)); g.push(tube([[0, 166, -8.5, 1.4, 1.4, .7], [0, 167.4, -12, 2.6, 2.3], [0, 163, -15.6, 3.2, 2.6], [0, 154, -15.5, 3.1, 2.4], [0, 146, -13.6, 2.2, 1.7], [0, 140, -12.6, .3, .3]], sg(9), { part: P.HAIR, wrinkle: .05 })); }
  else if (o.cap) {
    const col = o.cap === 1 ? { part: P.BOT } : { color: o.cap };
    g.push(shell(hs, 6, th => Math.max(male(th), 153), () => .7)); g.push(shell(hs, 5, () => 165.4, () => 1.7, { ...col, top: 4.2, part: col.part ?? P.FIX }));
    g.push(grid(4, sg(12), (i, u) => { const a = (u - .5) * 2.3, t = [0, 1, 1, 0][i], r = lerp(10.6, 17.6 - Math.abs(a) * 2.4, t); return { p: V(Math.sin(a) * lerp(9, 9.6, t), 166.2 - t * 1.6 - Math.abs(Math.sin(a)) ** 2 * 1.4 - (i > 1 ? .5 : 0), Math.cos(a) * r), ao: i > 1 ? .5 : 1 }; }, { ...col, wrap: false }));
  } else g.push(shell(hs, 9, male, (th, y) => 1.3 + ss(164, 171, y) * .9, { rough: .22 }));
  if (o.phone) { g.push(boxG(7.4, 15, .9, 0, 157, 31.6, 0x15171c, .8), boxG(6.8, 14, .2, 0, 157, 31.05, 0x5f8fc9, .8)); }
  if (o.bag) g.push(tube([[-9, 140, 7, .8, .5], [0, 118, 13.6, .8, .5], [14, 95, 12, .8, .5], [18, 90, 2, .8, .5]], 6, { color: 0x3a2f28 }), boxG(7, 16, 18, 20.5, 84, 0, 0x4b3a2e, 0));
  const m = mergeGeometries(g.map(x => x.index ? x : x)); g.forEach(x => x.dispose());
  if (o.kid) { const p = m.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = ss(143, 149, y) * (m.attributes.aP.getZ(i) > 0 ? 0 : 1), k = 1 + .32 * t; p.setXYZ(i, p.getX(i) * k, t ? 144 + (y - 144) * k : y, p.getZ(i) * k); } }      // 아이는 머리가 상대적으로 크다
  m.scale(CM * o.h / 172, CM * o.h / 172, CM * o.h / 172); return m;
}
/* 팔 자세는 오른팔 기준 [팔꿈치, 손목, 손끝] (cm) */
const HANG = [[23, 111, -2], [24.5, 87, 5], [23.8, 69, 7]], UP = [[27, 158, 3], [21, 182, 6], [20, 200, 7]], CLAP = [[22, 113, 4], [7.5, 119, 22], [1.7, 129, 33]], POCKET = [[25, 112, -4], [18.5, 91, 4], [17, 84, 6]], PHONE = [[17, 121, 12], [8, 146, 27], [3.6, 160, 32]], CROSS = [[22, 114, 6], [2, 115, 17], [-14, 118, 15.5]], WAVE = [[29, 150, 3], [31, 175, 6], [32, 192, 7]], HIP = [[32, 114, -6], [19, 99, 2], [10, 95, 10]];
const KINDS = [
  { h: 175, face: 0, arms: [POCKET, HANG], pocket: 0, shoe: 0xd9d9d6, knee: [[10, 47, 3], [10, 47, .5]], n: 1.1 },
  { h: 163, face: 1, fem: 1, hair: 'long', arms: [PHONE, PHONE], phone: 1, bag: 1, shoe: 0xf0eeea, n: 1.1 },
  { h: 177, face: 2, cap: 1, arms: [UP, UP], fist: 1, shorts: 1, shoe: 0x30343c, n: .9 },
  { h: 161, face: 1, fem: 1, hair: 'tail', arms: [CLAP, CLAP], skirt: 1, shoe: 0xf4f2ee, n: 1 },
  { h: 173, face: 2, jacket: 1, arms: [CROSS, [[22, 113, 6], [1, 120, 18], [-13, 124, 15]]], shoe: 0x5a3b26, n: .9 },
  { h: 124, face: 3, kid: 1, shorts: 1, arms: [HANG, WAVE], shoe: 0xd8433b, n: 1 },
];
const TOPS = [0xf1efe9, 0x23344f, 0xc23b36, 0x2e6fb0, 0x7e8c74, 0xe3b23c, 0x2a2b2f, 0xa9c3d9, 0x8d5a7a, 0xd98a5b, 0x3e7a63, 0xb9b4aa], BOTS = [0x2d3a55, 0x1f2126, 0x5a6a86, 0x8b7b62, 0x44474e, 0xb7a98d, 0x3a4a3d], SKINS = [0xe9bd9c, 0xdfab86, 0xf0cbb0, 0xc98f6a, 0xb77c58], HAIRS = [0x14100e, 0x1d1512, 0x2c1d15, 0x3f2a1b, 0x553a24];

/** 얼굴 4종(남·여·수염·아이)을 한 장에. 가로는 머리 한 바퀴, 가운데가 정면 */
function faceTex() {
  const c = document.createElement('canvas'), W = c.width = 1024, H = 512; c.height = H * 4; const g = c.getContext('2d');
  const X = cm => W / 2 + cm * W / 47, el = (x, y, a, b, f, r = 0) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); };
  for (let t = 0; t < 4; t++) {
    const Y = y => (4 - t) * H - (y - 148) / 25 * H, fem = t === 1, kid = t === 3;
    g.save(); g.beginPath(); g.rect(0, (3 - t) * H, W, H); g.clip();
    g.filter = 'blur(16px)'; for (const s of [-1, 1]) el(X(s * 3.9), Y(157.3), 34, 26, `rgba(214,92,80,${fem || kid ? .3 : .16})`); el(X(0), Y(158.6), 16, 14, 'rgba(200,90,75,.2)'); if (t === 2) { el(X(0), Y(151.6), 105, 48, 'rgba(50,42,40,.36)'); el(X(0), Y(156), 40, 9, 'rgba(50,42,40,.3)'); }
    g.filter = 'blur(3px)'; for (const s of [-1, 1]) { el(X(s * .95), Y(158), 6, 4, 'rgba(90,40,30,.55)'); el(X(s * 3.15), Y(162.5), 30, 13, 'rgba(110,60,45,.28)'); }
    g.filter = 'blur(.8px)';
    for (const s of [-1, 1]) {
      const x = X(s * 3.15), y = Y(162), w = kid ? 25 : fem ? 25 : 23, h = kid ? 13 : fem ? 11.5 : 9;
      g.save(); g.beginPath(); g.moveTo(x - w, y + 2); g.quadraticCurveTo(x, y - h * 1.7, x + w, y); g.quadraticCurveTo(x, y + h * 1.25, x - w, y + 2); g.closePath(); g.fillStyle = '#f1ece6'; g.fill(); g.clip(); el(x, y - 1, 11.5, 11.5, '#3a2215'); el(x, y - 1, 5.6, 5.6, '#0b0706'); el(x + 4, y - 5, 2.6, 2.6, '#fff'); g.fillStyle = 'rgba(60,30,25,.35)'; g.fillRect(x - w, y - h - 4, w * 2, 6); g.restore();
      g.strokeStyle = '#1c100c'; g.lineCap = 'round'; g.lineWidth = fem ? 5 : 3.4; g.beginPath(); g.moveTo(x - w, y + 2); g.quadraticCurveTo(x, y - h * 1.7, x + w, y); g.stroke();
      g.strokeStyle = 'rgba(38,24,18,.9)'; g.lineWidth = fem ? 6 : kid ? 6 : 10; g.beginPath(); g.moveTo(x - s * 24, Y(164) + 1); g.quadraticCurveTo(x + s * 4, Y(164.9), x + s * 28, Y(164) + 3); g.stroke();
    }
    const my = Y(154.7), mw = kid ? 27 : 32, open = kid || t === 0;
    if (open) { el(X(0), my, mw, 11, '#6d1f1d'); g.fillStyle = '#f7f3ee'; g.beginPath(); g.ellipse(X(0), my - 5, mw * .8, 6, 0, 0, 7); g.fill(); }
    g.fillStyle = fem ? '#c4474d' : '#b0655a'; g.beginPath(); g.moveTo(X(0) - mw, my - 2); g.quadraticCurveTo(X(0) - 10, my - 13, X(0), my - 9); g.quadraticCurveTo(X(0) + 10, my - 13, X(0) + mw, my - 2); g.quadraticCurveTo(X(0), my + (open ? -3 : 3), X(0) - mw, my - 2); g.fill(); g.beginPath(); g.moveTo(X(0) - mw, my - 1); g.quadraticCurveTo(X(0), my + 23, X(0) + mw, my - 1); g.quadraticCurveTo(X(0), my + (open ? 13 : 5), X(0) - mw, my - 1); g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export const MAX_PEOPLE = 96;
export function createPeople(parent) {
  const uT = { value: 0 }, uCheer = { value: 0 }, CAP = 24;
  const mat = new THREE.MeshStandardMaterial({ map: faceTex(), vertexColors: true, roughness: .8, side: THREE.DoubleSide });
  mat.onBeforeCompile = s => {
    s.uniforms.uT = uT; s.uniforms.uCheer = uCheer;
    s.vertexShader = 'attribute vec3 aP, iTop, iBot, iSkin, iHair; uniform float uT, uCheer;\n' + s.vertexShader
      .replace('#include <color_vertex>', `#include <color_vertex>
        vColor = (aP.x < 0.5 ? color : aP.x < 1.5 ? iTop : aP.x < 2.5 ? iBot : aP.x < 3.5 ? iSkin : iHair) * aP.y;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = instanceMatrix[3][0] * 1.7 + instanceMatrix[3][2] * 2.3, hop = max(0.0, sin(uT * 8.5 + ph)) * uCheer;
        transformed.y += hop * 3.6 * smoothstep(0.0, 5.0, position.y) + aP.z * (sin(uT * 2.1 + ph) * 0.35 + sin(uT * 11.0 + ph) * 2.4 * uCheer);
        transformed.x += sin(uT * 0.9 + ph) * 0.018 * position.y + aP.z * sin(uT * 1.7 + ph) * 0.5;
        transformed.z += sin(uT * 0.7 + ph * 1.3) * 0.01 * position.y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '').replace('#include <color_fragment>', '#include <color_fragment>\n vec4 fc = texture2D(map, vMapUv); diffuseColor.rgb = mix(diffuseColor.rgb, fc.rgb, fc.a);');
  };
  const cache = {}, geo = (k, D) => cache[k + ':' + D] ||= person(KINDS[k], D), attr = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3); return a; };
  const meshes = KINDS.map((k, i) => { const m = new THREE.InstancedMesh(geo(i, .6), mat, CAP); m.frustumCulled = false; m.count = 0; m.receiveShadow = true; m.userData = { inst: { iTop: attr(), iBot: attr(), iSkin: attr(), iHair: attr() }, n: 0 }; parent.add(m); return m; });
  const use = (m, i, D) => { const g = geo(i, D); for (const k in m.userData.inst) g.setAttribute(k, m.userData.inst[k]); m.geometry = g; };
  meshes.forEach((m, i) => use(m, i, .6));
  let share = 1, cheer = 0;
  const count = () => meshes.forEach(m => { m.count = Math.ceil(m.userData.n * share); });
  return {
    meshes,
    /** spots: [{x, z, ry}] — 앞에서부터 고르게 섞여 있어야 한다(낮은 화질에서는 앞쪽 일부만 그린다) */
    place(spots) {
      const r = seeded(2024), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0), c = new THREE.Color(); meshes.forEach(m => { m.userData.n = 0; });
      spots.slice(0, MAX_PEOPLE).forEach((p, i) => {
        let k = Math.floor(r() * KINDS.length); while (meshes[k].userData.n >= CAP) k = (k + 1) % KINDS.length; const m = meshes[k], n = m.userData.n++, s = .95 + r() * .1, w = s * (.95 + r() * .12);
        m.setMatrixAt(n, m4.compose(V(p.x, p.y || 0, p.z), q.setFromAxisAngle(up, p.ry), V(w, s, w)));
        const set = (a, pal, v) => { c.setHex(pal[Math.floor(r() * pal.length)]); const j = 1 - v + r() * v * 2; m.userData.inst[a].setXYZ(n, c.r * j, c.g * j, c.b * j); };
        set('iTop', TOPS, .1); set('iBot', BOTS, .1); set('iSkin', SKINS, .05); set('iHair', HAIRS, .1);
      });
      meshes.forEach(m => { m.instanceMatrix.needsUpdate = true; for (const k in m.userData.inst) m.userData.inst[k].needsUpdate = true; }); count();
    },
    setQuality(q) { share = [.42, .75, 1][q]; meshes.forEach((m, i) => { use(m, i, q ? .85 : .6); m.castShadow = q > 1; }); count(); },
    cheer(k) { cheer = Math.max(cheer, k); },
    tick(dt) { uT.value += dt; cheer = Math.max(0, cheer - dt * .35); uCheer.value = Math.min(1, cheer); },
  };
}
