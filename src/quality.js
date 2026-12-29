// 화질 관리: 0 낮음(휴대폰) · 1 보통 · 2 높음. 프레임이 떨어지면 스스로 한 단계 낮춘다. 주소에 ?q=0~2 를 붙이면 고정.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export function createQuality(renderer, scene, camera, onChange) {
  const forced = new URLSearchParams(location.search).get('q'), mobile = matchMedia('(pointer:coarse)').matches || innerWidth < 820;
  let level = forced != null && forced !== '' ? Math.max(0, Math.min(2, +forced || 0)) : mobile ? 0 : 2;
  let composer = null, bloom = null, avg = 0, hold = 4;
  function build() {
    if (composer) { composer.dispose(); composer = null; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, [1.5, 1.25, 2][level]));
    if (level > 0) {
      const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: level > 1 ? 4 : 2 });
      composer = new EffectComposer(renderer, rt); composer.addPass(new RenderPass(scene, camera));
      bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .22, .45, 1); composer.addPass(bloom); composer.addPass(new OutputPass());
    }
    resize(); onChange(level);
  }
  function resize() { renderer.setSize(innerWidth, innerHeight, false); if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); } }
  return {
    build, resize, get level() { return level; },
    setNight(on) { if (bloom) bloom.strength = on ? .5 : .16; },
    render() { if (composer) composer.render(); else renderer.render(scene, camera); },
    /** 최근 프레임 시간 평균이 30fps 보다 느린 상태가 이어지면 낮춘다 */
    tick(ms) {
      if (forced != null || document.hidden || ms > 400) return;
      hold -= ms / 1000; avg += (ms - avg) * .03;
      if (hold < 0 && avg > 30 && level > 0) { level--; avg = 0; hold = 5; build(); }
    },
  };
}
