// 코너 불꽃: 롤러가 바깥 벽을 긁으며 튀는 가느다란 불티. 날아가는 방향으로 길쭉한 조각을 한 번에 그린다. 화면 효과일 뿐 경기에는 영향이 없다.
import * as THREE from 'three';

const N = 600;
export function createSparks(parent) {
  const quad = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position);
  const at = (name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
  const P = at('iP', 3), W = at('iV', 3), L = at('iL', 2), full = new Float32Array(N); let head = 0, alive = 0; g.instanceCount = N;      // iL: 남은 수명(1→0), 굵기
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,      // 밝은 트랙 위에서도 보이도록 더하기와 덮기를 섞는다
    vertexShader: `attribute vec3 iP, iV; attribute vec2 iL; varying vec2 vUv; varying float vL;
      void main() { vL = iL.x; vUv = position.xy * 2.0; vec4 c = modelViewMatrix * vec4(iP, 1.0); vec3 v = (modelViewMatrix * vec4(iV, 0.0)).xyz; float s = length(v.xy);
        vec2 d = s > 0.01 ? v.xy / s : vec2(0.0, 1.0); float w = iL.y * step(0.001, iL.x) * (0.45 + 0.55 * iL.x), l = w + min(1.9, s * 0.045) * step(0.001, iL.x);
        c.xy += d * position.y * l + vec2(-d.y, d.x) * position.x * w; gl_Position = projectionMatrix * c; }`,
    fragmentShader: `varying vec2 vUv; varying float vL;
      void main() { float a = max(0.0, 1.0 - abs(vUv.x)) * smoothstep(1.0, 0.55, abs(vUv.y)), k = smoothstep(0.0, 0.25, vL), core = smoothstep(0.35, 0.9, a) * smoothstep(0.25, 0.8, vL);
        vec3 c = mix(vec3(1.0, 0.20, 0.02), vec3(1.0, 0.58, 0.05), smoothstep(0.1, 0.7, vL)); c = mix(c, vec3(1.0, 0.97, 0.74), core); a = smoothstep(0.0, 0.5, a) * k;
        gl_FragColor = vec4(c * a * 1.25, a * 0.8); }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.visible = false; parent.add(mesh);
  return {
    mesh, get alive() { return alive; },
    emit(x, y, z, vx, vy, vz, life, size) { const i = head++ % N; P.setXYZ(i, x, y, z); W.setXYZ(i, vx, vy, vz); L.setXY(i, 1, size); full[i] = life; mesh.visible = true; },
    tick(dt) {
      if (!mesh.visible) return; alive = 0;
      for (let i = 0; i < N; i++) {
        const l = L.getX(i); if (l <= 0) continue; const n = Math.max(0, l - dt / full[i]); L.setX(i, n); if (n) alive++;
        let y = P.getY(i) + W.getY(i) * dt, vy = W.getY(i) - 34 * dt; if (y < .12 && vy < 0) { y = .12; vy *= -.4; }      // 바닥에서 한 번 튄다
        P.setXYZ(i, P.getX(i) + W.getX(i) * dt, y, P.getZ(i) + W.getZ(i) * dt); W.setY(i, vy);
      }
      P.needsUpdate = W.needsUpdate = L.needsUpdate = true; if (!alive) mesh.visible = false;
    },
  };
}
