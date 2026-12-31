// 중계: 녹음해 둔 말을 상황에 맞춰 튼다. 무엇을 언제 말할지는 createDirector(화면·소리와 무관, 테스트 가능), 소리는 createCaster 가 맡는다. 경기 결과에는 영향이 없다.
import { loadClip, playClip, isMuted } from './audio.js';

/** 상황: p 중요도(큰 것이 먼저) · ttl 이 시간(ms) 안에 말하지 못하면 버린다 · cool 같은 상황을 다시 말하기까지(ms) · calm 이만큼(ms) 조용한 뒤에만 말한다
 *  n 녹음 개수. 파일은 assets/sounds/caster/<상황><1~n>.mp3 */
const S = {
  ready: { p: 3, ttl: 4000, cool: 0, n: 3 },                          // 경기 시작 전 첫마디
  grid: { p: 3, ttl: 4000, cool: 0, n: 3 },                           // 세 대가 나란히 섰을 때
  solo: { p: 3, ttl: 4000, cool: 0, n: 2 },                           // 혼자 달릴 때
  waiting: { p: 2, ttl: 100, cool: 7500, calm: 3000, n: 8 },          // 출발 준비를 누르기 전
  waitRain: { p: 2, ttl: 100, cool: 30000, calm: 3000, n: 2 },        // 비 올 때 대기
  waitNight: { p: 2, ttl: 100, cool: 30000, calm: 3000, n: 2 },       // 밤 경기 대기
  lights: { p: 6, ttl: 2000, cool: 0, n: 3 },                         // 카운트다운
  go: { p: 8, ttl: 500, cool: 0, n: 3 },                              // 초록불
  perfect: { p: 6, ttl: 2500, cool: 0, n: 3 },                        // 완벽한 출발
  late: { p: 5, ttl: 2500, cool: 0, n: 2 },                           // 늦은 출발
  false: { p: 8, ttl: 3000, cool: 0, n: 2 },                          // 부정 출발
  lap1: { p: 4, ttl: 2500, cool: 0, n: 3 },                           // 첫 바퀴
  lap2: { p: 6, ttl: 2500, cool: 0, n: 3 },                           // 두 바퀴째
  last: { p: 7, ttl: 2500, cool: 0, n: 3 },                           // 마지막 바퀴
  final: { p: 4, ttl: 500, cool: 0, n: 3 },                           // 결승선이 가까울 때
  lead: { p: 6, ttl: 900, cool: 5000, n: 4 },                         // 1등이 바뀔 때
  close: { p: 4, ttl: 600, cool: 7000, n: 5 },                        // 1·2등이 붙어 달릴 때
  far: { p: 3, ttl: 400, cool: 12000, calm: 700, n: 3 },              // 1등이 크게 앞설 때
  jump: { p: 3, ttl: 500, cool: 7000, n: 4 },                         // 점프 착지
  save: { p: 5, ttl: 500, cool: 6000, n: 3 },                         // 넘어갈 뻔
  crash: { p: 7, ttl: 2300, cool: 4000, n: 5 },                       // 코스 아웃
  caught: { p: 6, ttl: 1500, cool: 4000, n: 2 },                      // 벽에 걸림
  resume: { p: 2, ttl: 2200, cool: 6000, n: 4 },                      // 다시 달릴 때
  spark: { p: 2, ttl: 200, cool: 9000, calm: 900, n: 3 },             // 코너 불꽃
  kid: { p: 7, ttl: 2300, cool: 5000, n: 3 },                         // 아기와 부딪힘
  kidin: { p: 4, ttl: 1200, cool: 5000, n: 3 },                       // 아기 등장
  cloud: { p: 4, ttl: 3000, cool: 20000, n: 2 },                      // 비 오기 직전
  rain: { p: 5, ttl: 4000, cool: 20000, n: 3 },                       // 비 시작
  umbrella: { p: 3, ttl: 3500, cool: 20000, n: 2 },                   // 우산
  dry: { p: 4, ttl: 3000, cool: 20000, n: 2 },                        // 비 그침
  idle: { p: 3, ttl: 100, cool: 4000, calm: 700, n: 10 },             // 달리는 중 조용할 때
  idleRain: { p: 3, ttl: 100, cool: 9000, calm: 700, n: 3 },          // 비 오는 중
  idleNight: { p: 3, ttl: 100, cool: 15000, calm: 700, n: 2 },        // 밤 경기 중
  idleLong: { p: 3, ttl: 100, cool: 25000, calm: 700, n: 2 },         // 긴 한마디
  batt: { p: 5, ttl: 1500, cool: 9000, n: 2 },                        // 배터리 1%
  goal: { p: 10, ttl: 1500, cool: 0, n: 3 },                          // 첫 골인
  photo: { p: 8, ttl: 2500, cool: 0, n: 2 },                          // 간발의 차이로 끝났을 때
  goalMe: { p: 9, ttl: 250, cool: 0, n: 2 },                          // 먼저 들어온 차가 있을 때 내 차
  replay: { p: 4, ttl: 2500, cool: 0, n: 2 },                         // 하이라이트
  win: { p: 6, ttl: 3500, cool: 0, n: 3 },                            // 결과 화면: 내가 1등
  end: { p: 5, ttl: 3500, cool: 0, n: 3 },                            // 결과 화면: 그 밖에
};
export const LINES = Object.fromEntries(Object.entries(S).map(([k, { n, ...l }]) => [k, { ...l, say: Array.from({ length: n }, (_, i) => k + (i + 1)) }]));
const BYTES = 7;      // 녹음은 모두 56kbps 고정이라 1ms 가 7바이트다. 길이를 풀어 보지 않고 안다
const GAP = 300, CUT = 8;      // 말과 말 사이(ms) · 중요도가 이 이상인 것(출발 · 부정 출발 · 골인)만 하던 말을 끊는다. 나머지는 말이 끝날 때까지 기다린다

