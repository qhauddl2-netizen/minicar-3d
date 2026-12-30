// 배터리 규칙 (three.js·DOM 의존 없음): 배터리는 5칸이고 한 판에 1칸을 쓴다. 번개 1개를 쓰면 가득 충전한다.
/* 번개를 얻는 법: 다른 차와 달려 1등 1개 · 혼자 5판 완주 1개 · 광고 1번 1개(앱만). 번개는 제한 없이 모인다.
 * 배터리를 다 써도 1% 는 남아 아주 느리게 달릴 수 있다. 중간에 나가면 1칸만 쓰고 번개는 없다. */
export const CELLS = 5;             // 배터리 칸 수 = 한 번 충전으로 제 속도를 내는 판 수
export const SOLO = 5;              // 혼자 이만큼 완주하면 번개 1개
export const EMPTY = 0.01;          // 다 써도 남는 양
export const BATT_LOW = 0.1;        // 이 아래로 내려가면 안내
const DROP = 0.35;                  // 거의 다 닳았을 때 최고속도가 줄어드는 비율
const CRAWL = 0.3;                  // 다 쓴 채로 출발했을 때의 최고속도 배율

/** 남은 양(0~1) → 최고속도 배율. 가득 1, 절반 0.86, 10% 0.69 */
export const battMul = charge => 1 - DROP * (1 - charge) ** 1.3;
/** 다 쓴 채로 출발한 차인가. 마지막 칸으로 출발한 차는 골인할 때까지 제 속도를 낸다 */
export const isEmpty = car => car.charge0 <= EMPTY;
export const carMul = car => (isEmpty(car) ? CRAWL : battMul(car.charge));
/** 출발할 때 charge0 이던 배터리가 경기를 p(0~1)만큼 달린 뒤 남은 양 */
export const drain = (charge0, p) => charge0 - Math.min(1 / CELLS, Math.max(0, charge0 - EMPTY)) * p;

/* ---- 내 배터리: c = 남은 칸, z = 번개, s = 번개를 향해 혼자 완주한 판 수 ---- */
const int = (v, hi, d) => (Number.isFinite(v) ? Math.max(0, Math.min(hi, Math.round(v))) : d);
export const readBattery = v => ({ c: int(v && v.c, CELLS, CELLS), z: int(v && v.z, 1e6, 0), s: int(v && v.s, SOLO - 1, 0) });
export const level = q => Math.max(EMPTY, q.c / CELLS);
/** 중간에 나갔다: 1칸만 쓰고 번개는 받지 못한다 */
export const quit = q => ({ ...q, c: Math.max(0, q.c - 1) });
export const addBolt = q => ({ ...q, z: q.z + 1 });
/** 한 판을 마쳤다: solo = 혼자 달렸다, first = 다른 차를 이기고 1등 */
export function settle(q, { solo = false, first = false } = {}) {
  const n = quit(q);
  if (!solo) return first ? addBolt(n) : n;
  return n.s + 1 >= SOLO ? { ...addBolt(n), s: 0 } : { ...n, s: n.s + 1 };
}
export const canCharge = q => q.z > 0 && q.c < CELLS;
export const charge = q => (canCharge(q) ? { ...q, c: CELLS, z: q.z - 1 } : q);
