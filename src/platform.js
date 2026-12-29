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
/** handlers: { back(), pause(), resume() } */
export function bindApp(handlers) { if (N()) N().bind(handlers); }
