// 미니카 커스텀(차고) 화면: 내 차와 네 가지 성능 · 예상 기록 / 추천 세팅 · 직접 바꾸기 · 상세 정보
import { buildTrack, PRESETS } from './track.js';
import { makeCar, stepCar, launchSpeed, LANE_LAT, TIME_SCALE, LIFT } from './sim.js';
import { CELLS, canCharge, level } from './battery.js';
import { cellsHtml, boltsHtml, soloHtml, goalText, chargeBtn } from './batteryui.js';
import { SLOTS, GROUPS, KIT_PRESETS, slotList, partOf, normalizeKit, deriveSpec, checkRegs, isLegal, WALL_G, unlockOf, kitUnlock, nextUnlock } from './parts.js';

import { createCarPreview } from './carpreview.js';

const KMH = 0.5;
const $ = id => document.getElementById(id);
const fmt = t => { if (t == null || !isFinite(t)) return '--'; t /= TIME_SCALE; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(2).padStart(5, '0')}`; };     // 시뮬레이션 시간 → 실제 시간
const sameKit = (a, b) => SLOTS.every(s => a[s.key] === b[s.key]);

/* ---------------------------------------------------------------- 성능 점수 (화면 표시용, 클수록 좋다) */
const cornerKmh = sp => Math.sqrt(WALL_G * 15.56 / LIFT) * sp.hold * KMH;        // 안쪽 레인 45° 코너에서 롤러로 버티는 한계
const STATS = [
  { label: '스피드', v: sp => (sp.vmax * KMH - 10) / 38 },
  { label: '가속',   v: sp => (sp.acc - 10) / 48 },
  { label: '코너',   v: sp => (cornerKmh(sp) - 21) / 14 },
  { label: '점프',   v: sp => (0.62 - sp.rest + sp.brakeK * 0.12 - (9 - sp.bounceOut) * 0.03) / 0.44 },      // 덜 튀고, 뛰기 전에 속도를 잡고, 벽에 안 걸릴수록
];
const score = (st, sp) => Math.max(0.04, Math.min(1, st.v(sp))), ten = x => Math.max(1, Math.round(x * 10));

/* ---------------------------------------------------------------- 테스트 주행 (헤드리스 시뮬레이션) */
/** 3랩 × 1·2·3레인 출발을 돌려 평균 기록과 사고 횟수를 낸다. 모든 접속자와 같은 sim 코드라 실제 레이스와 같은 결과 */
function testRun(kit, tr, charge) {
  let time = 0, crash = 0, out = 0, bounce = 0, fall = 0, hop = 0, dnf = 0;
  const SEEDS = [11, 23, 37], N = 3 * SEEDS.length;            // 코너 흔들림이 있어 여러 번 돌려 평균을 낸다
  for (let l = 0; l < 3; l++) for (const seed of SEEDS) {
    const c = makeCar({ kit, seed: seed * 101 + l, charge }, LANE_LAT[l], 'test', 0); c.v = launchSpeed(c, tr);
    let t = 0; const H = 1 / 120;
    while (!c.finished && t < 240) {
      t += H; stepCar(c, tr, H, t, 3);
      for (const e of c.events) { if (e.type === 'flyoff') out++; else if (e.type === 'bounceout') bounce++; else if (e.type === 'fall') fall++; else if (e.type === 'hop') hop++; }
    }
    if (!c.finished) dnf++;
    time += c.finished ? c.finishTime : 240; crash += c.crashes;
  }
  return { time: time / N, crash: crash / N, out: out / N, bounce: bounce / N, fall: fall / N, hop: hop / N, dnf };
}

/* ---------------------------------------------------------------- 설계도 (위에서 본 모습, 단위 mm) */
function blueprint(sp) {
  const k = sp.kit, P = key => partOf(k, key);
  const ro = P('roller'), rl = P('rlay'), pl = P('plate'), da = P('damper'), br = P('brake'), bo = P('body');
  const L = sp.length, W = sp.width, half = pl.span / 2, rr = ro.mm / 2, tireL = sp.tireMM, tireW = 10;
  const yF = -L / 2 + rr, yR = L / 2 - rr, axF = -38, axR = 42, cx = 29;      // 롤러/차축 위치
  const okW = W <= 105, okL = L <= 165;
  const plateCol = { std: '#9aa6bd', frp: '#6fa8ff', carbon: '#2b2f3a' }[pl.id];
  const plateStroke = { std: '#5c6780', frp: '#2c5fae', carbon: '#7b8394' }[pl.id];
  const roller = (x, y, dbl) => `<g><circle cx="${x}" cy="${y}" r="${rr}" class="bp-roller ${ro.id[0] === 'p' ? 'pl' : ro.id === 'r19' ? 'ring' : 'al'}"/>`
    + (ro.id === 'r19' ? `<circle cx="${x}" cy="${y}" r="${rr - 1.6}" fill="none" stroke="#1d2340" stroke-width="1.6"/>` : '')
    + `<circle cx="${x}" cy="${y}" r="${Math.min(2.4, rr * 0.3)}" fill="#1d2340"/>`
    + (dbl ? `<circle cx="${x}" cy="${y}" r="${rr + 1.8}" fill="none" stroke="#ffd23f" stroke-width="1" stroke-dasharray="2.5 2"/>` : '') + '</g>';
  const plate = (y, front) => {
    const h = pl.id === 'std' ? 7 : 9, y0 = front ? y - h / 2 : y - h / 2;
    return `<rect x="${-half}" y="${y0}" width="${pl.span}" height="${h}" rx="3" fill="${plateCol}" stroke="${plateStroke}" stroke-width="1"/>`
      + (pl.id === 'carbon' ? `<path d="M${-half + 4} ${y0 + 2}h${pl.span - 8}M${-half + 4} ${y0 + h - 2}h${pl.span - 8}" stroke="#4a5163" stroke-width=".8" stroke-dasharray="1.5 1.5"/>` : '')
      + `<path d="M${-half + 2} ${y} L${-12} ${front ? axF + 8 : axR - 8} M${half - 2} ${y} L12 ${front ? axF + 8 : axR - 8}" stroke="${plateStroke}" stroke-width="3" opacity=".55"/>`;
  };
  const tire = (x, y) => `<rect x="${x - tireW / 2}" y="${y - tireL / 2}" width="${tireW}" height="${tireL}" rx="3" class="bp-tire t-${k.tire}"/>`
    + `<path d="M${x - tireW / 2 + 1.5} ${y - tireL / 2 + 3}v${tireL - 6}M${x + tireW / 2 - 1.5} ${y - tireL / 2 + 3}v${tireL - 6}" stroke="rgba(255,255,255,.12)" stroke-width="1"/>`;
  let damp = '';
  if (da.id === 'side' || da.id === 'heavy') {
    const s = da.id === 'heavy' ? 9 : 6.5;
    for (const sx of [-1, 1]) damp += `<rect x="${sx * 36 - s / 2}" y="${-s * 1.3}" width="${s}" height="${s * 2.6}" rx="2.2" class="bp-damper"/>`;
  } else if (da.id === 'rotary') damp = `<circle cx="0" cy="${yR - 13}" r="7.5" class="bp-damper"/><circle cx="0" cy="${yR - 13}" r="2.4" fill="#1d2340"/>`;
  const brake = br.id === 'none' ? '' : `<rect x="-17" y="${yR - 5.5 - (br.id === 'b3' ? 1.5 : 0)}" width="34" height="${3 + ['b1', 'b2', 'b3'].indexOf(br.id) * 1.6}" rx="1.4" class="bp-brake"/>`;
  const body = bo.id === 'light'
    ? `<path d="M-22 ${axF - 16} Q0 ${axF - 30} 22 ${axF - 16} L26 ${axR + 10} Q0 ${axR + 20} -26 ${axR + 10} Z" class="bp-body light"/>`
    : `<path d="M-24 ${axF - 18} Q0 ${axF - 32} 24 ${axF - 18} L28 ${axR + 12} Q0 ${axR + 22} -28 ${axR + 12} Z" class="bp-body"/>`;
  const dim = (x1, y1, x2, y2, label, ok, vert) => {
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    return `<g class="bp-dim ${ok ? 'ok' : 'bad'}"><path d="M${x1} ${y1}L${x2} ${y2}"/>`
      + (vert ? `<path d="M${x1 - 3} ${y1}h6M${x2 - 3} ${y2}h6"/>` : `<path d="M${x1} ${y1 - 3}v6M${x2} ${y2 - 3}v6"/>`)
      + `<text x="${vert ? mx + 4 : mx}" y="${vert ? my : my - 3.5}" ${vert ? 'text-anchor="start" dominant-baseline="middle"' : 'text-anchor="middle"'}>${label}</text></g>`;
  };
  return `<svg viewBox="-70 -104 160 208" class="bp" role="img" aria-label="미니카 설계도">
    <defs><pattern id="bpGrid" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="rgba(120,170,255,.10)" stroke-width=".6"/></pattern></defs>
    <rect x="-70" y="-104" width="160" height="208" fill="url(#bpGrid)"/>
    <path d="M-52.5 -96V96M52.5 -96V96" class="bp-limit ${okW ? '' : 'bad'}"/>
    <text x="54" y="-92" class="bp-limtx">105mm 한계</text>
    ${dim(-W / 2, -L / 2 - 6, W / 2, -L / 2 - 6, `전폭 ${W}mm`, okW, false)}
    ${dim(W / 2 + 10, -L / 2, W / 2 + 10, L / 2, `${L}mm`, okL, true)}
    <rect x="-${cx}" y="${axF - 14}" width="${cx * 2}" height="${axR - axF + 28}" rx="10" class="bp-chassis"/>
    <rect x="-9" y="-6" width="18" height="26" rx="4" class="bp-motor"/><text x="0" y="10" class="bp-mtx">${partOf(k, 'motor').name.split(' ')[0]}</text>
    ${tire(-cx - 6, axF)}${tire(cx + 6, axF)}${tire(-cx - 6, axR)}${tire(cx + 6, axR)}
    ${body}${damp}
    ${plate(yF, true)}${plate(yR, false)}${brake}
    ${roller(-half, yF, rl.n === 8)}${roller(half, yF, rl.n === 8)}${roller(-half, yR, rl.n >= 6)}${roller(half, yR, rl.n >= 6)}
    <path d="M0 -${L / 2 + 16}l-4 7h8z" fill="#22d3c5"/>
  </svg>`;
}

/* ---------------------------------------------------------------- 화면 */
const TABS = [['preset', '추천 세팅'], ['parts', '직접 바꾸기'], ['info', '상세 정보']];
export function createGarage({ getKit, onApply, getCourse, getRaces = () => 99, onOpen = () => { }, getBattery = () => ({ c: CELLS, z: 0, s: 0 }), onCharge = () => false, onAd = async () => false, hasAd = () => false }) {
  let races = 0, draft = null, applied = null, tab = 'preset', group = 'power', opened = 'motor', testTimer = 0, cache = new Map(), courseTr = null, courseName = '';
  const preview = createCarPreview($('gCar')), dirty = () => !sameKit(draft, applied);
  const lockText = need => `🔒 레이스 ${need - races}번 더 완주하면 열려요`;

  /** 이 부품으로 바꾸면 무엇이 좋아지고 나빠지는지 (지금 고른 세팅 대비) */
  function effects(a, b) {
    return STATS.map(st => ({ label: st.label, d: score(st, b) - score(st, a) })).filter(x => Math.abs(x.d) >= 0.02).sort((x, y) => Math.abs(y.d) - Math.abs(x.d)).slice(0, 3)
      .map(({ label, d }) => `<span class="${d > 0 ? 'up' : 'dn'}">${label} ${(d > 0 ? '▲' : '▼').repeat(Math.abs(d) >= 0.12 ? 2 : 1)}</span>`).join('');
  }
  const mini = sp => `<span class="gc-m">${STATS.map(st => `<span>${st.label}<u><i style="width:${score(st, sp) * 100}%"></i></u></span>`).join('')}</span>`;

  function presetsHtml() {
    return `<p class="gtip">달리고 싶은 스타일을 하나 고르세요. 부품은 알아서 맞춰 드려요.</p>` + KIT_PRESETS.map((p, i) => {
      const kit = normalizeKit(p.kit), need = kitUnlock(p.kit), locked = need > races;
      return `<button class="gcard ${sameKit(draft, kit) ? 'on' : ''} ${locked ? 'no' : ''}" data-preset="${i}" ${locked ? 'aria-disabled="true"' : ''} aria-pressed="${sameKit(draft, kit)}">
        <span class="gc-n">${p.name}${sameKit(applied, kit) ? '<i>사용 중</i>' : ''}</span><span class="gc-d">${p.desc}</span>${locked ? `<span class="gc-l">${lockText(need)}</span>` : mini(deriveSpec(kit))}</button>`;
    }).join('');
  }
  function partsHtml() {
    const now = deriveSpec(draft), nx = nextUnlock(races);
    return (nx ? `<p class="gtip">레이스를 <b>${nx.at - races}번</b> 더 완주하면 새 부품이 열려요: ${nx.items.slice(0, 2).map(x => x.name).join(', ')}${nx.items.length > 2 ? ` 외 ${nx.items.length - 2}개` : ''}</p>` : '')
      + SLOTS.filter(s => s.group === group).map(s => {
        const open = s.key === opened;
        return `<div class="gslot"><button class="gs-h" data-slot="${s.key}" aria-expanded="${open}"><b>${s.label}</b><small>${open ? s.hint : partOf(draft, s.key).name}</small><svg viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></button>`
          + (open ? `<div class="gopts">${slotList(s.key).map(o => {
            const on = draft[s.key] === o.id, need = unlockOf(s.key, o.id), sp = deriveSpec({ ...draft, [s.key]: o.id }), over = !on && isLegal(now) && !isLegal(sp), no = need > races || over;      // 규정을 넘는 조합은 아예 고를 수 없다
            return `<button class="gcard ${on ? 'on' : ''} ${no ? 'no' : ''}" data-id="${o.id}" ${no ? 'aria-disabled="true"' : ''} aria-pressed="${on}"><span class="gc-n">${o.name}${applied[s.key] === o.id ? '<i>사용 중</i>' : ''}</span><span class="gc-d">${o.desc}</span>`
              + (need > races ? `<span class="gc-l">${lockText(need)}</span>` : over ? `<span class="gc-l">${overText(sp)}</span>` : on ? '' : `<span class="gc-c">${effects(now, sp) || '<span>성능 차이 거의 없음</span>'}</span>`) + '</button>';
          }).join('')}</div>` : '') + '</div>';
      }).join('');
  }
  const overText = sp => { const r = checkRegs(sp).find(x => !x.ok); return r ? `지금 부품과 함께 달면 ${r.label} ${+r.value.toFixed(1)}${r.unit}, 규정은 ${r.rule}예요` : ''; };
  function infoHtml() {
    const sp = deriveSpec(draft);
    return `<div class="gdet"><h3>타미야 공식 규정 (2025년 12월 기준)</h3><table>${checkRegs(sp).map(r => `<tr><td>${r.ok ? '✅' : '❌'} ${r.label}</td><td>${+r.value.toFixed(1)}${r.unit}</td><td>${r.rule}</td></tr>`).join('')}</table>
      <p class="gtip" style="margin-top:10px">모터는 공식 대회에서 쓸 수 있는 한쪽 축 제품만 넣었어요.</p>
      <h3>자세한 수치</h3><table><tr><td>최고속도</td><td>${(sp.vmax * KMH).toFixed(1)}km/h</td></tr><tr><td>코너에서 버티는 속도</td><td>${cornerKmh(sp).toFixed(1)}km/h</td></tr><tr><td>착지할 때 튀는 정도</td><td>${Math.round(sp.rest * 100)}%</td></tr><tr><td>무게중심 높이</td><td>${sp.cgH.toFixed(1)}mm</td></tr></table>
      <h3>위에서 본 모습</h3>${blueprint(sp)}</div>`;
  }
  function renderMenu() {
    $('gSeg').innerHTML = TABS.map(([id, t]) => `<button data-tab="${id}" class="${id === tab ? 'on' : ''}" aria-pressed="${id === tab}">${t}</button>`).join('');
    $('gTabs').style.display = tab === 'parts' ? '' : 'none';
    $('gTabs').innerHTML = GROUPS.map(g => `<button data-g="${g.id}" class="${g.id === group ? 'on' : ''}" aria-pressed="${g.id === group}">${g.label}</button>`).join('');
    $('gSlots').innerHTML = tab === 'preset' ? presetsHtml() : tab === 'parts' ? partsHtml() : infoHtml();
  }
  function renderSpec() {
    const sp = deriveSpec(draft), spA = deriveSpec(applied), legal = isLegal(sp);
    preview.show(sp.kit);
    $('gStats').innerHTML = STATS.map(st => { const v = score(st, sp), d = ten(v) - ten(score(st, spA)); return `<div class="gs ${d > 0 ? 'up' : d < 0 ? 'dn' : ''}"><span>${st.label}</span><span class="gs-b"><i style="width:${v * 100}%"></i></span><span class="gs-n">${ten(v)}${d ? `<em>${d > 0 ? '▲' : '▼'}${Math.abs(d)}</em>` : ''}</span></div>`; }).join('');
    $('gUndo').style.display = dirty() ? '' : 'none';
    $('gApply').disabled = !legal || !dirty(); $('gApply').textContent = !legal ? '규정을 넘어서 쓸 수 없어요' : dirty() ? '이 세팅 쓰기' : '지금 쓰는 세팅이에요';
  }
  /** 배터리 5칸과 가진 번개. 충전하기는 세팅과 달리 누르면 바로 적용된다. got: 방금 광고로 번개를 받았다 */
  function renderBattery(filled, got) {
    const q = getBattery();
    $('gBatt').className = 'gbatt' + (canCharge(q) ? ' ready' : '');
    $('gBatt').innerHTML = `<div class="gb-t"><b>배터리</b>${cellsHtml(q.c, filled)}</div>` + (filled ? '<div class="bt-done">충전 완료!</div>'
      : `<div class="gb-t"><b>번개</b>${boltsHtml(q.z, got)}${soloHtml(q.s)}</div><small>${goalText(q)}</small>${chargeBtn(q, hasAd())}`);
  }
  async function charge(ad) {
    if (ad) { if (await onAd()) renderBattery(false, true); return; }
    if (!onCharge()) return; cache = new Map(); renderBattery(true); scheduleTest();
  }
  function scheduleTest() { clearTimeout(testTimer); $('gTest').classList.add('busy'); testTimer = setTimeout(runTest, 140); }
  function runTest() {
    if (!courseTr) return;
    const q = getBattery(), get = kit => { const k = SLOTS.map(s => kit[s.key]).join('.'); if (!cache.has(k)) cache.set(k, testRun(kit, courseTr, level(q))); return cache.get(k); };
    const r = get(draft), d = (r.time - get(applied).time) / TIME_SCALE, legal = isLegal(deriveSpec(draft));
    /* 가장 큰 문제 하나만 쉬운 말로 알리고, 고칠 부품으로 바로 데려간다 */
    const fix = !legal ? ['bad', overText(deriveSpec(draft)), 'roller', 'plate'] : q.c === 0 ? ['bad', '배터리가 1%라 아주 느려요. 충전해 주세요', 'charge'] : r.dnf ? ['bad', '이 코스를 끝까지 못 달려요', 'power', 'motor']
      : r.fall >= 0.34 && q.c <= 2 ? ['bad', '배터리가 적어 점프에서 떨어져요', 'charge'] : r.fall >= 0.34 ? ['bad', '힘이 모자라 점프에서 떨어져요', 'power', 'motor'] : r.out >= 0.34 ? ['bad', '코너에서 튕겨 나갈 수 있어요', 'roller', 'roller'] : r.bounce >= 0.34 ? ['bad', '점프 뒤에 튕겨 나갈 수 있어요', 'stable', 'damper']
        : r.hop >= 1 ? ['warn', '착지할 때 조금 튀어요', 'stable', 'damper'] : ['', '안전하게 완주할 수 있어요'];
    $('gTest').classList.remove('busy');
    $('gTest').innerHTML = `<div class="gt-1"><span>예상 기록 · ${courseName}</span><b>${r.dnf ? '완주 실패' : fmt(r.time)}</b></div>
      <div class="gt-2 ${fix[0]}"><span>${fix[1]}${dirty() && !r.dnf && Math.abs(d) >= 0.01 ? `<br>지금보다 ${Math.abs(d).toFixed(2)}초 ${d < 0 ? '빨라요' : '느려요'}` : ''}</span>${fix[2] === 'charge' ? '' : fix[2] ? `<button class="btn" data-fix="${fix[2]}.${fix[3]}">부품 보기</button>` : ''}</div>`;
  }
  function refresh() { const y = $('gSlots').scrollTop; renderMenu(); $('gSlots').scrollTop = y; renderSpec(); renderBattery(); scheduleTest(); }
  const show = () => { renderMenu(); $('gSlots').scrollTop = 0; };

  $('garage').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.charge || d.ad) charge(!!d.ad);
    else if (d.tab) { tab = d.tab; show(); }
    else if (d.g) { group = d.g; opened = SLOTS.find(s => s.group === group).key; show(); }
    else if (d.fix) { [group, opened] = d.fix.split('.'); tab = 'parts'; renderMenu(); $('gSlots').querySelector('[aria-expanded=true]').scrollIntoView({ block: 'start' }); }
    else if (d.slot) { const y = $('gSlots').scrollTop; opened = opened === d.slot ? '' : d.slot; renderMenu(); $('gSlots').scrollTop = y; if (opened) $('gSlots').querySelector('[aria-expanded=true]').scrollIntoView({ block: 'nearest' }); }
    else if (b.getAttribute('aria-disabled') === 'true') return;
    else if (d.preset) { draft = normalizeKit(KIT_PRESETS[+d.preset].kit); refresh(); }
    else if (d.id) { draft[opened] = d.id; refresh(); }
  });
  function open() {
    races = getRaces(); onOpen();
    applied = normalizeKit(getKit()); draft = { ...applied };
    tab = KIT_PRESETS.some(p => sameKit(applied, normalizeKit(p.kit))) ? 'preset' : 'parts'; group = 'power'; opened = 'motor';
    const c = getCourse && getCourse();
    if (c && c.track) { courseTr = c.track; courseName = c.name; } else { courseTr = buildTrack(PRESETS['점프 서킷']); courseName = '점프 서킷'; }
    cache = new Map();
    $('garage').classList.remove('hide'); refresh(); $('gSlots').scrollTop = 0;
  }
  function close() { clearTimeout(testTimer); preview.stop(); $('garage').classList.add('hide'); }
  $('gClose').onclick = close;
  $('gUndo').onclick = () => { draft = { ...applied }; refresh(); };
  $('gApply').onclick = () => { if (!isLegal(deriveSpec(draft))) return; applied = { ...draft }; onApply({ ...draft }); refresh(); };
  return { open, close, isOpen: () => !$('garage').classList.contains('hide') };
}
