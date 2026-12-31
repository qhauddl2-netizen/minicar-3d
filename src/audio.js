// 효과음: 모두 WebAudio 로 합성한다 (모터 회전음 · 롤러 마찰 · 착지/충돌 · 관중 · 신호음).
let ctx = null, out, eng, noise, muted = false;
const now = () => ctx.currentTime;
function loop(type, freq, q) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0; s.connect(f).connect(g).connect(out); s.start(0, Math.random()); return { f, g }; }
export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createDynamicsCompressor(); out.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = .6; g.gain.value = 0; f.connect(g).connect(out);
    const osc = [[1, 'sawtooth', .5], [2.02, 'square', .16], [5.03, 'triangle', .3]].map(([m, t, v]) => { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = t; a.gain.value = v; o.connect(a).connect(f); o.start(); return { o, m }; });   // 모터 + 기어 물림
    eng = { g, f, osc, gear: loop('bandpass', 3000, 1.4), roll: loop('bandpass', 5200, 3), crowd: loop('bandpass', 700, .5), rain: loop('lowpass', 2600, .3), patter: loop('bandpass', 6200, .8) };
  } catch { ctx = null; }
}
/** 매 프레임: v = 속도, load = 롤러가 벽을 누르는 정도(0~1), air = 공중, crowd = 관중 소리(0~1) */
export function engine({ on, v = 0, load = 0, air = false, crowd = 0 }) {
  if (!ctx || !eng) return; const t = now(), k = on && !muted ? 1 : 0, hz = 95 + v * 7.5 * (air ? 1.18 : 1);
  eng.osc.forEach(({ o, m }) => o.frequency.setTargetAtTime(hz * m, t, .05)); eng.f.frequency.setTargetAtTime(700 + v * 28, t, .08);
  eng.g.gain.setTargetAtTime(k * .055, t, .08); eng.gear.g.gain.setTargetAtTime(k * (air ? .004 : .004 + v * .00035), t, .05); eng.gear.f.frequency.setTargetAtTime(1600 + v * 40, t, .06);
  eng.roll.g.gain.setTargetAtTime(k * (air ? 0 : Math.min(1, load) * .05), t, .04); eng.crowd.g.gain.setTargetAtTime(muted ? 0 : crowd * .05, t, .35);
}
/** 빗소리 0~1 */
export function rainSound(k) { if (!ctx || !eng) return; const t = now(), v = muted ? 0 : k; eng.rain.g.gain.setTargetAtTime(v * .045, t, .6); eng.patter.g.gain.setTargetAtTime(v * .022, t, .6); }
function burst(freq, dur, vol, q = 1, type = 'bandpass', delay = 0) {
  if (!ctx || muted) return; const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = now() + delay; s.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur);
}
export function beep(f, d = .18, type = 'square', vol = .1) {
  if (!ctx || muted) return; const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, now()); g.gain.exponentialRampToValueAtTime(.001, now() + d); o.connect(g).connect(out); o.start(); o.stop(now() + d);
}
/** 음이 미끄러지듯 오르내리는 소리 */
function sweep(f0, f1, d, type, vol) {
  if (!ctx || muted) return; const o = ctx.createOscillator(), g = ctx.createGain(), t = now(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d);
  g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(vol, t + d * .3); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d);
}
export const sfx = {
  rise: k => { sweep(170, 620, .55, 'sine', .16 * k); burst(1500, .5, .1 * k, .7); },
  launch: () => { sweep(140, 1500, .7, 'sawtooth', .07); burst(500, .75, .4, .5); burst(2600, .5, .18, .8, 'bandpass', .05); },
  land: k => { burst(180, .16, .5 * k, .8, 'lowpass'); burst(2400, .07, .2 * k, 2); },
  hit: k => { burst(900, .09, .4 * k, 1.5); burst(3200, .05, .2 * k, 3); },
  crash: () => { for (let i = 0; i < 6; i++) burst(700 + Math.random() * 2600, .06 + Math.random() * .07, .4 / (1 + i * .5), 2.5, 'bandpass', i * .07 + Math.random() * .03); },
  lift: () => burst(4200, .22, .14, 5),
  grab: () => { burst(520, .05, .16, 1.2); burst(3000, .04, .08, 3, 'bandpass', .03); },
  bolt: i => { beep(620 * 1.122 ** (i * 2), .16, 'triangle', .13); burst(5200, .07, .1, 3); },      // 번개가 하나씩 박힐 때마다 음이 올라간다
  cell: i => beep(330 * 1.122 ** (i * 2), .14, 'square', .06),
  charged: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, .32, 'triangle', .13), i * 70)),
  empty: () => sweep(420, 70, .9, 'sawtooth', .07),
  cry: k => { for (let i = 0; i < 3; i++) setTimeout(() => sweep(880 - i * 40, 470, .34, 'triangle', .13 * k), i * 420); },      // 응애
  giggle: k => { for (let i = 0; i < 4; i++) setTimeout(() => sweep(620 + i * 40, 1050 - i * 60, .1, 'sine', .11 * k), i * 115); },      // 아기 웃음
  drop: () => { burst(240, .1, .4, .8, 'lowpass'); burst(1800, .05, .2, 2); },
};
/** 녹음 파일을 받아 둔다. 실패하면 null */
export async function loadClip(url) { try { const r = await fetch(url); return r.ok ? await r.arrayBuffer() : null; } catch { return null; } }
/** 녹음을 풀어서 바로 튼다. stop() 은 툭 끊기지 않게 짧게 줄이며 멈춘다 */
export function playClip(data, vol = 1) {
  if (!ctx || !data || muted) return null; let s = null, dead = false; const g = ctx.createGain(); g.gain.value = vol; g.connect(out);
  ctx.decodeAudioData(data.slice(0)).then(buf => { if (dead) return; s = ctx.createBufferSource(); s.buffer = buf; s.connect(g); s.onended = () => g.disconnect(); s.start(now()); }).catch(() => { });
  return { stop() { dead = true; if (!s) return; const t = now(); g.gain.setTargetAtTime(0, t, .05); try { s.stop(t + .3); } catch { /* 이미 끝남 */ } } };
}
/** 앱을 내리거나 창을 가리면 합성음을 통째로 멈춘다 (화면 갱신이 멈춰도 모터음은 계속 울리므로) */
export function pauseAudio(on) { if (ctx) (on ? ctx.suspend() : ctx.resume()).catch(() => { }); }
export const setMuted = m => { muted = m; if (m) engine({ on: false }); };
export const isMuted = () => muted;
