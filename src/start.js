// 출발: 신호를 보고 손으로 차를 놓는다 (three.js·DOM 의존 없음).
// 차마다 자기 시계를 두므로, 다른 사람의 출발 시각을 늦게 받아도 결과(기록)는 모든 접속자에서 같다.
import { EMPTY } from './battery.js';
import { TIME_SCALE, makeCar, stepCar, launchSpeed } from './sim.js';
import { touchKids } from './kids.js';

export const COUNT = 3.2;        // 3·2·1 이 끝나는 시각(초). 이 뒤에 노란불 → 초록불
export const LEAD = 700;         // 여럿일 때: 마지막 사람이 준비한 뒤 카운트다운까지 (ms). 소식이 모두에게 닿을 시간
export const READY_MAX = 15000;  // 첫 사람이 준비한 뒤 나머지를 기다리는 시간 (ms)
export const H = 1 / 120;

const frac = (seed, k) => { let t = (Math.imul((seed >>> 0) ^ k, 0x6D2B79F5) ^ 0x9E3779B9) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** 카운트다운이 끝나고 초록불까지의 대기(초): 방 시드로 정해져 모두 같고, 매번 달라 외울 수 없다 */
export const greenDelay = seed => 0.6 + 1.2 * frac(seed, 17);
/** AI·봇의 반응 시간(ms) */
export const botReaction = seed => Math.round(200 + 350 * frac(seed, 91));

/** 손을 뗀 시각(초록불 기준 ms, 음수 = 초록불 전) → 출발하는 시각(ms)과 등급. 부정 출발이면 r 이 없고 모두 다시 시작한다.
 *  늦어도 자동으로 출발하지 않으므로 r 에는 상한이 없다 */
export function judge(ms) {
  if (ms < 0) return { r: null, grade: 'false', label: '부정 출발!' };
  const r = Math.round(ms);
  if (r >= 1000) return { r, grade: 'slow', label: '늦은 출발' };
  if (r <= 220) return { r, grade: 'perfect', label: '완벽한 출발!' };
  if (r <= 380) return { r, grade: 'good', label: '좋은 출발' };
  return { r, grade: 'late', label: '조금 늦은 출발' };
}

/** 방 데이터의 출발 값. 지난 경기(시드가 다름)의 값이나 이상한 값은 무시한다 */
export function readGo(player, seed) {
  const g = player && player.go;
  if (!g || g.s !== seed || !Number.isFinite(g.r)) return null;
  return Math.max(0, Math.round(g.r));
}

/** 부정 출발 뒤 다시 하는 판의 시드: 모든 접속자가 같은 값을 계산하고, 초록불 시각은 매번 달라진다 */
export const nextSeed = seed => { const t = Math.imul((seed >>> 0) ^ 0x5BD1E995, 0x6D2B79F5) >>> 0; return ((t ^ (t >>> 15)) >>> 0) || 1; };
/** 이 판(seed)에서 부정 출발한 사람. 이미 다음 판 값을 보낸 사람이 있으면(중간 소식을 놓침) 그 판도 취소된 것이다. 없으면 null */
export function readFalse(players, seed) {
  const nx = nextSeed(seed), hit = (players || []).find(p => p.go && ((p.go.s === seed && p.go.f) || p.go.s === nx));
  return hit ? { uid: hit.uid, name: hit.name } : null;
}
/** 출발 준비: 사람마다 '준비'를 누른 서버 시각 p 를 모아 카운트다운이 시작되는 시각을 정한다 (모든 접속자가 같은 값을 계산).
 *  모두 눌렀으면 마지막 사람 + LEAD, 아니면 첫 사람 + READY_MAX 가 지났을 때. 아직이면 at 이 null */
export function readyState(players, seed, now) {
  const hs = (players || []).filter(p => !p.bot), t = hs.map(p => p.go && p.go.s === seed && Number.isFinite(p.go.p) ? p.go.p : null).filter(v => v != null), n = t.length;
  if (!n) return { n, all: hs.length, at: null };
  const lim = Math.min(...t) + READY_MAX, at = n === hs.length ? Math.min(lim, Math.max(...t) + (n > 1 ? LEAD : 0)) : now >= lim ? lim : null;
  return { n, all: hs.length, at };
}

/** 그 사람이 이 판을 시작할 때의 배터리 (0.01~1). 보낸 값이 없으면 가득 */
export function readBatt(player, seed) {
  const g = player && player.go; return g && g.s === seed && Number.isFinite(g.b) ? Math.max(EMPTY, Math.min(1000, Math.round(g.b)) / 1000) : 1;
}
/** 이 차가 출발하는 시각과 출발할 때의 배터리를 정한다. 이미 다른 값으로 달리고 있었다면 처음부터 다시 계산하도록 되돌린다. 바뀌었으면 true */
export function setGo(car, ms, make, charge = car.charge0) {
  if (car.goMs === ms) return false;
  if (car.t != null) { const f = make(); f.speedMul = car.speedMul; f.uid = car.uid; f.kids = car.kids; Object.assign(car, f); car.t = null; }
  car.charge = car.charge0 = Math.max(EMPTY, charge); car.goMs = ms; return true;
}

/** 차 한 대를 레이스 시각 raceT(시뮬레이션 초)까지 진행한다. 한 번에 최대 max 스텝 (늦게 받은 차는 빠르게 따라잡는다).
 *  onStep(car): 스텝마다 이벤트 처리. 스텝 수를 돌려준다 */
export function advanceCar(car, tr, raceT, laps, max, onStep) {
  if (car.goMs == null) return 0;
  if (car.t == null) {
    const n0 = Math.ceil(car.goMs / 1000 * TIME_SCALE / H - 1e-9);      // 출발 스텝 번호: 모든 접속자에서 같은 정수
    if (raceT < n0 * H - 1e-9) return 0;
    car.n = n0; car.t = n0 * H; car.v = launchSpeed(car, tr);
  }
  let k = 0;
  while (k < max && (car.n + 1) * H <= raceT + 1e-9) { car.n++; car.t = car.n * H; stepCar(car, tr, H, car.t, laps); touchKids(car, tr); k++; if (onStep) onStep(car); }
  return k;
}
export { makeCar };
