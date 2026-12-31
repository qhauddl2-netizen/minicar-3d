// 바퀴 연기와 착지 먼지: 부풀며 흩어지는 뭉게뭉게한 덩이. 움직임은 셰이더가 계산하므로 새로 피울 때만 값을 쓰고, 한 번에 그린다. 화면 효과일 뿐 경기에는 영향이 없다.
import * as THREE from 'three';

const N = 260;
export function createPuffs(scene) {
  const quad = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.instanceCount = N;
  const at = name => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
  const P = at('iP'), W = at('iV'), M = at('iM'), u = { t: { value: 0 }, tint: { value: new THREE.Color(0xffffff) } };      // iP: 자리·태어난 때, iV: 속도·수명, iM: 크기·진하기·돌림
  let head = 0, until = 0, keep = 1; for (let i = 0; i < N; i++) P.setW(i, -99);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 iP, iV, iM; uniform float t; varying vec2 vQ; varying float vA; varying float vS;
      void main() { float a = t - iP.w, k = a / max(iV.w, 0.01), on = step(0.0, k) * step(k, 1.0);
        vec3 p = iP.xyz + iV.xyz * (1.0 - exp(-4.0 * a)) / 4.0; p.y += a * 0.9; float s = iM.x * (0.35 + 0.65 * sqrt(clamp(k, 0.0, 1.0))) * on; p.y = max(p.y, iP.y + s * 0.3);
        vQ = position.xy * 2.0; vS = iM.z; vA = iM.y * smoothstep(0.0, 0.08, k) * (1.0 - k) * (1.0 - k);
        float c = cos(iM.z), n = sin(iM.z); vec4 e = viewMatrix * vec4(p, 1.0); vA *= smoothstep(2.0, 6.0, -e.z); e.xy += vec2(position.x * c - position.y * n, position.x * n + position.y * c) * s; gl_Position = projectionMatrix * e; }`,      // 카메라 코앞에서는 옅어져 화면을 가리지 않는다
    fragmentShader: `uniform vec3 tint; varying vec2 vQ; varying float vA; varying float vS;
      void main() { float r = length(vQ), w = atan(vQ.y, vQ.x), edge = 0.90 + 0.05 * sin(w * 3.0 + vS * 5.0) + 0.04 * sin(w * 5.0 - vS * 9.0), a = vA * smoothstep(edge, edge * 0.15, r); if (a < 0.004) discard;
        float up = vQ.y * cos(vS) + vQ.x * sin(vS); gl_FragColor = vec4(tint * (0.80 + 0.24 * up), a);      // 위는 밝고 아래는 그늘져 몽글몽글해 보인다
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.visible = false; scene.add(mesh);
  const R = Math.random;
  const emit = (x, y, z, vx, vy, vz, life, size, alpha) => {
    const i = head++ % N; P.setXYZW(i, x, y, z, u.t.value); W.setXYZW(i, vx, vy, vz, life); M.setXYZW(i, size, alpha, R() * 6.28, 0);
    P.needsUpdate = W.needsUpdate = M.needsUpdate = true; until = Math.max(until, u.t.value + life); mesh.visible = true;
  };
  return {
    mesh, emit,
    /** 낮은 화질에서는 3분의 2만 피운다 */
    setQuality(q) { keep = q ? 1 : .65; },
    setNight(on) { u.tint.value.setHex(on ? 0x5d6a94 : 0xe6ebf5); },
    /** 초당 rate 개씩 피울 때 이번 프레임의 개수 */
    count(rate, dt) { return Math.floor(rate * keep * dt + R()); },
    /** 바닥을 때린 순간 둘레로 퍼지는 먼지. k: 세기 0~1, (fx, fz): 함께 밀려가는 속도 */
    ring(x, y, z, k, fx = 0, fz = 0) {
      const n = Math.round((6 + 8 * k) * keep), a0 = R() * 6.28;
      for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.28 + R() * .4, c = Math.cos(a), s = Math.sin(a), v = (7 + 9 * R()) * (.6 + .6 * k); emit(x + c * 1.3, y + .2, z + s * 1.3, c * v + fx, 1 + R() * 3, s * v + fz, .4 + R() * .35, 1.5 + R() * 1.3 * (.5 + k), .55 + .3 * k); }
    },
    tick(dt) { u.t.value += dt; if (u.t.value > until) { mesh.visible = false; if (u.t.value > 600) { u.t.value = until = 0; for (let i = 0; i < N; i++) P.setW(i, -99); P.needsUpdate = true; } } },
  };
}
