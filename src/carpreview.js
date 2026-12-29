// 차고의 3D 미리보기: 지금 고르는 부품이 그대로 달린 차가 천천히 돈다. 끌어서 돌려 볼 수 있다.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildCar, STYLES } from './carmodel.js';

export function createCarPreview(canvas) {
  let r = null, scene, cam, car = null, raf = 0, last = 0, yaw = .7, tilt = .42, drag = null, idle = 9, key = '';
  function init() {
    r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); r.setPixelRatio(Math.min(2, devicePixelRatio)); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true;
    scene = new THREE.Scene(); const p = new THREE.PMREMGenerator(r); scene.environment = p.fromScene(new RoomEnvironment(), .04).texture; p.dispose(); scene.environmentIntensity = .7;
    const l = new THREE.DirectionalLight(0xffffff, 1.8); l.position.set(4, 9, 5); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); Object.assign(l.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 }); scene.add(l);
    const f = new THREE.Mesh(new THREE.CircleGeometry(5.2, 48), new THREE.MeshStandardMaterial({ color: 0x1d2c55, roughness: .35, metalness: .3 })); f.rotation.x = -Math.PI / 2; f.position.y = -.01; f.receiveShadow = true; scene.add(f);
    cam = new THREE.PerspectiveCamera(30, 1, .1, 60);
    canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (!drag) return; yaw -= (e.clientX - drag.x) * .01; tilt = Math.max(.05, Math.min(1.35, tilt + (e.clientY - drag.y) * .008)); drag = { x: e.clientX, y: e.clientY }; idle = 0; });
    for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => { drag = null; });
  }
  function tick(t) {
    raf = requestAnimationFrame(tick); const dt = Math.min(.05, (t - last) / 1000); last = t; idle += dt; if (idle > 1.5) yaw += dt * .35;
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    const pr = r.getPixelRatio(); if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) { r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    const d = 15 * Math.max(1, 1.55 / cam.aspect); cam.position.set(Math.sin(yaw) * Math.cos(tilt) * d, .6 + Math.sin(tilt) * d, Math.cos(yaw) * Math.cos(tilt) * d); cam.lookAt(0, .55, 0);
    if (car) car.rollers.forEach(x => { x.rotation.y += dt * 2; }); r.render(scene, cam);
  }
  return {
    show(kit) { if (!r) init(); const k = JSON.stringify(kit); if (k !== key) { key = k; if (car) { scene.remove(car.group); car.dispose(); } car = buildCar(kit, STYLES[0]); scene.add(car.group); } if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } },
    stop() { cancelAnimationFrame(raf); raf = 0; },
  };
}
