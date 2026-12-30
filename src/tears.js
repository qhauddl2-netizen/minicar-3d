// 눈물방울: 아기가 울 때 사방으로 퍼지는 작은 입자. 화면 연출일 뿐 경기 계산과는 관계없다.
import * as THREE from 'three';
const N = 160, G = 34;
export function createTears(parent, size = 1.5) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.beginPath(); g.moveTo(32, 3); g.bezierCurveTo(38, 20, 52, 28, 52, 42); g.arc(32, 42, 20, 0, Math.PI); g.bezierCurveTo(12, 28, 26, 20, 32, 3); g.closePath();
  const f = g.createLinearGradient(0, 0, 0, 64); f.addColorStop(0, '#d8f4ff'); f.addColorStop(1, '#3fb2ff'); g.fillStyle = f; g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.stroke();
  g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(25, 40, 5, 8, .3, 0, 7); g.fill();
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const pos = new Float32Array(N * 3).fill(-500), vel = new Float32Array(N * 3), life = new Float32Array(N), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map, size, transparent: true, alphaTest: .1, depthWrite: false, toneMapped: false })); pts.frustumCulled = false; pts.visible = false; parent.add(pts);
  let head = 0, live = 0; const rnd = (a, b) => a + Math.random() * (b - a);
  const add = (x, y, z, vx, vy, vz, t = 1.6) => { const i = head++ % N; pos.set([x, y, z], i * 3); vel.set([vx, vy, vz], i * 3); life[i] = t; live = 2; };
  return {
    /** 부딪히는 순간 둥글게 퍼진다. (x, y, z) 는 얼굴 */
    burst(x, y, z) { for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + rnd(-.1, .1), v = rnd(6, 12); add(x, y + rnd(0, 1.5), z, Math.sin(a) * v, rnd(7, 15), Math.cos(a) * v); } },
    /** 우는 동안 두 눈에서 포물선으로 뿜는다. ry: 얼굴 방향 */
    spray(x, y, z, ry, dt) { if (Math.random() > dt * 26) return; for (const s of [-1, 1]) { const a = ry + s * rnd(.5, 1.2), v = rnd(5, 8.5); add(x + Math.sin(ry + s * .45) * 3.6, y, z + Math.cos(ry + s * .45) * 3.6, Math.sin(a) * v, rnd(6, 10), Math.cos(a) * v); } },
    /** 땀방울: 이마 양옆에서 톡톡 튀어 떨어진다. (x, y, z) 는 이마, ry 는 얼굴 방향 */
    sweat(x, y, z, ry, dt) { if (Math.random() > dt * 8) return; const s = Math.random() < .5 ? -1 : 1, rx = Math.cos(ry) * s, rz = -Math.sin(ry) * s, v = rnd(4, 7), f = rnd(1, 3); add(x + rx * 7.6, y + rnd(-1.5, 1.5), z + rz * 7.6, rx * v + Math.sin(ry) * f, rnd(7, 11), rz * v + Math.cos(ry) * f, .95); },
    tick(dt) {
      if (live <= 0) return; live -= dt; pts.visible = live > 0;
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) continue; const k = i * 3; life[i] -= dt; vel[k + 1] -= G * dt; pos[k] += vel[k] * dt; pos[k + 1] += vel[k + 1] * dt; pos[k + 2] += vel[k + 2] * dt;
        if (life[i] <= 0 || pos[k + 1] < .2) { life[i] = 0; pos[k + 1] = -500; }
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
