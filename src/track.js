// 트랙 기하 (three.js 의존 없음).
// 좌표: x 오른쪽, z 아래(화면 기준). 진행 각도 a: (cos a, sin a). a 가 증가하면 우회전(시계방향).
/* 실제 타미야 재팬컵 주니어 서킷(3레인) 치수. 1 단위 = 27mm.
 *  - 레인 안쪽 폭 115mm · 벽 높이 50mm: 타미야 공식 (tamiya.com 69578)
 *  - 직선 540mm · 코너 중심 반경 540mm(45°): 공식 조립 크기 3060×1440mm 에서 역산해 일치 (69506)
 *  - 벽 두께 5mm → 레인 간격 120mm · 레인체인저 1620mm: 실측/추정 자료 (공식 비공개)
 *  - 슬로프 높이 110mm: 타미야 슬로프 세트 표기값
 *  - 웨이브·레인체인저 형상: 타미야 공식 구성도와 제품 사진에서 잰 값 (자세한 표는 docs 의 설계 문서) */
export const MM = 1 / 27;
export const LANE_PITCH = 120 * MM, WALL_T = 5 * MM, WALL_H = 50 * MM, SLOPE_H = 110 * MM;
export const ROAD_HALF = LANE_PITCH * 1.5 - WALL_T / 2;      // 바깥 벽 안쪽 면
export const CELL = 20;
const STEP = 2;
export const K = Math.PI / 4;

// sign: +1 = 좌코너, -1 = 우코너
export const PIECES = {
  straight: { label: '직선',        len: 20 },
  half:     { label: '반 직선',     len: 10 },
  c45R:     { label: '45° 우코너',  R: 20, ang: K,         sign: -1 },
  c45L:     { label: '45° 좌코너',  R: 20, ang: K,         sign: 1 },
  c90R:     { label: '90° 우코너',  R: 20, ang: 2 * K,     sign: -1 },
  c90L:     { label: '90° 좌코너',  R: 20, ang: 2 * K,     sign: 1 },
  b90R:     { label: '큰 90° 우코너', R: 40, ang: 2 * K,   sign: -1 },
  b90L:     { label: '큰 90° 좌코너', R: 40, ang: 2 * K,   sign: 1 },
  up:       { label: '오르막',      len: 20, dh: SLOPE_H },
  down:     { label: '내리막',      len: 20, dh: -SLOPE_H },
  jump:     { label: '점프',        len: 60 },
  brake:    { label: '브레이크',    len: 20 },
  lane:     { label: '레인체인지',  len: 60 },     // 지나면 한 칸 옆 레인으로 이동 (1→2→3→1)
  wave:     { label: '웨이브',      len: 20, side: 1 },      // 레인 전체가 한쪽으로 한 번 불룩하다(타미야 69575). 롤러가 벽을 문질러 감속 (롤러 마찰이 작을수록 덜 느려짐)
  waveL:    { label: '웨이브(왼쪽)', len: 20, side: -1 },     // 같은 부품을 반대로 끼운 것
};
// 부품을 반대 방향으로 지날 때의 형태 (jump 는 방향성이 있어 null)
export const REVERSE = { straight: 'straight', half: 'half', c45R: 'c45L', c45L: 'c45R', c90R: 'c90L', c90L: 'c90R', b90R: 'b90L', b90L: 'b90R', up: 'down', down: 'up', brake: 'brake', lane: 'lane', wave: 'waveL', waveL: 'wave', jump: null };
export const FLIP = { c45R: 'c45L', c45L: 'c45R', c90R: 'c90L', c90L: 'c90R', b90R: 'b90L', b90L: 'b90R', wave: 'waveL', waveL: 'wave' };

export const JUMP = { rampEnd: 20, gapEnd: 31, height: 3, len: 60 };
/* 웨이브: 타미야 69575 제품 사진을 원근 보정해 잰 값. 한쪽으로 42mm 불룩하고 양 끝 27mm 는 곧다 */
export const WAVE = { amp: 42 * MM, flat: 0.05 };
export const isWave = type => type === 'wave' || type === 'waveL';
const waveT = t => Math.max(0, Math.min(1, (t - WAVE.flat) / (1 - 2 * WAVE.flat)));
/** 웨이브 중심선의 옆 이동량 (t: 0~1, + = 진행 방향 오른쪽). 양 끝에서 위치·기울기가 0 → 앞뒤 부품과 매끄럽게 이어진다 */
const waveOff = (type, t) => PIECES[type].side * WAVE.amp * (0.5 - 0.5 * Math.cos(2 * Math.PI * waveT(t)));
/** 웨이브 구간에서 차가 실제로 향하는 방향의 기울기 (d옆이동 / d진행). 차 모델을 물결 따라 틀어 줄 때 쓴다 */
export const waveSlope = (type, u) => PIECES[type].side * WAVE.amp * Math.PI * Math.sin(2 * Math.PI * waveT(u / PIECES[type].len)) / (PIECES[type].len * (1 - 2 * WAVE.flat));

