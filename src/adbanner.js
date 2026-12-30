// 트랙 옆 현수막: 양쪽 기둥에 끈으로 묶어 팽팽하게 건 인쇄 천. 앞뒤 어느 쪽에서 봐도 글자가 바로 읽힌다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const BANNER = { W: 34, H: 9.5, CY: 10.6, POLE: 19.2 };        // 천 크기, 천 가운데 높이, 가운데에서 기둥까지
const TW = 2048, TH = Math.round(TW * BANNER.H / BANNER.W), FACE = '"Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo",sans-serif';
const EYE = { x: .7, y: .7 };                                         // 고리 구멍: 천 가장자리에서 안쪽으로

/** 옆에서 본 승용차(오른쪽이 앞). 200×120 칸에 그린다 */
function car(g, x, y, k) {
  const fill = (c, d) => { g.fillStyle = c; g.fill(new Path2D(d)); }, dot = (c, cx, cy, r) => { g.fillStyle = c; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); };
  g.save(); g.translate(x, y); g.scale(k, k);
  fill('rgba(20,40,100,.14)', 'M14 111 a86 6 0 1 0 172 0 a86 6 0 1 0 -172 0Z');
  fill('#1f63ea', 'M8 90 V64 Q8 52 20 49 L38 45 L58 18 Q64 10 75 10 H112 Q122 10 129 17 L156 45 L180 51 Q194 55 194 69 V88 Q194 96 186 96 H16 Q8 96 8 90Z');      // 차체
  fill('#1546c0', 'M8 78 H194 V88 Q194 96 186 96 H16 Q8 96 8 88Z');
  const glass = g.createLinearGradient(50, 16, 140, 48); glass.addColorStop(0, '#e6f6ff'); glass.addColorStop(1, '#86c9ff');
  const panes = ['M51 45 L67 23 Q70 19 76 19 H91 V45Z', 'M98 19 H111 Q118 19 123 24 L143 45 H98Z'];
  for (const d of panes) fill(glass, d);
  g.save(); const c = new Path2D(); panes.forEach(d => c.addPath(new Path2D(d))); g.clip(c); fill('rgba(255,255,255,.8)', 'M76 16 H85 L68 48 H59Z M112 16 H121 L104 48 H95Z'); g.restore();      // 유리 반짝임
  g.fillStyle = '#ffffff'; g.fillRect(84, 56, 12, 4); g.fillRect(132, 56, 12, 4);                     // 손잡이
  fill('#ffc928', 'M194 72 H182 Q176 72 176 66 Q176 60 182 60 H191 Q194 64 194 72Z'); fill('#ff5a5f', 'M8 60 H16 Q20 60 20 65 Q20 70 16 70 H8Z');      // 앞등·뒷등
  for (const cx of [50, 152]) { dot('#ffffff', cx, 94, 22); dot('#232a3d', cx, 94, 18); dot('#dfe5f0', cx, 94, 9.5); dot('#8a94a8', cx, 94, 3.5); }
  g.restore();
}

