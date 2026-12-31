// 야외 경기장: 광장 보도블록 · 잔디와 나무 · 광고 펜스 · 천막 정비석 · 가로등 · 먼 산과 도시. 하늘은 sky.js, 관중은 people.js.
// 색은 밝고 부드러운 장난감 느낌으로 맞춘다: 라일락 회색 바닥, 연둣빛 나무, 흰 구름, 파랑·흰색·먹색 배너.
import * as THREE from 'three';
import { shaftGeo, shaftMat } from './lightshaft.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createSky } from './sky.js';
import { createPeople, checkerLogo, MAX_PEOPLE } from './people.js';

const FENCE_H = 11, GAP = 62;                          // 펜스 높이(30cm), 코스와 펜스 사이
// [문구, 바탕, 글자색, 누르면 새 창으로 열 주소(있으면 유튜브 로고도 그린다)]
const SHOW_CAMPING_AD = false;      // 인스턴트캠핑 배너: 잠시 숨김. true 로 바꾸면 다시 나온다(유튜브 연결 포함)
const BANNERS = [['우리도챔피언', '#2563eb', '#ffffff'], ['CHAMPION CIRCUIT', '#ffffff', '#6d46d9'], ['실시간 레이스', '#343a4e', '#ffffff'], ['글로벌 유리 동탄점', '#e6ecfb', '#24408f'], ['인스턴트캠핑', '#ffffff', '#0f0f0f', 'https://www.youtube.com/@instantcamping']].filter(b => SHOW_CAMPING_AD || b[0] !== '인스턴트캠핑');