function heightAt(type, u, len, h0) {
  const def = PIECES[type];
  if (def.dh) return h0 + def.dh * (0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, u / len)));
  if (type === 'jump') {
    if (u <= JUMP.rampEnd + 1e-6) return h0 + JUMP.height * (u / JUMP.rampEnd);
    if (u < JUMP.gapEnd - 1e-6) return NaN;
    return h0 + JUMP.height * (1 - (u - JUMP.gapEnd) / (JUMP.len - JUMP.gapEnd));
  }
  return h0;
}

// 한 부품을 (x,z,a,h) 에서 출발해 걸어간다.
export function stepPiece(type, x, z, a, h) {
  const def = PIECES[type], curve = !!def.R;
  const len = curve ? def.R * def.ang : def.len;
  const n = Math.max(1, Math.round(len / (isWave(type) ? STEP / 2 : STEP)));     // 웨이브는 곡선이 촘촘해서 잘게 나눈다
  const dx = Math.cos(a), dz = Math.sin(a);
  const nrm = def.sign > 0 ? [Math.sin(a), -Math.cos(a)] : [-Math.sin(a), Math.cos(a)];
  const samples = [];
  for (let k = 0; k < n; k++) {
    const u = len * k / n;
    let px, pz, tx, tz;
    if (curve) {
      const phi = u / def.R, sn = Math.sin(phi), cs = Math.cos(phi);
      px = x + def.R * (sn * dx + (1 - cs) * nrm[0]); pz = z + def.R * (sn * dz + (1 - cs) * nrm[1]);
      tx = cs * dx + sn * nrm[0]; tz = cs * dz + sn * nrm[1];
    } else if (isWave(type)) {              // 단면은 진행 방향에 수직 그대로 두고 옆(nrm)으로 밀기만 한다 → 벽·노면이 접히지 않는다
      const o = waveOff(type, u / len);
      px = x + dx * u + nrm[0] * o; pz = z + dz * u + nrm[1] * o; tx = dx; tz = dz;
    } else { px = x + dx * u; pz = z + dz * u; tx = dx; tz = dz; }
    samples.push({ x: px, z: pz, h: heightAt(type, u, len, h), tx, tz, R: curve ? def.R : 0, sign: curve ? def.sign : 0, br: type === 'brake' ? 1 : 0, u });
  }
  let ex, ez, ea;
  if (curve) {
    const sn = Math.sin(def.ang), cs = Math.cos(def.ang);
    ex = x + def.R * (sn * dx + (1 - cs) * nrm[0]); ez = z + def.R * (sn * dz + (1 - cs) * nrm[1]);
    ea = a - def.sign * def.ang;
  } else { ex = x + dx * len; ez = z + dz * len; ea = a; }
  return { samples, len, end: { x: ex, z: ez, a: ea, h: h + (def.dh || 0) } };
}

export function buildTrack(seq) {
  const X = [], Z = [], H = [], DX = [], DZ = [], RAD = [], SG = [], BR = [], PI = [], S = [], pieceStart = [], lc = [];
  let x = 0, z = 0, a = 0, h = 0, s = 0;
  seq.forEach((type, pi) => {
    pieceStart.push(s);
    const r = stepPiece(type, x, z, a, h);
    for (const p of r.samples) {
      X.push(p.x); Z.push(p.z); H.push(p.h); DX.push(p.tx); DZ.push(p.tz); RAD.push(p.R); SG.push(p.sign); BR.push(p.br); PI.push(pi); S.push(s + p.u);
    }
    if (type === 'lane') lc.push({ s0: s, s1: s + r.len });          // 레인체인지 구간 (진행 거리)
    x = r.end.x; z = r.end.z; a = r.end.a; h = r.end.h; s += r.len;
  });
  const n = X.length;
  const da = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  const closed = seq.length >= 4 && Math.hypot(x, z) < 0.05 && da < 1e-4 && Math.abs(h) < 1e-6;
  return { seq: seq.slice(), n, X, Z, H, DX, DZ, RAD, SG, BR, PI, S, Ltot: s, pieceStart, lc, closed, overlap: false, end: { x, z, a, h } };
}