function print(g, text) {
  const w = TW, h = TH, u = w / BANNER.W;
  const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#1546c0'); bg.addColorStop(.55, '#1f63ea'); bg.addColorStop(1, '#2f86f6'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  // 오른쪽 아래로 흐르는 사선 띠
  const slash = (x, ww, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x + h * .5, 0); g.lineTo(x + ww + h * .5, 0); g.lineTo(x + ww, h); g.lineTo(x, h); g.fill(); };
  slash(w * .8, w * .3, 'rgba(255,255,255,.07)'); slash(w * .87, w * .3, 'rgba(255,255,255,.08)');
  // 왼쪽 흰 면 + 자동차 그림
  g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(0, 0); g.lineTo(h * .98, 0); g.lineTo(h * .74, h); g.lineTo(0, h); g.fill();
  g.fillStyle = '#ffc928'; g.beginPath(); g.moveTo(h * .98, 0); g.lineTo(h * 1.04, 0); g.lineTo(h * .8, h); g.lineTo(h * .74, h); g.fill();
  car(g, h * .07, h * .27, h * .68 / 200);
  // 상호
  const l = h * 1.08, room = w - l - h * .3; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 200px ${FACE}`;
  const size = Math.min(h * .46, 200 * room / g.measureText(text).width); g.font = `800 ${Math.round(size)}px ${FACE}`;
  g.shadowColor = 'rgba(6,24,84,.45)'; g.shadowOffsetY = h * .014; g.shadowBlur = h * .02; g.fillStyle = '#ffffff'; g.fillText(text, l + room / 2, h * .52); g.shadowColor = 'transparent'; g.shadowBlur = g.shadowOffsetY = 0;
  // 천 느낌: 접어 박은 가장자리 바느질 + 고리 구멍
  g.strokeStyle = 'rgba(10,30,90,.22)'; g.lineWidth = 3; g.setLineDash([12, 8]); g.strokeRect(u * .28, u * .28, w - u * .56, h - u * .56); g.setLineDash([]);
  for (const x of [EYE.x * u, w - EYE.x * u]) for (const y of [EYE.y * u, h - EYE.y * u]) { g.fillStyle = '#c9d0de'; g.beginPath(); g.arc(x, y, u * .3, 0, 7); g.fill(); g.fillStyle = '#4a5468'; g.beginPath(); g.arc(x, y, u * .14, 0, 7); g.fill(); }
}

/** 천의 굴곡: 묶인 양 끝은 고정, 가운데로 갈수록 바람을 받아 살짝 부푼다 */
const bulge = (x, y) => { const a = x / BANNER.W * 2, e = 1 - a * a; return e * (.55 + .16 * Math.sin(x * .62 + y * .25) + .08 * Math.sin(x * 1.5 - y * .5)); };
const sag = (x, y) => -(1 - (x / BANNER.W * 2) ** 2) * .28 * (.6 + .4 * y / BANNER.H * 2);

function cloth(back) {
  const g = new THREE.PlaneGeometry(BANNER.W, BANNER.H, 48, 8), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXYZ(i, x, y + sag(x, y), bulge(x, y) + (back ? -.04 : .04)); if (back) uv.setX(i, 1 - uv.getX(i)); }
  if (back) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) [a[i], a[i + 1]] = [a[i + 1], a[i]]; }      // 뒷면은 감는 방향과 좌우를 뒤집는다
  g.computeVertexNormals(); return g;
}
function rod(a, b, r) {
  const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), 6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); const m = a.clone().add(b).multiplyScalar(.5); return g.translate(m.x, m.y, m.z);
}

export function createAdBanner(text, anisotropy = 8) {
  const cv = document.createElement('canvas'); cv.width = TW; cv.height = TH;
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = anisotropy;
  const draw = () => { print(cv.getContext('2d'), text); map.needsUpdate = true; }; draw();
  if (document.fonts && document.fonts.load) document.fonts.load(`800 100px "Noto Sans KR"`, text).then(draw).catch(() => { });       // 글꼴이 로드되면 다시 그린다
  const group = new THREE.Group(), add = (g, m, shadow = true) => { const o = new THREE.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = true; group.add(o); return o; };
  // 그늘진 쪽에서도 글자가 또렷하도록 인쇄면을 조금 스스로 밝힌다
  const vinyl = new THREE.MeshStandardMaterial({ map, roughness: .62, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .32 });
  for (const back of [false, true]) add(cloth(back), vinyl, !back).position.y = BANNER.CY;
  const top = BANNER.CY + BANNER.H / 2 + 1.3, poles = [], ropes = [], V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const s of [-1, 1]) {
    const x = s * BANNER.POLE;
    poles.push(new THREE.CylinderGeometry(.34, .34, top, 14).translate(x, top / 2, 0), new THREE.SphereGeometry(.55, 14, 10).translate(x, top + .25, 0),
      new THREE.CylinderGeometry(1.5, 1.75, .55, 24).translate(x, .275, 0), new THREE.CylinderGeometry(.6, .75, .7, 14).translate(x, .85, 0));
    for (const t of [-1, 1]) {
      const ex = s * (BANNER.W / 2 - EYE.x), ey = t * (BANNER.H / 2 - EYE.y), y = BANNER.CY + ey, py = y + t * .45;
      ropes.push(rod(V(ex, y + sag(ex, ey), bulge(ex, ey) + .1), V(x, py, .3), .09), rod(V(ex, y + sag(ex, ey), bulge(ex, ey) - .1), V(x, py, -.3), .09));
      for (const k of [-.16, 0, .16]) ropes.push(new THREE.TorusGeometry(.38, .09, 6, 14).rotateX(Math.PI / 2).translate(x, py + k, 0));      // 기둥에 감은 끈
    }
  }
  add(mergeGeometries(poles), new THREE.MeshStandardMaterial({ color: 0xe9edf5, roughness: .35, metalness: .25 }));
  add(mergeGeometries(ropes), new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: .9 }), false);
  return group;
}
