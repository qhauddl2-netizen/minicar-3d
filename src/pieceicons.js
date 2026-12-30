// 코스 부품 아이콘: 게임에 쓰는 3D 부품을 한 번씩 찍어 투명 배경 그림으로 만든다. 추천 코스는 위에서 본 모양을 선으로 그린다.
import * as THREE from 'three';
import { buildTrack } from './track.js';
const W = 384, H = 264;                                  // 두 배로 찍어 줄인다 (가장자리를 매끄럽게)
const LEN = { jump: .62, lane: .5 }, TALL = { up: 1.9, down: 1.9, jump: 1.5 };      // 긴 부품은 줄이고 높낮이는 키워 작은 그림에서도 알아보게 한다
const pierGeo = new THREE.CylinderGeometry(.8, .95, 1, 12), pierMat = new THREE.MeshStandardMaterial({ color: 0x9aa8d6, roughness: .6 });

/** types 의 그림 주소(Map). make(type) 은 부품의 3D 모양을 돌려준다. 실패하면 빈 Map */
export function renderPieceIcons(renderer, make, types) {
  const out = new Map(), rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 }), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 400);
  const sun = new THREE.DirectionalLight(0xffffff, 2.3); sun.position.set(-3, 8, 5); scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c2ee, 2.3), sun);
  const old = { rt: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), shadow: renderer.shadowMap.autoUpdate };
  const big = document.createElement('canvas'), small = document.createElement('canvas'); big.width = W; big.height = H; small.width = W / 2; small.height = H / 2;
  try {
    renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0, 0);
    for (const type of types) {      // 그림을 읽고 나면 그릴 대상이 풀리므로 부품마다 다시 지정한다
      const tr = buildTrack([type]), piece = make(type), g = new THREE.Group(), box = new THREE.Box3(), v = new THREE.Vector3(); g.add(piece);
      const along = Math.abs(tr.DX[0]) > Math.abs(tr.DZ[0]), k = LEN[type] || 1; piece.scale.set(along ? k : 1, TALL[type] || 1, along ? 1 : k);
      const low = Math.min(...tr.H.filter(h => !isNaN(h))); piece.position.y = -low * piece.scale.y;      // 내리막은 끝이 바닥에 닿게 올린다
      for (const f of [.04, .3, .55, .96]) {              // 높은 곳을 받치는 기둥
        const i = Math.round(f * (tr.n - 1)), h = tr.H[i] - low; if (!(h > 1.6)) continue; const top = h * (TALL[type] || 1) - .6;
        for (const s of [-4.8, 4.8]) { const m = new THREE.Mesh(pierGeo, pierMat); m.scale.y = top; m.position.set((tr.X[i] + tr.DZ[i] * s) * piece.scale.x, top / 2, (tr.Z[i] - tr.DX[i] * s) * piece.scale.z); g.add(m); }
      }
      scene.add(g); box.setFromObject(g); const c = box.getCenter(new THREE.Vector3());
      // 진행 방향이 왼쪽 아래에서 오른쪽 위로 가도록 비스듬히 내려다본다
      const a = Math.atan2(tr.DX[0], tr.DZ[0]) + Math.PI * (TALL[type] ? -.4 : 1.27), e = TALL[type] ? .62 : .82;
      cam.position.set(c.x + Math.sin(a) * Math.cos(e) * 150, c.y + Math.sin(e) * 150, c.z + Math.cos(a) * Math.cos(e) * 150); cam.lookAt(c); cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); g.updateMatrixWorld(true);
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      g.traverse(m => { const p = m.geometry && m.geometry.attributes.position; if (p) for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).applyMatrix4(cam.matrixWorldInverse); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } });
      const hh = Math.max((y1 - y0) / 2, (x1 - x0) / 2 * H / W) * 1.04, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      Object.assign(cam, { left: cx - hh * W / H, right: cx + hh * W / H, top: cy + hh, bottom: cy - hh }); cam.updateProjectionMatrix();
      sun.position.copy(cam.position).sub(c).normalize().multiplyScalar(4).add(new THREE.Vector3(-Math.cos(a) * 3, 6, Math.sin(a) * 3)); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); scene.remove(g);
      const px = new Uint8Array(W * H * 4), im = new ImageData(W, H); renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {      // 위아래를 뒤집고, 선형 색을 화면 색으로 바꾼다
        const i = ((H - 1 - y) * W + x) * 4, j = (y * W + x) * 4, al = px[i + 3]; if (!al) continue;
        for (let n = 0; n < 3; n++) im.data[j + n] = 255 * Math.min(1, px[i + n] / al) ** (1 / 2.2); im.data[j + 3] = al;
      }
      big.getContext('2d').putImageData(im, 0, 0); const q = small.getContext('2d'); q.imageSmoothingQuality = 'high'; q.clearRect(0, 0, small.width, small.height); q.drawImage(big, 0, 0, small.width, small.height);
      out.set(type, small.toDataURL());
    }
  } catch (err) { console.warn('[icons] 부품 그림을 만들지 못했습니다:', err); out.clear(); }
  renderer.setRenderTarget(old.rt); renderer.setClearColor(old.color, old.alpha); renderer.shadowMap.autoUpdate = old.shadow; rt.dispose();
  return out;
}

/** 위에서 본 코스 모양 (추천 코스 버튼용). 긴 쪽을 가로로 눕힌다 */
export function courseMap(seq) {
  const tr = buildTrack(seq); let X = [...tr.X], Z = [...tr.Z]; const span = a => Math.max(...a) - Math.min(...a);
  if (span(Z) > span(X)) [X, Z] = [Z, X.map(x => -x)];
  const x0 = Math.min(...X), z0 = Math.min(...Z), w = span(X), h = span(Z), f = n => n.toFixed(1); let d = '', pen = false;
  for (let i = 0; i < tr.n; i += 2) { if (isNaN(tr.H[i])) { pen = false; continue; } d += `${pen ? 'L' : 'M'}${f(X[i] - x0)} ${f(Z[i] - z0)}`; pen = true; }
  if (pen) d += `L${f(X[0] - x0)} ${f(Z[0] - z0)}`;
  return `<svg class="cmap" viewBox="${f(-w * .06 - 4)} ${f(-h * .06 - 4)} ${f(w * 1.12 + 8)} ${f(h * 1.12 + 8)}" aria-hidden="true"><path class="s" d="${d}"/><path class="t" d="${d}"/><path class="g" d="M${f(X[0] - x0)} ${f(Z[0] - z0)}h.01"/></svg>`;
}
