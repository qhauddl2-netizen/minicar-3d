// 대전 호환 버전. 이 게임은 각자 기기에서 같은 계산으로 경주를 진행하므로, 웹과 앱의 물리·트랙이 다르면 서로 다른 결과를 본다.
/* 물리·트랙·부품·출발 규칙을 바꾸면 GAME_VERSION 을 1 올리고 RULES_HASH 를 갱신한다.
 * 잊지 않도록 tests/version.test.js 가 검사한다 (새 해시 값도 거기서 알려 준다). */
export const GAME_VERSION = 4;
export const RULES_HASH = 'd8347f4f08b9';
/** 방에 있는 사람들과 함께 달릴 수 있으면 null, 아니면 안내 문구. 버전 값이 없는 사람은 이 기능 이전의 예전 버전이다 */
export function versionError(players, isApp = false, mine = GAME_VERSION) {
  for (const p of players) {
    const v = p.ver || 0; if (v === mine) continue;
    if (v > mine) return isApp ? '새 버전이 나왔어요. 앱을 업데이트하면 함께 달릴 수 있어요.' : '새 버전이 나왔어요. 페이지를 새로고침하면 함께 달릴 수 있어요.';
    return '이 방에는 예전 버전을 쓰는 사람이 있어요. 그분이 업데이트하거나 새로고침하면 함께 달릴 수 있어요.';
  }
  return null;
}
