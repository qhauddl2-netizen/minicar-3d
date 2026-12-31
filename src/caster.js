// 중계: 녹음해 둔 말을 상황에 맞춰 튼다. 무엇을 언제 말할지는 createDirector(화면·소리와 무관, 테스트 가능), 소리는 createCaster 가 맡는다. 경기 결과에는 영향이 없다.
import { loadClip, playClip, isMuted } from './audio.js';

/** 상황: p 중요도(큰 것이 먼저) · ttl 이 시간(ms) 안에 말하지 못하면 버린다 · cool 같은 상황을 다시 말하기까지(ms) · calm 이만큼(ms) 조용한 뒤에만 말한다 · say 파일 이름들(assets/sounds/caster/*.mp3) */
export const LINES = {
  ready: { p: 3, ttl: 4000, cool: 0, say: ['ready1'] },               // 자, 경기 곧 시작됩니다!
  grid: { p: 3, ttl: 4000, cool: 0, say: ['grid1'] },                 // 미니카 세 대, 출발선에 섰고요
  lights: { p: 6, ttl: 1200, cool: 0, say: ['lights1'] },             // 신호등을 봅니다!
  go: { p: 8, ttl: 500, cool: 0, say: ['go1'] },                      // 출발했습니다!
  perfect: { p: 6, ttl: 2500, cool: 0, say: ['perfect1'] },           // 완벽한 스타트!
  spark: { p: 1, ttl: 300, cool: 15000, calm: 1500, say: ['spark1'] },            // 코너에서 불꽃이 튑니다!
  resume: { p: 2, ttl: 2200, cool: 9000, say: ['resume1'] },          // 다시 속도 올립니다!
  close: { p: 4, ttl: 600, cool: 11000, say: ['close1', 'close2'] },  // 따라옵니다! / 바로 뒤에 있어요!
  save: { p: 5, ttl: 500, cool: 7000, say: ['oops1'] },               // 어, 어!
  rain: { p: 5, ttl: 4000, cool: 20000, say: ['rain1', 'rain2'] },    // 아, 비가 옵니다! / 빗줄기가 떨어지기 시작했어요!
  umbrella: { p: 3, ttl: 3500, cool: 20000, say: ['umb1'] },          // 관중석, 우산이 쫙 펼쳐집니다!
  crash: { p: 7, ttl: 1500, cool: 4500, say: ['crash1', 'crash2'] },  // 이게 웬일입니까! / 아, 이게 웬일입니까!
  kid: { p: 7, ttl: 1500, cool: 5000, say: ['kid2', 'kid1'] },        // 어, 어! 아기가 트랙을 막았어요!
  last: { p: 7, ttl: 2500, cool: 0, say: ['last1'] },                 // 마지막 바퀴!
  // 아래는 녹음을 기다리는 상황. say 에 파일 이름을 넣으면 바로 나온다
  lap1: { p: 4, ttl: 2500, cool: 0, say: [] },                        // 한 바퀴째입니다!
  lap2: { p: 6, ttl: 2500, cool: 0, say: [] },                        // 두 바퀴째 지나가고 있습니다!
  lead: { p: 6, ttl: 900, cool: 5000, say: [] },                      // 선두가 바뀝니다!
  jump: { p: 3, ttl: 500, cool: 9000, say: [] },                      // 점프!
  kidin: { p: 4, ttl: 1200, cool: 6000, say: [] },                    // 아기가 트랙으로 들어옵니다!
  dry: { p: 4, ttl: 3000, cool: 20000, say: [] },                     // 비가 그쳤습니다!
  batt: { p: 5, ttl: 1500, cool: 9000, say: [] },                     // 배터리가 바닥났습니다!
  waiting: { p: 2, ttl: 100, cool: 12000, calm: 3500, say: [] },      // 많은 관중들이 지켜보는 가운데, 경기가 곧 시작됩니다! (출발 준비를 누르기 전)
  idle: { p: 3, ttl: 100, cool: 6000, calm: 700, say: [] },           // 짧은 한마디 (달리는 중 조용할 때)
  idleRain: { p: 3, ttl: 100, cool: 6000, calm: 700, say: [] },       // 비 오는 중의 짧은 한마디
  idleLong: { p: 3, ttl: 100, cool: 25000, calm: 700, say: [] },      // 많은 관중들이 지켜보는 가운데 경기가 진행되고 있습니다
  goal: { p: 10, ttl: 1500, cool: 0, say: ['goal1'] },                // 골인! 골인입니다!
  goalMe: { p: 9, ttl: 250, cool: 0, say: ['goal2'] },               // 골인입니다! (먼저 들어온 차가 있을 때 내 차)
  end: { p: 5, ttl: 3000, cool: 0, say: ['end1'] },                   // 다음 챔피언은, 바로 당신입니다!
};
const GAP = 350, CUT = 3;      // 말과 말 사이(ms) · 중요도가 이만큼 높으면 하던 말을 끊는다

