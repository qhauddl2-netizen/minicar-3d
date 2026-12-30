// 앱 시작점: 안드로이드 기능을 window.NATIVE 로 묶어 둔 다음 게임을 불러온다. 게임 코드는 src/platform.js 로만 이것을 쓴다.
import { registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
const Game = registerPlugin('Game'), quiet = p => p.catch(() => { });
const STYLE = { light: ImpactStyle.Light, medium: ImpactStyle.Medium, heavy: ImpactStyle.Heavy };
window.NATIVE = {
  haptic: k => { quiet(Haptics.impact({ style: STYLE[k] || ImpactStyle.Light })); },
  keepAwake: on => { quiet(Game.keepAwake({ on })); },
  rewardAd: () => Game.rewardAd().then(r => r.result, () => 'fail'),      // 보상형 광고 → 'done' | 'closed' | 'fail'
  exit: () => { quiet(App.exitApp()); },
  bind: h => {
    App.addListener('backButton', () => h.back());
    App.addListener('appStateChange', ({ isActive }) => (isActive ? h.resume() : h.pause()));
  },
};
import('../src/main.js');
