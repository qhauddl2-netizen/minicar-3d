// 앱(안드로이드)에서만 있는 기능의 창구. 앱은 시작할 때 window.NATIVE 를 만들어 두고(app/native-entry.js), 웹에서는 전부 아무 일도 하지 않는다.
const N = () => window.NATIVE || null;
export const isApp = () => !!N();
const KEY = 'mini4wd.haptic';
let hapticOn = (() => { try { return localStorage.getItem(KEY) !== 'false'; } catch { return true; } })();
export const hapticEnabled = () => hapticOn;
export function setHaptic(on) { hapticOn = on; try { localStorage.setItem(KEY, String(on)); } catch { /* */ } if (on) haptic('medium'); }
/** kind: light(누름·착지) · medium(출발·벽 충돌) · heavy(코스아웃) */
export function haptic(kind) { if (N() && hapticOn) N().haptic(kind); }
/** 경기 중에는 화면이 꺼지지 않게 */
export function keepAwake(on) { if (N()) N().keepAwake(on); }
export function exitApp() { if (N()) N().exit(); }
/** 보상형 광고(구글)를 볼 수 있는가. 앱에만 있다 */
export const hasAd = () => !!(N() && N().rewardAd);
/** 광고를 보여 준다 → 'done'(끝까지 봄) · 'closed'(중간에 닫음) · 'fail'(광고 없음, 인터넷 끊김) */
export async function rewardAd() { try { return hasAd() ? await N().rewardAd() : 'fail'; } catch { return 'fail'; } }
/** handlers: { back(), pause(), resume() } */
export function bindApp(handlers) { if (N()) N().bind(handlers); }
