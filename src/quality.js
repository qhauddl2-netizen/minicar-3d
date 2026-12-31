// 화질 관리: 0 낮음 · 1 보통 · 2 높음. 고르는 메뉴 없이 늘 자동으로 정한다. 휴대폰은 낮음으로 시작해 여유가 있을 때만 보통으로 올리고, 느려지면 스스로 낮춘다. 주소에 ?q=0~2 를 붙이면 고정(확인용).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { EDGE_BLUR } from './speedfx.js';
import { createAuto } from './autoquality.js';

/** store: { get, set } — 이 기기에서 확인한 화질을 기억한다 */
export function createQuality(renderer, scene, camera, store, onChange) {
  const q = new URLSearchParams(location.search).get('q'), url = q != null && q !== '' ? Math.max(0, Math.min(2, +q || 0)) : null, mobile = matchMedia('(pointer:coarse)').matches || innerWidth < 820;
  const auto = createAuto({ mobile, seen: store.get('mini4wd.qAuto', null), save: v => store.set('mini4wd.qAuto', v) });
  const want = () => url ?? auto.level;
  let level = want(), composer = null, bloom = null, blur = null, night = false;
  function build() {
    if (composer) { composer.passes.forEach(p => p.dispose && p.dispose()); composer.dispose(); composer = bloom = blur = null; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? [1.5, 1.5, 2][level] : [1.5, 1.25, 2][level]));
    if (level > 0) {
      const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: level > 1 && !mobile ? 4 : 2 });
      composer = new EffectComposer(renderer, rt); composer.addPass(new RenderPass(scene, camera));
      bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .22, .45, 1); composer.addPass(bloom);
      if (mobile) { const f = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => f(w / 2, h / 2); }      // 번짐은 흐린 그림이라 절반 크기로 계산해도 차이가 없다
      if (level > 1 || !mobile) { blur = new ShaderPass(EDGE_BLUR); blur.enabled = false; composer.addPass(blur); }
      composer.addPass(new OutputPass()); setNight(night);
    }
    resize(); onChange(level);
  }
  function resize() { renderer.setSize(innerWidth, innerHeight, false); if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); } }
  function setNight(on) { night = on; if (bloom) bloom.strength = on ? .5 : .16; }
  function sync() { const l = want(); if (l !== level) { level = l; build(); } }
  return {
    build, resize, setNight, get level() { return level; }, get blurs() { return !!blur; },
    /** 가장자리 번짐 세기와 또렷하게 둘 자리(0~1) */
    speed(k, x, y) { if (!blur) return; blur.enabled = k > .02; const u = blur.uniforms; u.amount.value = k * .08; u.center.value.set(x, y); u.aspect.value = innerWidth / innerHeight; },
    render() { if (composer) composer.render(); else renderer.render(scene, camera); },
    /** idle: 경기 중이 아님. 화질을 올리는 순간 잠깐 멈칫하므로 경기 중에는 올리지 않는다 */
    tick(ms, idle) { if (url != null || document.hidden) return; auto.tick(ms, idle); sync(); },
  };
}
