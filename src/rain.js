// 빗줄기와 바닥에 튀는 물. 카메라를 따라다니는 상자 안에서 셰이더가 알아서 되풀이하므로 매 프레임 계산이 없고, 각각 그리기 한 번이다.
import * as THREE from 'three';
const BOX = [150, 90, 150], MAX = 1500, RINGS = 150;
const quads = (n, corners) => {
  const pos = new Float32Array(n * 12), seed = new Float32Array(n * 16), idx = new Uint32Array(n * 6);
  for (let i = 0; i < n; i++) { const s = [Math.random(), Math.random(), Math.random(), Math.random()], o = i * 4; for (let k = 0; k < 4; k++) { pos.set(corners[k], (o + k) * 3); seed.set(s, (o + k) * 4); } idx.set([o, o + 1, o + 2, o, o + 2, o + 3], i * 6); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
};
const tail = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
export function createRain(scene) {
  const u = { t: { value: 0 }, k: { value: 0 }, box: { value: new THREE.Vector3(...BOX) }, tint: { value: new THREE.Color() } };
  const base = { uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide };
  const drops = new THREE.Mesh(quads(MAX, [[-1, 0, 0], [1, 0, 0], [1, 1, 0], [-1, 1, 0]]), new THREE.ShaderMaterial({ ...base,
    vertexShader: `attribute vec4 seed; uniform float t, k; uniform vec3 box; varying float vA; varying vec2 vQ;
      void main(){
        vec3 fall = vec3(-13.0, -125.0 - 40.0 * seed.w, 5.0), p = seed.xyz * box + fall * t;
        p = mod(p - cameraPosition + box * 0.5, box) - box * 0.5 + cameraPosition;
        vec3 dir = normalize(fall), eye = p - cameraPosition; float d = length(eye); vec3 side = normalize(cross(dir, eye) + vec3(1e-4, 0.0, 0.0));
        float w = max(0.034, d * 0.001);                                                     // 멀어도 한 화소보다 가늘어지지 않게
        vQ = position.xy; vA = k * smoothstep(4.0, 12.0, d) * smoothstep(75.0, 35.0, d) * (0.45 + 0.55 * seed.w) * step(0.0, p.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(p - dir * position.y * (3.2 + 2.6 * seed.w) + side * position.x * w, 1.0); }`,
    fragmentShader: `uniform vec3 tint; varying float vA; varying vec2 vQ; void main(){ gl_FragColor = vec4(tint, vA * (1.0 - vQ.y) * smoothstep(0.0, 0.12, vQ.y) * 0.85);${tail}}` }));
  const rings = new THREE.Mesh(quads(RINGS, [[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1]]), new THREE.ShaderMaterial({ ...base,
    vertexShader: `attribute vec4 seed; uniform float t, k; varying float vA; varying vec2 vQ; varying float vP;
      void main(){
        float q = t * (1.6 + seed.w) + seed.z * 7.0, n = floor(q); vP = fract(q); vec2 r = fract(seed.xy + vec2(n * 0.754877, n * 0.569840));      // 물이 튈 때마다 다른 자리로
        vec2 c = mod(r * 110.0 - cameraPosition.xz + 55.0, 110.0) - 55.0 + cameraPosition.xz;
        vQ = position.xz; vA = k * (1.0 - vP) * smoothstep(55.0, 30.0, distance(c, cameraPosition.xz)) * smoothstep(60.0, 25.0, cameraPosition.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(c.x + position.x * (0.25 + vP * 1.1), 0.06, c.y + position.z * (0.25 + vP * 1.1), 1.0); }`,
    fragmentShader: `uniform vec3 tint; varying float vA; varying vec2 vQ; varying float vP; void main(){ float r = length(vQ), e = smoothstep(0.6, 0.82, r) * smoothstep(1.0, 0.86, r); if (e * vA < 0.01) discard; gl_FragColor = vec4(tint, e * vA * 0.7);${tail}}` }));
  for (const m of [drops, rings]) { m.frustumCulled = false; m.visible = false; scene.add(m); } drops.renderOrder = 20; rings.renderOrder = 4;
  return {
    setNight(on) { u.tint.value.setHex(on ? 0x8fa6d8 : 0xf4f8ff); },
    /** 화질이 낮으면 빗방울 수를 줄인다 */
    setQuality(q) { drops.geometry.setDrawRange(0, [600, 1000, MAX][q] * 6); rings.geometry.setDrawRange(0, [70, 110, RINGS][q] * 6); },
    tick(dt, k) { u.k.value = k; drops.visible = rings.visible = k > .01; if (k > .01) u.t.value = (u.t.value + dt) % 600; },
  };
}
