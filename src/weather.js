// 날씨: 서버 시각만으로 정하므로 홈·방·경기 어디서나, 누구에게나 같은 순간에 같은 비가 온다. 경기와 상관없이 내렸다가 서서히 그친다.
// 비가 오면 아기들이 트랙에서 돌아가 경기 결과가 달라지므로, 여기를 바꾸면 대전 버전을 올려야 한다(version.js).
/* 비 한 번은 40초~1분 30초. 칸마다 한 번, 칸 안에서 0~20초 늦게 시작하면 비와 비 사이가 30초~2분이 된다 */
const SLOT = 140e3, SHIFT = 20e3, SHORT = 40e3, LONG = 90e3, REST = 30e3;
const frac = (n, k) => { let t = Math.imul((n >>> 0) ^ Math.imul(k + 1, 0x9E3779B1), 0x6D2B79F5) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** n 번째 비: [내리기 시작하는 시각, 그치는 시각] (서버 시각 ms) */
function span(n) { const s = Math.round(n * SLOT + SHIFT * frac(n, 2)); return [s, s + Math.round(SHORT + (LONG - SHORT) * frac(n, 1))]; }
/** 시각 ms 의 바로 앞 비부터 이어지는 비 12번 (21분 넘게). 경기 하나를 넉넉히 덮는다 */
export function rainsAround(ms) { const n = Math.floor(ms / SLOT) - 1; return Array.from({ length: 12 }, (_, k) => span(n + k)); }
/** 홈·방 화면용: t0 에 들어온 사람에게 첫 비가 10초~1분 사이에 시작되게 한다. 오던 비는 10초 뒤부터 보여 주고, 다음 비가 1분보다 멀면 그 앞에 한 번 더 내린다.
 *  그다음 비는 모두와 같다. 경기에는 쓰지 않는다(아기 때문에 결과가 달라진다) */
export function firstRain(rains, t0) {
  const list = rains.filter(r => r[1] >= t0 + 30e3), a = t0 + 10e3; if (!list.length || list[0][0] > t0 + 180e3) return list;
  const [s, e] = list[0]; if (s <= t0 + 60e3) return [[Math.max(a, s), e], ...list.slice(1)];
  const room = s - REST - a, k = Math.floor(t0 / 1e3), from = a + Math.round(Math.min(50e3, Math.max(0, room - SHORT)) * frac(k, 3));
  return [[from, Math.min(s - REST, from + Math.round(SHORT + (LONG - SHORT) * frac(k, 4)))], ...list];
}
const ramp = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
/** 화면용 세기 0~1. cloud: 흐린 정도(비보다 먼저 끼고 나중에 갠다), drop: 빗줄기, wet: 바닥 물기(가장 늦게 마른다), bow: 비가 갠 뒤 잠깐 뜨는 무지개 */
export function skyAt(ms, rains = rainsAround(ms)) {
  const o = { cloud: 0, drop: 0, wet: 0, bow: 0, umbrella: false };
  for (const [s, e] of rains) {
    if (ms < s - 12e3 || ms > e + 40e3) continue;
    o.cloud = Math.max(o.cloud, ramp(s - 12e3, s, ms) * (1 - ramp(e - 4e3, e + 14e3, ms))); o.drop = Math.max(o.drop, ramp(s - 2e3, s + 4e3, ms) * (1 - ramp(e - 14e3, e, ms)));
    o.wet = Math.max(o.wet, ramp(s, s + 12e3, ms) * (1 - ramp(e, e + 40e3, ms))); o.bow = Math.max(o.bow, ramp(e + 3e3, e + 13e3, ms) * (1 - ramp(e + 26e3, e + 40e3, ms))); if (ms >= s + 400 && ms < e - 1500) o.umbrella = true;
  }
  o.bow *= 1 - o.cloud; return o;
}
