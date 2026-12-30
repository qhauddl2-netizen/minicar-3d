// 미니카 3D 모델: 커스텀 부품(kit)이 모두 겉모습에 드러나는 미니4WD 를 코드로 만든다.
// 1 단위 = 27mm (트랙과 같은 실제 비율). 차 앞 = +z, 왼쪽 = +x, 바닥 = y 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { deriveSpec, partOf } from './parts.js';
import { MM } from './track.js';

const U = MM, AXF = 38, AXR = -42, WX = 35, TW = 11;      // 앞/뒤 차축 z, 바퀴 중심 x, 타이어 폭 (mm)

/* ---------------------------------------------------------------- 텍스처 */
const cache = new Map();
const memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const css = n => '#' + n.toString(16).padStart(6, '0');
/** 바디 도색: 위에서 내려다본 평면 (아래 = 앞) */
const paintTex = st => memo('paint' + st.main + st.num, () => canvasTex(512, 1024, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); const c = new THREE.Color(st.main);
  gr.addColorStop(0, '#' + c.clone().multiplyScalar(0.55).getHexString()); gr.addColorStop(0.45, css(st.main)); gr.addColorStop(1, css(st.main));
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = '#f6f8fc'; g.beginPath(); g.moveTo(w * .39, h); g.lineTo(w * .43, h * .5); g.lineTo(w * .3, 0); g.lineTo(w * .7, 0); g.lineTo(w * .57, h * .5); g.lineTo(w * .61, h); g.fill();
  g.fillStyle = css(st.main); g.beginPath(); g.moveTo(w * .445, h); g.lineTo(w * .465, h * .5); g.lineTo(w * .4, 0); g.lineTo(w * .6, 0); g.lineTo(w * .535, h * .5); g.lineTo(w * .555, h); g.fill();
  g.fillStyle = css(st.accent);
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(w * (.5 + s * .13), h * .95); g.lineTo(w * (.5 + s * .5), h * .42); g.lineTo(w * (.5 + s * .5), h * .34); g.lineTo(w * (.5 + s * .11), h * .9); g.fill(); }
  g.fillStyle = '#10131a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'italic 900 120px "Arial Black",sans-serif';
  g.save(); g.translate(w / 2, h * .79); g.rotate(Math.PI); g.scale(1, 1); g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 62, 0, 7); g.fill(); g.fillStyle = '#10131a'; g.font = 'italic 900 92px "Arial Black",sans-serif'; g.fillText(String(st.num), -4, 6); g.restore();
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2.5;                             // 패널 라인
  for (const y of [.18, .36, .66]) { g.beginPath(); g.moveTo(0, h * y); g.quadraticCurveTo(w / 2, h * (y + .025), w, h * y); g.stroke(); }
}));
const carbonTex = () => memo('carbon', () => { const t = canvasTex(64, 64, (g) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const a = (x + y) % 4 < 2; g.fillStyle = a ? '#3a3d45' : '#15171b'; g.fillRect(x * 8, y * 8, 8, 8); g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(x * 8, y * 8 + (a ? 0 : 4), 8, 2); } }); t.repeat.set(9, 9); return t; });
const treadTex = () => memo('tread', () => canvasTex(256, 64, (g, w, h) => {      // 타이어 홈 (범프)
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#000';
  for (let i = 0; i < 16; i++) { const x = i * 16; g.beginPath(); g.moveTo(x, h * .2); g.lineTo(x + 8, h * .5); g.lineTo(x, h * .8); g.lineTo(x + 5, h * .8); g.lineTo(x + 13, h * .5); g.lineTo(x + 5, h * .2); g.fill(); }
}, false));
const grainTex = () => memo('grain', () => canvasTex(128, 128, (g, w, h) => { const d = g.createImageData(w, h); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = 110 + Math.random() * 70; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); }, false));

