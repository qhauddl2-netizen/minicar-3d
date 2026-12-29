// 야외 경기장: 광장 보도블록 · 잔디와 나무 · 광고 펜스 · 천막 정비석 · 가로등 · 먼 산과 도시. 하늘은 sky.js, 사람은 people.js.
// 1 단위 = 27mm 실제 비율이라, 차 눈높이에서 보면 사람과 나무가 크게 보인다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createSky } from './sky.js';
import { createPeople, MAX_PEOPLE } from './people.js';

const FENCE_H = 11, GAP = 62;                          // 펜스 높이(30cm), 코스와 펜스 사이
// [문구, 바탕, 글자색, 누르면 새 창으로 열 주소(있으면 유튜브 로고도 그린다)]
const SHOW_CAMPING_AD = false;      // 인스턴트캠핑 배너: 잠시 숨김. true 로 바꾸면 다시 나온다(유튜브 연결 포함)
const BANNERS = [['우리도챔피언', '#0b2f8f', '#ffd23f'], ['인스턴트캠핑', '#ffffff', '#0f0f0f', 'https://www.youtube.com/@instantcamping'], ['글로벌 유리 동탄점', '#f4f6fb', '#0a2a78'], ['CHAMPION CIRCUIT', '#d81f26', '#ffffff'], ['실시간 레이스', '#12151d', '#22d3c5']].filter(b => SHOW_CAMPING_AD || b[0] !== '인스턴트캠핑');

