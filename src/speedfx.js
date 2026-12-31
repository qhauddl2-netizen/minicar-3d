// 속도감: 화면 가장자리만 번지는 효과(보통 이상)와, 가장자리로 스쳐 가는 가는 바람 줄기(모든 화질). 화면 효과일 뿐 경기에는 영향이 없다.
import * as THREE from 'three';

/** 가장자리 번짐. center 는 내 미니카의 화면 위치(0~1)라 차 둘레는 늘 또렷하다 */
export const EDGE_BLUR = {
  uniforms: { tDiffuse: { value: null }, amount: { value: 0 }, center: { value: new THREE.Vector2(.5, .4) }, aspect: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float amount, aspect; uniform vec2 center; varying vec2 vUv;
    void main(){
      vec2 d = vUv - center; float r = length(d * vec2(min(aspect, 1.6), 1.0)), k = amount * smoothstep(.26, .95, r);
      if (k < .004) { gl_FragColor = textureLod(tDiffuse, vUv, 0.0); return; }
      float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); vec4 s = vec4(0.0);
      for (int i = 0; i < 10; i++) s += min(textureLod(tDiffuse, vUv - d * k * (float(i) + j) / 10.0, 0.0), vec4(4.0));
      gl_FragColor = s / 10.0;
    }`,
};

const N = 26;
/** 바람 줄기: 얇은 사각형 N 개를 한 번에 그린다. 화면 좌표에 바로 놓으므로 계산이 거의 없다 */
export function createSpeedLines(scene) {
  const pos = [], seed = [], idx = [];
  for (let i = 0; i < N; i++) {
    const s = [(i + Math.random() * .8) / N * Math.PI * 2, Math.random(), .7 + Math.random() * .6, .5 + Math.random() * .5];
    for (const [a, b] of [[0, -1], [0, 1], [1, 1], [1, -1]]) { pos.push(a, b, 0); seed.push(...s); }
    const o = i * 4; idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const geo = new THREE.BufferGeometry(); geo.setIndex(idx);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 4));
  const u = { t: { value: 0 }, amount: { value: 0 }, center: { value: new THREE.Vector2() }, aspect: { value: 1 } };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: `attribute vec4 seed; uniform float t, amount, aspect; uniform vec2 center; varying float vA; varying float vS;
      void main(){
        float p = fract(t * seed.z + seed.y), r = mix(.8, 1.6, p * p), len = (.3 + .5 * p) * (.5 + amount * .7);
        vec2 q = vec2(cos(seed.x), sin(seed.x)), n = vec2(-q.y, q.x); float ax = max(aspect, .7);
        vec2 c = q * (r + position.x * len) * vec2(max(ax, 1.0), max(1.0 / ax, 1.0)) + n * position.y * .0055 * (.5 + p) * seed.w;      // 세로·가로 화면 모두 가장자리에서 시작. 위쪽 줄기는 빗줄기로 보여서 그리지 않는다
        vA = amount * smoothstep(0.0, .25, p) * seed.w * (1.0 - smoothstep(-.05, .4, q.y)); vS = position.x;
        gl_Position = vec4(center * .5 + c / vec2(max(ax, 1.0), max(1.0 / ax, 1.0)), 0.0, 1.0);
      }`,
    fragmentShader: 'varying float vA; varying float vS; void main(){ gl_FragColor = vec4(1.0, 1.0, 1.0, vA * vS * (1.0 - vS) * 4.0); }',
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 90; mesh.visible = false; scene.add(mesh);
  return { mesh, set(amount, dt, x, y, aspect) { mesh.visible = amount > .02; if (!mesh.visible) return; u.t.value += dt * (1.1 + amount * 1.6); u.amount.value = amount; u.center.value.set(x, y); u.aspect.value = aspect; } };
}
