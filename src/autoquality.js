// 자동 화질: 프레임 시간만 보고 단계를 정한다. 화면과 무관한 계산이라 테스트할 수 있다.
const RAISE_MS = 19, RAISE_S = 5, SETTLE_S = 2.5, RETRY = 7 * 864e5;      // 60프레임을 5초 유지하면 올려 본다. 바꾼 직후 2.5초는 재지 않는다
/**
 * PC: 높음에서 시작, 30fps 보다 느리면 한 단계씩 낮춘다.
 * 휴대폰: 낮음에서 시작, 여유가 있으면 보통까지 올린다. 보통에서 45fps 보다 느려지면 되돌리고, 두 번 실패한 기기에서는 일주일 동안 올리지 않다가 한 번씩 다시 해 본다(절전·발열로 잠깐 느렸을 수 있다).
 * seen: 지난번에 저장한 { ok, fail, at }. at 은 마지막으로 실패한 때
 */
export function createAuto({ mobile, seen, save, now = Date.now }) {
  const top = mobile ? 1 : 2, slow = l => (mobile && l === 1 ? 22 : 30);
  let ok = !!(seen && seen.ok), fail = (seen && +seen.fail) || 0, at = (seen && +seen.at) || 0;
  if (fail > 1 && Math.abs(now() - at) > RETRY) fail = 1;
  let level = mobile ? (ok && fail < 2 ? 1 : 0) : 2, avg = 0, hold = 4, good = 0, tried = false;
  const move = l => { level = l; avg = 0; hold = SETTLE_S; good = 0; };
  return {
    get level() { return level; },
    tick(ms, idle) {
      if (ms > 400) return;
      hold -= ms / 1000; if (hold > 0) return;
      avg = avg ? avg + (ms - avg) * .03 : ms;
      if (avg > slow(level) && level > 0) {
        good += ms / 1000; if (good < 1) return;      // 잠깐 튄 것은 넘어가고 1초 넘게 느릴 때만 낮춘다
        if (mobile) { fail++; ok = false; at = now(); save({ ok, fail, at }); }
        move(level - 1); return;
      }
      if (!mobile || level >= top) { good = 0; if (mobile && !ok) { ok = true; save({ ok, fail, at }); } return; }
      good = avg < RAISE_MS ? good + ms / 1000 : 0;
      if (idle && !tried && fail < 2 && good > RAISE_S) { tried = true; move(level + 1); }
    },
  };
}
