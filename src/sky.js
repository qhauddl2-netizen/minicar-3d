// 하늘: 낮(해·흘러가는 구름) / 밤(달·별·은하수·옅은 구름). 배경 한 겹의 셰이더라 휴대폰에서도 가볍다.
import * as THREE from 'three';

export const SUN_DIR = new THREE.Vector3(.52, .74, .43).normalize(), MOON_DIR = new THREE.Vector3(-.62, .36, -.7).normalize();
const MOON_LIGHT = new THREE.Vector3(-.5, .8, -.45).normalize();      // 달빛 그림자는 보기 좋게 조금 높은 각도에서
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

/** 이어 붙여도 티가 안 나는 구름 잡음 */
function noiseTex(N = 256) {
  const r = seeded(913), out = new Float32Array(N * N); let amp = 1;
  for (let f = 4; f <= 128; f *= 2, amp *= .55) {
    const g = new Float32Array(f * f).map(() => r()), sm = t => t * t * (3 - 2 * t);
    for (let y = 0; y < N; y++) { const v = y / N * f, y0 = Math.floor(v), ty = sm(v - y0), y1 = (y0 + 1) % f; for (let x = 0; x < N; x++) { const u = x / N * f, x0 = Math.floor(u), tx = sm(u - x0), x1 = (x0 + 1) % f; out[y * N + x] += amp * ((g[y0 * f + x0] * (1 - tx) + g[y0 * f + x1] * tx) * (1 - ty) + (g[y1 * f + x0] * (1 - tx) + g[y1 * f + x1] * tx) * ty); } }
  }
  let lo = 1e9, hi = -1e9; for (const v of out) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const d = new Uint8Array(N * N * 4); out.forEach((v, i) => { d.fill((v - lo) / (hi - lo) * 255, i * 4, i * 4 + 3); d[i * 4 + 3] = 255; });
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
function moonTex() {
  const c = document.createElement('canvas'), S = c.width = c.height = 256, g = c.getContext('2d'), r = seeded(31);
  g.fillStyle = '#e9e6dc'; g.fillRect(0, 0, S, S); g.filter = 'blur(7px)';
  for (const [x, y, a, b] of [[88, 82, 34, 28], [128, 66, 24, 18], [158, 92, 26, 22], [74, 132, 28, 36], [112, 158, 24, 16], [172, 128, 14, 18]]) { g.fillStyle = 'rgba(128,130,140,.6)'; g.beginPath(); g.ellipse(x, y, a, b, r() * 3, 0, 7); g.fill(); }      // 바다
  g.filter = 'blur(1px)';
  for (let i = 0; i < 70; i++) { const x = r() * S, y = r() * S, q = 1.5 + r() ** 3 * 8; g.fillStyle = 'rgba(110,112,122,.3)'; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,248,.4)'; g.beginPath(); g.arc(x - q * .25, y - q * .25, q * .7, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const CLOUD = `uniform sampler2D uNoise; uniform float uT; uniform float uN;
  vec2 cuv(vec3 d) { return d.xz / (max(d.y, 0.0) + 0.16) * 0.3; }
  float cden(vec2 p) { vec2 q = p + uT * vec2(0.0085, 0.003); return texture2D(uNoise, q * 0.42).r * 0.6 + texture2D(uNoise, q * 1.35 + uT * 0.0012).r * 0.29 + texture2D(uNoise, q * 4.1).r * 0.11; }
  float ccov(float n) { return smoothstep(mix(0.53, 0.55, uN), mix(0.69, 0.8, uN), n); }`;

export function createSky(scene, renderer) {
  const noise = noiseTex(), N = { value: 0 }, T = { value: 40 };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uNoise: { value: noise }, uMoonT: { value: moonTex() }, uT: T, uN: N, uSun: { value: SUN_DIR }, uMoon: { value: MOON_DIR }, uEnv: { value: 0 } },
    vertexShader: `varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }`,      // 카메라를 따라다니는 무한히 먼 배경
    fragmentShader: `varying vec3 vD; uniform sampler2D uMoonT; uniform vec3 uSun; uniform vec3 uMoon; uniform float uEnv; ${CLOUD}
      void main() {
        vec3 d = normalize(vD); float y = max(d.y, 0.0), s = max(dot(d, uSun), 0.0), m = max(dot(d, uMoon), 0.0); vec3 col;
        float h = pow(1.0 - y, 3.2);
        if (uN < 0.5) {
          col = mix(vec3(0.055, 0.2, 0.62), vec3(0.5, 0.75, 1.0), h);
          col += vec3(1.0, 0.85, 0.6) * (pow(s, 8.0) * 0.1 + pow(s, 90.0) * 0.35);
          col += vec3(1.0, 0.95, 0.85) * smoothstep(0.9988, 0.9994, s) * mix(14.0, 5.0, uEnv);
        } else {
          col = mix(vec3(0.0045, 0.009, 0.034), vec3(0.03, 0.05, 0.12), h);
          float band = exp(-pow(dot(d, normalize(vec3(0.5, 0.45, -0.74))) * 4.2, 2.0));                              // 은하수
          col += vec3(0.05, 0.055, 0.085) * band * (0.25 + texture2D(uNoise, d.xz * 0.9 + d.y).r) * smoothstep(0.0, 0.4, y);
          vec3 tx = normalize(cross(vec3(0.0, 1.0, 0.0), uMoon)), ty = cross(uMoon, tx); vec2 q = vec2(dot(d, tx), dot(d, ty)) / 0.042; float r = length(q);
          col += vec3(0.32, 0.4, 0.6) * (pow(m, 400.0) * 0.4 + pow(m, 30.0) * 0.07);
          if (m > 0.9 && r < 1.0) { float lim = sqrt(1.0 - r * r); float ph = smoothstep(-0.12, 0.3, dot(vec3(q, lim), normalize(vec3(0.62, 0.2, 0.62)))); col = mix(col, texture2D(uMoonT, q * 0.5 + 0.5).rgb * (0.05 + 1.35 * ph) * (0.75 + 0.25 * lim), smoothstep(1.0, 0.95, r)); }
        }
        if (d.y > 0.0) {
          vec2 p = cuv(d); float n = cden(p), c = ccov(n) * smoothstep(0.015, 0.14, d.y);
          vec3 L = mix(uSun, uMoon, uN); float lit = clamp(0.62 + (n - cden(p + L.xz * 0.045)) * 3.6, 0.0, 1.0), thick = smoothstep(0.6, 0.92, n);
          vec3 day = mix(vec3(0.5, 0.58, 0.7), vec3(1.25, 1.22, 1.17), lit) * (1.0 - thick * 0.22) + vec3(1.0, 0.9, 0.7) * pow(s, 24.0) * 0.5 * (1.0 - thick);
          vec3 ngt = mix(vec3(0.018, 0.024, 0.048), vec3(0.06, 0.075, 0.125), lit) + vec3(0.3, 0.36, 0.5) * pow(m, 40.0) * 0.5 * (1.0 - thick * 0.7);
          col = mix(col, mix(day, ngt, uN), c * mix(0.96, 0.72, uN));
        } else col = mix(col, mix(vec3(0.3, 0.31, 0.28), vec3(0.012, 0.014, 0.024), uN), smoothstep(0.0, -0.06, d.y));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const geo = new THREE.SphereGeometry(10, 40, 24), dome = new THREE.Mesh(geo, mat); dome.frustumCulled = false; dome.renderOrder = 5; scene.add(dome);      // 불투명한 것들 다음에 그려 가려진 곳은 계산하지 않는다

  const stars = (() => {
    const n = 1500, r = seeded(777), pos = new Float32Array(n * 3), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const y = .02 + r() * .98, t = r() * Math.PI * 2, q = Math.sqrt(1 - y * y); pos.set([Math.cos(t) * q * 10, y * 10, Math.sin(t) * q * 10], i * 3); a.set([r() * 100, 1.1 + r() ** 6 * 3.2, r()], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.BufferAttribute(a, 3));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNoise: { value: noise }, uT: T, uN: N, uPx: { value: 1 }, uMoon: { value: MOON_DIR } },
      vertexShader: `attribute vec3 aS; uniform float uPx; uniform vec3 uMoon; varying float vA; varying vec3 vC; ${CLOUD}
        void main() { vec3 d = normalize(position); float big = smoothstep(1.1, 3.0, aS.y);
          vA = (0.35 + 0.65 * big) * (0.72 + 0.28 * sin(uT * (1.5 + aS.z * 3.5) + aS.x)) * smoothstep(0.02, 0.16, d.y) * (1.0 - 0.95 * ccov(cden(cuv(d)))) * step(dot(d, uMoon), 0.9985);
          vC = aS.z < 0.2 ? vec3(1.0, 0.8, 0.6) : aS.z < 0.55 ? vec3(0.7, 0.82, 1.0) : vec3(1.0); gl_PointSize = (aS.y + 0.7) * uPx;
          vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }`,
      fragmentShader: `varying float vA; varying vec3 vC; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC * 1.5, vA * smoothstep(1.0, 0.1, r));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    const p = new THREE.Points(g, m); p.frustumCulled = false; p.visible = false; scene.add(p); return p;
  })();

  /* 차 도장·롤러에 비치는 환경: 같은 하늘을 그대로 구워 쓴다. 밤에는 가로등 불빛을 더한다 */
  const bake = night => {
    const s = new THREE.Scene(), d = new THREE.Mesh(geo, mat); d.frustumCulled = false; s.add(d); N.value = night ? 1 : 0; mat.uniforms.uEnv.value = 1;
    if (night) for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, b = new THREE.Mesh(new THREE.SphereGeometry(.42, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .74, .42).multiplyScalar(14) })); b.position.set(Math.cos(a) * 7, 2.6, Math.sin(a) * 7); s.add(b); }
    const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, night ? .03 : 0).texture; p.dispose(); mat.uniforms.uEnv.value = 0; return t;
  };
  const env = { day: bake(false), night: bake(true) }; N.value = 0;
  return {
    noise, lightDir: SUN_DIR.clone(),
    setNight(on) { N.value = on ? 1 : 0; stars.visible = on; this.lightDir.copy(on ? MOON_LIGHT : SUN_DIR); scene.environment = on ? env.night : env.day; scene.environmentIntensity = on ? 1.1 : .62; scene.background = null; },
    tick(dt) { T.value += dt; stars.material.uniforms.uPx.value = renderer.getPixelRatio(); },
  };
}
