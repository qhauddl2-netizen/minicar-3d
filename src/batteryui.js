// 배터리·번개 그림 (결과 화면, 커스텀, 방 화면이 함께 쓴다)
import { CELLS, SOLO, canCharge } from './battery.js';
const BOLT = '<svg viewBox="0 0 24 24"><path d="M13.5 1.5 4 13.6h6.2L8.6 22.5 20 9.6h-6.9z"/></svg>';
/** 배터리 5칸. fill 이면 한 칸씩 차오르는 연출. 다 쓰면 1% 만 남은 모습 */
export const cellsHtml = (c, fill = false) => `<span class="bt-cells ${fill ? 'fill' : c === 0 ? 'zero' : c === 1 ? 'low' : c === 2 ? 'mid' : ''}" role="img" aria-label="${c ? `배터리 ${CELLS}칸 중 ${c}칸` : '배터리 1%'}">${Array.from({ length: CELLS }, (_, i) => `<i class="${i < c ? 'on' : ''}" style="--i:${i}"></i>`).join('')}</span>${c ? '' : '<em class="bt-one">1%</em>'}`;
/** 가진 번개 수. fresh 면 방금 받은 연출 */
export const boltsHtml = (z, fresh = false) => `<span class="bt-bolts" role="img" aria-label="번개 ${z}개"><i class="${z ? 'on' : ''} ${fresh ? 'new' : ''}">${BOLT}</i><b>${z.toLocaleString()}개</b></span>`;
/** 혼자 달린 판 수: 5판을 채우면 번개 1개 */
export const soloHtml = s => `<span class="bt-solo" role="img" aria-label="혼자 완주 ${SOLO}판 중 ${s}판">혼자 완주 ${Array.from({ length: SOLO }, (_, i) => `<i class="${i < s ? 'on' : ''}"></i>`).join('')} ${s}/${SOLO}</span>`;
export const goalText = q => (canCharge(q) ? '번개 <b>1개</b>로 배터리를 가득 채워요' : `<b>1등</b>하거나 <b>혼자 ${SOLO}판</b> 완주하면 번개 획득!`);
/** 충전하기 버튼. ad: 광고를 볼 수 있는 앱에서는 번개를 받는 버튼도 함께 보인다 */
export const chargeBtn = (q, ad = false) => {
  const go = q.c < CELLS ? `<button class="btn bt-go" data-charge="1" ${canCharge(q) ? '' : 'disabled'}>충전하기</button>` : '';
  const get = ad ? '<button class="btn bt-ad" data-ad="1">광고 보고 ⚡ 1개 받기</button>' : '';
  return go || get ? `<div class="bt-btns">${go}${get}</div>` : '';
};