function tex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const colored = (g, hex) => { g = g.index ? g.toNonIndexed() : g; const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const box = (w, h, d, x, y, z, c) => colored(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);

/** 큼직한 라일락 회색 보도블록 */
function paverTex() {
  const r = seeded(77);
  return tex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#a5a1ab'; g.fillRect(0, 0, w, h); const bw = w / 4, bh = h / 8;
    for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) {
      const x = i * bw + (j % 2) * bw / 2, y = j * bh, k = ((i + 4) % 4) * 13 + j * 7, l = 78 + (Math.sin(k * 12.9) * 43758.5 % 1) * 2.4;
      g.fillStyle = `hsl(${262 + (k % 5) * 6} 5% ${l}%)`; g.beginPath(); g.roundRect(x + 2.5, y + 2.5, bw - 5, bh - 5, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.38)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x + 8, y + 5); g.lineTo(x + bw - 8, y + 5); g.stroke();
    }
    for (let i = 0; i < 9000; i++) { const v = r() < .5 ? 70 : 255; g.fillStyle = `rgba(${v},${v},${v},${r() * .06})`; g.fillRect(r() * w, r() * h, 2, 2); }
  });
}
function grassTex() {
  const r = seeded(41);
  return tex(512, 512, (g, w, h) => { g.fillStyle = '#7fb457'; g.fillRect(0, 0, w, h); for (let i = 0; i < 15000; i++) { const x = r() * w, y = r() * h, l = 5 + r() * 11, a = r() * 6.3; g.strokeStyle = `hsla(${88 + r() * 22} ${40 + r() * 14}% ${44 + r() * 20}% / .55)`; g.lineWidth = 1 + r(); for (const ox of [0, -w]) for (const oy of [0, -h]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); } } });
}
function leafTex() {                                   // 잎이 달린 잔가지 한 뭉치
  const r = seeded(8);
  return tex(256, 256, (g, w) => { for (let i = 0; i < 150; i++) { const a = r() * 6.3, d = Math.sqrt(r()) * 100, x = w / 2 + Math.cos(a) * d, y = w / 2 + Math.sin(a) * d; g.save(); g.translate(x, y); g.rotate(r() * 6.3); const l = 58 + r() * 16; g.fillStyle = `hsl(${86 + r() * 20} ${46 + r() * 14}% ${l}%)`; g.beginPath(); g.ellipse(0, 0, 15, 10, 0, 0, 7); g.fill(); g.restore(); } });
}
/** 나무: 줄기·가지 + 잎 카드. 잎의 노멀은 수관 중심에서 바깥으로 → 덩어리처럼 부드럽게 음영진다. 높이 ≈ 1 */
function treeGeo(seed, cards) {
  const r = seeded(seed), blobs = [[0, .74, 0, .25]]; for (let i = 0; i < 6; i++) { const a = i * 1.05 + r() * .5, d = .2 + r() * .05; blobs.push([Math.cos(a) * d, .5 + (i % 2) * .14 + r() * .05, Math.sin(a) * d, .17 + r() * .04]); }
  const trunk = [new THREE.CylinderGeometry(.014, .03, .56, 7, 3).translate(0, .28, 0)];
  for (const [x, y, z] of blobs.slice(1)) { const a = new THREE.Vector3(0, .3 + r() * .1, 0), b = new THREE.Vector3(x, y, z), l = a.distanceTo(b); trunk.push(new THREE.CylinderGeometry(.005, .013, l, 5).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())).translate(a.x, a.y, a.z)); }
  const leaf = [], e = new THREE.Euler();
  for (let i = 0; i < cards; i++) {
    const b = blobs[i % blobs.length], u = r() * 2 - 1, a = r() * 6.3, q = Math.sqrt(1 - u * u), d = b[3] * (.72 + r() * .3), n = new THREE.Vector3(Math.cos(a) * q, u, Math.sin(a) * q), c = new THREE.Vector3(b[0], b[1], b[2]).addScaledVector(n, d), s = .19 + r() * .08;
    const g = new THREE.PlaneGeometry(s, s).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(e.set(r() * 6.3, r() * 6.3, r() * 6.3))).translate(c.x, c.y, c.z), nn = c.clone().sub(new THREE.Vector3(0, .58, 0)).normalize().lerp(n, .55).normalize(), N = g.attributes.normal; for (let k = 0; k < 4; k++) N.setXYZ(k, nn.x, nn.y, nn.z);
    const sh = .62 + .38 * Math.min(1, Math.max(0, (c.y - .36) / .5)) * (.85 + .15 * r()), col = new Float32Array(12).fill(sh); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); leaf.push(g);
  }
  return [mergeGeometries(trunk), mergeGeometries(leaf)];
}
/** 멀리 보이는 도시: 옅은 하늘색 유리 빌딩과 둥근 가로수 띠 */
function skylineTex(night) {
  const r = seeded(63);
  return tex(4096, 512, (g, w, h) => {
    const tower = (x, bw, H, far) => {
      const y = h - 50 - H, l = far ? 86 : 79 + r() * 5, hue = 208 + r() * 10; if (x + bw > w) return;
      const gr = g.createLinearGradient(0, y, 0, h); gr.addColorStop(0, night ? '#1d2748' : `hsl(${hue} ${far ? 52 : 46}% ${l}%)`); gr.addColorStop(1, night ? '#141b34' : `hsl(${hue} 55% ${Math.min(92, l + 8)}%)`);
      g.fillStyle = gr; g.beginPath(); g.roundRect(x, y, bw, H + 60, [5, 5, 0, 0]); g.fill(); g.fillStyle = night ? 'rgba(8,12,28,.45)' : 'rgba(92,140,205,.2)'; g.fillRect(x + bw * .68, y + 2, bw * .32, H + 58); if (!far && r() < .5) { g.fillStyle = night ? '#1d2748' : `hsl(${hue} 46% ${l}%)`; g.fillRect(x + bw * .25, y - 9, bw * .34, 10); }
      for (let yy = y + 10; yy < h - 60; yy += 11) for (let xx = x + 6; xx < x + bw - 7; xx += 10) { if (night) { if (r() < .38) { g.fillStyle = r() < .75 ? `rgba(255,${205 + r() * 35},${140 + r() * 60},${.5 + r() * .5})` : 'rgba(190,215,255,.8)'; g.fillRect(xx, yy, 5.5, 5.5); } } else if (!far) { g.fillStyle = `rgba(255,255,255,${.28 + r() * .22})`; g.fillRect(xx, yy, 6, 6.5); } }
    };
    for (let i = 0; i < 46; i++) tower(i / 46 * w + r() * 40, 40 + r() * 34, 70 + r() * 130, true);
    for (let k = 0; k < 15; k++) { const cx = (k + r() * .6) / 15 * w, n = 1 + Math.floor(r() * 3); let x = cx; for (let i = 0; i < n; i++) { const bw = 46 + r() * 32; tower(x, bw, 110 + r() * 185, false); x += bw + 12; } }
    for (const [base, dy, l] of [[46, 34, 0], [22, 24, 1]]) for (let i = 0; i < 260; i++) { const x = (i + r()) / 260 * w, q = 15 + r() * 19, y = h - base - r() * dy; for (const ox of [0, -w, w]) { const gr = g.createRadialGradient(x + ox - q * .3, y - q * .45, 1, x + ox, y, q); gr.addColorStop(0, night ? '#22314a' : `hsl(${92 + l * 6} 50% ${72 - l * 7}%)`); gr.addColorStop(1, night ? '#111a2e' : `hsl(${104 + l * 8} 38% ${56 - l * 6}%)`); g.fillStyle = gr; g.beginPath(); g.arc(x + ox, y, q, 0, 7); g.fill(); } }
    g.fillStyle = night ? '#0e1628' : '#6fa659'; g.fillRect(0, h - 24, w, 24);
  });
}
/** 지평선 위로 뭉게뭉게 피어오른 흰 구름 띠 */
function cumulusTex() {
  const r = seeded(29);
  return tex(2048, 512, (g, w, h) => {
    const puff = (x, y, q, a) => { for (const ox of [0, -w, w]) { if (x + ox < -q || x + ox > w + q) continue; const gr = g.createRadialGradient(x + ox - q * .22, y - q * .34, q * .08, x + ox, y, q); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(.55, `rgba(250,252,255,${a})`); gr.addColorStop(.88, `rgba(222,235,252,${a * .92})`); gr.addColorStop(1, 'rgba(214,230,250,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x + ox, y, q, 0, 7); g.fill(); } };
    for (let k = 0; k < 11; k++) {
      const cx = (k + .2 + r() * .6) / 11 * w, W = 62 + r() * 88, base = h - 70 - r() * 120, H = W * (.5 + r() * .22), n = 22;
      for (let i = 0; i < n; i++) { const u = i / (n - 1) * 2 - 1, up = (1 - u * u) * H, v = r(); puff(cx + u * W, base - up * v * .85, (15 + r() * 14) * (.62 + .5 * (1 - u * u)) * W / 92, .96); }
      for (let i = 0; i < 12; i++) puff(cx + (r() * 1.5 - .75) * W, base - r() * H * .42, 20 * W / 92 * (.8 + r() * .5), .96);
    }
    const f = g.createLinearGradient(0, h - 70, 0, h); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,0,0,.8)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = f; g.fillRect(0, h - 70, w, 70);
  });
}
const radial = (a, b) => tex(128, 128, (g, w) => { const q = g.createRadialGradient(64, 64, 2, 64, 64, 63); q.addColorStop(0, a); q.addColorStop(.35, b); q.addColorStop(1, b.replace(/[\d.]+\)$/, '0)')); g.fillStyle = q; g.fillRect(0, 0, w, w); });

const lerpN = (a, b, t) => a + (b - a) * t;
export function createVenue(scene, renderer) {
  const group = new THREE.Group(); scene.add(group); const sky = createSky(scene, renderer), people = createPeople(group);
  /* 바닥: 큰 얼룩 잡음을 곱해 같은 무늬가 반복돼 보이지 않게 한다 */
  const ground = (map, rough, k) => { const m = new THREE.MeshStandardMaterial({ map, roughness: rough }); m.onBeforeCompile = s => { s.uniforms.uMac = { value: sky.noise }; s.vertexShader = 'varying vec2 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = (modelMatrix * vec4(position, 1.0)).xz;'); s.fragmentShader = 'varying vec2 vW; uniform sampler2D uMac;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n diffuseColor.rgb *= 1.0 + (texture2D(uMac, vW / 610.0).r + texture2D(uMac, vW / 173.0).r - 1.0) * ${k.toFixed(2)};`); }; return m; };
  const flat = (m, y) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); f.rotation.x = -Math.PI / 2; f.position.y = y; f.receiveShadow = true; group.add(f); return f; };
  const plaza = flat(ground(paverTex(), .88, .3), -.03), grass = flat(ground(grassTex(), 1, .7), -.9);
  const tile = (f, w, h, u) => { f.scale.set(w, h, 1); const uv = f.geometry.attributes.uv; [[0, 1], [1, 1], [0, 0], [1, 0]].forEach(([a, b], i) => uv.setXY(i, a * w / u, b * h / u)); uv.needsUpdate = true; };

  const skyline = new THREE.Mesh(new THREE.CylinderGeometry(3600, 3600, 640, 64, 1, true), new THREE.MeshBasicMaterial({ map: skylineTex(false), side: THREE.BackSide, alphaTest: .5, fog: false })); skyline.position.y = 300; skyline.material.map.wrapT = THREE.ClampToEdgeWrapping; skyline.material.map.repeat.set(-2, 1); group.add(skyline);
  const skyT = { day: skyline.material.map, night: skylineTex(true) }; skyT.night.repeat.set(-2, 1); skyT.night.wrapT = THREE.ClampToEdgeWrapping;

  const FONT = '"Noto Sans KR","Malgun Gothic",sans-serif', bannerT = tex(BANNERS.length * 1024, 256, () => {});
  const drawBanners = () => {                                  // 비스듬한 칸이 이어지는 광고판
    const c = bannerT.image, g = c.getContext('2d'), h = c.height, pw = 1024, N = BANNERS.length, SL = 42;
    for (let k = -1; k <= N; k++) {
      const [t, bg, fg, url] = BANNERS[(k + N) % N], x0 = k * pw, i = (k + N) % N; g.save(); g.beginPath(); g.moveTo(x0 + SL, 0); g.lineTo(x0 + pw + SL + 2, 0); g.lineTo(x0 + pw - SL + 2, h); g.lineTo(x0 - SL, h); g.closePath(); g.clip(); g.fillStyle = bg; g.fillRect(x0 - SL, 0, pw + SL * 2 + 4, h);
      const icon = i === 1 ? 150 : i === 2 ? 110 : url ? 236 : 0; g.font = `${i === 1 ? 'italic ' : ''}800 ${i === 1 ? 92 : 112}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (i === 0) { checkerLogo(g, x0 + 96, h * .62, 62, 'rgba(147,197,253,.55)'); checkerLogo(g, x0 + pw - 40, h * .3, 46, 'rgba(147,197,253,.28)'); }
      const tw = g.measureText(t).width + icon, q = Math.min(1, pw * .8 / tw); g.translate(x0 + pw / 2 + (i === 0 ? 24 : 0), h / 2 + 4); g.scale(q, q); g.fillStyle = fg; g.fillText(t, icon / 2, 0); const x = -tw / 2;
      if (i === 1) checkerLogo(g, x + 58, -2, 36, fg);
      if (i === 2) { g.fillStyle = '#2ee6c8'; g.beginPath(); for (const [a, b] of [[58, -78], [0, 14], [36, 14], [18, 78], [84, -18], [46, -18]]) g.lineTo(x + a, b); g.closePath(); g.fill(); }      // 번개
      if (url) { g.fillStyle = '#ff0000'; g.beginPath(); g.roundRect(x, -70, 196, 138, 36); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(x + 76, -32); g.lineTo(x + 76, 30); g.lineTo(x + 132, -1); g.fill(); }      // 유튜브 로고
      g.restore();
    }
    bannerT.needsUpdate = true;
  };
  drawBanners(); document.fonts?.load?.(`800 92px "Noto Sans KR"`, '우리도챔피언').then(drawBanners).catch(() => {});
  const bannerM = new THREE.MeshStandardMaterial({ map: bannerT, roughness: .6, emissiveMap: bannerT, emissive: 0xffffff, emissiveIntensity: 0 }), vcM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, side: THREE.DoubleSide }), neonA = new THREE.MeshBasicMaterial({ color: 0x22d3c5 }), neonB = new THREE.MeshBasicMaterial({ color: 0x8a63f0 }), curbM = new THREE.MeshStandardMaterial({ color: 0xe4e2ea, roughness: .9 });

  /* 나무와 덤불 */
  const barkM = new THREE.MeshStandardMaterial({ color: 0x9a7a62, roughness: 1 }), leafM = new THREE.MeshStandardMaterial({ map: leafTex(), vertexColors: true, alphaTest: .4, side: THREE.DoubleSide, roughness: .85 });
  const near = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed *= smoothstep(130.0, 260.0, distance(cameraPosition.xz, (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xz));'); };      // 카메라 바로 앞의 나무는 줄어들어 코스를 가리지 않는다
  barkM.onBeforeCompile = near;
  leafM.onBeforeCompile = s => { near(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb /= max(sampledDiffuseColor.a, 0.3); vec2 lx = dFdx(vMapUv) * 256.0, ly = dFdy(vMapUv) * 256.0; diffuseColor.a *= 1.0 + 0.4 * max(0.0, 0.5 * log2(max(dot(lx, lx), dot(ly, ly))));'); };
  const cloudM = new THREE.MeshBasicMaterial({ map: cumulusTex(), side: THREE.BackSide, transparent: true, depthWrite: false, fog: false }), clouds = new THREE.Mesh(new THREE.CylinderGeometry(3700, 3700, 1900, 48, 1, true), cloudM); cloudM.map.wrapT = THREE.ClampToEdgeWrapping; cloudM.map.repeat.set(-2, 1); clouds.position.y = 960; clouds.renderOrder = 6; group.add(clouds);
  const inst = (g, m, n) => { const i = new THREE.InstancedMesh(g, m, n); i.count = 0; i.frustumCulled = false; group.add(i); return i; };
  const NT = 44, trees = [3, 19].map(s => { const [a, b] = treeGeo(s, 150); return [inst(a, barkM, NT), inst(b, leafM, NT)]; }), bush = inst(treeGeo(55, 64)[1], leafM, 120);

  const pit = (() => {                                          // 정비석: 천막 · 테이블 · 공구함 · 충전기 · 부품 케이스 · 의자
    const L = 67, D = 26, H = 27, g = [box(L, 1.3, D, 0, H, 0, 0xe9ebef)];
    for (const x of [-1, 1]) for (const z of [-1, 1]) g.push(box(1.3, H, 1.3, x * (L / 2 - 3), H / 2, z * (D / 2 - 3), 0x3a404c), box(1.5, 80, 1.5, x * 54, 40, 8 + z * 46, 0xd4d8de));
    g.push(box(15, 7, 8, -22, H + 4.1, -3, 0xf2647c), box(15.4, .9, 8.4, -22, H + 6, -3, 0xd94a64), box(6, .8, 1.2, -22, H + 8.6, -3, 0x22252c), box(8, 2.6, 5, -7, H + 2, -5, 0x1d2129), box(2.6, .4, 1.8, -7, H + 3.5, -4, 0x35ff7a), box(12, .9, 8, 7, H + 1.1, 2, 0x2d8a57), box(3.6, 2.2, 5.6, 7, H + 2.6, 2, 0x1557e0), box(13, 4.3, 7, 23, H + 2.8, -4, 0x3b7fd1), box(12, .5, 6, 23, H + 5.2, -4, 0xdfeaf7));
    for (const x of [-16, 16]) { g.push(box(15, 1.2, 15, x, 17, 21, 0x7a4fe0), box(15, 13, 1.2, x, 27, 28, 0x7a4fe0)); for (const a of [-1, 1]) for (const b of [-1, 1]) g.push(box(.9, 17, .9, x + a * 6.4, 8.5, 21 + b * 6.4, 0x9aa1ad)); }
    const roof = new THREE.ConeGeometry(80, 26, 4, 1, true).rotateY(Math.PI / 4).scale(1, 1, .87).translate(0, 93, 8); g.push(colored(roof, 0xfaf8ff));
    for (const s of [-1, 1]) g.push(box(113, 8, .5, 0, 76.4, 8 + s * 49, 0x2563eb), box(.5, 8, 98, s * 56.5, 76.4, 8, 0x2563eb));      // 천막 앞치마
    return mergeGeometries(g.map(x => { x.deleteAttribute('uv'); return x; }));
  })(), pits = inst(pit, vcM, 10); pits.castShadow = pits.receiveShadow = true;

  /* 가로등: 밤에는 바닥에 빛 웅덩이가 생긴다(실제 광원을 늘리지 않아 가볍다) */
  const lampGeo = mergeGeometries([new THREE.CylinderGeometry(1.5, 2.2, 150, 8).translate(0, 75, 0), new THREE.CylinderGeometry(3.6, 4.2, 7, 10).translate(0, 3.5, 0), new THREE.CylinderGeometry(.9, .9, 26, 6).rotateX(Math.PI / 2 - .12).translate(0, 150, 12), new THREE.BoxGeometry(7, 2, 17).translate(0, 151.6, 28)]);
  const lamps = inst(lampGeo, new THREE.MeshStandardMaterial({ color: 0x343b5a, roughness: .55 }), 24), bulbM = new THREE.MeshBasicMaterial({ color: 0xdfe3e8 }), bulbs = inst(new THREE.BoxGeometry(5.6, .5, 14).translate(0, 150.4, 28), bulbM, 24);
  const shafts = inst(shaftGeo(6, 62, 149, 24).translate(0, 149.8, 28), shaftMat(0xffc987, .36, 1.3), 24); shafts.visible = false; shafts.renderOrder = 4; shafts.frustumCulled = false;      // 공기 중에 퍼지는 빛줄기
  const blob = (m, n, y) => { const i = inst(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m, n); i.userData.y = y; return i; };
  const poolM = new THREE.MeshBasicMaterial({ map: radial('rgba(255,205,140,.5)', 'rgba(255,180,105,.24)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 }), pools = blob(poolM, 24, .05);
  const shadeM = new THREE.MeshBasicMaterial({ map: radial('rgba(10,14,20,.62)', 'rgba(10,14,20,.34)'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), shades = blob(shadeM, NT * 2 + MAX_PEOPLE, .02);
  const halo = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map: radial('rgba(255,225,175,.95)', 'rgba(255,190,115,.16)'), size: 70, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); halo.frustumCulled = false; halo.visible = false; group.add(halo);

  /* 세로로 긴 깃발: 보라·파랑 두 색. 바람에 끝이 살랑인다 */
  const uT = { value: 0 }, FN = 16, flags = ['#7a4fe0', '#2563eb'].map(c => {
    const m = new THREE.MeshStandardMaterial({ roughness: .75, side: THREE.DoubleSide, map: tex(256, 512, (g, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(255,255,255,.14)'); q.addColorStop(1, 'rgba(20,10,70,.16)'); g.fillStyle = q; g.fillRect(0, 0, w, h); checkerLogo(g, w / 2, h * .38, 44, '#ffffff'); g.fillStyle = '#343b5a'; g.fillRect(0, h - 12, 24, 12); }) });
    m.map.wrapS = m.map.wrapT = THREE.ClampToEdgeWrapping;
    m.onBeforeCompile = s => { s.uniforms.uT = uT; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float fw = max(0.0, position.x - 1.2) / 20.0; transformed.z += fw * sin(uT * 2.6 + position.y * 0.09 + position.x * 0.16 + instanceMatrix[3][0]) * 2.4;'); };
    const cloth = new THREE.PlaneGeometry(20, 52, 5, 8), p = cloth.attributes.position, uv = cloth.attributes.uv; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 20 + .5, v = p.getY(i) / 52 + .5; p.setXYZ(i, u * 20 + 1.2, 86 - (1 - v) * 52 * (1 - u * .34) + u * 4, 0); }      // 바깥쪽이 짧은 깃털 모양
    const dark = x => { const a = x.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, .03, .008); return x; };
    return inst(mergeGeometries([cloth, dark(new THREE.CylinderGeometry(.75, 1.1, 94, 8).translate(0, 47, 0)), dark(new THREE.CylinderGeometry(.45, .45, 22, 6).rotateZ(Math.PI / 2 + .19).translate(11, 88, 0)), dark(new THREE.CylinderGeometry(5, 6, 2, 12).translate(0, 1, 0)), dark(new THREE.SphereGeometry(1.5, 8, 6).translate(0, 94.6, 0))]), m, FN);
  });

  const shell = new THREE.Group(); group.add(shell); const wipe = g => { while (g.children.length) g.children.pop().geometry.dispose(); };
  let key = '', night = null; const rect = { x0: 0, x1: 0, z0: 0, z1: 0 };

  /** 코스가 차지하는 범위(월드)에 맞춰 경기장을 배치한다 */
  function layout(b) {
    const q = 40, x0 = Math.floor(b.x0 / q) * q - GAP, x1 = Math.ceil(b.x1 / q) * q + GAP, z0 = Math.floor(b.z0 / q) * q - GAP, z1 = Math.ceil(b.z1 / q) * q + GAP, k = [x0, x1, z0, z1].join();
    if (k === key) return; key = k; Object.assign(rect, { x0, x1, z0, z1 });
    const fx = (x1 - x0) / 2, fz = (z1 - z0) / 2, hx = fx + 250, hz = fz + 250, r = seeded(4321), m4 = new THREE.Matrix4(), qn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color();
    const put = (m, x, y, z, ry, sx, sy = sx, sz = sx) => m.setMatrixAt(m.count++, m4.compose(v.set(x, y, z), qn.setFromAxisAngle(up, ry), s3.set(sx, sy, sz)));
    group.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); wipe(shell); tile(plaza, hx * 2, hz * 2, 43.7); tile(grass, 7400, 7400, 74);
    const all = [...trees.flat(), bush, pits, lamps, bulbs, shafts, pools, shades, ...flags]; all.forEach(m => { m.count = 0; });
    const slab = (w, h, d, x, y, z, ry, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.y = ry; o.receiveShadow = true; shell.add(o); return o; };
    for (const [len, x, z, ry] of [[fx * 2, 0, -fz, 0], [fx * 2, 0, fz, 0], [fz * 2, -fx, 0, Math.PI / 2], [fz * 2, fx, 0, Math.PI / 2]]) {      // 광고 펜스
      const o = slab(len, FENCE_H, 1.4, x, FENCE_H / 2, z, ry, bannerM), a = o.geometry.attributes.uv; o.castShadow = true; o.userData.ad = true; for (let i = 16; i < 24; i++) a.setX(i, a.getX(i) * Math.max(1, Math.round(len / 44)) / BANNERS.length); for (let i = 0; i < 16; i++) a.setXY(i, (BANNERS.length - .8) / BANNERS.length, .02);
      slab(len, .45, 1.7, x, FENCE_H + .2, z, ry, ry ? neonB : neonA);
      slab(ry ? hz * 2 + 6 : hx * 2 + 6, 3, 6, ry ? Math.sign(x) * hx : 0, 0, ry ? 0 : Math.sign(z) * hz, ry, curbM);                             // 광장과 잔디 사이 경계석
    }
    /* 관중: 펜스 바로 뒤에 한 줄로 서서 고개를 내민다. 몇 명마다 한 칸 비우고 그 자리에 깃발을 세운다 */
    const pitX = []; for (let x = -fx + 90; x < fx - 50 && pitX.length < 10; x += 190) pitX.push(x);
    const spots = [], per = 4 * (fx + fz), step = Math.max(19, per / (MAX_PEOPLE * 1.24)), nS = Math.floor(per / step); let nf = 0;
    for (let i = 0; i < nS; i++) {
      let d = (i + .5) / nS * per, x, z, nx = 0, nz = 0; if (d < fx * 2) { x = d - fx; z = -fz; nz = -1; } else if ((d -= fx * 2) < fz * 2) { x = fx; z = d - fz; nx = 1; } else if ((d -= fz * 2) < fx * 2) { x = fx - d; z = fz; nz = 1; } else { d -= fx * 2; x = -fx; z = fz - d; nx = -1; }
      const face = Math.atan2(-nx, -nz), gap = i % 5 === 4;
      if (gap) { if (i % 10 === 4 && nf < FN * 2) { put(flags[nf % 2], x + nx * 16, 0, z + nz * 16, face, 1); nf++; } continue; }
      const bk = 9 + r() * 4, o = (r() - .5) * 4; spots.push({ x: x + nx * bk + (nz ? o : 0), z: z + nz * bk + (nx ? o : 0), ry: face + (r() - .5) * .5, k: (i - Math.floor(i / 5)) * 3 % 8, g: i * .6180339 % 1 });
    }
    const ok = spots.sort((a, b) => a.g - b.g).slice(0, MAX_PEOPLE); people.place(ok);
    for (const x of pitX) put(pits, x, 0, fz + 84, 0, .62);
    const ring = (n, off, jit, fn) => { const X = hx + off, Z = hz + off, per = 4 * (X + Z); for (let i = 0; i < n; i++) { let d = ((i + r() * jit) / n) * per, x, z; if (d < X * 2) { x = d - X; z = -Z; } else if ((d -= X * 2) < Z * 2) { x = X; z = d - Z; } else if ((d -= Z * 2) < X * 2) { x = X - d; z = Z; } else { d -= X * 2; x = -X; z = Z - d; } fn(x, z, i); } };
    const tree = (x, z, i) => { const t = trees[i % 2], h = 120 + r() * 80, ry = r() * 6.3, w = h * (1.02 + r() * .22); t.forEach(m => { put(m, x, -1, z, ry, w, h, w); }); t[1].setColorAt(t[1].count - 1, col.setHSL(.2 + r() * .1, .5, .84 + r() * .12)); put(shades, x + 30, -.8, z - 30, 0, w * .95, 1, w * .95); };
    ring(24, 75, .8, (x, z, i) => { if (i % 5 < 3) tree(x + (r() - .5) * 90, z + (r() - .5) * 90, i); }); ring(38, 480, .9, (x, z, i) => tree(x + (r() - .5) * 300, z + (r() - .5) * 300, i));
    ring(110, 22, .3, (x, z) => { const w = 44 + r() * 22; put(bush, x, -13 - r() * 4, z, r() * 6.3, w, 42 + r() * 12, w); bush.setColorAt(bush.count - 1, col.setHSL(.25 + r() * .06, .4, .8 + r() * .12)); });
    ok.forEach(p => put(shades, p.x, .02, p.z, 0, 14, 1, 12));
    const nL = Math.min(24, Math.max(8, Math.round((fx + fz) / 55) * 2)), hp = []; ring(nL, -118, 0, (x, z) => { const ry = Math.abs(x) / hx > Math.abs(z) / hz ? (x > 0 ? -Math.PI / 2 : Math.PI / 2) : z > 0 ? Math.PI : 0; put(lamps, x, 0, z, ry, 1); put(bulbs, x, 0, z, ry, 1); put(shafts, x, 0, z, ry, 1); const lx = x + Math.sin(ry) * 28, lz = z + Math.cos(ry) * 28; put(pools, lx, .05, lz, 0, 330, 1, 330); hp.push(lx, 149, lz); });
    halo.geometry.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3));
    all.forEach(m => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
  }
  /* 비: k 흐린 정도, w 바닥 물기 (0~1). 하늘과 안개가 흐려지고 바닥이 젖어 은은하게 빛난다 */
  const fogC = new THREE.Color(), WET = [plaza.material, bannerM];
  WET.forEach(m => { m.userData.dry = m.roughness; }); let wetK = 0, wetW = 0;
  function setWet(k, w = wetW) {
    wetK = k; wetW = w; sky.setWet(k); plaza.material.roughness = lerpN(plaza.material.userData.dry, .34, w); plaza.material.color.setScalar(1 - w * .3); bannerM.roughness = lerpN(bannerM.userData.dry, .3, w);
    scene.fog.color.setHex(night ? 0x111a36 : 0xcfe3fb).lerp(fogC.setHex(night ? 0x1a2032 : 0xb4c0cd), k); scene.fog.near = (night ? 300 : 420) * (1 - k * .4); scene.fog.far = (night ? 5200 : 6500) * (1 - k * .5);
    cloudM.color.setHex(night ? 0x2c3a63 : 0xffffff).multiplyScalar(night ? 1 - k * .5 : 1.18 - k * .66); skyline.material.color.setScalar(1 - k * .3); leafM.color.setScalar(1 - k * .16);
  }
  function setNight(on) {
    if (night === on) return; night = on; sky.setNight(on);
    scene.fog = new THREE.Fog(on ? 0x111a36 : 0xcfe3fb, on ? 300 : 420, on ? 5200 : 6500);
    skyline.material.map = on ? skyT.night : skyT.day; pools.visible = halo.visible = shafts.visible = on; shadeM.opacity = on ? .7 : .62; people.setNight(on); cloudM.color.setHex(on ? 0x2c3a63 : 0xffffff).multiplyScalar(on ? 1 : 1.18); cloudM.opacity = on ? .55 : 1;
    bulbM.color.setHex(on ? 0xffd9a0 : 0xdfe3e8).multiplyScalar(on ? 5 : 1); bannerM.emissiveIntensity = on ? .1 : .14;
    if (on) { neonA.color.setHex(0x22d3c5).multiplyScalar(2.4); neonB.color.setHex(0x8a63f0).multiplyScalar(2.4); } else { neonA.color.setHex(0xf7f8ff); neonB.color.setHex(0xf7f8ff); }      // 낮에는 흰 마감, 밤에는 빛나는 띠
    setWet(wetK);
  }
  return {
    group, layout, setNight, setWet, setBow: sky.setBow, people, rect, get lightDir() { return sky.lightDir; },
    setQuality(q) { people.setQuality(q); },      // 깃발·가로등은 키가 커서 그림자가 계산 범위를 벗어나 잘려 보이므로 그림자를 드리우지 않는다
    /** 광선이 닿은 곳이 주소가 걸린 광고면 { url, distance } */
    adAt(ray) {
      const h = ray.intersectObjects(shell.children.filter(o => o.userData.ad), false)[0]; if (!h || Math.abs(h.face.normal.z) < .5) return null;
      const url = BANNERS[Math.floor(h.uv.x * BANNERS.length + 1e-6) % BANNERS.length][3]; return url ? { url, distance: h.distance } : null;
    },
    cheer(k = 1) { people.cheer(k); },
    tick(dt) { uT.value += dt; clouds.rotation.y += dt * .0016; sky.tick(dt); people.tick(dt); },
  };
}