/* ---------------------------------------------------------------- 재질 */
const std = (k, o) => memo('m' + k, () => new THREE.MeshStandardMaterial(o));
const M = {
  chassis: () => std('ch', { color: 0x1b1e26, roughness: .62, bumpMap: grainTex(), bumpScale: .25 }),
  dark: () => std('dk', { color: 0x0d0f13, roughness: .8 }),
  steel: () => std('st', { color: 0xc9ced8, metalness: 1, roughness: .26 }),
  alu: () => std('al', { color: 0xe4e8ef, metalness: 1, roughness: .18 }),
  gold: () => std('go', { color: 0xe0ac45, metalness: 1, roughness: .25 }),
  brass: () => std('br', { color: 0xb98f4a, metalness: 1, roughness: .34 }),
  white: () => std('wh', { color: 0xf1f3f7, roughness: .4 }),
  rim: () => std('rim', { color: 0xf0f3f8, metalness: .75, roughness: .22 }),
  cell: () => std('ce', { color: 0xe8842a, metalness: .35, roughness: .35 }),
  ring: () => std('ri', { color: 0x23262e, roughness: .55 }),
  carbon: () => std('cb', { map: carbonTex(), metalness: .3, roughness: .3 }),
  frp: () => std('fr', { color: 0x9fc7ee, roughness: .4, metalness: .05 }),
  glass: () => memo('mglass', () => new THREE.MeshPhysicalMaterial({ color: 0x0c1826, roughness: .05, metalness: .2, clearcoat: 1, clearcoatRoughness: .03 })),
};
const RUBBER = { soft: [0x141416, 0xe23b3b], mid: [0x1a1a1d, 0xf2f2f2], hard: [0x2a2c31, 0x3f9bff], low: [0x3a2030, 0xffc23d] };
const MOTOR_COL = { normal: 0x9aa3b2, torque: 0xf08a24, hyper: 0xd52b2b, power: 0x2f6fe0, atomic: 0x8a3fd0, mach: 0xe8c22c };
const GEAR_COL = { g50: 0xf0a020, g42: 0x3fae5a, g40: 0xe8d43a, g37: 0xe04848, g35: 0x3fb6e8 };
const SPONGE = { b1: 0x7e8794, b2: 0xc8433c, b3: 0x2f9a58 };