/** 무엇을 말할지 정한다. 시각은 모두 ms. offer 로 상황을 알리고 tick 이 돌려주는 말을 튼다 */
export function createDirector(lines = LINES) {
  const turn = {}, last = {}; let wait = [], cur = null, endAt = -1e9;
  return {
    offer(key, now) {
      const l = lines[key]; if (!l || !l.say.length || (last[key] != null && now - last[key] < l.cool)) return;
      wait = wait.filter(w => w.key !== key); wait.push({ key, p: l.p, until: now + l.ttl });
    },
    /** 지금 시작할 말 { key, id, cut } 또는 null. cut: 하던 말을 끊고 시작한다. dur(id) 는 말의 길이(ms), 없으면 0 */
    tick(now, dur) {
      if (cur && now >= endAt) cur = null;
      wait = wait.filter(w => w.until >= now); const ok = wait.filter(w => lines[w.key].say.some(id => dur(id) > 0)); if (!ok.length) return null;      // 아직 받는 중인 말은 ttl 안에서 기다린다
      const w = ok.reduce((a, b) => (b.p >= a.p ? b : a));
      if (cur ? w.p < cur.p + CUT || endAt - now < 250 : now - endAt < (lines[w.key].calm ?? (w.p >= 7 ? 60 : GAP))) return null;
      wait = wait.filter(x => x !== w); const say = lines[w.key].say.filter(id => dur(id) > 0);
      const n = turn[w.key] = (turn[w.key] ?? -1) + 1, id = say[n % say.length], cut = !!cur;
      cur = w; endAt = now + dur(id); last[w.key] = now; return { key: w.key, id, cut };
    },
    get speaking() { return !!cur; },
    /** 하던 말과 기다리던 말을 모두 버린다 */
    stop() { wait = []; cur = null; endAt = -1e9; },
    /** 새 경기: 같은 말을 다시 할 수 있다. 어느 말을 할 차례인지는 이어 간다 */
    reset() { this.stop(); for (const k in last) delete last[k]; },
  };
}

export function createCaster(on = true) {
  const dir = createDirector(), clips = {}; let loading = false, voice = null, duck = 0;
  const quiet = () => { dir.stop(); if (voice) voice.stop(); voice = null; };
  return {
    log: null,      // 검사용: 배열을 넣으면 한 말을 적어 둔다
    get on() { return on; },
    set on(v) { on = v; if (on) this.load(); else quiet(); },
    /** 처음 경기를 시작할 때 한 번 받아 둔다. 실패한 말은 다음 경기에서 다시 받는다 */
    async load() {
      if (loading || !on) return; loading = true;
      await Promise.all(Object.values(LINES).flatMap(l => l.say).map(async id => { if (!clips[id]) clips[id] = await loadClip(`assets/sounds/caster/${id}.mp3`); }));
      loading = false;
    },
    start() { quiet(); dir.reset(); this.load(); },
    say(key) { if (on && !isMuted()) dir.offer(key, performance.now()); },
    stop: quiet,
    /** 매 프레임. 배경음악을 얼마나 줄일지(0~1)를 돌려준다 */
    tick(dt) {
      if (isMuted() && dir.speaking) quiet();
      const now = performance.now(), s = dir.tick(now, id => (clips[id] ? clips[id].duration * 1000 : 0));
      if (s) { if (voice) voice.stop(); voice = playClip(clips[s.id]); if (this.log) this.log.push([now, s.key, s.id, s.cut, clips[s.id].duration * 1000]); }
      duck += ((dir.speaking ? 1 : 0) - duck) * Math.min(1, dt * (dir.speaking ? 12 : 3)); if (duck < .004) duck = 0; return duck;
    },
  };
}
