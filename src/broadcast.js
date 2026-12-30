// 중계 카메라(코스 옆 고정 카메라들이 차를 넘겨받으며 찍는다)와 경기 뒤 하이라이트(슬로모션 다시보기).
import * as THREE from 'three';
import { sampleAt } from './track.js';

export function createBroadcast(track, half) {
  /* 코스를 따라 일정 간격으로, 코너·점프 근처를 바깥쪽 낮은 자리에서 잡는다 */
  const spots = [];
  for (let s = 14; s < track.Ltot - 8; s += 46) {
    const p = sampleAt(track, s), i = spots.length, side = p.R ? -p.sign : (i % 2 ? 1 : -1), h = isNaN(p.h) ? 0 : p.h;
    const off = half + 7 + (i % 3) * 5, pos = new THREE.Vector3(p.x + p.tz * side * off, h + 9 + (i % 3) * 3.5, p.z - p.tx * side * off);
    let clear = 1e9; for (let j = 0; j < track.n; j += 2) { const q = Math.hypot(track.X[j] - pos.x, track.Z[j] - pos.z); clear = Math.min(clear, q); if (q < 26 && track.H[j] > h + 1) pos.y = Math.max(pos.y, track.H[j] + 9); }      // 옆에 높은 구간이 있으면 그 너머로 보이게 올린다
    if (clear < half + 2) pos.y = Math.max(pos.y, h + 17);                       // 옆 구간과 겹치면 그 위로 올려 찍는다
    spots.push(pos);
  }
  let cur = -1, since = 0; const look = new THREE.Vector3(), d = new THREE.Vector3();
  function view(camera, target, dt, snap, portrait) {
    since += dt; let best = cur, bd = cur >= 0 ? spots[cur].distanceTo(target) * .72 : 1e9;
    if (snap || since > 1) spots.forEach((p, i) => { const q = p.distanceTo(target); if (q < bd) { bd = q; best = i; } });
    if (best !== cur || snap) { cur = best; since = 0; look.copy(target); }
    look.lerp(target, 1 - Math.exp(-14 * dt)); camera.position.copy(spots[cur]); camera.lookAt(look);
    const want = THREE.MathUtils.clamp(2 * Math.atan(9 / Math.max(6, camera.position.distanceTo(target))) * 57.3 * portrait, 16, 70); camera.fov = snap || since === 0 ? want : camera.fov + (want - camera.fov) * Math.min(1, 6 * dt); camera.updateProjectionMatrix();
  }
  return { view, reset() { cur = -1; since = 9; }, spots, d };
}

const STRIDE = 7, SLOW = .32;
/** 화면에 보인 그대로(위치·자세)를 기록했다가 느리게 다시 보여 준다 */
export function createRecorder(n) {
  const frames = [], marks = []; let t = 0, play = null; const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3();
  return {
    record(dt, groups, clock = 0) { if (frames.length > 60 * 180) return; t += dt; const a = new Float32Array(2 + n * STRIDE); a[0] = t; a[1 + n * STRIDE] = clock; groups.forEach((g, i) => { g.position.toArray(a, 1 + i * STRIDE); g.quaternion.toArray(a, 4 + i * STRIDE); }); frames.push(a); },
    mark(type, car) { marks.push({ type, car, t }); },
    /** 다시 볼 장면: 따라가던 차의 마지막 코스아웃(없으면 버텨 낸 장면) + 우승 차 골인 */
    clips(me, win) {
      const last = ty => marks.filter(m => m.type === ty && m.car === me).pop(), a = last('out') || last('save'), f = marks.find(m => m.type === 'finish' && m.car === win), out = [];
      if (a) out.push({ ...a, from: a.t - .55, to: a.t + .75, label: a.type === 'out' ? '💥 코스아웃 다시보기' : '😮 버텨 낸 코너 다시보기' });
      if (f) out.push({ ...f, from: f.t - .75, to: f.t + .3, label: '🏁 골인 다시보기' });
      return out.filter(c => frames.length && c.from >= 0);
    },
    start(clip) { play = { clip, t: Math.max(clip.from, frames[0][0]), i: 0 }; },
    /** 재생 한 프레임. 끝나면 false */
    step(dt, groups) {
      play.t += dt * SLOW; const end = Math.min(play.clip.to, frames[frames.length - 1][0]); if (play.t >= end) return false;
      while (play.i < frames.length - 2 && frames[play.i + 1][0] <= play.t) play.i++;
      const a = frames[play.i], b = frames[play.i + 1], k = THREE.MathUtils.clamp((play.t - a[0]) / Math.max(1e-6, b[0] - a[0]), 0, 1);
      groups.forEach((g, i) => { const o = 1 + i * STRIDE; g.position.copy(va.fromArray(a, o)).lerp(vb.fromArray(b, o), k); g.quaternion.copy(qa.fromArray(a, o + 3)).slerp(qb.fromArray(b, o + 3), k); });
      play.clock = a[1 + n * STRIDE] + (b[1 + n * STRIDE] - a[1 + n * STRIDE]) * k; return true;
    },
    /** 지금 다시 보여 주는 장면의 경기 시각 */
    get clock() { return play ? play.clock : 0; },
    get length() { return frames.length; },
  };
}
