// 밤 빛줄기: 공기 중에 옅게 퍼지는 원뿔. 진짜 광원이 아니라 빛나는 얇은 막이라 휴대폰에서도 가볍다.
import * as THREE from 'three';

/** 윗면 반지름 r0, 아랫면 r1, 길이 len. 빛이 나오는 쪽(uv.y = 1)이 밝고 멀어질수록, 그리고 옆선으로 갈수록 사라진다 */
export function shaftGeo(r0, r1, len, seg = 20) { return new THREE.CylinderGeometry(r0, r1, len, seg, 1, true).translate(0, -len / 2, 0); }
export function shaftMat(color, strength, fall = 1.6) {
  return new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) }, strength: { value: strength }, fall: { value: fall } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying float vL; varying vec3 vN; varying vec3 vP;
      void main(){ vec4 p = vec4(position, 1.0); vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        p = modelViewMatrix * p; vP = p.xyz; vN = normalMatrix * n; vL = uv.y; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform vec3 color; uniform float strength, fall; varying float vL; varying vec3 vN; varying vec3 vP;
      void main(){ float e = clamp(dot(vN, -vP) / max(length(vN) * length(vP), 1e-4), 0.0, 1.0); /* vL 은 가장자리에서 0 보다 작아질 수 있고, 그대로 pow 에 넣으면 값이 깨져 번짐이 화면 전체를 검게 만든다 */ gl_FragColor = vec4(color * strength * pow(clamp(vL, 0.001, 1.0), fall) * e * e, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