function tex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const colored = (g, hex) => { g = g.index ? g.toNonIndexed() : g; const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const box = (w, h, d, x, y, z, c) => colored(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);

/** 보도블록(20×10cm) 헤링본 대신 엇갈려 쌓기. 한 장이 118cm */
function paverTex() {
  const r = seeded(77);
  return tex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#77736b'; g.fillRect(0, 0, w, h); const bw = w / 6, bh = h / 12;
    for (let j = 0; j < 12; j++) for (let i = -1; i < 6; i++) {
      const x = i * bw + (j % 2) * bw / 2, y = j * bh, k = ((i + 6) % 6) * 13 + j * 7, l = 64 + (Math.sin(k * 12.9) * 43758.5 % 1) * 5, hue = 34 + (k % 5) * 2;
      g.fillStyle = `hsl(${hue} 9% ${l}%)`; g.beginPath(); g.roundRect(x + 2.5, y + 2.5, bw - 5, bh - 5, 5); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 6, y + 4); g.lineTo(x + bw - 6, y + 4); g.stroke();
    }
    for (let i = 0; i < 26000; i++) { const v = r() < .5 ? 30 : 245; g.fillStyle = `rgba(${v},${v},${v - 8},${r() * .13})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
  });
}
function grassTex() {
  const r = seeded(41);
  return tex(512, 512, (g, w, h) => { g.fillStyle = '#4f6d2c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 15000; i++) { const x = r() * w, y = r() * h, l = 5 + r() * 11, a = r() * 6.3; g.strokeStyle = `hsla(${76 + r() * 28} ${34 + r() * 22}% ${20 + r() * 26}% / .7)`; g.lineWidth = 1 + r(); for (const ox of [0, -w]) for (const oy of [0, -h]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); } } });
}
function leafTex() {                                   // 잎이 달린 잔가지 한 뭉치
  const r = seeded(8);
  return tex(256, 256, (g, w) => { for (let i = 0; i < 190; i++) { const a = r() * 6.3, d = Math.sqrt(r()) * 104, x = w / 2 + Math.cos(a) * d, y = w / 2 + Math.sin(a) * d; g.save(); g.translate(x, y); g.rotate(r() * 6.3); const l = 32 + r() * 36; g.fillStyle = `hsl(${84 + r() * 24} ${30 + r() * 16}% ${l}%)`; g.beginPath(); g.moveTo(-13, 0); g.quadraticCurveTo(0, -9, 14, 0); g.quadraticCurveTo(0, 9, -13, 0); g.fill(); g.restore(); } });
}
/** 나무: 줄기·가지 + 잎 카드. 잎의 노멀은 수관 중심에서 바깥으로 → 덩어리처럼 부드럽게 음영진다. 높이 ≈ 1 */
function treeGeo(seed, cards) {
  const r = seeded(seed), blobs = [[0, .72, 0, .25]]; for (let i = 0; i < 6; i++) { const a = i * 1.05 + r(), d = .15 + r() * .1; blobs.push([Math.cos(a) * d, .5 + r() * .26, Math.sin(a) * d, .13 + r() * .08]); }
  const trunk = [new THREE.CylinderGeometry(.014, .03, .56, 7, 3).translate(0, .28, 0)];
  for (const [x, y, z] of blobs.slice(1)) { const a = new THREE.Vector3(0, .3 + r() * .1, 0), b = new THREE.Vector3(x, y, z), l = a.distanceTo(b); trunk.push(new THREE.CylinderGeometry(.005, .013, l, 5).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())).translate(a.x, a.y, a.z)); }
  const leaf = [], e = new THREE.Euler();
  for (let i = 0; i < cards; i++) {
    const b = blobs[i % blobs.length], u = r() * 2 - 1, a = r() * 6.3, q = Math.sqrt(1 - u * u), d = b[3] * (.72 + r() * .3), n = new THREE.Vector3(Math.cos(a) * q, u, Math.sin(a) * q), c = new THREE.Vector3(b[0], b[1], b[2]).addScaledVector(n, d), s = .19 + r() * .08;
    const g = new THREE.PlaneGeometry(s, s).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(e.set(r() * 6.3, r() * 6.3, r() * 6.3))).translate(c.x, c.y, c.z), nn = c.clone().sub(new THREE.Vector3(0, .58, 0)).normalize().lerp(n, .55).normalize(), N = g.attributes.normal; for (let k = 0; k < 4; k++) N.setXYZ(k, nn.x, nn.y, nn.z);
    const sh = .5 + .5 * Math.min(1, Math.max(0, (c.y - .36) / .5)) * (.75 + .25 * r()), col = new Float32Array(12).fill(sh); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); leaf.push(g);
  }
  return [mergeGeometries(trunk), mergeGeometries(leaf)];
}
/** 멀리 보이는 산 · 아파트 · 가로수 띠 */
function skylineTex(night) {
  const r = seeded(63);
  return tex(4096, 512, (g, w, h) => {
    const ridge = (base, amp, f, col0, col1) => { const gr = g.createLinearGradient(0, base - amp * 1.5, 0, h); gr.addColorStop(0, col0); gr.addColorStop(1, col1); g.fillStyle = gr; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 6) { const t = x / w * Math.PI * 2; g.lineTo(x, base - amp * (.5 * Math.sin(t * f) + .3 * Math.sin(t * (f * 2 + 1) + 1.7) + .2 * Math.sin(t * (f * 5 + 2) + .4) + .05 * Math.sin(t * 61))); } g.lineTo(w, h); g.fill(); };
    ridge(200, 120, 3, night ? '#131b33' : '#9db8d3', night ? '#1a2440' : '#c3d5e3'); ridge(270, 80, 5, night ? '#0f1629' : '#7f9fb4', night ? '#161f38' : '#b1c6d0');
    for (let k = 0; k < 15; k++) {                                              // 아파트 단지
      const cx = (k + r() * .7) / 15 * w, n = 2 + Math.floor(r() * 4), bh = 105 + r() * 95, bw = 34 + r() * 24;
      for (let i = 0; i < n; i++) {
        const x = cx + i * (bw + 11), H = bh * (.86 + r() * .2), y = h - 60 - H, l = 74 + r() * 9; if (x + bw > w) continue;
        g.fillStyle = night ? '#161d31' : `hsl(${205 + r() * 20} 15% ${l}%)`; g.fillRect(x, y, bw, H + 60); g.fillStyle = night ? '#101627' : `hsl(210 14% ${l - 11}%)`; g.fillRect(x + bw * .74, y, bw * .26, H + 60); g.fillRect(x + bw * .3, y - 7, bw * .25, 7);
        for (let yy = y + 7; yy < h - 60; yy += 8) for (let xx = x + 4; xx < x + bw - 5; xx += 7.5) { if (night) { if (r() < .4) { g.fillStyle = r() < .75 ? `rgba(255,${200 + r() * 40},${130 + r() * 60},${.5 + r() * .5})` : 'rgba(200,225,255,.75)'; g.fillRect(xx, yy, 4, 4); } } else { g.fillStyle = 'rgba(88,112,138,.5)'; g.fillRect(xx, yy, 4.4, 4.4); } }
      }
    }
    for (let i = 0; i < 1500; i++) { const x = r() * w, q = 12 + r() * 22, y = h - 34 - r() * 26, l = night ? 6 + r() * 4 : 25 + r() * 15; g.fillStyle = `hsl(${night ? 215 : 100 + r() * 30} ${night ? 30 : 23}% ${l}%)`; for (const ox of [0, -w, w]) { g.beginPath(); g.arc(x + ox, y, q, 0, 7); g.fill(); } }
    g.fillStyle = night ? '#0b1120' : '#4d6640'; g.fillRect(0, h - 36, w, 36);
  });
}
const radial = (a, b) => tex(128, 128, (g, w) => { const q = g.createRadialGradient(64, 64, 2, 64, 64, 63); q.addColorStop(0, a); q.addColorStop(.35, b); q.addColorStop(1, b.replace(/[\d.]+\)$/, '0)')); g.fillStyle = q; g.fillRect(0, 0, w, w); });

export function createVenue(scene, renderer) {
  const group = new THREE.Group(); scene.add(group); const sky = createSky(scene, renderer), people = createPeople(group);
  /* 바닥: 큰 얼룩 잡음을 곱해 같은 무늬가 반복돼 보이지 않게 한다 */
  const ground = (map, rough, k) => { const m = new THREE.MeshStandardMaterial({ map, roughness: rough }); m.onBeforeCompile = s => { s.uniforms.uMac = { value: sky.noise }; s.vertexShader = 'varying vec2 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = (modelMatrix * vec4(position, 1.0)).xz;'); s.fragmentShader = 'varying vec2 vW; uniform sampler2D uMac;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n diffuseColor.rgb *= 1.0 + (texture2D(uMac, vW / 610.0).r + texture2D(uMac, vW / 173.0).r - 1.0) * ${k.toFixed(2)};`); }; return m; };
  const flat = (m, y) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); f.rotation.x = -Math.PI / 2; f.position.y = y; f.receiveShadow = true; group.add(f); return f; };
  const plaza = flat(ground(paverTex(), .88, .3), -.03), grass = flat(ground(grassTex(), 1, .7), -.9);
  const tile = (f, w, h, u) => { f.scale.set(w, h, 1); const uv = f.geometry.attributes.uv; [[0, 1], [1, 1], [0, 0], [1, 0]].forEach(([a, b], i) => uv.setXY(i, a * w / u, b * h / u)); uv.needsUpdate = true; };

  const skyline = new THREE.Mesh(new THREE.CylinderGeometry(3600, 3600, 640, 64, 1, true), new THREE.MeshBasicMaterial({ map: skylineTex(false), side: THREE.BackSide, alphaTest: .5, fog: false })); skyline.position.y = 300; skyline.material.map.wrapT = THREE.ClampToEdgeWrapping; skyline.material.map.repeat.set(-2, 1); group.add(skyline);
  const skyT = { day: skyline.material.map, night: skylineTex(true) }; skyT.night.repeat.set(-2, 1); skyT.night.wrapT = THREE.ClampToEdgeWrapping;

  const bannerT = tex(BANNERS.length * 1024, 256, (g, w, h) => { const pw = w / BANNERS.length; BANNERS.forEach(([t, bg, fg, url], i) => { g.fillStyle = bg; g.fillRect(i * pw, 0, pw, h); g.fillStyle = fg; g.globalAlpha = .16; g.beginPath(); g.moveTo(i * pw + 60, 0); g.lineTo(i * pw + 230, 0); g.lineTo(i * pw + 110, h); g.lineTo(i * pw - 0, h); g.lineTo(i * pw, 120); g.fill(); g.globalAlpha = 1; g.font = 'italic 900 118px "Noto Sans KR","Malgun Gothic",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const lw = url ? 236 : 0, k = Math.min(1, pw * .84 / (g.measureText(t).width + lw)); g.save(); g.translate((i + .5) * pw, h / 2 + 4); g.scale(k, k); g.fillText(t, lw / 2, 0);
    if (url) { const x = -(g.measureText(t).width + lw) / 2; g.fillStyle = '#ff0000'; g.beginPath(); g.roundRect(x, -70, 196, 138, 36); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(x + 76, -32); g.lineTo(x + 76, 30); g.lineTo(x + 132, -1); g.fill(); }      // 유튜브 로고
    g.restore(); }); });
  const bannerM = new THREE.MeshStandardMaterial({ map: bannerT, roughness: .6, emissiveMap: bannerT, emissive: 0xffffff, emissiveIntensity: 0 }), vcM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, side: THREE.DoubleSide }), neonA = new THREE.MeshBasicMaterial({ color: 0x22d3c5 }), neonB = new THREE.MeshBasicMaterial({ color: 0xff3d8b }), curbM = new THREE.MeshStandardMaterial({ color: 0xb4b1aa, roughness: .9 });

  /* 나무와 덤불 */
  const barkM = new THREE.MeshStandardMaterial({ color: 0x5d4a3a, roughness: 1 }), leafM = new THREE.MeshStandardMaterial({ map: leafTex(), vertexColors: true, alphaTest: .4, side: THREE.DoubleSide, roughness: .85 });
  const near = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed *= smoothstep(130.0, 260.0, distance(cameraPosition.xz, (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xz));'); };      // 카메라 바로 앞의 나무는 줄어들어 코스를 가리지 않는다
  barkM.onBeforeCompile = near;
  leafM.onBeforeCompile = s => { near(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);').replace('#include <map_fragment>', '#include <map_fragment>\n vec2 lx = dFdx(vMapUv) * 256.0, ly = dFdy(vMapUv) * 256.0; diffuseColor.a *= 1.0 + 0.4 * max(0.0, 0.5 * log2(max(dot(lx, lx), dot(ly, ly))));'); };
  const inst = (g, m, n) => { const i = new THREE.InstancedMesh(g, m, n); i.count = 0; i.frustumCulled = false; group.add(i); return i; };
  const NT = 44, trees = [3, 19].map(s => { const [a, b] = treeGeo(s, 150); return [inst(a, barkM, NT), inst(b, leafM, NT)]; }), bush = inst(treeGeo(55, 64)[1], leafM, 120);

  const pit = (() => {                                          // 정비석: 천막 · 테이블 · 공구함 · 충전기 · 부품 케이스 · 의자
    const L = 67, D = 26, H = 27, g = [box(L, 1.3, D, 0, H, 0, 0xe9ebef)];
    for (const x of [-1, 1]) for (const z of [-1, 1]) g.push(box(1.3, H, 1.3, x * (L / 2 - 3), H / 2, z * (D / 2 - 3), 0x3a404c), box(1.5, 80, 1.5, x * 54, 40, 8 + z * 46, 0xd4d8de));
    g.push(box(15, 7, 8, -22, H + 4.1, -3, 0xc92f2f), box(15.4, .9, 8.4, -22, H + 6, -3, 0x7e1717), box(6, .8, 1.2, -22, H + 8.6, -3, 0x22252c), box(8, 2.6, 5, -7, H + 2, -5, 0x1d2129), box(2.6, .4, 1.8, -7, H + 3.5, -4, 0x35ff7a), box(12, .9, 8, 7, H + 1.1, 2, 0x2d8a57), box(3.6, 2.2, 5.6, 7, H + 2.6, 2, 0x1557e0), box(13, 4.3, 7, 23, H + 2.8, -4, 0x3b7fd1), box(12, .5, 6, 23, H + 5.2, -4, 0xdfeaf7));
    for (const x of [-16, 16]) { g.push(box(15, 1.2, 15, x, 17, 21, 0x2b57b8), box(15, 13, 1.2, x, 27, 28, 0x2b57b8)); for (const a of [-1, 1]) for (const b of [-1, 1]) g.push(box(.9, 17, .9, x + a * 6.4, 8.5, 21 + b * 6.4, 0x9aa1ad)); }
    const roof = new THREE.ConeGeometry(80, 26, 4, 1, true).rotateY(Math.PI / 4).scale(1, 1, .87).translate(0, 93, 8); g.push(colored(roof, 0xf3f4f6));
    for (const s of [-1, 1]) g.push(box(113, 8, .5, 0, 76.4, 8 + s * 49, 0x1d5fd0), box(.5, 8, 98, s * 56.5, 76.4, 8, 0x1d5fd0));      // 천막 앞치마
    return mergeGeometries(g.map(x => { x.deleteAttribute('uv'); return x; }));
  })(), pits = inst(pit, vcM, 10); pits.castShadow = pits.receiveShadow = true;

  /* 가로등: 밤에는 바닥에 빛 웅덩이가 생긴다(실제 광원을 늘리지 않아 가볍다) */
  const lampGeo = mergeGeometries([new THREE.CylinderGeometry(1.5, 2.2, 150, 8).translate(0, 75, 0), new THREE.CylinderGeometry(3.6, 4.2, 7, 10).translate(0, 3.5, 0), new THREE.CylinderGeometry(.9, .9, 26, 6).rotateX(Math.PI / 2 - .12).translate(0, 150, 12), new THREE.BoxGeometry(7, 2, 17).translate(0, 151.6, 28)]);
  const lamps = inst(lampGeo, new THREE.MeshStandardMaterial({ color: 0x3b424d, roughness: .5, metalness: .4 }), 24), bulbM = new THREE.MeshBasicMaterial({ color: 0xdfe3e8 }), bulbs = inst(new THREE.BoxGeometry(5.6, .5, 14).translate(0, 150.4, 28), bulbM, 24);
  const blob = (m, n, y) => { const i = inst(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m, n); i.userData.y = y; return i; };
  const poolM = new THREE.MeshBasicMaterial({ map: radial('rgba(255,205,140,.5)', 'rgba(255,180,105,.24)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 }), pools = blob(poolM, 24, .05);
  const shadeM = new THREE.MeshBasicMaterial({ map: radial('rgba(10,14,20,.62)', 'rgba(10,14,20,.34)'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), shades = blob(shadeM, NT * 2 + MAX_PEOPLE, .02);
  const halo = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map: radial('rgba(255,225,175,.95)', 'rgba(255,190,115,.16)'), size: 70, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); halo.frustumCulled = false; halo.visible = false; group.add(halo);

  const shell = new THREE.Group(); group.add(shell); const wipe = g => { while (g.children.length) g.children.pop().geometry.dispose(); };
  let key = '', night = null;

  /** 코스가 차지하는 범위(월드)에 맞춰 경기장을 배치한다 */
  function layout(b) {
    const q = 40, x0 = Math.floor(b.x0 / q) * q - GAP, x1 = Math.ceil(b.x1 / q) * q + GAP, z0 = Math.floor(b.z0 / q) * q - GAP, z1 = Math.ceil(b.z1 / q) * q + GAP, k = [x0, x1, z0, z1].join();
    if (k === key) return; key = k;
    const fx = (x1 - x0) / 2, fz = (z1 - z0) / 2, hx = fx + 250, hz = fz + 250, r = seeded(4321), m4 = new THREE.Matrix4(), qn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color();
    const put = (m, x, y, z, ry, sx, sy = sx, sz = sx) => m.setMatrixAt(m.count++, m4.compose(v.set(x, y, z), qn.setFromAxisAngle(up, ry), s3.set(sx, sy, sz)));
    group.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); wipe(shell); tile(plaza, hx * 2, hz * 2, 43.7); tile(grass, 7400, 7400, 74);
    const all = [...trees.flat(), bush, pits, lamps, bulbs, pools, shades]; all.forEach(m => { m.count = 0; });
    const slab = (w, h, d, x, y, z, ry, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.y = ry; o.receiveShadow = true; shell.add(o); return o; };
    for (const [len, x, z, ry] of [[fx * 2, 0, -fz, 0], [fx * 2, 0, fz, 0], [fz * 2, -fx, 0, Math.PI / 2], [fz * 2, fx, 0, Math.PI / 2]]) {      // 광고 펜스
      const o = slab(len, FENCE_H, 1.4, x, FENCE_H / 2, z, ry, bannerM), a = o.geometry.attributes.uv; o.castShadow = true; o.userData.ad = true; for (let i = 16; i < 24; i++) a.setX(i, a.getX(i) * Math.max(1, Math.round(len / 44)) / BANNERS.length); for (let i = 0; i < 16; i++) a.setXY(i, (BANNERS.length - .8) / BANNERS.length, .02);
      slab(len, .45, 1.7, x, FENCE_H + .2, z, ry, ry ? neonB : neonA);
      slab(ry ? hz * 2 + 6 : hx * 2 + 6, 3, 6, ry ? Math.sign(x) * hx : 0, 0, ry ? 0 : Math.sign(z) * hz, ry, curbM);                             // 광장과 잔디 사이 경계석
    }
    /* 관중: 몇 명씩 모여 서고 사이사이가 비어 하늘과 나무가 보인다 */
    const spots = [], groups = 26;
    for (let i = 0; i < groups; i++) {
      const per = 4 * (fx + fz); let d = ((i * .6180339 + .07) % 1) * per, x, z, nx = 0, nz = 0;
      if (d < fx * 2) { x = d - fx; z = -fz; nz = -1; } else if ((d -= fx * 2) < fx * 2) { x = d - fx; z = fz; nz = 1; } else if ((d -= fx * 2) < fz * 2) { x = -fx; z = d - fz; nx = -1; } else { d -= fz * 2; x = fx; z = d - fz; nx = 1; }
      const n = 2 + Math.floor(r() * 4), far = 34 + r() * 62, face = Math.atan2(-nx, -nz);
      for (let j = 0; j < n; j++) { const o = (j - (n - 1) / 2) * (24 + r() * 6), bk = far + (j % 2) * (12 + r() * 10); spots.push({ x: x + nx * bk + (nz ? o : 0), z: z + nz * bk + (nx ? o : 0), ry: face + (r() - .5) * .8, g: j * groups + i }); }
    }
    const pitX = []; for (let x = -fx + 90; x < fx - 50 && pitX.length < 10; x += 190) pitX.push(x);
    const ok = spots.filter(p => !(p.z > fz && pitX.some(x => Math.abs(p.x - x) < 74))).sort((a, b) => a.g - b.g).slice(0, MAX_PEOPLE); people.place(ok);
    for (const x of pitX) put(pits, x, 0, fz + 96, 0, 1);
    const ring = (n, off, jit, fn) => { const X = hx + off, Z = hz + off, per = 4 * (X + Z); for (let i = 0; i < n; i++) { let d = ((i + r() * jit) / n) * per, x, z; if (d < X * 2) { x = d - X; z = -Z; } else if ((d -= X * 2) < Z * 2) { x = X; z = d - Z; } else if ((d -= Z * 2) < X * 2) { x = X - d; z = Z; } else { d -= X * 2; x = -X; z = Z - d; } fn(x, z, i); } };
    const tree = (x, z, i) => { const t = trees[i % 2], h = 130 + r() * 95, ry = r() * 6.3, w = h * (.9 + r() * .3); t.forEach(m => { put(m, x, -1, z, ry, w, h, w); }); t[1].setColorAt(t[1].count - 1, col.setHSL(.24 + r() * .06, .12 + r() * .16, .6 + r() * .2)); put(shades, x + 30, -.8, z - 30, 0, w * .95, 1, w * .95); };
    ring(26, 120, .8, (x, z, i) => { if (i % 5 < 3) tree(x + (r() - .5) * 90, z + (r() - .5) * 90, i); }); ring(38, 480, .9, (x, z, i) => tree(x + (r() - .5) * 300, z + (r() - .5) * 300, i));
    ring(110, 22, .3, (x, z) => { const w = 44 + r() * 22; put(bush, x, -13 - r() * 4, z, r() * 6.3, w, 42 + r() * 12, w); bush.setColorAt(bush.count - 1, col.setHSL(.27, .15, .55 + r() * .15)); });
    ok.forEach(p => put(shades, p.x, .02, p.z, 0, 30, 1, 26));
    const nL = Math.min(24, Math.max(8, Math.round((fx + fz) / 55) * 2)), hp = []; ring(nL, -118, 0, (x, z) => { const ry = Math.abs(x) / hx > Math.abs(z) / hz ? (x > 0 ? -Math.PI / 2 : Math.PI / 2) : z > 0 ? Math.PI : 0; put(lamps, x, 0, z, ry, 1); put(bulbs, x, 0, z, ry, 1); const lx = x + Math.sin(ry) * 28, lz = z + Math.cos(ry) * 28; put(pools, lx, .05, lz, 0, 330, 1, 330); hp.push(lx, 149, lz); });
    halo.geometry.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3));
    all.forEach(m => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
  }
  function setNight(on) {
    if (night === on) return; night = on; sky.setNight(on);
    scene.fog = new THREE.Fog(on ? 0x0b1226 : 0xbfd4e6, on ? 300 : 500, on ? 5200 : 9000);
    skyline.material.map = on ? skyT.night : skyT.day; pools.visible = halo.visible = on; shadeM.opacity = on ? .7 : 1;
    bulbM.color.setHex(on ? 0xffd9a0 : 0xdfe3e8).multiplyScalar(on ? 5 : 1); bannerM.emissiveIntensity = on ? .1 : 0;
    neonA.color.setHex(0x22d3c5).multiplyScalar(on ? 2.6 : .8); neonB.color.setHex(0xff3d8b).multiplyScalar(on ? 2.4 : .8);
  }
  return {
    group, layout, setNight, people, get lightDir() { return sky.lightDir; },
    setQuality(q) { people.setQuality(q); },
    /** 광선이 닿은 곳이 주소가 걸린 광고면 { url, distance } */
    adAt(ray) {
      const h = ray.intersectObjects(shell.children.filter(o => o.userData.ad), false)[0]; if (!h || Math.abs(h.face.normal.z) < .5) return null;
      const url = BANNERS[Math.floor(h.uv.x * BANNERS.length + 1e-6) % BANNERS.length][3]; return url ? { url, distance: h.distance } : null;
    },
    cheer(k = 1) { people.cheer(k); },
    tick(dt) { sky.tick(dt); people.tick(dt); },
  };
}