/* ---------------------------------------------------------------- 형상 도우미 (입력은 mm, 결과는 게임 단위) */
class Parts {                       // 같은 재질끼리 모아 하나의 메시로 합친다 (드로우콜 절약)
  constructor() { this.by = new Map(); }
  add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
    if (!this.by.has(mat)) this.by.set(mat, []); this.by.get(mat).push(g); return this;
  }
  build(parent) {
    for (const [mat, list] of this.by) {
      const g = mergeGeometries(list); g.scale(U, U, U); list.forEach(x => x.dispose());
      const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; parent.add(m);
    }
    return parent;
  }
}
const cyl = (r, h, n = 20, r2 = r) => new THREE.CylinderGeometry(r2, r, h, n);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const lathe = (pts, n = 32) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n);
/** 모서리를 둥글린 상자 */
function rbox(x, y, z, r = 1.5) {
  const s = new THREE.Shape(), a = x / 2 - r, b = z / 2 - r;
  s.moveTo(-a, -b - r); s.lineTo(a, -b - r); s.absarc(a, -b, r, -Math.PI / 2, 0); s.lineTo(a + r, b); s.absarc(a, b, r, 0, Math.PI / 2); s.lineTo(-a, b + r); s.absarc(-a, b, r, Math.PI / 2, Math.PI); s.lineTo(-a - r, -b); s.absarc(-a, -b, r, Math.PI, Math.PI * 1.5);
  const bv = Math.min(.8, y * .25), g = new THREE.ExtrudeGeometry(s, { depth: y - bv * 2, bevelEnabled: true, bevelSize: bv, bevelThickness: bv, bevelSegments: 2, curveSegments: 5 });
  g.rotateX(Math.PI / 2); g.translate(0, y / 2 - bv, 0); return g;
}
/** 단면(stations: z, x 중심, 반폭 w, 윗면 t, 아랫면 b, 각짐 n)을 이어 만든 매끈한 껍질. uv 는 위에서 내려다본 평면 */
function loft(st, { rows = 36, seg = 28, uvw = 62, uv0 = -62, uvl = 128 } = {}) {
  const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const at = f => { const k = f * (st.length - 1), i = Math.min(st.length - 2, Math.floor(k)), t = k - i, g = j => st[Math.max(0, Math.min(st.length - 1, j))]; return st[0].map((_, q) => cr(g(i - 1)[q], g(i)[q], g(i + 1)[q], g(i + 2)[q], t)); };
  const pos = [], uv = [], idx = [], sp = (v, e) => Math.sign(v) * Math.abs(v) ** e;
  for (let r = 0; r <= rows; r++) {
    const [z, cx, w, t, b, n] = at(r / rows), e = 2 / n;
    for (let s = 0; s <= seg; s++) { const a = s / seg * Math.PI * 2, x = cx + Math.max(.05, w) * sp(Math.cos(a), e), y = (t + b) / 2 + Math.max(.05, (t - b) / 2) * sp(Math.sin(a), e); pos.push(x, y, z); uv.push(x / uvw + .5, 1 - (z - uv0) / uvl); }
  }
  for (let r = 0; r < rows; r++) for (let s = 0; s < seg; s++) { const a = r * (seg + 1) + s, b = a + 1, c = a + seg + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  for (const [r, f] of [[0, 1], [rows, 0]]) for (let s = 1; s < seg - 1; s++) { const o = r * (seg + 1); f ? idx.push(o, o + s + 1, o + s) : idx.push(o, o + s, o + s + 1); }
  if (st[0][0] > st[st.length - 1][0]) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }      // 앞→뒤 순서면 면 방향을 뒤집어 바깥을 보게 한다
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal;                                     // 단면 시작/끝 이음매의 법선을 맞춘다
  for (let r = 0; r <= rows; r++) { const a = r * (seg + 1), b = a + seg, v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  return g;
}

/* ---------------------------------------------------------------- 부품 */
function wheel(kit, sp, side) {
  const R = sp.tireMM / 2, ri = R * .7, h = TW / 2, p = new Parts(), [rub, line] = RUBBER[kit.tire];
  const tire = std('tire' + kit.tire, { color: rub, roughness: kit.tire === 'low' ? .5 : .88, bumpMap: treadTex(), bumpScale: 1.6 });
  const tl = std('tl' + kit.tire, { color: line, roughness: .7 });
  const rot = [0, 0, Math.PI / 2];
  p.add(lathe([[ri, -h], [R - 1.6, -h], [R - .3, -h + 1.1], [R, -h + 2.4], [R, h - 2.4], [R - .3, h - 1.1], [R - 1.6, h], [ri, h], [ri, -h]], 48), tire, 0, 0, 0, ...rot);
  p.add(new THREE.TorusGeometry((R + ri) / 2, .28, 6, 48), tl, side * (h + .02), 0, 0, 0, Math.PI / 2, 0);
  p.add(lathe([[ri, -h + .4], [ri - 1, -h + .4], [ri - 1.4, h - 1.5], [ri - .8, h - .2], [ri, h - .2]].map(q => [q[0], q[1]]), 40), M.rim(), 0, 0, 0, 0, 0, side < 0 ? Math.PI / 2 : -Math.PI / 2);
  for (let i = 0; i < 6; i++) {                                     // 스포크
    const a = i / 6 * Math.PI * 2, L = ri - 1;
    p.add(rbox(1.6, 2.3, L, .6), M.rim(), side * (h - 2.6), Math.cos(a) * L / 2, Math.sin(a) * L / 2, a - Math.PI / 2, 0, 0);
  }
  const hub = { bush: M.dark(), b1150: M.steel(), b620: M.gold() }[kit.bearing];
  p.add(cyl(2.9, 3.2, 20), hub, side * (h - 1.2), 0, 0, ...rot).add(cyl(1.1, 4.6, 6), M.steel(), side * (h - .9), 0, 0, ...rot);
  p.add(cyl(ri - 1, .8, 28), M.dark(), side * (h - 5), 0, 0, ...rot);
  return p.build(new THREE.Group());
}
function roller(ro) {
  const r = ro.mm / 2, p = new Parts(), plastic = ro.id === 'p9';
  const body = plastic ? M.white() : M.alu(), prof = [[r * .36, -2], [r - .5, -2], [r, -1.4], [r, -.5], [r - .5, 0], [r, .5], [r, 1.4], [r - .5, 2], [r * .8, 2], [r * .74, 1.1], [r * .42, 1.1], [r * .36, 2]];
  if (ro.id === 'r19') { p.add(lathe([[r - 2.2, -2], [r - .4, -2], [r, -1.5], [r, 1.5], [r - .4, 2], [r - 2.2, 2]], 40), M.ring()); p.add(lathe(prof.map(([x, y]) => [Math.min(x, r - 2.2), y]), 40), body); }
  else p.add(lathe(prof, 40), body);
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; p.add(cyl(r * .1, .3, 10), M.dark(), Math.cos(a) * r * .58, 1.15, Math.sin(a) * r * .58); }      // 도는 게 보이게 하는 구멍
  p.add(cyl(r * .36, 3.6, 18), plastic ? M.white() : M.steel()).add(cyl(1.5, 5.4, 6), M.steel());
  return p.build(new THREE.Group());
}
/** 롤러를 다는 플레이트: 가운데가 두껍고 양 끝이 휜 팔 + 볼트 구멍 */
function plateGeo(half, front, wide) {
  const s = new THREE.Shape(), d = wide ? 6.5 : 4.5, bow = front ? -7 : 7;      // 팔이 차체 쪽으로 휜다
  s.moveTo(-half - 3.6, 0); s.absarc(-half, 0, 3.6, Math.PI, Math.PI / 2, true);
  s.bezierCurveTo(-half * .6, 4, -half * .45, d + (front ? 0 : bow), 0, d + (front ? 0 : bow)); s.bezierCurveTo(half * .45, d + (front ? 0 : bow), half * .6, 4, half, 3.6);
  s.absarc(half, 0, 3.6, Math.PI / 2, -Math.PI / 2, true);
  s.bezierCurveTo(half * .6, -4, half * .45, -d + (front ? bow : 0), 0, -d + (front ? bow : 0)); s.bezierCurveTo(-half * .45, -d + (front ? bow : 0), -half * .6, -4, -half, -3.6); s.absarc(-half, 0, 3.6, -Math.PI / 2, -Math.PI, true);
  for (const x of wide ? [-half * .72, -half * .5, -14, 14, half * .5, half * .72] : [-14, 14]) { const h = new THREE.Path(); h.absarc(x, Math.abs(x) < 20 ? bow * .3 : 0, 1.3, 0, 7, false); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: false, curveSegments: 10 }); g.rotateX(-Math.PI / 2); g.scale(1, 1, -1);
  const ix = g.index; if (!ix) { const p = g.attributes.position.array, u = g.attributes.uv.array; for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { const t = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = t; } for (let i = 0; i < u.length; i += 6) for (let k = 0; k < 2; k++) { const t = u[i + 2 + k]; u[i + 2 + k] = u[i + 4 + k]; u[i + 4 + k] = t; } g.computeVertexNormals(); }
  const u = g.attributes.uv.array; for (let i = 0; i < u.length; i++) u[i] /= 60; return g;
}