/** 무엇을 말할지 정한다. 시각은 모두 ms. offer 로 상황을 알리고 tick 이 돌려주는 말을 튼다 */
export function createDirector(lines = LINES, first = () => 0) {
  const turn = {}, last = {}; let wait = [], cur = null, endAt = -1e9, hold = false;
  return {
    /** 켜 두면 끊을 수 있는 말(골인 등)만 받는다: 곧 골인인데 다른 말을 시작했다가 끊기지 않게 */
    get hold() { return hold; }, set hold(v) { hold = v; if (v) wait = wait.filter(w => w.p >= CUT); },
    offer(key, now) {
      const l = lines[key]; if (!l || (hold && l.p < CUT) || !l.say.length || (last[key] != null && now - last[key] < l.cool)) return;
      wait = wait.filter(w => w.key !== key); wait.push({ key, p: l.p, until: now + l.ttl });
    },
    /** 지금 시작할 말 { key, id, cut } 또는 null. cut: 하던 말을 끊고 시작한다. dur(id) 는 말의 길이(ms), 없으면 0 */
    tick(now, dur) {
      if (cur && now >= endAt) cur = null;
      wait = wait.filter(w => w.until >= now); const ok = wait.filter(w => lines[w.key].say.some(id => dur(id) > 0)); if (!ok.length) return null;      // 아직 받는 중인 말은 ttl 안에서 기다린다
      const w = ok.reduce((a, b) => (b.p >= a.p ? b : a));
      if (cur ? w.p < CUT || cur.p >= CUT || endAt - now < 250 : now - endAt < (lines[w.key].calm ?? (w.p >= 7 ? 60 : GAP))) return null;
      wait = wait.filter(x => x !== w); const say = lines[w.key].say.filter(id => dur(id) > 0);
      const n = turn[w.key] = (turn[w.key] ?? first(say.length) - 1) + 1, id = say[n % say.length], cut = !!cur;
      cur = w; endAt = now + dur(id); last[w.key] = now; return { key: w.key, id, cut };
    },
    get speaking() { return !!cur; },
    /** 하던 말과 기다리던 말을 모두 버린다 */
    stop() { wait = []; cur = null; endAt = -1e9; hold = false; },
    /** 새 경기: 같은 말을 다시 할 수 있다. 어느 말을 할 차례인지는 이어 간다 */
    reset() { this.stop(); for (const k in last) delete last[k]; },
  };
}

export function createCaster(on = true) {
  const dir = createDirector(LINES, n => Math.floor(Math.random() * n)), clips = {};      // clips 는 압축된 채로 들고 있다가 말할 때 푼다(다 풀어 두면 수십 MB)
  const size = id => (clips[id] ? clips[id].byteLength / BYTES : 0);
  let loading = false, voice = null, duck = 0;
  const quiet = () => { dir.stop(); if (voice) voice.stop(); voice = null; };
  return {
    log: null,      // 검사용: 배열을 넣으면 한 말을 적어 둔다
    get on() { return on; },
    set on(v) { on = v; if (on) this.load(); else quiet(); },
    /** 처음 경기를 시작할 때 한 번 받아 둔다. 실패한 말은 다음 경기에서 다시 받는다 */
    async load() {
      if (loading || !on) return; loading = true;
      const todo = Object.values(LINES).flatMap(l => l.say).filter(id => !clips[id]);      // 목록이 경기 순서라 먼저 쓸 말부터 받는다
      const work = async () => { for (let id; (id = todo.shift());) clips[id] = await loadClip(`assets/sounds/caster/${id}.mp3`); }; await Promise.all([1, 2, 3, 4].map(work));
      loading = false;
    },
    start() { quiet(); dir.reset(); this.load(); },
    say(key) { if (on && !isMuted()) dir.offer(key, performance.now()); },
    hold(v) { if (dir.hold !== v) dir.hold = v; },
    stop: quiet,
    /** 매 프레임. 배경음악을 얼마나 줄일지(0~1)를 돌려준다 */
    tick(dt) {
      if (isMuted() && dir.speaking) quiet();
      const now = performance.now(), s = dir.tick(now, size);
      if (s) { if (voice) voice.stop(); voice = playClip(clips[s.id]); if (this.log) this.log.push([now, s.key, s.id, s.cut, size(s.id)]); }
      duck += ((dir.speaking ? 1 : 0) - duck) * Math.min(1, dt * (dir.speaking ? 12 : 3)); if (duck < .004) duck = 0; return duck;
    },
  };
}