export function findIndex(tr, s) {
  let lo = 0, hi = tr.n - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (tr.S[mid] <= s) lo = mid; else hi = mid - 1; }
  return lo;
}

export function sampleAt(tr, sTot) {
  const L = tr.Ltot, s = ((sTot % L) + L) % L;
  const i = findIndex(tr, s), j = (i + 1) % tr.n;
  const s0 = tr.S[i], s1 = i + 1 < tr.n ? tr.S[i + 1] : L, t = (s - s0) / Math.max(1e-9, s1 - s0);
  const x = tr.X[i] + (tr.X[j] - tr.X[i]) * t, z = tr.Z[i] + (tr.Z[j] - tr.Z[i]) * t;
  let tx = tr.DX[i] + (tr.DX[j] - tr.DX[i]) * t, tz = tr.DZ[i] + (tr.DZ[j] - tr.DZ[i]) * t;
  const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
  const hi = tr.H[i], hj = tr.H[j];
  const h = (isNaN(hi) || isNaN(hj)) ? NaN : hi + (hj - hi) * t;
  const slope = (isNaN(hi) || isNaN(hj)) ? 0 : (hj - hi) / Math.max(1e-9, s1 - s0);
  return { i, x, z, tx, tz, h, slope, R: tr.RAD[i], sign: tr.SG[i], brake: tr.BR[i], piece: tr.PI[i], s };
}
export const groundH = (tr, s) => sampleAt(tr, s).h;

// 추천 코스 (닫힌 루프): 쉬운 순서. 팔레트 부품(직선·45°코너·오르막·내리막·점프·레인체인지)만으로 만들 수 있고, 모두 레인체인지가 1개 들어 있다.
// 각 코스는 "반쪽(H)"을 두 번 이은 형태(180° 회전 대칭)라 항상 닫힌다. 레인체인지는 직선 2개(길이 40)와 같은 길이라서 두 번째 반쪽에서는 직선 2개로 바꿔 한 바퀴에 1번만 지나게 한다
// → 레인이 한 바퀴마다 한 칸씩 옮겨 가서, 3랩이면 3개 레인을 정확히 한 번씩 돈다.
const S = 'straight', L = 'c45L', R = 'c45R', U = 'up', D = 'down', J = 'jump', LC = 'lane', W = 'wave', HF = 'half';
const twice = h => [...h, ...h.flatMap(x => (x === LC ? [S, S, S] : [x]))];
export const PRESETS = {
  '입문 오벌':     twice([S, S, S, LC, S, S, L, L, L, L]),
  '점프 서킷':     twice([S, L, L, U, S, S, LC, S, D, J, L, L]),
  '슬로프 챌린지': twice([S, L, L, L, U, U, S, LC, S, D, L, D]),
  '지그재그':      twice([S, S, LC, S, R, L, L, L, S, L, S, L]),
  '헤어핀':        twice([S, S, LC, S, S, L, R, S, S, L, L, L, L, S, R, L]),
  '챔피언 서킷':   twice([S, S, LC, S, U, L, L, L, J, R, D, S, L, R, L, L]),
  /* 2026년 윈터컵: Pimentoso 트랙 에디터 코스(BFFEML)를 부품 연결점으로 순서를 복원해 옮긴 것.
   * 8자 코스 — 오르막 1단(높이 5)으로 올라간 고가 구간이 아래 코스를 넘어간다. 레인체인저(162cm)=레인체인지+직선, 뱅크 연결부(28cm)=반 직선, 웨이브 5개 */
  '2026년 윈터컵 코스': [S, R, R, R, R, LC, S, W, HF, R, R, R, R, HF, L, L, L, L, R, R, U, S, S, S, R, R, S, S, D, S, S, W, R, R, R, R, LC, S, L, L, W, L, L, U, S, S, S, W, L, L, L, L, S, S, S, S, L, L, S, D, S, L, L, S],
};
// 난이도(★ 개수): 시뮬레이션에서 모터·타이어 12조합이 낸 평균 코스아웃 수를 기준으로 정함
export const PRESET_LEVEL = { '입문 오벌': 1, '점프 서킷': 2, '슬로프 챌린지': 2, '지그재그': 3, '헤어핀': 4, '챔피언 서킷': 5, '2026년 윈터컵 코스': 5 };