/** @param style { main, accent, num } */
export function buildCar(kitIn, style) {
  const sp = deriveSpec(kitIn), kit = sp.kit, P = k => partOf(kit, k), ax = sp.tireMM / 2;
  const root = new THREE.Group(), p = new Parts(), wheels = [], rollers = [], spinners = [];
  const ro = P('roller'), rl = P('rlay'), pl = P('plate'), rh = P('rheight').h, light = kit.body === 'light';
  /* 섀시: 욕조형 프레임 + 옆 가드 + 배터리 + 모터 + 샤프트 */
  p.add(rbox(38, 7, 96, 4), M.chassis(), 0, ax - 5, -2).add(rbox(26, 6, 26, 3), M.chassis(), 0, ax - 4.5, 52).add(rbox(28, 6, 22, 3), M.chassis(), 0, ax - 4.5, -56);
  for (const s of [-1, 1]) {
    p.add(rbox(9, 3.4, 44, 2), M.chassis(), s * 25, ax - 5.5, -2).add(rbox(3, 6, 38, 1), M.chassis(), s * 30, ax - 5, -2);
    p.add(cyl(7, 47, 24), M.cell(), s * 12, ax + 3, 0, Math.PI / 2).add(cyl(7.05, 13, 24), M.dark(), s * 12, ax + 3, s * 17, Math.PI / 2).add(cyl(2.4, 2, 14), M.steel(), s * 12, ax + 3, s * 24.4, Math.PI / 2);
    p.add(cyl(1, 6, 6), M.steel(), s * 25, ax - 3, 14).add(cyl(1, 6, 6), M.steel(), s * 25, ax - 3, -18);
  }
  for (const z of [AXF, AXR]) p.add(cyl(1, 66, 10), M.steel(), 0, ax, z, 0, 0, Math.PI / 2);
  const mc = std('mo' + kit.motor, { color: MOTOR_COL[kit.motor], roughness: .35, metalness: .2 });
  p.add(cyl(7.6, 20, 26), M.steel(), 1, ax + 9, AXR - 2, 0, 0, Math.PI / 2).add(cyl(7.7, 5, 26), mc, 12, ax + 9, AXR - 2, 0, 0, Math.PI / 2).add(cyl(1, 30, 8), M.steel(), -4, ax + 9, AXR - 2, 0, 0, Math.PI / 2);
  p.add(cyl(6.2, 3, 22), std('ge' + kit.gear, { color: GEAR_COL[kit.gear], roughness: .5 }), -15, ax + 3.5, AXR + 1, 0, 0, Math.PI / 2);
  /* 바디: 노즈 → 콕핏 → 테일 + 펜더 + 리어윙 */
  const paint = light
    ? memo('pl' + style.main, () => new THREE.MeshPhysicalMaterial({ map: paintTex(style), transparent: true, opacity: .62, roughness: .08, clearcoat: 1, side: THREE.DoubleSide, depthWrite: true }))
    : memo('pp' + style.main, () => new THREE.MeshPhysicalMaterial({ map: paintTex(style), roughness: .34, metalness: .12, clearcoat: 1, clearcoatRoughness: .06 }));
  const solid = memo('so' + style.main, () => new THREE.MeshPhysicalMaterial({ color: style.main, roughness: .34, metalness: .12, clearcoat: 1, clearcoatRoughness: .06 }));
  const acc = std('ac' + style.accent, { color: style.accent, roughness: .3, metalness: .1 }), a = ax - 3, k = light ? .94 : 1;
  p.add(loft([[66, 0, 3, a + 4, a, 2.4], [60, 0, 10, a + 7, a - 1, 2.6], [46, 0, 14, a + 12, a - 1, 2.8], [28, 0, 17, a + 17 * k, a, 2.8], [8, 0, 22, a + 20 * k, a, 3], [-12, 0, 23, a + 21 * k, a + 1, 3], [-28, 0, 17, a + 20 * k, a + 6, 2.8], [-38, 0, 11, a + 19 * k, a + 12, 2.6]]), paint);
  p.add(loft([[30, 0, 3, a + 17 * k, a + 12, 2.2], [20, 0, 8.5, a + 24 * k, a + 12, 2.3], [6, 0, 10.5, a + 28 * k, a + 12, 2.4], [-8, 0, 9.5, a + 27.5 * k, a + 12, 2.4], [-20, 0, 6, a + 23 * k, a + 12, 2.3]], { rows: 24 }), M.glass());
  p.add(loft([[-8, 0, 3.6, a + 28 * k, a + 15, 2.6], [-14, 0, 4.4, a + 31 * k, a + 15, 3], [-26, 0, 3, a + 27 * k, a + 14, 2.6], [-38, 0, 1.4, a + 20 * k, a + 14, 2.4]], { rows: 18, seg: 18 }), paint).add(rbox(5.4, 4, 1, .8), M.dark(), 0, a + 27.4 * k, -7.7);
  for (const s of [-1, 1]) {
    const arch = (zc, from, to, w, R) => { const st = []; for (let i = 0; i <= 8; i++) { const an = from + (to - from) * i / 8, e = Math.sin(i / 8 * Math.PI); st.push([zc + Math.sin(an) * R, s * WX, w * (.72 + .28 * e), ax + Math.cos(an) * R + 1.4, ax + Math.cos(an) * R - 1.2, 3]); } return st; };
    p.add(loft(arch(AXF, -.95, .75, 7.6, ax + 3.6), { rows: 24, seg: 18, uvw: 92 }), paint).add(loft(arch(AXR, -.6, 1.1, 8.2, ax + 4), { rows: 24, seg: 18, uvw: 92 }), paint);
    p.add(rbox(14, 2, 7, 1), solid, s * 23, ax + ax * .72 + 2, AXF - 8, 0, 0, s * .12).add(rbox(14, 2, 8, 1), solid, s * 23, ax + ax * .74 + 2, AXR + 11, 0, 0, s * .1);
    p.add(loft([[24, s * 22, 3, a + 6, a + 1, 2.6], [12, s * 24, 6, a + 12, a, 3], [-10, s * 24, 6.5, a + 13, a, 3], [-24, s * 22, 4, a + 9, a + 2, 2.8]], { rows: 18, seg: 18 }), paint).add(rbox(7, 5, 1.4, 1), M.dark(), s * 24.4, a + 6.5, 17.5, -.45);
    p.add(rbox(1.6, 13, 17, .6), acc, s * 29, a + 28, -55, .1).add(rbox(2.2, 15, 5, .8), M.dark(), s * 9, a + 20, -49, .3);
    p.add(new THREE.SphereGeometry(1.7, 14, 10), M.glass(), s * 7.5, a + 6.8, 60);
  }
  p.add(rbox(58, 1.8, 13, .8), solid, 0, a + 29, -55, .16).add(rbox(57, 1.3, 5, .5), acc, 0, a + 32.4, -61, .42);
  /* 앞뒤 스테이 / 플레이트 + 롤러 */
  const half = pl.span / 2, rr = ro.mm / 2, py = rh - 4.6, pm = { std: M.chassis(), frp: M.frp(), carbon: M.carbon() }[pl.id];
  for (const f of [1, -1]) {
    const z = f * (sp.length / 2 - rr);
    p.add(plateGeo(half, f > 0, pl.id !== 'std'), pm, 0, py, z);
    const zi = f > 0 ? 58 : -60, arm = Math.abs(z - zi) + 14;
    p.add(rbox(20, 2.4, arm, 2), M.chassis(), 0, (py + ax - 6) / 2 - 1.4, (z + zi) / 2, (f > 0 ? 1 : -1) * Math.atan2(ax - 6 - py, arm));
    for (const s of [-1, 1]) {
      p.add(cyl(1.1, 5, 6), M.steel(), s * 14, py + 1.6, z - f * 2);
      const tiers = (f < 0 ? rl.n >= 6 : rl.n === 8) ? 2 : 1;
      for (let t = 0; t < tiers; t++) { const g = roller(ro); g.position.set(s * half * U, (rh + t * 12) * U, z * U); root.add(g); rollers.push(g); }
      if (tiers > 1) p.add(cyl(1.5, 9.6, 10), M.alu(), s * half, rh + 6.4, z).add(cyl(1.9, 1.6, 6), M.gold(), s * half, rh + 15.4, z);
    }
  }
  /* 매스댐퍼 */
  const dz = -(sp.length / 2 - rr);
  if (kit.damper === 'side' || kit.damper === 'heavy') {
    const hv = kit.damper === 'heavy', r = hv ? 5 : 3.8, h = hv ? 13 : 9;
    for (const s of [-1, 1]) p.add(rbox(14, 1.6, 8, 2), pl.id === 'carbon' ? M.carbon() : M.frp(), s * 36, ax - 6.4, -2).add(cyl(r, h, 24), hv ? M.brass() : M.steel(), s * 38, ax - 5 + h / 2, -2).add(cyl(r + .06, .8, 24), M.dark(), s * 38, ax - 5 + h / 2, -2).add(cyl(1, h + 5, 6), M.steel(), s * 38, ax - 4 + h / 2, -2);
  } else if (kit.damper === 'rotary') {
    const g = new THREE.Group(), q = new Parts(); q.add(rbox(30, 1.6, 6, 2), M.carbon()); for (const s of [-1, 1]) q.add(cyl(5, 6, 24), M.brass(), s * 11, 1, 0); q.add(cyl(1.6, 9, 8), M.gold()).build(g);
    g.position.set(0, (rh + 12) * U, (dz + 9) * U); root.add(g); spinners.push(g); p.add(cyl(1.4, 14, 8), M.steel(), 0, rh + 4, dz + 9);
  }
  if (kit.brake !== 'none') { const b = P('brake'); p.add(rbox(34, 2.6 + b.k * 1.6, 9, 1), std('sp' + b.id, { color: SPONGE[b.id], roughness: 1, bumpMap: grainTex(), bumpScale: 1.5 }), 0, Math.max(2.4, py - 3 - b.k * .6), dz + 7).add(rbox(36, 1, 10, 1), M.carbon(), 0, Math.max(4.2, py - 1.2), dz + 7); }
  p.build(root);
  for (const [z, f] of [[AXF, 1], [AXR, 0]]) for (const s of [-1, 1]) { const w = wheel(kit, sp, s); w.position.set(s * WX * U, ax * U, z * U); root.add(w); wheels.push(w); }
  return {
    group: root, wheels, rollers, spinners, wheelR: ax * U, rollerR: rr * U, halfW: WX * U,
    box: new THREE.Box3(new THREE.Vector3(-14 * U, 0, -60 * U), new THREE.Vector3(14 * U, (a + 16) * U, 66 * U)),
    dispose() { root.traverse(o => o.isMesh && o.geometry.dispose()); },
  };
}
export const STYLES = [
  { name: '블루', main: 0x1557e0, accent: 0x22d3c5, num: 1 },
  { name: '레드', main: 0xd81f26, accent: 0xffb020, num: 2 },
  { name: '그린', main: 0x16a34a, accent: 0xd8ff3a, num: 3 },
];
