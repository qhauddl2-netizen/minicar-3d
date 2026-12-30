// 자유 시점: 고른 순간의 화면에서 그대로 멈춘 뒤, 차와 상관없이 마음대로 움직이는 카메라.
import * as THREE from 'three';

const clamp = THREE.MathUtils.clamp, MIN_Y = 2, UP = 1.45;
export function createFreeCam(camera) {
  const pos = new THREE.Vector3(), vel = new THREE.Vector3(), want = new THREE.Vector3(), dir = new THREE.Vector3(), box = { x0: -1e4, x1: 1e4, z0: -1e4, z1: 1e4, y1: 900 };
  let yaw = 0, pitch = 0, fov = 58;
  const aim = () => dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  /** 보고 있는 바닥까지의 거리: 높이 떠 있을수록 빨리 움직이게 하는 기준 */
  const reach = () => clamp(pos.y / Math.max(.2, Math.sin(-pitch)), 14, 400);
  const keep = () => { pos.x = clamp(pos.x, box.x0, box.x1); pos.z = clamp(pos.z, box.z0, box.z1); pos.y = clamp(pos.y, MIN_Y, box.y1); };
  /** 화면 기준 앞(f)·오른쪽(r)으로 바닥과 나란히 옮긴다 */
  const slide = (v, f, r) => v.set(Math.sin(yaw) * f - Math.cos(yaw) * r, 0, Math.cos(yaw) * f + Math.sin(yaw) * r);
  const perPx = () => 2 * reach() * Math.tan(THREE.MathUtils.degToRad(fov / 2)) / innerHeight;
  return {
    /** 지금 화면을 그대로 넘겨받는다. xs, zs: 코스 좌표(너무 멀리 나가지 않게 막는 범위) */
    grab(xs, zs, margin = 150) {
      pos.copy(camera.position); vel.set(0, 0, 0); fov = camera.fov; camera.getWorldDirection(dir);
      if (Math.hypot(dir.x, dir.z) < .02) { const u = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion); yaw = Math.atan2(u.x, u.z); } else yaw = Math.atan2(dir.x, dir.z);      // 수직으로 내려다볼 때는 화면 위쪽이 앞
      pitch = Math.asin(clamp(dir.y, -1, 1));
      let x0 = pos.x, x1 = pos.x, z0 = pos.z, z1 = pos.z; for (let i = 0; i < xs.length; i++) { x0 = Math.min(x0, xs[i] - margin); x1 = Math.max(x1, xs[i] + margin); z0 = Math.min(z0, zs[i] - margin); z1 = Math.max(z1, zs[i] + margin); }
      Object.assign(box, { x0, x1, z0, z1, y1: Math.max(500, pos.y) });
    },
    /** 제자리에서 둘러보기: 화면을 잡아끄는 방향으로 돈다 */
    look(dx, dy) { const k = .0045 * fov / 58; yaw += dx * k; pitch = clamp(pitch + dy * k, -UP, UP * .8); },
    /** 화면을 잡아끌어 이동 */
    pan(dx, dy) { const k = perPx(); pos.add(slide(want, dy * k, -dx * k)); keep(); },
    /** 보는 방향으로 다가가기(+)·물러나기(-) */
    dolly(a) { pos.addScaledVector(aim(), a * reach()); keep(); },
    /** 한 프레임. f·r: 방향키 앞뒤·좌우(-1~1), zoom: +/- 키 */
    tick(dt, f, r, zoom) {
      const n = Math.hypot(f, r) || 1, v = clamp(reach() * 1.1, 28, 240); slide(want, f / n * v, r / n * v); vel.lerp(want, 1 - Math.exp(-12 * dt));
      if (vel.lengthSq() > 1e-3) { pos.addScaledVector(vel, dt); keep(); } if (zoom) this.dolly(zoom * 1.1 * dt);
      camera.position.copy(pos); camera.lookAt(want.copy(pos).add(aim())); if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    },
    /** 화면 가운데가 닿는 바닥 근처(그림자를 비출 자리) */
    focus(out) { const d = Math.min(reach(), 160); return out.set(pos.x + Math.sin(yaw) * Math.cos(pitch) * d, 0, pos.z + Math.cos(yaw) * Math.cos(pitch) * d); },
    get far() { return reach() > 90; },
  };
}
