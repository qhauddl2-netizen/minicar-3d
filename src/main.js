import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PIECES, PRESETS, PRESET_LEVEL, ROAD_HALF, WALL_H, WALL_T, MM, K, FLIP, buildTrack, sampleAt, waveSlope, isWave } from './track.js';
import { mod8, rot, pinfo, endPos, worldPts, collides, neighborsOf, openConns, allConns, match, poseForAttach, traverse, newId, setIdBase, layoutFromSeq } from './layout.js';
import { TIME_SCALE, CRASH_TIME, MOTORS, TIRES, makeCar, laneLatAt, laneLiftAt, LANE_LAT, BRIDGE_H, WALL } from './sim.js';
import { backend, courseKey, rng, setSeedCourses, FIXED_ROOM } from './backend.js';
import { KIT_PRESETS, DEFAULT_KIT, normalizeKit, encodeKit, deriveSpec, lockKit, unlocksAt, nextUnlock, GARAGE_UNLOCK } from './parts.js';
import { laneChangerMesh } from './lanechanger.js';
import { createGarage } from './garage.js';
import { COUNT, readyState, greenDelay, botReaction, judge, readGo, readBatt, readFalse, nextSeed, setGo, advanceCar } from './start.js';
import { BATT_LOW, CELLS, readBattery, canCharge, charge, settle, quit, addBolt, level, isEmpty } from './battery.js';
import { createTears } from './tears.js';
import { createSparks } from './sparks.js';
import { renderPieceIcons, courseMap } from './pieceicons.js';
import { cellsHtml, boltsHtml, soloHtml, goalText, chargeBtn } from './batteryui.js';
import { planKids, kidAt, kidSpots, recallAt, visitOut } from './kids.js';
import { buildCar, STYLES } from './carmodel.js';
import { createVenue } from './venue.js';
import { createAdBanner } from './adbanner.js';
import { findSignSpot, signClear } from './signspot.js';
import { checkerLogo } from './people.js';
import { createQuality } from './quality.js';
import { firstRain, rainsAround, skyAt } from './weather.js';
import { createRain } from './rain.js';
import { createSpeedLines } from './speedfx.js';
import { createPuffs } from './puffs.js';
import { shaftGeo, shaftMat } from './lightshaft.js';
import { fitDistance, ROOM_EL } from './roomcam.js';
import { createFreeCam } from './freecam.js';
import { createBroadcast, createRecorder } from './broadcast.js';
import { createCaster } from './caster.js';
import { initAudio, pauseAudio, engine, rainSound, beep, sfx, setMuted, isMuted } from './audio.js';
import { isApp, haptic, hapticEnabled, setHaptic, keepAwake, exitApp, bindApp, hasAd, rewardAd } from './platform.js';

const KMH = 0.5;
const LAPS_FIXED = 3;                // 레이스는 항상 3바퀴 (랩 수 선택 없음)
const LANES = LANE_LAT;              // 3레인 (왼쪽 → 오른쪽), 레인 간격 120mm
const DIV_LAT = WALL.DIV_LAT;                 // 레인 칸막이 위치
const GRID = 5, SNAP_R = 38;
const $ = id => document.getElementById(id);
const wrapAngle = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const fmtS = t => fmt(t == null ? t : t / TIME_SCALE);      // 시뮬레이션 시간 → 화면에 보이는 실제 시간
const fmt = t => { if (t == null || !isFinite(t)) return '--'; const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(2).padStart(5, '0')}`; };
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* */ } } };
const hexs = n => '#' + n.toString(16).padStart(6, '0');

/* ====================================================================
 *  렌더러 / 씬
 * ==================================================================== */
const canvas = $('game');
/* 그림자는 차 둘레 네모 범위에서만 계산한다. 범위 끝에서 그림자가 칼로 자른 듯 끊기지 않도록 가장자리로 갈수록 옅게 한다 */
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace('return mix( 1.0, shadow, shadowIntensity );',
  'vec2 shE = min( shadowCoord.xy, 1.0 - shadowCoord.xy ); return mix( 1.0, shadow, shadowIntensity * smoothstep( 0.0, 0.18, min( shE.x, shE.y ) ) );');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.5, 9000);
camera.position.set(80, 140, 120);
const hemi = new THREE.HemisphereLight(0xdff0ff, 0x4a7a3a, 0.7); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2dd, 2.4);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
const SH = 70; Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 300 });
sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.maxPolarAngle = Math.PI / 2.05; controls.minDistance = 15; controls.maxDistance = 900;
controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE }; controls.screenSpacePanning = false;      // 마우스 왼쪽 드래그(화면 이동)는 아래 '시점 조작'에서 직접 처리한다

let quality = null;
function resize() {
  if (quality) quality.resize(); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', () => { resize(); syncView(); }); resize();
/** 방 화면: 패널이 가린 만큼 화면 중심을 옮겨, 트랙이 보이는 영역의 한가운데에 오게 한다. freeW·freeH 는 가리지 않고 남은 폭과 높이 */
let freeW = innerWidth, freeH = innerHeight;
function syncView() {
  const w = innerWidth, h = innerHeight; let l = 0, r = w, b = h;
  const box = id => { const el = document.getElementById(id); return el && getComputedStyle(el).display !== 'none' ? el.getBoundingClientRect() : null; };
  if (mode === 'build' && V.screen === 'room' && box('editor')) {
    if (matchMedia('(max-width:820px), (max-height:560px)').matches) {
      for (const id of ['mobBottom', 'left', 'right']) { const q = box(id); if (q && q.height) b = Math.min(b, q.top); }
      b = Math.max(b, h * 0.4);
    } else { const q = box('left'), p = box('right'); if (q && q.width) l = q.right; if (p && p.width) r = p.left; if (r - l < w * 0.2) { l = 0; r = w; } }
  }
  freeW = r - l; freeH = b; const x = Math.round((w - r - l) / 2), y = Math.round((h - b) / 2);
  if (x || y) camera.setViewOffset(w, h, x, y, w, h); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}

/* ====================================================================
 *  텍스처 / 재질
 * ==================================================================== */
const maxAniso = renderer.capabilities.getMaxAnisotropy();
function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const roadTex = canvasTex(1024, 1024, (g, w, h) => {      // 타미야 코스: 무광 플라스틱 (색은 부품별 vertexColor) + 레인마다 타이어 자국과 잔 흠집
  g.fillStyle = '#f8f7f5'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},${Math.random() * .045})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  for (const lane of [1 / 6, 3 / 6, 5 / 6]) for (const o of [-.1, .1]) {
    const x = (lane + o) * w; for (let k = 0; k < 26; k++) { const a = x + (Math.random() - .5) * 30; g.strokeStyle = `rgba(35,38,48,${.006 + Math.random() * .016})`; g.lineWidth = 2 + Math.random() * 9; g.beginPath(); g.moveTo(a, 0); g.lineTo(a, h); g.stroke(); }
  }
  for (let i = 0; i < 36; i++) { const x = Math.random() * w, y = Math.random() * h; g.strokeStyle = `rgba(20,25,40,${.025 + Math.random() * .05})`; g.lineWidth = .8 + Math.random(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - .5) * 26, y + (Math.random() - .5) * 170); g.stroke(); }
  const shade = (x0, x1) => { const gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, 'rgba(74,52,60,.2)'); gr.addColorStop(1, 'rgba(74,52,60,0)'); g.fillStyle = gr; g.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), h); };
  shade(0, 38); shade(w, w - 38); for (const f of [1 / 3, 2 / 3]) { shade(w * f + 15, w * f + 48); shade(w * f - 15, w * f - 48); }      // 벽·칸막이 밑에 고이는 그늘
});
/* ---- 야외 경기장 + 낮 / 밤 (방을 만들 때 방장이 고른다) ---- 낮: 햇빛과 구름, 밤: 달빛·별·가로등과 헤드라이트 */
let night = null; const rain = { on: false, k: 0, wet: 0, drop: 0, u: 0 };      // k 흐린 정도 · wet 바닥 물기 · drop 빗줄기 · u 우산을 편 정도
const venue = createVenue(scene, renderer), rainFx = createRain(scene), puffs = createPuffs(scene);
quality = createQuality(renderer, scene, camera, store, lv => { venue.setQuality(lv); rainFx.setQuality(lv); puffs.setQuality(lv); const m = [1024, 2048, 2048][lv]; if (sun.shadow.mapSize.x !== m) { sun.shadow.mapSize.set(m, m); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } quality && quality.setNight(!!night); });
quality.build();
/** 낮·밤과 비에 맞춘 조명. 비가 오면 햇빛이 약해져 그림자가 옅어지고 하늘빛이 고르게 든다 */
const wetC = new THREE.Color();
function lightUp() {
  const on = night, k = rain.k; hemi.color.setHex(on ? 0x7f93dc : 0xfffaf4).lerp(wetC.setHex(on ? 0x8090c0 : 0xdfe8f5), k); hemi.groundColor.setHex(on ? 0x4a3f5a : 0xd2c8cc); hemi.intensity = on ? 0.6 + k * 0.1 : 1.75 + k * 0.15;
  sun.color.setHex(on ? 0xa9c0ff : 0xfff3e2).lerp(wetC.setHex(on ? 0x9fb0dd : 0xe6edf7), k); sun.intensity = on ? 0.8 - k * 0.45 : 2.5 - k * 1.75;
  renderer.toneMappingExposure = on ? 0.75 : 0.95 - k * 0.05; roadMat.roughness = 0.58 - rain.wet * 0.3; plasticMat.roughness = bridgeMat.roughness = 0.5 - rain.wet * 0.26;
}
/* ---- 비 ---- 경기와 상관없이 서버 시각에 따라 내렸다가 서서히 그친다. 관중은 비가 오면 우산을 꺼내 펴고, 그치면 접어 넣는다 */
const rainTest = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? new URLSearchParams(location.search).get('rain') : null, rainT0 = Date.now();      // 개발용 컴퓨터에서만: ?rain=1 늘 비, ?rain=0 늘 맑음, ?rain=20 은 20초 뒤에 40초 동안. 결과에 영향을 주므로 실제 경기에서는 고를 수 없다
const rains = ms => (rainTest == null || rainTest === '' ? rainsAround(ms) : rainTest === '1' ? [[0, 1e15]] : rainTest === '0' ? [] : [[rainT0 + rainTest * 1e3, rainT0 + rainTest * 1e3 + 40e3]]);
/** 날씨 알림: 비가 오기 8초 전과 그친 직후에 한 번씩. 방금 뜬 다른 알림은 읽을 틈(1.4초)을 준다 */
let skySaid = '', enterT = null;      // enterT: 게임에 들어온 때
function tellSky(ms, spans) {
  if (mode !== 'race' || resultShown || replay || msgT > 1.2) return;
  for (const [s, e] of spans) {
    const dry = ms >= e && ms < e + 8e3, id = s + (dry ? 'dry' : 'soon'); if (!dry && !(ms >= s - 8e3 && ms < s - 1e3) || id === skySaid) continue; skySaid = id; caster.say(dry ? 'dry' : 'cloud');
    const kid = dry && kidPlan && kidPlan.visits.some(v => v.t > raceT && recallAt(kidPlan, v) >= v.t);      // 이번 판에 아기가 더 나올 때만 조심하라고 한다
    say(dry ? kid ? '비가 그쳤어요! 아기를 조심하세요 👶' : '비가 그쳤어요!' : '☁️ 곧 비가 와요', dry ? '#ffe28a' : '#a9d8ff');
  }
}
function tickRain(dt) {
  const ms = backend.now(), spans = rains(ms), w = skyAt(ms, mode === 'build' && !rainTest ? firstRain(spans, enterT ??= ms) : spans), u = Math.min(1, Math.max(0, rain.u + (w.umbrella ? dt : -dt) / 2.6));
  for (const [a, b, sec] of [['cloud', 'k', 5], ['wet', 'wet', 5], ['drop', 'drop', 3]]) w[a] = rain[b] + clampN(w[a] - rain[b], -dt / sec, dt / sec);      // 들어오자마자 경기를 시작하면 공통 일정으로 바뀌므로 갑자기 튀지 않게
  if (w.drop > 0.02 && !rain.on && mode !== 'build' && !resultShown && !(kidBack && msgT > 0)) say('☔ 비가 내려요!', '#a9d8ff'); { const was = rain.on; rain.on = w.drop > (rain.on ? 0 : 0.02); if (rain.on && !was && mode === 'race' && !resultShown) caster.say('rain'); }
  tellSky(ms, spans); venue.setBow(w.bow);
  if (u > .3 && rain.u <= .3 && mode === 'race' && !resultShown) caster.say('umbrella');
  if (u !== rain.u) { rain.u = u; venue.people.openUmbrella(u); }
  if (Math.abs(w.cloud - rain.k) > 0.002 || Math.abs(w.wet - rain.wet) > 0.002 || (!w.cloud && rain.k) || (!w.wet && rain.wet)) { rain.k = w.cloud; rain.wet = w.wet; venue.setWet(w.cloud, w.wet); lightUp(); }
  rain.drop = w.drop; rainFx.tick(dt, w.drop); rainSound(w.drop * (mode === 'build' ? (bgmOn ? 0.55 : 0) : 1));
}
/** 이 판에서 비가 오는 구간을 시뮬레이션 초로. green: 출발 신호가 켜지는 서버 시각 (모두 같은 값을 쓴다) */
const wetSpans = green => rains(green).map(r => r.map(t => (t - green) / 1000 * TIME_SCALE));
function setNight(on) {
  on = !!on; if (night === on) return; night = on;
  venue.setNight(on); quality.setNight(on);
  rainFx.setNight(on); puffs.setNight(on); lightUp();
  document.body.classList.toggle('night', on);
  vis.forEach(v => v.setLights(on));
}
/** 코스 점들(월드 좌표)에 맞춰 경기장 크기를 정한다 */
function layoutVenue(points) {
  const b = { x0: -110, x1: 110, z0: -80, z1: 80 }; if (points.length) { b.x0 = b.z0 = 1e9; b.x1 = b.z1 = -1e9; }
  for (const [x, z] of points) { b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z); }
  venue.layout(b);
}

/* 트랙은 모두 속이 찬 닫힌 형태라 겉면만 그린다: 휴대폰에서 그릴 화소가 줄고, 그림자는 뒷면이 드리워 빛 받는 면에 줄무늬(shadow acne)가 생기지 않는다 */
const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, vertexColors: true, roughness: 0.58 });
const plasticMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });     // 벽 · 칸막이 · 옆면
const ghostRoadMat = new THREE.MeshStandardMaterial({ map: roadTex, vertexColors: true, roughness: 0.55, side: THREE.DoubleSide, transparent: true, opacity: 0.72 });
const ghostWallMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide, transparent: true, opacity: 0.72 });
/** 부품 이음새: 가는 선을 도형으로 그리면 멀리서 화소보다 얇아져 깜박인다. 넓은 띠에 부드러운 선 그림을 얹어 멀어지면 옅게 사라지게 한다 */
const seamTex = canvasTex(4, 64, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0.3, 'rgba(70,78,98,0)'); gr.addColorStop(0.47, 'rgba(70,78,98,.5)'); gr.addColorStop(0.53, 'rgba(70,78,98,.5)'); gr.addColorStop(0.7, 'rgba(70,78,98,0)'); g.clearRect(0, 0, w, h); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, false);
const seamMat = new THREE.MeshStandardMaterial({ map: seamTex, roughness: 0.7, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });

/* ====================================================================
 *  스트립 지오메트리
 * ==================================================================== */
const C = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };      // sRGB → 선형
const COL = {
  white: [C(0xf6ecd6), C(0xefe3c9)], red: C(0xe62a35), blue: C(0x2160e0),
  up: C(0xcdeedd), down: C(0xffdcc2), jump: C(0xffe49a), brake: C(0x4a4f6a), 
};
const isCurve = type => /^(c45|c90|b90)/.test(type);
/** 연속된 코너 묶음마다 번호를 매긴다 (직선 사이의 코너 = 한 묶음). 짝수=빨강, 홀수=파랑 */
function curveClusters(seq) {
  const n = seq.length, cl = new Array(n).fill(-1); let c = -1, prev = false;
  seq.forEach((tp, i) => { const cv = isCurve(tp); if (cv && !prev) c++; prev = cv; if (cv) cl[i] = c; });
  if (n > 1 && cl[0] >= 0 && cl[n - 1] >= 0 && cl[n - 1] !== cl[0]) { const last = cl[n - 1]; for (let i = 0; i < n; i++) if (cl[i] === last) cl[i] = cl[0]; }
  return cl;
}
function pieceColor(tr, pi) {
  const type = tr.seq[pi];
  if (isCurve(type)) {
    if (tr.seq.length === 1) return /R$/.test(type) ? COL.blue : COL.red;      // 편집 중 단일 부품: 우코너=파랑, 좌코너=빨강
    const cl = (tr.cluster || (tr.cluster = curveClusters(tr.seq)))[pi];
    return cl % 2 === 0 ? COL.red : COL.blue;
  }
  if (type === 'lane') return COL.white[0];
  if (COL[type]) return COL[type];
  return COL.white[pi % 2];
}
const tintFor = (tr, idx) => pieceColor(tr, tr.PI[idx]);

/** 단면(section)을 트랙 따라 쭉 뽑은 지오메트리.
 *  - 단면이 3점 이상이면 변마다 정점을 따로 둬서 모서리가 각지게(법선 분리) 보이고,
 *  - useTint 면 부품이 바뀌는 지점에서 색이 번지지 않고 칼같이 바뀌도록 행을 한 줄 복제한다. */
function buildStrip(tr, section, swapUV, uvScaleV, useTint, mask) {
  const n = tr.n, crisp = section.length > 2;
  const cols = []; if (crisp) { for (let k = 0; k < section.length - 1; k++) cols.push(section[k], section[k + 1]); } else cols.push(...section);
  const K2 = cols.length, segs = crisp ? section.length - 1 : 1;
  const info = []; let prevIdx = -1;
  for (let i = 0; i <= n; i++) {
    const ci = i < n ? i : n - 1;
    if (useTint && prevIdx >= 0 && i < n && tr.PI[ci] !== tr.PI[prevIdx]) info.push({ i, ci: prevIdx, dup: true });
    info.push({ i, ci, dup: false }); prevIdx = ci;
  }
  const rows = info.length;
  const pos = new Float32Array(rows * K2 * 3), uv = new Float32Array(rows * K2 * 2), col = new Float32Array(rows * K2 * 3);
  const valid = [], skip = [];
  for (let r = 0; r < rows; r++) {
    const i = info[r].i, idx = i % n, last = i === n;
    const h = last ? tr.end.h : tr.H[idx], ok = !isNaN(h); valid.push(ok); skip.push(!!mask && !mask(info[r].ci));
    const dist = last ? tr.Ltot : tr.S[i];
    const tx = last ? Math.cos(tr.end.a) : tr.DX[idx], tz = last ? Math.sin(tr.end.a) : tr.DZ[idx], nx = tz, nz = -tx;
    const bx = last ? tr.end.x : tr.X[idx], bz = last ? tr.end.z : tr.Z[idx];
    const tt = useTint ? tintFor(tr, info[r].ci) : [1, 1, 1];
    for (let k = 0; k < K2; k++) {
      const s = cols[k], o = (r * K2 + k) * 3, q = (r * K2 + k) * 2;
      pos[o] = bx + nx * s.lat; pos[o + 1] = (ok ? h : 0) + s.y; pos[o + 2] = bz + nz * s.lat;
      const v = dist / uvScaleV;
      if (swapUV) { uv[q] = v; uv[q + 1] = s.u; } else { uv[q] = s.u; uv[q + 1] = v; }
      col[o] = tt[0]; col[o + 1] = tt[1]; col[o + 2] = tt[2];
    }
  }
  const index = [];
  for (let r = 0; r < rows - 1; r++) {
    if (info[r].dup || skip[r] || !valid[r] || !valid[r + 1]) continue;      // 복제 행 → 실제 행 사이는 넓이 0 이라 건너뜀 / skip: 마스크 구간 안에서 시작하는 사각형
    for (let sg = 0; sg < segs; sg++) { const a = r * K2 + sg * 2, b = a + 1, c = (r + 1) * K2 + sg * 2, d = c + 1; index.push(a, b, c, b, d, c); }      // 겉면: 단면 진행 방향 × 트랙 진행 방향
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(index); g.computeVertexNormals(); return g;
}
const DIV_H = WALL.DIV_H, DT = WALL_T / 2, BODY_T = WALL.BODY, BV = 0.045;       // 레인 칸막이 높이 (타미야처럼 솟은 벽)
const DIV_SEC = lat => [{ lat: lat + DT, y: 0, u: 0 }, { lat: lat + DT, y: DIV_H, u: 1 }, { lat: lat - DT, y: DIV_H, u: 2 }, { lat: lat - DT, y: 0, u: 3 }];
const WALL_SEC = sg => { const a = [{ lat: sg * ROAD_HALF, y: 0, u: 0 }, { lat: sg * ROAD_HALF, y: WALL_H - BV, u: 1 }, { lat: sg * (ROAD_HALF + BV), y: WALL_H, u: 1.3 }, { lat: sg * (ROAD_HALF + WALL_T - BV), y: WALL_H, u: 1.8 }, { lat: sg * (ROAD_HALF + WALL_T), y: WALL_H - BV, u: 2 }, { lat: sg * (ROAD_HALF + WALL_T), y: -BODY_T, u: 3 }]; return sg > 0 ? a.reverse() : a; };
const LANE_PIECE = tr => i => tr.seq[tr.PI[i]] !== 'lane';           // 레인체인저 구간은 판이 없고 채널(lanechanger.js)만 있다
const roadGeo = tr => buildStrip(tr, [{ lat: ROAD_HALF, y: 0.03, u: 0 }, { lat: -ROAD_HALF, y: 0.03, u: 1 }], false, 16, true, LANE_PIECE(tr));
/** 벽·칸막이·바닥판이 끊기는 자리(점프 공백, 연결 안 된 끝)의 단면 막음 */
function capsGeo(tr) {
  const pos = [], col = [], idx = [], solid = i => i >= 0 && i < tr.n && !isNaN(tr.H[i]) && LANE_PIECE(tr)(i), W = ROAD_HALF, O = W + WALL_T;
  const rects = [[-W, W, -BODY_T, 0.03], [W, O, -BODY_T, WALL_H - BV], [-O, -W, -BODY_T, WALL_H - BV], [DIV_LAT - DT, DIV_LAT + DT, 0.03, DIV_H], [-DIV_LAT - DT, -DIV_LAT + DT, 0.03, DIV_H]];
  const add = (x, y, z, tx, tz, c, front) => { for (const [a, b, y0, y1] of rects) { const o = pos.length / 3; for (const [l, h] of [[a, y0], [a, y1], [b, y1], [b, y0]]) { pos.push(x + tz * l, y + h, z - tx * l); col.push(...c); } idx.push(...(front ? [o, o + 1, o + 2, o, o + 2, o + 3] : [o, o + 2, o + 1, o, o + 3, o + 2])); } };
  for (let i = 0; i < tr.n; i++) {
    if (!solid(i)) continue; const c = tintFor(tr, i), at = f => add(tr.X[i], tr.H[i], tr.Z[i], tr.DX[i], tr.DZ[i], c, f);
    if (!solid(i - 1)) at(true);
    if (i === tr.n - 1) add(tr.end.x, tr.end.h, tr.end.z, Math.cos(tr.end.a), Math.sin(tr.end.a), c, false);
    else if (!solid(i + 1) && isNaN(tr.H[i + 1])) at(false);
  }
  return arraysGeo({ pos, col, idx });
}
function arraysGeo({ pos, col, idx }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** 플라스틱 몸통 전체(벽·칸막이·밑면·레인체인저 지상 채널)를 도형 하나로 합친다 → 그리기 명령 1번. 고가는 따로(차를 가리면 비쳐 보이게) */
function bodyGeos(tr) {
  const mask = LANE_PIECE(tr), O = ROAD_HALF + WALL_T, parts = [WALL_SEC(1), WALL_SEC(-1), DIV_SEC(DIV_LAT), DIV_SEC(-DIV_LAT), [{ lat: -O, y: -BODY_T, u: 0 }, { lat: O, y: -BODY_T, u: 1 }]].map(sec => buildStrip(tr, sec, true, 8, true, mask));
  parts.push(capsGeo(tr)); const over = [];
  for (const { s0, s1 } of tr.lc) {
    const at = t => { const p = samplePt(tr, s0 + (s1 - s0) * t); return { x: p.x, y: isNaN(p.h) ? 0 : p.h, z: p.z, tx: p.tx, tz: p.tz }; };
    const m = laneChangerMesh(at, s1 - s0), tint = k => k.flatMap(v => COL.white[0].map(c => c * v));
    parts.push(arraysGeo({ ...m.ground, col: tint(m.ground.col) })); over.push(arraysGeo({ ...m.bridge, col: tint(m.bridge.col) }));
  }
  const join = a => { a.forEach(g => g.deleteAttribute('uv')); const g = mergeGeometries(a); a.forEach(x => x.dispose()); return g; };
  return { body: join(parts), bridge: over.length ? join(over) : null };
}

/* ====================================================================
 *  완성된 3D 트랙(루프 완성 시) + 소품 : root 그룹
 * ==================================================================== */
const root = new THREE.Group(); scene.add(root);
const trackGroup = new THREE.Group(); root.add(trackGroup);
const pillars = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.62, 1, 10), new THREE.MeshStandardMaterial({ color: 0xeadfc8, roughness: .7 }), 700);
pillars.castShadow = true; pillars.count = 0; root.add(pillars);
const gate = new THREE.Group(); root.add(gate); gate.visible = false;

/* ---- 트랙 옆 현수막: "글로벌 유리 동탄점" ---- */
const sign = createAdBanner('글로벌 유리 동탄점', maxAniso); root.add(sign); sign.visible = false;
let signSpot = null;       // 트랙 좌표계에서 간판 자리 {x, z, yaw}
function showSign(at) { sign.visible = !!at; if (at) { sign.position.set(at.x, at.y, at.z); sign.rotation.y = at.yaw; } }
{
  const pm = new THREE.MeshStandardMaterial({ color: 0x7a4fe0, roughness: .45 });
  for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.2, 11, 1.2), pm); p.position.set(sx * (ROAD_HALF + 1.6), 5.5, 0); p.castShadow = true; gate.add(p); }
  const banner = canvasTex(512, 96, (g, w, h) => {
    g.fillStyle = '#7a4fe0'; g.fillRect(0, 0, w, h); checkerLogo(g, 54, h / 2, 17, '#ffffff'); checkerLogo(g, w - 54, h / 2, 17, '#ffffff');
    g.fillStyle = '#fff'; g.font = 'italic 800 50px "Noto Sans KR",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('START / GOAL', w / 2, h / 2 + 2);
  }, false);
  const bm = new THREE.MeshStandardMaterial({ map: banner });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF * 2 + 4, 3.2, 1), [pm, pm, pm, pm, bm, bm]);
  bar.position.set(0, 11, 0); bar.castShadow = true; gate.add(bar);
  const checker = canvasTex(128, 32, (g, w, h) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * w / 16, y * h / 4, w / 16, h / 4); } }, false);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, 3), new THREE.MeshBasicMaterial({ map: checker }));
  line.rotation.x = -Math.PI / 2; line.position.y = 0.08; gate.add(line);
}
function clearGroup(g) { while (g.children.length) { const c = g.children.pop(); c.geometry && c.geometry.dispose(); } }

let track = null;     // 완성된 트랙 데이터 (loop.track)
/** sampleAt 은 마지막 샘플과 첫 샘플 사이를 보간해서(루프 가정) 마지막 샘플 이후 구간이 시작점 쪽으로 되감긴다.
 *  마지막 샘플을 넘어가면 접선 방향으로 연장해서 부품 끝(s1)까지 정확히 가도록 한다. */
function samplePt(tr, s) {
  const sLast = tr.S[tr.n - 1];
  if (s <= sLast) return sampleAt(tr, s);
  const p = sampleAt(tr, sLast), d = s - sLast;
  return { ...p, x: p.x + p.tx * d, z: p.z + p.tz * d };
}
/** 고가 도로 재질: 따라가는 차가 고가 아래 지상 레인을 지날 때만 반투명 (차가 가려지지 않게) */
const bridgeMat = plasticMat.clone(); bridgeMat.transparent = true;

/** 트랙을 따라가는 띠 모양 장식(이음새·스티커). bands: [[s0,s1],…] */
function bandsGeo(tr, bands, lat0, lat1, y, vScale) {
  const pos = [], uv = [], idx = [];
  for (const [s0, s1] of bands) {
    const m = Math.max(1, Math.ceil((s1 - s0) / 3)), base = pos.length / 3; let ok = true;
    for (let j = 0; j <= m; j++) {
      const p = sampleAt(tr, s0 + (s1 - s0) * j / m); if (isNaN(p.h)) { ok = false; break; }
      const nx = p.tz, nz = -p.tx, v = (s1 - s0) * j / m / vScale;
      pos.push(p.x + nx * lat0, p.h + y, p.z + nz * lat0, p.x + nx * lat1, p.h + y, p.z + nz * lat1); uv.push(0, v, 4, v);
    }
    if (!ok) { pos.length = base * 3; uv.length = base * 2; continue; }
    for (let j = 0; j < m; j++) { const a = base + j * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function buildBuiltMesh(tr) {
  clearGroup(trackGroup);
  const { body, bridge } = bodyGeos(tr), add = (geo, mat, cast) => { const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.castShadow = cast; trackGroup.add(m); return m; };
  add(roadGeo(tr), roadMat, false); add(body, plasticMat, true); if (bridge) add(bridge, bridgeMat, true);
  // 부품 이음새 (레인체인저 앞뒤 포함)
  add(bandsGeo(tr, tr.pieceStart.map(s => [s - 0.4, s + 0.4]), ROAD_HALF, -ROAD_HALF, 0.05, 0.8), seamMat, false);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  let pc = 0;
  // 고가가 아래 코스를 넘어가는 곳(8자 코스)에서는 아래 도로 위에 기둥을 세우지 않는다
  const onLowerRoad = (x, z, h) => { for (let j = 0; j < tr.n; j++) { const hj = tr.H[j]; if (!isNaN(hj) && hj < h - 2 && Math.hypot(tr.X[j] - x, tr.Z[j] - z) < ROAD_HALF + 2) return true; } return false; };
  for (let i = 0; i < tr.n && pc < 690; i += 4) {
    const h = tr.H[i]; if (isNaN(h) || h < 1.2) continue;
    for (const sg of [-1, 1]) {
      const x = tr.X[i] + tr.DZ[i] * sg * 4.5, z = tr.Z[i] - tr.DX[i] * sg * 4.5;
      if (onLowerRoad(x, z, h)) continue;
      sc.set(1, h - BODY_T, 1); ps.set(x, (h - BODY_T) / 2, z); m4.compose(ps, q, sc); pillars.setMatrixAt(pc++, m4);
    }
  }
  pillars.count = pc; pillars.instanceMatrix.needsUpdate = true;
  gate.visible = true; gate.position.set(tr.X[0], 0, tr.Z[0]); gate.rotation.y = Math.atan2(tr.DX[0], tr.DZ[0]);
}

/* ====================================================================
 *  편집용 평면 부품 (조립 중 표시)
 * ==================================================================== */
const flatCache = {};
function flatGeo(type) {
  if (flatCache[type]) return flatCache[type];
  const tr = buildTrack([type]);
  if (!(type === 'up' || type === 'down' || type === 'jump')) { tr.H = tr.H.map(h => (isNaN(h) ? NaN : 0)); tr.end = { ...tr.end, h: 0 }; }     // 경사 부품만 편집 중에도 경사로 그린다 (기준 높이는 그룹 위치로)
  return (flatCache[type] = {
    samp: { n: tr.n, X: tr.X, Z: tr.Z, DX: tr.DX, DZ: tr.DZ, H: tr.H.slice() },
    road: type === 'lane' ? null : roadGeo(tr), ...bodyGeos(tr),
    hi: buildStrip(tr, [{ lat: ROAD_HALF + 0.9, y: 0.4, u: 0 }, { lat: -(ROAD_HALF + 0.9), y: 0.4, u: 1 }], false, 16, false),
  });
}
const pierGeo = new THREE.CylinderGeometry(0.9, 1.1, 1, 10), pierMat = new THREE.MeshStandardMaterial({ color: 0x8c98b8, roughness: .7 });
function makePieceGroup(type, ghost = false) {
  const g = flatGeo(type), grp = new THREE.Group();
  const add = (geo, mat, cast) => { if (!geo) return; const m = new THREE.Mesh(geo, mat); m.receiveShadow = !ghost; m.castShadow = cast && !ghost; grp.add(m); };
  add(g.road, ghost ? ghostRoadMat : roadMat, false); add(g.body, ghost ? ghostWallMat : plasticMat, true); add(g.bridge, ghost ? ghostWallMat : plasticMat, true);
  return grp;
}
function poseGroup(grp, p, y = 0) { grp.position.set(p.x, y, p.z); grp.rotation.y = -p.k * K; }

/* ---- 편집 중 높이: 이어진 조각끼리 끝점 높이가 연속되도록 기준 높이를 전파한다 (덩어리마다 가장 낮은 곳이 0) ---- */
const pieceY = new Map();                                       // id -> 조각 시작점 높이
const DH = type => (type === 'up' ? PIECES.up.dh : type === 'down' ? PIECES.down.dh : 0);
function computePieceHeights() {
  pieceY.clear();
  const byId = new Map(pieces.map(p => [p.id, p])), all = allConns(pieces), by = new Map();
  all.forEach(c => { if (!by.has(c.pid)) by.set(c.pid, []); by.get(c.pid).push(c); });
  for (const root of pieces) {
    if (pieceY.has(root.id)) continue;
    const comp = [root]; pieceY.set(root.id, 0);
    for (let i = 0; i < comp.length; i++) {
      const p = comp[i], y0 = pieceY.get(p.id);
      for (const c of by.get(p.id) || []) {
        const nb = all.find(o => match(c, o)); if (!nb || pieceY.has(nb.pid)) continue;
        const q = byId.get(nb.pid), H = c.w === 'S' ? y0 : y0 + DH(p.type);
        pieceY.set(q.id, nb.w === 'S' ? H : H - DH(q.type)); comp.push(q);
      }
    }
    let mn = Infinity; comp.forEach(p => { const y = pieceY.get(p.id); mn = Math.min(mn, y, y + DH(p.type)); });
    comp.forEach(p => pieceY.set(p.id, pieceY.get(p.id) - mn));
  }
}
const connHeight = c => { const p = pieces.find(q => q.id === c.pid); return (pieceY.get(c.pid) || 0) + (c.w === 'E' && p ? DH(p.type) : 0); };
function updatePiers(o, p) {                                    // 높은 구간 아래 받침 기둥
  for (let i = o.grp.children.length - 1; i >= 0; i--) if (o.grp.children[i].userData.pier) o.grp.remove(o.grp.children[i]);
  const y0 = pieceY.get(p.id) || 0, g = flatGeo(p.type).samp;
  for (const f of [0.1, 0.9]) {
    const i = Math.round(f * (g.n - 1)), h = g.H[i]; if (isNaN(h)) continue;
    const top = y0 + h; if (top < 1.2) continue;
    const nx = g.DZ[i], nz = -g.DX[i];
    for (const s of [-4.5, 4.5]) {
      const [wx, wz] = rot(p.k, g.X[i] + nx * s, g.Z[i] + nz * s);           // 고가 교차: 아래 지나는 다른 부품 위에는 기둥을 세우지 않는다
      if (pieces.some(q => q.id !== p.id && (pieceY.get(q.id) || 0) + Math.max(0, DH(q.type)) < top - 2 && worldPts(q).some(w => Math.hypot(w.x - p.x - wx, w.z - p.z - wz) < ROAD_HALF + 2))) continue;
      const mesh = new THREE.Mesh(pierGeo, pierMat); mesh.userData.pier = true; mesh.scale.set(1, top - BODY_T, 1);
      mesh.position.set(g.X[i] + nx * s, (top - BODY_T) / 2 - y0, g.Z[i] + nz * s); mesh.castShadow = true; o.grp.add(mesh);
    }
  }
}

const layoutGroup = new THREE.Group(); scene.add(layoutGroup);
const pieceGroups = new Map();          // id -> {grp,type}
const markerGroup = new THREE.Group(); scene.add(markerGroup);
const hiMat = new THREE.MeshBasicMaterial({ color: 0x22d3c5, transparent: true, opacity: 0.5, depthTest: false, side: THREE.DoubleSide });
const selMesh = new THREE.Mesh(new THREE.BufferGeometry(), hiMat); selMesh.renderOrder = 10; selMesh.visible = false; scene.add(selMesh);
const ghostHiMat = new THREE.MeshBasicMaterial({ color: 0x35d07f, transparent: true, opacity: 0.45, depthTest: false, side: THREE.DoubleSide });
const ghostRoot = new THREE.Group(); scene.add(ghostRoot);
const ghostHi = new THREE.Mesh(new THREE.BufferGeometry(), ghostHiMat); ghostHi.renderOrder = 11; scene.add(ghostHi);
ghostRoot.visible = ghostHi.visible = false;
let ghostType = null;

const arrowMat = new THREE.MeshStandardMaterial({ color: 0xff8a1a, emissive: 0xff8a1a, emissiveIntensity: .6 });
const arrowGeo = { shaft: new THREE.BoxGeometry(2, 1, 7), head: new THREE.ConeGeometry(3.2, 5, 4) };
function arrowMesh() {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(arrowGeo.shaft, arrowMat); shaft.position.z = -1;
  const head = new THREE.Mesh(arrowGeo.head, arrowMat); head.rotation.x = Math.PI / 2; head.position.z = 4.5;
  g.add(shaft, head); return g;
}

/* ====================================================================
 *  편집 상태
 * ==================================================================== */
let pieces = [];
let loop = { valid: false, reason: 'empty' };
const E = { armed: null, rot: 0, flipAttach: false, ghost: null, selId: null, drag: null, mouse: null, anchor: null, anchorMode: false, anchorPx: null, lastPx: null, hist: [], hi: -1 };
let mode = 'build';
/** 화면 상태: home(방 목록) | room(방). role: host(트랙 커스텀 가능) | guest(보기 전용) */
const V = { screen: 'home', role: null, code: null, spin: false };
const isFixedRoom = () => V.screen === 'room' && V.code === FIXED_ROOM.code;        // 고정 방: 코스(윈터컵) 편집 불가
const canEdit = () => mode === 'build' && V.screen === 'room' && V.role === 'host' && !isFixedRoom();
const cloneP = p => ({ id: p.id, type: p.type, x: p.x, z: p.z, k: p.k });

/** 예전 저장 코스(레인체인지 108cm): 실제 크기(162cm)가 되도록 바로 옆 직선 하나를 흡수한다. 옆에 직선이 없으면 그대로 두고 직접 고치게 한다 */
function migrateLanes(ps) {
  const at = (p, u) => { const [x, z] = rot(p.k, u, 0); return { x: p.x + x, z: p.z + z }; }, near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < 0.6;
  let out = ps.slice();
  for (const l of ps.filter(p => p.type === 'lane')) {
    const mid = u => at(l, u), st = u => out.find(q => (q.type === 'straight' || q.type === 'brake') && near(at(q, 10), mid(u)) && mod8(q.k - l.k) % 4 === 0);
    const after = st(50), before = after ? null : st(-10), hit = after || before; if (!hit) continue;
    out = out.filter(q => q !== hit).map(q => (q !== l || after ? q : { ...l, ...at(l, -20) }));
  }
  return out;
}
function loadInitial() {
  let saved = store.get('mini4wd.layout3', null);
  if (!saved) { const old = store.get('mini4wd.layout2', null); if (Array.isArray(old)) saved = migrateLanes(old); }      // 예전 저장본(layout2)은 지우지 않는다
  if (Array.isArray(saved) && saved.length && saved.every(p => PIECES[p.type] && Number.isFinite(p.x))) { setIdBase(Math.max(...saved.map(p => p.id)) + 1); return saved.map(p => (p.type === 'brake' ? { ...p, type: 'straight' } : p)); }     // 브레이크는 없앴으므로 예전 저장 코스의 브레이크는 같은 길이의 직선으로
  return layoutFromSeq(PRESETS['점프 서킷']);
}
let toastT = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.remove('hide'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hide'), 1800); }

function pushHist() { E.hist = E.hist.slice(0, E.hi + 1); E.hist.push(JSON.stringify(pieces)); if (E.hist.length > 80) E.hist.shift(); E.hi = E.hist.length - 1; }
function undo(d) { const n = E.hi + d; if (n < 0 || n >= E.hist.length) return; E.hi = n; pieces = JSON.parse(E.hist[n]); E.selId = null; E.anchorMode = false; recompute(); }

const selected = () => pieces.find(p => p.id === E.selId) || null;

function syncPieceGroups() {
  computePieceHeights();
  const ids = new Set(pieces.map(p => p.id));
  for (const [id, o] of pieceGroups) if (!ids.has(id)) { layoutGroup.remove(o.grp); pieceGroups.delete(id); }
  for (const p of pieces) {
    let o = pieceGroups.get(p.id);
    if (!o || o.type !== p.type) { if (o) layoutGroup.remove(o.grp); o = { grp: makePieceGroup(p.type), type: p.type }; pieceGroups.set(p.id, o); layoutGroup.add(o.grp); }
    poseGroup(o.grp, p, pieceY.get(p.id) || 0); updatePiers(o, p);
  }
}

function updateMarkers() {
  while (markerGroup.children.length) markerGroup.remove(markerGroup.children[0]);
  if (!canEdit()) return;
  for (const c of openConns(pieces, E.drag && E.drag.moved ? E.drag.id : null)) {
    const a = arrowMesh(); a.scale.setScalar(0.7);
    a.position.set(c.x, connHeight(c) + 1.2, c.z); a.rotation.y = Math.atan2(Math.cos(c.d * K), Math.sin(c.d * K)); markerGroup.add(a);
  }
}

function updateSelection() {
  const p = selected();
  if (!p || !canEdit()) { selMesh.visible = false; return; }
  selMesh.geometry = flatGeo(p.type).hi; poseGroup(selMesh, p, pieceY.get(p.id) || 0); selMesh.visible = true;
}

function applyBuilt() {
  const showBuilt = loop.valid && !(E.drag && E.drag.moved);
  layoutGroup.visible = !showBuilt && mode === 'build';
  if (showBuilt) {
    track = loop.track; buildBuiltMesh(track);
    root.position.set(loop.startPose.x, 0, loop.startPose.z); root.rotation.y = -loop.startPose.k * K;
    signSpot = findSignSpot(track, kidSpots(track)) || findSignSpot(track);      // 아기가 다닐 수 있는 길을 모두 비켜선다. 그런 자리가 없으면 경기 시작 때 이번 판의 길만 다시 피한다
    showSign(signSpot);
    root.updateMatrixWorld(); const wp = new THREE.Vector3(); layoutVenue(track.X.map((x, i) => { root.localToWorld(wp.set(x, 0, track.Z[i])); return [wp.x, wp.z]; }));
  } else {
    clearGroup(trackGroup); pillars.count = 0; gate.visible = false; sign.visible = false; signSpot = null;
    root.position.set(0, 0, 0); root.rotation.y = 0;
    layoutVenue(pieces.flatMap(p => worldPts(p).map(q => [q.x, q.z])));
    track = null;
  }
}

const REASONS = {
  empty: '부품을 골라 코스를 만들어 보세요.', few: '부품이 4개 이상 필요해요.',
  ambiguous: '한 지점에 부품 끝이 3개 이상 만나요.', branch: '코스가 하나의 고리로 이어지지 않아요.',
  jumpdir: '점프 방향이 통일되지 않아요. 점프를 회전(Z/X)시켜 같은 방향으로 맞춰 주세요.',
};
let statusKey = null, popTimer = 0;
/** 화면 가운데 레이어 팝업: 코스 상태 문구 등. 클릭을 가리지 않고 잠시 뒤 사라진다. */
function showCenterPop(ok, title, sub) {
  const el = $('statusPop');
  el.className = 'show ' + (ok ? 'ok' : 'bad');
  el.innerHTML = `<div class="pt">${ok ? '✔' : '✖'} ${title}</div>${sub ? `<div class="ps">${sub}</div>` : ''}`;
  clearTimeout(popTimer); popTimer = setTimeout(() => { el.className = 'hide'; }, 2600);
}
function hideCenterPop() { clearTimeout(popTimer); $('statusPop').className = 'hide'; }
function updateStatus() {
  let ok = false, title = '', sub = '', key = '';
  const ups = pieces.filter(p => p.type === 'up').length, downs = pieces.filter(p => p.type === 'down').length;
  if (loop.valid) { ok = true; key = 'ok'; title = '코스 완성!'; sub = `${pieces.length}개 · ${loop.track.Ltot.toFixed(0)}m — 레이스를 시작할 수 있어요.`; }
  else if (loop.reason === 'open') { key = 'open'; title = `열린 끝이 ${loop.open}개 있어요`; sub = '주황 화살표 위치에 부품을 이어 붙여 닫아 주세요.'; }
  else if (loop.reason === 'height') { key = 'height'; title = `오르막/내리막 개수가 달라요 (${ups}/${downs})`; sub = '오르막과 내리막의 수를 같게 맞춰 주세요.'; }
  else { key = loop.reason || 'none'; title = REASONS[loop.reason] || ''; }
  $('startBtn').disabled = !ok; $('mtRight').classList.toggle('ready', ok && V.role === 'host');       // 코스가 완성되면 '방 정보' 탭에 초록 점
  // 상태가 바뀔 때만 한 번 띄운다 (부품을 놓을 때마다 뜨지 않게). 방장이 편집 중일 때만.
  if (!(V.screen === 'room' && V.role === 'host')) { statusKey = null; hideCenterPop(); return; }
  if (statusKey !== null && key !== statusKey && title) showCenterPop(ok, title, sub);
  statusKey = key;
}
function updateToolUI() {
  [...$('pal').children].forEach(b => b.classList.toggle('on', b.dataset.type === palType(E.armed)));
  const sel = selected();
  const mob = matchMedia('(max-width:820px), (max-height:560px)').matches;
  $('modeInfo').textContent = mob
    ? (E.armed ? `배치 중: ${PIECES[E.armed].label} — 놓을 곳을 탭하세요`
      : sel ? `선택됨: ${PIECES[sel.type].label} — 끌어서 옮길 수 있어요` : '')
    : E.armed ? `배치 중: ${PIECES[E.armed].label} — 클릭으로 놓기 · Z/X 회전 · F 반전 · Esc 취소`
    : sel ? `선택됨: ${PIECES[sel.type].label} — 드래그 이동 · Z/X 회전 · F 반전 · Del 삭제` : '';
  canvas.style.cursor = E.armed ? 'crosshair' : 'default';
}

function recompute(save = true) {
  loop = traverse(pieces);
  syncPieceGroups(); applyBuilt(); updateMarkers(); updateStatus(); updateSelection(); updateToolUI(); updateGhost();
  if (save) store.set('mini4wd.layout3', pieces);
  onLoopChanged();
}
function commit() { pushHist(); recompute(); }

/* ---------------------------------------------------------------- 고스트 / 스냅 */
const snapG = v => Math.round(v / GRID) * GRID;
const candidate = (type, pose) => ({ id: -1, type, x: pose.x, z: pose.z, k: pose.k });
function attachCandidates(type, c) {
  const opts = [{ o: poseForAttach(type, c, false), useEnd: false }, { o: poseForAttach(type, c, true), useEnd: true }];
  if (E.flipAttach) opts.reverse();
  for (const x of opts) if (!collides(candidate(type, x.o), pieces)) return { pose: x.o, valid: true, useEnd: x.useEnd, conn: c };
  return { pose: opts[0].o, valid: false, useEnd: opts[0].useEnd, conn: c };
}
function nearestOpen(m, R) {
  let best = null, bd = R;
  for (const c of openConns(pieces)) { const d = Math.hypot(c.x - m.x, c.z - m.z); if (d < bd) { bd = d; best = c; } }
  return best;
}
function computeGhost() {
  const type = E.armed; if (!type) return null;
  let r = null, snapped = false;
  if (E.anchorMode && E.anchor) { r = attachCandidates(type, E.anchor); snapped = true; }
  else if (E.mouse) {
    const near = pieces.length ? nearestOpen(E.mouse, SNAP_R) : null;
    if (near) { r = attachCandidates(type, near); snapped = true; }
    else { const pose = { x: snapG(E.mouse.x), z: snapG(E.mouse.z), k: mod8(E.rot) }; r = { pose, valid: !collides(candidate(type, pose), pieces) }; }
  }
  return r ? { ...r, snapped, type } : null;
}
function updateGhost() {
  if (!canEdit() || !E.armed) { ghostRoot.visible = ghostHi.visible = false; E.ghost = null; return; }
  const g = computeGhost(); E.ghost = g;
  if (!g) { ghostRoot.visible = ghostHi.visible = false; return; }
  if (ghostType !== g.type) { while (ghostRoot.children.length) ghostRoot.remove(ghostRoot.children[0]); ghostRoot.add(makePieceGroup(g.type, true)); ghostType = g.type; ghostHi.geometry = flatGeo(g.type).hi; }
  let gy = 0; if (g.snapped && g.conn) { const H = connHeight(g.conn); gy = g.useEnd ? H - DH(g.type) : H; }     // 붙는 끝점의 높이에 맞춤
  poseGroup(ghostRoot, g.pose, gy); poseGroup(ghostHi, g.pose, gy);
  ghostHiMat.color.setHex(g.valid ? 0x35d07f : 0xff4d4d);
  ghostRoot.visible = ghostHi.visible = true;
}
function placeGhost() {
  const g = E.ghost; if (!g) return;
  if (!g.valid) { toast('도로가 겹쳐서 놓을 수 없어요'); return; }
  const p = { id: newId(), type: g.type, x: g.pose.x, z: g.pose.z, k: g.pose.k };
  pieces.push(p); pushHist();
  const opens = openConns(pieces).filter(c => c.pid === p.id);
  E.anchor = opens.find(c => c.w === 'E') || opens[0] || null;
  E.anchorMode = !!E.anchor; E.anchorPx = E.lastPx ? { ...E.lastPx } : null;
  recompute();
}

/* ---------------------------------------------------------------- 선택/이동/회전/삭제 */
const centroid = p => { const w = worldPts(p); let x = 0, z = 0; w.forEach(q => { x += q.x; z += q.z; }); return { x: x / w.length, z: z / w.length }; };
function snapCompat(p, ignoreId) {
  const e = endPos(p);
  const ends = [{ x: p.x, z: p.z, d: mod8(p.k + 4) }, { x: e.x, z: e.z, d: mod8(p.k + pinfo(p.type).endK) }];
  let best = null, bd = 14;
  for (const c of openConns(pieces, ignoreId)) for (const en of ends) {
    const d = Math.hypot(c.x - en.x, c.z - en.z);
    if (d < bd && c.d === mod8(en.d + 4)) { bd = d; best = { dx: c.x - en.x, dz: c.z - en.z }; }
  }
  return best ? { ...p, x: p.x + best.dx, z: p.z + best.dz } : p;
}
function pickPiece(m) {
  let best = null, bd = 9.5;
  for (const p of pieces) for (const q of worldPts(p)) { const d = Math.hypot(q.x - m.x, q.z - m.z); if (d < bd) { bd = d; best = p; } }
  return best;
}
function tryApply(p, np, errMsg) {
  // 회전/반전 직전까지 이어져 있던 이웃과는 겹침 검사를 하지 않는다 (끝이 어긋나 열린 끝으로 남음)
  if (collides(np, pieces, p.id, neighborsOf(p, pieces))) { toast(errMsg); return false; }
  Object.assign(p, { x: np.x, z: np.z, k: np.k, type: np.type }); return true;
}
function rotateSelected(dir) {
  const p = selected(); if (!p) return;
  const c = centroid(p), [rx, rz] = rot(dir, p.x - c.x, p.z - c.z);
  const np = snapCompat({ ...p, x: c.x + rx, z: c.z + rz, k: mod8(p.k + dir) }, p.id);
  if (tryApply(p, np, '회전하면 도로가 겹쳐요')) commit();
}
function flipSelected() {
  const p = selected(); if (!p) return;
  if (!FLIP[p.type]) { toast('이 부품은 좌우반전이 필요 없어요'); return; }
  if (tryApply(p, { ...p, type: FLIP[p.type] }, '반전하면 도로가 겹쳐요')) commit();
}
function deleteSelected() {
  const p = selected();
  if (!p) { if (pieces.length) { pieces.pop(); E.anchorMode = false; commit(); } return; }
  pieces = pieces.filter(q => q.id !== p.id); E.selId = null; E.anchorMode = false; commit();
}

/* ---------------------------------------------------------------- 포인터 */
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
function groundPoint(ev) {
  const r = canvas.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), camera);
  return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, z: hit.z } : null;
}
const tch = { ids: new Set(), cam: null, place: null };      // 터치 편집: ids=눌린 손가락, cam=카메라 회전 중, place=배치 대기(탭이면 배치)
canvas.addEventListener('pointerdown', ev => { if (ev.pointerType === 'touch') tch.ids.add(ev.pointerId); }, true);
function rotateCamBy(dx, dy) {
  const off = camera.position.clone().sub(controls.target), sp = new THREE.Spherical().setFromVector3(off);
  sp.theta -= dx * 0.008; sp.phi = clampN(sp.phi - dy * 0.006, 0.06, Math.PI / 2.05);
  camera.position.copy(controls.target).add(off.setFromSpherical(sp)); camera.lookAt(controls.target);
}
canvas.addEventListener('pointermove', ev => {
  if (!canEdit()) return;
  if (ev.pointerType === 'touch') {
    if (tch.ids.size > 1) { tch.cam = tch.place = null; return; }                      // 두 손가락: OrbitControls 가 확대/이동 처리
    if (tch.place && ev.pointerId === tch.place.id && Math.hypot(ev.clientX - tch.place.x, ev.clientY - tch.place.y) > 10) { tch.cam = { id: tch.place.id, x: tch.place.x, y: tch.place.y }; tch.place = null; }     // 탭이 아니라 드래그 → 회전
    if (tch.cam && ev.pointerId === tch.cam.id) { rotateCamBy(ev.clientX - tch.cam.x, ev.clientY - tch.cam.y); tch.cam.x = ev.clientX; tch.cam.y = ev.clientY; return; }
  }
  const m = groundPoint(ev); if (!m) return;
  E.mouse = m; E.lastPx = { x: ev.clientX, y: ev.clientY };
  if (E.anchorMode && E.anchorPx && Math.hypot(ev.clientX - E.anchorPx.x, ev.clientY - E.anchorPx.y) > 12) E.anchorMode = false;
  if (E.drag) {
    const d = E.drag;
    if (!d.moved && Math.hypot(ev.clientX - d.px.x, ev.clientY - d.px.y) > 4) { d.moved = true; applyBuilt(); updateMarkers(); }
    if (d.moved) {
      const p = pieces.find(q => q.id === d.id);
      const np = snapCompat({ ...p, x: snapG(m.x + d.off.x), z: snapG(m.z + d.off.z) }, p.id);
      p.x = np.x; p.z = np.z; d.bad = collides(p, pieces, p.id);
      syncPieceGroups(); updateSelection(); hiMat.color.setHex(d.bad ? 0xff4d4d : 0x22d3c5);
    }
  } else updateGhost();
});
/* ---- 광고판 링크: 끌지 않고 짧게 누르면 새 창으로 연다. 부품을 놓거나 지우는 중이면 동작하지 않고, 트랙에 가려진 광고도 눌리지 않는다 ---- */
let adDown = null, adHover = false;
function adUnder(ev) {
  if (canEdit() && (E.armed || E.drag)) return null;
  groundPoint(ev); const ad = venue.adAt(ray); if (!ad) return null;
  const front = ray.intersectObjects([root, layoutGroup, ...vis.map(v => v.group)].filter(o => o.visible), true)[0];
  return front && front.distance < ad.distance ? null : ad.url;
}
canvas.addEventListener('pointerdown', ev => { adDown = ev.isPrimary && ev.button === 0 ? { x: ev.clientX, y: ev.clientY, t: performance.now(), kid: kidUnder(ev), url: adUnder(ev) } : null; }, true);
canvas.addEventListener('click', ev => {
  const d = adDown; adDown = null;
  if (!d || performance.now() - d.t > 600 || Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 10) return;
  if (d.kid >= 0) cheerKid(d.kid); else if (d.url) window.open(d.url, '_blank', 'noopener,noreferrer');
});
canvas.addEventListener('pointermove', ev => {
  if (ev.pointerType !== 'mouse' || ev.buttons) return;
  const on = kidUnder(ev) >= 0 || !!adUnder(ev), was = adHover; adHover = on;
  if (on) canvas.style.cursor = 'pointer'; else if (was) { canvas.style.cursor = ''; updateToolUI(); }
});
canvas.addEventListener('pointerdown', () => { if (V.screen === 'room') V.spin = false; }, true);
canvas.addEventListener('pointerdown', ev => {
  if (!canEdit() || ev.button !== 0) return;
  const touch = ev.pointerType === 'touch';
  if (touch && tch.ids.size > 1) { tch.cam = tch.place = null; return; }
  const m = groundPoint(ev); if (!m) return; E.mouse = m; E.lastPx = { x: ev.clientX, y: ev.clientY };
  if (E.armed) { if (touch) { tch.place = { id: ev.pointerId, x: ev.clientX, y: ev.clientY }; return; } updateGhost(); placeGhost(); return; }     // 터치는 손가락을 뗄 때 배치 (드래그면 회전)
  const p = pickPiece(m);
  E.selId = p ? p.id : null; updateSelection(); updateToolUI();
  if (!p && touch) tch.cam = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };           // 빈 땅을 드래그하면 카메라 회전
  if (p) { E.drag = { id: p.id, orig: cloneP(p), off: { x: p.x - m.x, z: p.z - m.z }, px: { x: ev.clientX, y: ev.clientY }, moved: false, bad: false }; canvas.setPointerCapture(ev.pointerId); }
});
canvas.addEventListener('pointerup', ev => {
  const d = E.drag; if (!d) return; E.drag = null;
  try { canvas.releasePointerCapture(ev.pointerId); } catch { /* */ }
  hiMat.color.setHex(0x22d3c5);
  if (d.moved) {
    const p = pieces.find(q => q.id === d.id);
    if (d.bad || collides(p, pieces, p.id)) { Object.assign(p, d.orig); toast('도로가 겹쳐서 원래 자리로 되돌렸어요'); recompute(); }
    else commit();
  } else recompute(false);
});
const touchUp = ev => {
  tch.ids.delete(ev.pointerId); const pl = tch.place; tch.place = null;
  if (tch.cam && tch.cam.id === ev.pointerId) tch.cam = null;
  if (pl && pl.id === ev.pointerId && ev.type === 'pointerup' && canEdit()) { const m = groundPoint(ev); if (m) { E.mouse = m; E.lastPx = { x: ev.clientX, y: ev.clientY }; updateGhost(); placeGhost(); } }
};
canvas.addEventListener('pointerup', touchUp); canvas.addEventListener('pointercancel', touchUp);
canvas.addEventListener('pointerleave', () => { if (!E.drag) { E.mouse = null; if (!E.anchorMode) { ghostRoot.visible = ghostHi.visible = false; E.ghost = null; } } });

/* ---------------------------------------------------------------- UI 연결 */
function icon(type) {
  const s = inner => `<svg viewBox="0 0 46 40" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round">${inner}</svg>`;
  switch (type) {
    case 'straight': return s('<path d="M5 20H41"/>');
    case 'half': return s('<path d="M15 20H31"/>');
    case 'c45R': return s('<path d="M5 12C22 12 30 16 38 30"/>'); case 'c45L': return s('<path d="M5 28C22 28 30 24 38 10"/>');
    case 'c90R': return s('<path d="M7 7A24 24 0 0 1 31 31"/>'); case 'c90L': return s('<path d="M7 33A24 24 0 0 0 31 9"/>');
    case 'b90R': return s('<path d="M5 5A36 36 0 0 1 41 35"/>'); case 'b90L': return s('<path d="M5 35A36 36 0 0 0 41 5"/>');
    case 'up': return s('<path d="M4 31H13L31 11H42" stroke="#6dffa8"/><path d="M13 31V35M31 11V35" stroke="#6dffa8" stroke-width="2.5" opacity=".6"/>');
    case 'down': return s('<path d="M4 11H15L33 31H42" stroke="#ffd36b"/><path d="M15 11V35M33 31V35" stroke="#ffd36b" stroke-width="2.5" opacity=".6"/>');
    case 'jump': return s('<path d="M5 26H15L25 12" stroke="#ffd23f"/><path d="M33 22H41" stroke="#ffd23f"/>');
    case 'brake': return s('<path d="M5 20H41" stroke="#ff6b6b" stroke-dasharray="4 6"/>');
    case 'wave': return s('<path d="M4 14C14 14 14 28 23 28S32 14 42 14" stroke="#c9a6ff"/>'); case 'waveL': return s('<path d="M4 26C14 26 14 12 23 12S32 26 42 26" stroke="#c9a6ff"/>');
    case 'lane': return s('<g stroke-width="4"><path d="M4 11H13C20 11 26 29 33 29H42"/><path d="M4 29H13C20 29 26 11 33 11H42" stroke="#9fd0ff"/></g>');
  }
}
/* 팔레트: 코너는 45° 하나만 (좌우는 F 반전, 방향은 Z/X 회전으로). 다른 부품(반 직선·90°·큰코너·브레이크)은 이미 만든 코스/추천 코스에서만 쓰인다. */
const PAL_ORDER = ['straight', 'c45R', 'up', 'down', 'jump', 'lane', 'wave'];     // 반 직선도 뺐다: 모든 부품 길이가 20의 배수라 양 끝이 항상 맞물려 닫힌 코스를 만들 수 있음
const PAL_LABEL = { c45R: '45° 코너' };
const palType = t => (t === 'c45L' ? 'c45R' : t === 'waveL' ? 'wave' : t);          // 반전된 코너도 같은 타일로 취급
PAL_ORDER.forEach(type => {
  const b = document.createElement('button'); b.className = 'pbtn'; b.dataset.type = type; b.innerHTML = `<i class="pic">${icon(type)}</i><span>${PAL_LABEL[type] || PIECES[type].label}</span>`;
  b.onclick = () => arm(palType(E.armed) === type ? null : type); $('pal').appendChild(b);
});
/** 선 그림을 실제 3D 부품 그림으로 바꾼다 (만들지 못하면 선 그림 그대로) */
function paintPalette() {
  const pics = renderPieceIcons(renderer, makePieceGroup, PAL_ORDER);
  for (const b of $('pal').children) { const src = pics.get(b.dataset.type); if (src) b.querySelector('.pic').innerHTML = `<img src="${src}" alt="" draggable="false">${/^(up|down)$/.test(b.dataset.type) ? `<b class="${b.dataset.type}"></b>` : ''}`; }
}
function arm(type) {
  E.armed = type; E.flipAttach = false; E.selId = null;
  if (type) {
    const last = pieces[pieces.length - 1], opens = openConns(pieces);
    const pref = last ? (opens.find(c => c.pid === last.id && c.w === 'E') || opens.find(c => c.pid === last.id)) : null;
    E.anchor = pref || opens[opens.length - 1] || null; E.anchorMode = !!E.anchor; E.anchorPx = E.lastPx ? { ...E.lastPx } : { x: -999, y: -999 };
  } else E.anchorMode = false;
  recompute(false);
}
/** 화면에 보이는 추천 코스 순서: 시즌 코스(2026년 윈터컵)를 맨 앞에. PRESETS 자체 순서는 더미 방 등에서 쓰므로 그대로 둔다 */
const FEATURED = ['2026년 윈터컵 코스'];
const presetNames = [...FEATURED.filter(n => PRESETS[n]), ...Object.keys(PRESETS).filter(n => !FEATURED.includes(n))];
const nFeat = FEATURED.filter(n => PRESETS[n]).length;
presetNames.forEach((name, i) => {
  const b = document.createElement('button'); b.className = 'btn preset' + (i < nFeat ? ' feat' : ''); b.innerHTML = `${courseMap(PRESETS[name])}<span>${i < nFeat ? '<em>시즌 코스</em>' : ''}${name}<small>${'★'.repeat(PRESET_LEVEL[name] || 0)}</small></span>`;
  if (i < nFeat) b.style.gridColumn = 'span 3';                                 // 시즌 코스: 첫 줄 전체 폭 (이름이 길어도 잘리지 않게)
  else {
    const n = presetNames.length - nFeat, rest = n % 3, left = presetNames.length - i;   // 마지막 줄이 3칸을 못 채우면 남은 칸만큼 넓혀서 빈 곳이 없게
    if (rest && left <= rest) b.style.gridColumn = left === 1 ? `span ${3 - rest + 1}` : '';
  }
  b.onclick = () => { pieces = layoutFromSeq(PRESETS[name]); E.selId = null; E.armed = null; E.anchorMode = false; commit(); fitCamera(false); }; $('presets').appendChild(b);
});
$('bRotL').onclick = () => rotateKey(-1); $('bRotR').onclick = () => rotateKey(1);
$('bFlip').onclick = () => flipKey(); $('bDel').onclick = deleteSelected;
$('bCancel').onclick = () => { E.armed = null; E.anchorMode = false; recompute(false); };
$('undo').onclick = () => undo(-1); $('redo').onclick = () => undo(1);
$('clear').onclick = () => { if (!pieces.length) return; pieces = []; E.selId = null; E.anchorMode = false; commit(); };
$('fit').onclick = () => fitCamera(true);

/** 고른 부품(또는 휴대폰에서 놓기 전 미리보기) 바로 위에 회전·반전·삭제 버튼을 띄운다. 화면과 패널 밖으로 나가지 않는다 */
const barV = new THREE.Vector3(), barR = new THREE.Vector3(), coarse = matchMedia('(pointer:coarse)');
function placePieceBar() {
  const bar = $('pieceBar'), mob = mqMobile.matches, gh = E.armed && E.ghost && E.anchorMode && (mob || coarse.matches) ? E.ghost : null;
  const p = !canEdit() || (E.drag && E.drag.moved) ? null : E.armed ? gh && candidate(gh.type, gh.pose) : selected();
  bar.classList.toggle('hide', !p); if (!p) return;
  $('bFlip').hidden = !FLIP[p.type]; $('bDel').hidden = !!gh; $('bCancel').hidden = !gh; $('bRotL').hidden = !!gh; $('bRotRt').textContent = gh ? '회전' : '우회전';      // 이어 붙일 때의 회전은 앞뒤 뒤집기 하나뿐이다
  const y = gh ? ghostRoot.position.y : pieceY.get(p.id) || 0, px = v => { v.project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
  let y0 = 1e9, y1 = -1e9, sx = 0; const w = worldPts(p); for (const q of w) { const [a, b] = px(barV.set(q.x, y, q.z)); sx += a / w.length; y0 = Math.min(y0, b); y1 = Math.max(y1, b); }
  const c = centroid(p), [ax] = px(barV.set(c.x, y, c.z)), [bx] = px(barR.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(ROAD_HALF).add(barV.set(c.x, y, c.z))), pad = Math.abs(bx - ax) + 12;
  const bw = bar.offsetWidth, bh = bar.offsetHeight, seen = el => el.offsetParent !== null || getComputedStyle(el).display !== 'none', rc = id => $(id).getBoundingClientRect();
  const lo = !mob && seen($('left')) ? rc('left').right + 8 : 8, hi = !mob && seen($('right')) ? rc('right').left - 8 : innerWidth - 8;
  let bot = innerHeight - 8; if (mob) for (const id of ['mobBottom', 'left', 'right', 'presetBtn']) if (seen($(id)) && rc(id).height) bot = Math.min(bot, rc(id).top - 8);
  let top = y0 - pad - bh; if (top < 8) top = y1 + pad;
  bar.style.transform = `translate(${Math.round(Math.max(lo, Math.min(hi - bw, sx - bw / 2)))}px,${Math.round(Math.max(8, Math.min(bot - bh, top)))}px)`;
}
function rotateKey(d) {
  if (E.armed) { const g = E.ghost; if (g && g.snapped) E.flipAttach = !E.flipAttach; else E.rot = mod8(E.rot + d); updateGhost(); }
  else rotateSelected(d);
}
function flipKey() {
  if (E.armed) { if (FLIP[E.armed]) { E.armed = FLIP[E.armed]; updateToolUI(); updateGhost(); } return; }
  flipSelected();
}

let fitPts = [], fitLen = 0; const fitDir = new THREE.Vector3();
/** 지금 방향에서 트랙이 보이는 영역에 알맞게 차는 거리 */
function roomDist(dir) {
  const slim = innerWidth < innerHeight, tan = Math.tan(camera.fov / 114.592);
  return clampN(fitDistance(fitPts, [dir.x, dir.y, dir.z], tan, camera.aspect, freeW / innerWidth * (slim ? 0.8 : 0.72), freeH / innerHeight * (freeH < 300 ? 0.8 : 0.66)), 150, 880);
}
/** 방에서 화면이 천천히 도는 동안, 트랙이 어느 방향을 향해도 화면을 벗어나지 않게 거리를 맞춘다. 직접 확대·축소했으면 그대로 둔다 */
function roomDolly(dt) {
  if (V.screen !== 'room' || !V.spin || !fitLen) return;
  fitDir.copy(camera.position).sub(controls.target); const len = fitDir.length(); if (Math.abs(len / fitLen - 1) > 0.004) { fitLen = 0; return; }
  fitDir.divideScalar(len); fitLen += (roomDist(fitDir) - fitLen) * Math.min(1, 2 * dt); camera.position.copy(controls.target).addScaledVector(fitDir, fitLen);
}
function fitCamera(keepDir = true, home = false) {
  let mnx = -30, mxx = 30, mnz = -30, mxz = 30;
  const wp = pieces.flatMap(p => worldPts(p));
  if (wp.length) { mnx = Math.min(...wp.map(p => p.x)) - 20; mxx = Math.max(...wp.map(p => p.x)) + 20; mnz = Math.min(...wp.map(p => p.z)) - 20; mxz = Math.max(...wp.map(p => p.z)) + 20; }
  const cx = (mnx + mxx) / 2, cz = (mnz + mxz) / 2, r = Math.hypot(mxx - mnx, mxz - mnz) / 2;
  if (home) {            // 인트로: 낮은 각도에서 트랙이 화면 좌우로 크게 보이게 가까이
    controls.target.set(cx, V.screen === 'home' ? 46 : 0, cz); camera.position.set(cx, r * (V.screen === 'home' ? 0.46 : 0.70) * Math.max(1, 0.9 / camera.aspect), cz + r * 0.82 * Math.max(1, 0.9 / camera.aspect)); controls.update(); return;
  }
  const dir = keepDir ? camera.position.clone().sub(controls.target).normalize() : new THREE.Vector3(0.22 * Math.cos(ROOM_EL), Math.sin(ROOM_EL), 0.975 * Math.cos(ROOM_EL));
  if (dir.y < 0.5) { dir.y = 0.5; dir.normalize(); }
  syncView(); fitPts = wp.length ? wp.map(p => [p.x - cx, 0, p.z - cz]) : [[-90, 0, -60], [90, 0, -60], [90, 0, 60], [-90, 0, 60]];
  controls.target.set(cx, 0, cz); fitLen = roomDist(dir); camera.position.copy(controls.target).addScaledVector(dir, fitLen); controls.update();
}

/* ====================================================================
 *  사운드 / 파티클
 * ==================================================================== */
const MAXP = 300, pPos = new Float32Array(MAXP * 3), pVel = new Float32Array(MAXP * 3), pLife = new Float32Array(MAXP);
const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
const sparkPts = new THREE.Points(pGeo, new THREE.PointsMaterial({ map: canvasTex(32, 32, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); }, false), color: 0xffb040, size: 0.42, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
sparkPts.frustumCulled = false; scene.add(sparkPts); let pHead = 0; for (let i = 0; i < MAXP; i++) pPos[i * 3 + 1] = -100;
function emit(x, y, z, vx, vy, vz, life = .5) { const i = pHead++ % MAXP; pPos.set([x, y, z], i * 3); pVel.set([vx, vy, vz], i * 3); pLife[i] = life; }
function updateParticles(dt) {
  for (let i = 0; i < MAXP; i++) {
    if (pLife[i] <= 0) { pPos[i * 3 + 1] = -100; continue; }
    pLife[i] -= dt; pVel[i * 3 + 1] -= 25 * dt;
    pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
  }
  pGeo.attributes.position.needsUpdate = true;
}

/* ====================================================================
 *  차량 비주얼 / 세팅
 * ==================================================================== */
const sparks = createSparks(scene);
let ready = false;
const blobMat = new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, false), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
class CarVis {
  constructor(style, kit) {
    this.group = new THREE.Group(); this.group.rotation.order = 'YXZ';
    const m = this.car = buildCar(kit || DEFAULT_KIT, style); this.model = m.group; this.group.add(m.group); scene.add(this.group);
    this.clear = Math.max(0.02, (115 - deriveSpec(kit || DEFAULT_KIT).width) / 2 * MM);      // 롤러가 벽에 닿을 때까지 옆으로 움직일 수 있는 거리
    this.latVis = 0; this.roll = 0; this.yaw = 0; this.hover = 0; this.rise = 0; this.lift = 0; this.up = false; this.goT = null; this.fall = 0; this.landT = 9; this.rev = 0; this.t = 0; this.spin = { x: 0, y: 0, z: 0 };
    // 바닥 접지 그림자 (차와 함께 움직이고 기울어짐)
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 6.5), blobMat.clone());
    this.blob.rotation.x = -Math.PI / 2; this.blob.position.y = 0.06; this.blob.renderOrder = 2; this.group.add(this.blob);
    // 항공뷰에서 차를 구별하는 색 마커
    this.marker = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CircleGeometry(3.2, 28), new THREE.MeshBasicMaterial({ color: style.main, depthTest: false, transparent: true, opacity: 0.9 }));
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 4.2, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.95 }));
    for (const o of [disc, ring]) { o.rotation.x = -Math.PI / 2; o.renderOrder = 6; this.marker.add(o); }
    this.marker.visible = false; scene.add(this.marker);
    // 차체 크기 (헤드라이트 위치용)
    this.box = this.car.box;
    this.lights = null; this.setLights(night);
  }
  /** 밤: 헤드라이트(렌즈 + 빛 번짐 + 노면을 비추는 빛 + 실제 스포트라이트) · 빨간 후미등 */
  setLights(on) {
    if (!on) { if (this.lights) this.lights.visible = false; return; }
    if (!this.lights) {
      const b = this.box, L = new THREE.Group(), fz = b.max.z - 0.15, hw = (b.max.x - b.min.x) / 2, ly = b.min.y + (b.max.y - b.min.y) * 0.42;
      for (const sx of [-1, 1]) {
        const lens = new THREE.Mesh(LAMP_GEO, LAMP_MAT); lens.position.set(sx * hw * 0.5, ly, fz); L.add(lens);
        const glow = new THREE.Sprite(GLOW_MAT); glow.position.set(sx * hw * 0.5, ly, fz + 0.3); glow.scale.set(3.2, 3.2, 1); L.add(glow);
        const tail = new THREE.Mesh(LAMP_GEO, TAIL_MAT); tail.position.set(sx * hw * 0.32, ly + 0.25, b.min.z + 0.6); tail.scale.setScalar(0.45); L.add(tail);
        const tg = new THREE.Sprite(TAILGLOW_MAT); tg.position.set(sx * hw * 0.32, ly + 0.25, b.min.z + 0.4); tg.scale.set(1.1, 1.1, 1); L.add(tg);
      }
      const beam = new THREE.Mesh(BEAM_GEO, BEAM_MAT); beam.rotation.x = -Math.PI / 2; beam.position.set(0, 0.08, fz + BEAM_LEN / 2 - 0.5); beam.renderOrder = 3; L.add(beam);
      for (const sx of [-1, 1]) { const ray = new THREE.Mesh(RAY_GEO, RAY_MAT); ray.position.set(sx * hw * 0.5, ly, fz); ray.rotation.set(-Math.PI / 2 + 0.05, 0, 0); ray.renderOrder = 4; L.add(ray); }
      const spot = new THREE.SpotLight(0xffedc4, 160, 70, 0.55, 0.65, 1.3); spot.position.set(0, ly + 0.6, fz);
      spot.target.position.set(0, 0, fz + 22); L.add(spot, spot.target);
      this.lights = L; this.group.add(L);
    }
    this.lights.visible = true;
  }
  dispose() { this.car.dispose(); this.blob.material.dispose(); scene.remove(this.group); scene.remove(this.marker); }
}
/* 헤드라이트 공용 재질 */
const LAMP_GEO = new THREE.SphereGeometry(0.3, 12, 8);
const LAMP_MAT = new THREE.MeshBasicMaterial({ color: 0xfff7e0 });
const TAIL_MAT = new THREE.MeshBasicMaterial({ color: 0xff2a2a });
const glowTex = rgb => canvasTex(64, 64, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.25, `rgba(${rgb},.45)`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, false);
const GLOW_MAT = new THREE.SpriteMaterial({ map: glowTex('255,240,205'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
const TAILGLOW_MAT = new THREE.SpriteMaterial({ map: glowTex('255,40,30'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 });
const RAY_GEO = shaftGeo(0.22, 2.1, 13), RAY_MAT = shaftMat(0xffe9bd, 0.2, 1.8);      // 공기 중에 퍼지는 전조등 빛줄기
const BEAM_LEN = 15;
const BEAM_GEO = new THREE.PlaneGeometry(8.5, BEAM_LEN);
/* 노면에 비치는 빛: 차 앞에서 시작해 부채꼴로 퍼지며 멀어질수록 흐려진다 (캔버스 위쪽 = 차 쪽) */
const BEAM_MAT = new THREE.MeshBasicMaterial({
  map: canvasTex(128, 256, (g, w, h) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d');
    q.beginPath(); q.moveTo(w * 0.36, 0); q.lineTo(w * 0.64, 0); q.lineTo(w * 0.98, h); q.lineTo(w * 0.02, h); q.closePath(); q.clip();
    const gr = q.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,238,200,.75)'); gr.addColorStop(0.45, 'rgba(255,232,190,.35)'); gr.addColorStop(1, 'rgba(255,228,185,0)');
    q.fillStyle = gr; q.fillRect(0, 0, w, h);
    g.filter = 'blur(7px)'; g.drawImage(c, 0, 0);
  }, false),
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
});

/* ---- 내 미니카 세팅 (커스텀 kit: 모터·기어·타이어·롤러·매스댐퍼·브레이크·바디) ---- */
const _oldSetups = store.get('mini4wd.setups', null);
/* 레이스 완주 횟수: 결과 화면이 뜰 때마다 +1 (관전 제외). 횟수에 따라 커스텀 부품이 해금된다 */
let races = Math.max(0, store.get('mini4wd.races', 0) | 0);
let myKit = lockKit(store.get('mini4wd.kit', null) || store.get('mini4wd.mySetup', (_oldSetups && _oldSetups[0]) || DEFAULT_KIT), races);   // 아직 잠긴 부품은 키트 기본으로
/** 홈의 커스텀 버튼: 아직 확인하지 않은 새 해금이 있으면 NEW 표시 */
const garageLocked = () => races < GARAGE_UNLOCK;
function updateUnlockDot() {
  const seen = store.get('mini4wd.racesSeen', 0), locked = garageLocked();
  $('carSetup').classList.toggle('locked', locked); $('carSetup').setAttribute('aria-disabled', locked ? 'true' : 'false');
  $('carSetupLabel').textContent = locked ? '🔒 미니카 커스텀' : '🔧 미니카 커스텀';
  $('carSetup').classList.toggle('newdot', !locked && races > seen && (seen < GARAGE_UNLOCK || unlocksSince(seen)));   // 커스텀이 처음 열렸거나 새 부품이 생기면 NEW
}
const unlocksSince = n => { for (let i = n + 1; i <= races; i++) if (unlocksAt(i).length) return true; return false; };
/** 커스텀 열기: 아직 잠겼으면 남은 횟수 안내 */
function openGarage(btn) {
  if (!garageLocked()) { garage.open(); return; }
  toast(`레이스 ${GARAGE_UNLOCK}회 완주 후 풀려요 (앞으로 ${GARAGE_UNLOCK - races}회)`);
  if (btn) { btn.classList.remove('shake'); void btn.offsetWidth; btn.classList.add('shake'); }
}
/* ---- 배터리: 5칸, 한 판에 1칸. 번개 1개로 가득 충전. 커스텀이 열리기 전에는 닳지 않는다 ---- */
let battery = readBattery(store.get('mini4wd.batt', null)), earned = null;      // earned: 이번 판의 결과 { solo, first, got } (결과 화면용)
const setBattery = q => { battery = q; store.set('mini4wd.batt', q); };
/* 달리는 동안 켜 두는 표시. 새로고침하거나 앱을 꺼서 나가도 다음에 열 때 중간에 나간 것으로 센다 */
const setRunning = on => store.set('mini4wd.run', on);
if (store.get('mini4wd.run', false)) { setBattery(quit(battery)); setRunning(false); }
const myCharge = () => (garageLocked() ? 1000 : Math.round(level(battery) * 1000));
/** 번개 1개를 써서 가득 채운다 */
function chargeBattery() {
  if (!canCharge(battery)) return false;
  setBattery(charge(battery)); chargeFx(); return true;
}
/** 칸이 하나씩 차오르는 소리와 진동 */
function chargeFx() {
  renderMyCar(); for (let i = 0; i < CELLS; i++) setTimeout(() => sfx.cell(i), 120 + i * 150); setTimeout(() => { sfx.charged(); haptic('heavy'); }, 120 + CELLS * 150);
}
/** 광고를 끝까지 보면 번개 1개. 받았으면 true */
let adBusy = false;
async function adBolt() {
  if (adBusy) return false; adBusy = true; soundPause(true); $('joinText').textContent = '광고를 불러오는 중입니다'; $('joinWait').classList.remove('hide');
  let r; try { r = await rewardAd(); } finally { adBusy = false; soundPause(false); $('joinWait').classList.add('hide'); }
  if (r !== 'done') { toast(r === 'closed' ? '광고를 끝까지 보면 번개를 받아요' : '지금은 볼 수 있는 광고가 없어요. 잠시 뒤 다시 눌러 주세요'); return false; }
  setBattery(addBolt(battery)); renderMyCar(); sfx.bolt(3); haptic('medium'); toast('⚡ 번개 1개를 받았어요!'); return true;
}
let battTold = false, battPopT = 0;
function battPop(title, sub) {
  const el = $('battPop'); el.innerHTML = `<b>${title}</b><span>${sub}</span><i></i>`; el.classList.remove('hide'); el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  clearTimeout(battPopT); battPopT = setTimeout(hideBattPop, 5000);
}
function hideBattPop() { clearTimeout(battPopT); $('battPop').classList.add('hide'); }
/** 경기 중 내 배터리가 거의 바닥나면 한 번 알린다 */
function trackBattery() {
  const c = cars[meIdx]; if (!c || resultShown || battTold || garageLocked() || c.finished || c.charge > BATT_LOW) return;
  battTold = true;
  const how = battery.z ? '이 판을 마치고 [충전하기]를 눌러 주세요' : '번개 ⚡를 얻으면 충전할 수 있어요';
  if (isEmpty(c)) battPop('🪫 배터리가 1%라 아주 느리게 달려요', how); else battPop('🔋 배터리가 거의 없어요', how);
}
/** 결과 화면의 번개와 배터리. fresh 면 방금 번개를 받은 연출 */
function renderResBatt(fresh = earned && earned.got) {
  const el = $('resBatt'); el.classList.toggle('hide', !earned); if (!earned) return;
  el.innerHTML = `${boltsHtml(battery.z, fresh)}<div class="bt-goal">${fresh ? `<b>${earned.first ? '1등! ' : earned.solo && earned.got ? '혼자 5판 완주! ' : ''}번개 1개 획득!</b>` : goalText(battery)}</div>${earned.solo ? soloHtml(battery.s) : ''}<div class="bt-line">배터리 ${cellsHtml(battery.c)}</div>${chargeBtn(battery, hasAd())}`;
}
$('resBatt').addEventListener('click', async e => {
  if (e.target.closest('[data-ad]')) { if (await adBolt()) { earned = { ...earned, first: false, got: false }; renderResBatt(true); } return; }
  if (!e.target.closest('[data-charge]') || !chargeBattery()) return;
  $('resBatt').innerHTML = `<div class="bt-done">충전 완료!</div>${cellsHtml(CELLS, true)}<div class="bt-goal">다시 최고 속도로 달릴 수 있어요</div>`;
});
const myPayload = () => ({ motor: myKit.motor, tire: myKit.tire, kit: encodeKit(myKit) });
function setMyKit(k) {
  myKit = normalizeKit(k); store.set('mini4wd.kit', myKit); renderMyCar();
  if (V.code) backend.setMySetup(V.code, myPayload());
  toast('미니카 세팅을 적용했어요');
}
const garage = createGarage({
  getKit: () => myKit,
  getRaces: () => races,
  onOpen: () => { store.set('mini4wd.racesSeen', races); updateUnlockDot(); },
  onApply: setMyKit,
  getBattery: () => battery,
  onCharge: chargeBattery,
  onAd: adBolt,
  hasAd,
  getCourse: () => (loop.valid ? { track: loop.track, name: V.screen === 'room' ? '이 방의 코스' : '현재 코스' } : null),
});
function renderMyCar() {
  $('myCar').innerHTML = `<div class="hd"><span class="dot" style="background:${hexs(STYLES[0].main)}"></span>🙋 내 미니카<button class="btn blue mini ${garageLocked() ? 'locked' : ''}" id="myCarEdit" title="${garageLocked() ? `레이스 ${GARAGE_UNLOCK}회 완주후 풀림` : ''}">${garageLocked() ? '🔒' : '🔧'} 커스텀</button></div>${garageLocked() ? '' : `<div class="mybatt"><span>배터리</span>${cellsHtml(battery.c)}${boltsHtml(battery.z)}</div>${chargeBtn(battery, hasAd())}`}`;
  $('myCar').querySelectorAll('[data-charge],[data-ad]').forEach(b => { b.onclick = () => { if (b.dataset.ad) adBolt(); else if (chargeBattery()) toast('충전 완료! 다시 최고 속도로 달려요'); }; });
  $('myCarEdit').onclick = () => openGarage($('myCarEdit'));
}
$('carSetup').onclick = () => openGarage($('carSetup'));
updateUnlockDot();

/* ====================================================================
 *  레이스
 * ==================================================================== */
let cars = [], vis = [], raceT = 0, countT = 0, lastCount = 4, camMode = 0, selCar = 0, finishAt = 0, resultShown = false;
/* 출발: 신호를 보고 손으로 놓기 */
let baseSeed = 0, counting = false, readyAt = 0, readyText = '';      // 방 시드 · 3·2·1 을 세는 중인가 · 내가 준비를 누른 서버 시각 · 준비한 사람 수
let raceSeed = 0, greenAt = 0, greenPerf = 0, meIdx = -1, holding = false, released = false, reaction = null;
/* 중계 · 하이라이트 */
let cast = null, rec = null, replay = null;
let LAPS = 3, camH = 0, shake = 0, msgT = 0, standTimer = 0;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
/* 카메라는 '차 기준 상대 위치'를 부드럽게 바꾼다 → 차가 빨라도 뒤로 처지지 않고 일정한 거리에서 따라간다 */
const camOff = new THREE.Vector3(); let camOffOk = false;

function ranking() {
  return [...cars].sort((a, b) => { if (a.finished && b.finished) return a.finishTime - b.finishTime; if (a.finished) return -1; if (b.finished) return 1; return b.s - a.s; });
}
/* ---- 아기 난입: 계획과 판정은 kids.js, 여기서는 화면과 알림만 ---- */
let kidPlan = null, kidSaid = 0, kidBack = 0; const kidHop = [0, 0, 0], kidHit = [0, 0, 0], KID_HOME = 1, HUG = { y: 11.2, z: 6.2, stand: 5.8, in: 10, d: 30 };      // 안긴 높이 · 안은 사람과의 거리 · 발판 높이 · 펜스 안쪽으로 내려놓는 거리 · 내려놓는 데 걸리는 시간(걷는 거리로)
 scene.add(venue.people.kids);
/* 표정 연출: 부딪히면 CRY 초(시뮬레이션) 동안 울고, 누르면 JOY 초 동안 웃으며 폴짝폴짝 뛴다. 누른 사람의 화면에서만 보이고 경기에는 영향이 없다 */
const CRY = 3.2 * TIME_SCALE, JOY = 2.6, kidCryAt = [], kidJoy = [0, 0, 0], kidWet = [false, false, false], kidPos = [0, 1, 2].map(() => new THREE.Vector3()), tears = createTears(scene), sweat = createTears(scene, 4);
const kidSeg = [new THREE.Vector3(), new THREE.Vector3()];
/** 지금 가리키는 곳의 아기 번호 (없으면 -1). 작은 화면에서도 누르기 쉽게 몸보다 조금 넓게 잡는다 */
function kidUnder(ev) {
  if (canEdit() && (E.armed || E.drag)) return -1; groundPoint(ev); let best = -1, bd = 1e9;
  kidPos.forEach((p, i) => { const d = p.distanceTo(camera.position), r = 5 + d * .012; if (d < bd && ray.ray.distanceSqToSegment(kidSeg[0].copy(p).setY(p.y + 2), kidSeg[1].copy(p).setY(p.y + 11)) < r * r) { bd = d; best = i; } });
  return best;
}
function cheerKid(i) { kidJoy[i] = JOY; kidPlan && kidPlan.visits.forEach((v, n) => { if (v.kid === i) kidCryAt[n] = null; }); initAudio(); sfx.giggle(1); haptic('light'); }
/** 표정과 뛰기를 더해 아기를 세운다. 웃거나 울 때는 얼굴이 보이도록 화면 쪽으로 돌아선다 */
function setKid(i, dt, x, y, z, ry, w, lean, cry, hug = 0) {      // hug: 안긴 정도(1 이면 품 안)
  const joy = kidJoy[i] = Math.max(0, kidJoy[i] - dt), m = joy ? 1 : cry ? 2 : 0;
  if (m && !hug) { ry = Math.atan2(camera.position.x - x, camera.position.z - z); w = joy ? 0 : w; }
  if (joy) { const k = (JOY - joy) * 2.3 % 1; y += 4 * k * (1 - k) * (hug ? 1.6 : 5) * Math.min(1, joy * 3); lean = mode === 'build' ? -.3 : -.1; }
  if (m === 2) { const T = performance.now() / 1000; lean += Math.sin(T * 24) * .035 - .08; if (!kidWet[i]) tears.burst(x, y + 9, z); tears.spray(x, y + 9.3, z, ry, dt); }
  kidWet[i] = m === 2; kidPos[i].set(x, y, z); venue.people.setKid(i, x, y, z, ry, w, lean, m);
}
/** 이 자리에서 바깥으로 곧장 갔을 때 펜스까지의 거리 */
function kidHome(sp) {
  const r = venue.rect, tx = Math.abs(sp.nx) < 1e-6 ? 1e9 : ((sp.nx > 0 ? r.x1 : r.x0) - sp.x) / sp.nx, tz = Math.abs(sp.nz) < 1e-6 ? 1e9 : ((sp.nz > 0 ? r.z1 : r.z0) - sp.z) / sp.nz;
  return Math.max(ROAD_HALF + 16, Math.min(tx, tz) - KID_HOME);
}
/** 펜스 바깥에서 아기를 안은 관중을 세우고, 안긴 아기의 자리를 kidIn 에 담는다. (x, z) 는 펜스 바로 위, ry 는 트랙 쪽 */
const kidIn = { x: 0, z: 0 }, fretT = [0, 2, 4];
function setHolder(i, x, z, ry, sway, hold, lean, ...fret) {
  const hx = x - Math.sin(ry) * HUG.z, hz = z - Math.cos(ry) * HUG.z; venue.people.setHolder(i, hx, HUG.stand, hz, ry + sway, hold, lean, ...fret); kidIn.x = hx + Math.sin(ry + sway) * HUG.z; kidIn.z = hz + Math.cos(ry + sway) * HUG.z;
}
const ease = (a, b, x) => { x = clampN((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
function poseKids(dt) {
  tears.tick(dt); sweat.tick(dt); const plan = mode === 'build' ? null : kidPlan, t = replay ? rec.clock : raceT;
  for (let i = 0; i < 3; i++) {
    const sp = plan && plan.spots[i];
    if (!sp) {      // 편집·대기 화면(또는 들어올 자리가 없는 코스): 펜스 너머에서 안겨 구경한다
      const r = venue.rect, f = [.22, .7, .45][i], T = performance.now() / 1000 + i * 2; const x = i === 2 ? r.x1 - KID_HOME : r.x0 + (r.x1 - r.x0) * f, z = i === 2 ? r.z0 + (r.z1 - r.z0) * f : r.z0 + KID_HOME;
      const face = i === 2 ? -Math.PI / 2 : 0, sway = Math.sin(T * 1.5) * .09; setHolder(i, x, z, face, sway, true, 0);
      setKid(i, dt, kidIn.x, HUG.y, kidIn.z, face + sway, 0, 0, false, 1); continue;
    }
    const home = kidHome(sp), floor = home - HUG.in, k = kidAt(plan, i, t, floor + HUG.d), a = Math.abs(k.out);
    const cry = plan.visits.some((v, n) => v.kid === i && kidCryAt[n] != null && t >= kidCryAt[n] && t < kidCryAt[n] + CRY);
    // 걷기 전후: 펜스 위로 넘긴 다음(u .0~.55) 안쪽 바닥에 내려놓는다(u .35~1). 돌아올 때는 거꾸로
    const u = k.visit < 0 ? 0 : Math.min(1, (floor + HUG.d - k.out) / HUG.d), hug = 1 - ease(.35, 1, u), inward = Math.atan2(-sp.nx, -sp.nz), T = performance.now() / 1000 + i * 2, sway = u ? 0 : Math.sin(T * 1.5) * .09;
    const fret = ease(.6, 1, u), F = fretT[i] += dt * (cry ? 1.6 : 1);      // 아기를 내려놓은 동안 땀을 흘리며 이리 오라고 손짓한다. 아기가 울면 몸을 더 내민다
    setHolder(i, sp.x + sp.nx * home, sp.z + sp.nz * home, inward, sway, u < .6, Math.sin(Math.min(1, u / .95) * Math.PI) * .32 + fret * ((cry ? .2 : .15) + Math.sin(F * 1.8) * .03), Math.sin(F * 1.1) * .6 * fret, Math.sin(F * .9) * .08 * fret);
    if (fret > .5) sweat.sweat(sp.x + sp.nx * (home + HUG.z - 4), HUG.stand + 23.5, sp.z + sp.nz * (home + HUG.z - 4), inward, dt);
    const out = u < 1 ? home - HUG.in * ease(0, .55, u) : k.out, x = u ? sp.x + sp.nx * out : kidIn.x, z = u ? sp.z + sp.nz * out : kidIn.z;
    // 트랙 벽과 칸막이(약 5cm)는 폴짝 넘어 들어간다
    const edge = Math.min(Math.abs(a - ROAD_HALF), Math.abs(a - DIV_LAT)), step = edge < 2 ? Math.cos(edge / 2 * Math.PI / 2) * (WALL_H + 0.5) : 0;
    // 이미 건드린 차가 발밑을 지나갈 때는 깡충 뛰어 비켜 준다
    let near = false; if (!replay) cars.forEach((c, j) => { const g = vis[j].group.position; if (k.visit >= 0 && (c.kidMask >> k.visit & 1) && Math.hypot(g.x - x, g.z - z) < 7) near = true; });
    kidHop[i] += ((near ? 1 : 0) - kidHop[i]) * Math.min(1, dt * (near ? 16 : 7)); kidHit[i] = Math.max(0, kidHit[i] - dt * 1.6);
    const ry = inward + (k.dir < 0 ? Math.PI * (1 - hug) : 0);
    setKid(i, dt, x, step + kidHop[i] * 4.6 + HUG.y * hug, z, k.visit < 0 ? ry + sway : k.dir ? ry : ry + Math.sin(t * 1.6) * .7, k.dir && u === 1 ? 1 : 0, -Math.sin(kidHit[i] * Math.PI) * .35, cry, hug > .3 ? hug : 0);
  }
  if (plan && plan.wet && mode === 'race' && !resultShown) while (kidBack < plan.wet.length && raceT >= plan.wet[kidBack][0]) {      // 비가 시작될 때 나와 있던 아기가 있으면 알린다
    const a = plan.wet[kidBack++][0]; if (a > 0 && plan.visits.some(v => recallAt(plan, v) === a && visitOut(plan, v, a) < 90)) say('☔ 비가 와요! 아기가 돌아가요', '#a9d8ff');
  }
  if (plan && mode === 'race' && !resultShown) plan.visits.forEach((v, n) => {      // 들어오기 조금 전에 알린다
    if (kidSaid >> n & 1 || raceT < v.t - 1.1 * TIME_SCALE || recallAt(kidPlan, v) < v.t) return; kidSaid |= 1 << n; if (raceT < v.t) { caster.say('kidin'); say('👶 아기가 트랙으로 들어와요!', '#ffd36b'); sfx.giggle(.7); }
  });
}
/* ---- 중계 목소리: 무엇을 언제 말할지는 caster.js, 여기서는 상황만 알린다 ---- */
const caster = createCaster(store.get('mini4wd.cast', true) !== false); let openAt = 0, leadIdx = -1, leadT = 0, lapSaid = false, finalSaid = false, closeT = 0, stallAt = -1;      // 경기 화면이 열린 때(대기 멘트는 70초까지만) · 지금 1등 · 1등이 바뀐 지 · 첫 바퀴를 알렸는지 · 1·2등이 붙어 있던 시간 · 따라가는 차가 막히거나 이탈한 때
function castUI() { const b = $('castBtn'); b.classList.toggle('off', !caster.on); b.title = caster.on ? '중계 끄기' : '중계 켜기'; b.setAttribute('aria-pressed', caster.on); b.querySelector('use').setAttribute('href', caster.on ? '#i-mic' : '#i-micoff'); }
$('castBtn').onclick = () => { caster.on = !caster.on; store.set('mini4wd.cast', caster.on); castUI(); say(caster.on ? '🎙️ 중계 켜짐' : '중계 꺼짐'); }; castUI();
function castRace(real) {      // 매 프레임 순위와 간격을 보고 알릴 것
  const me = cars[selCar], on = cars.filter(c => !c.finished);
  caster.hold(on.length < cars.length || cars.some(c => c.state !== 'crash' && c.v > 20 && (track.Ltot * LAPS - c.s) / c.v / TIME_SCALE < 2));      // 곧 골인이거나 누가 골인했으면 골인 말고는 새 말을 시작하지 않는다
  if (stallAt >= 0 && raceT - stallAt > 1.5 * TIME_SCALE && me.state === 'ground' && me.v > 35) { stallAt = -1; if (!me.finished) caster.say('resume'); }
  if (on.length === cars.length && raceT > 3 * TIME_SCALE) {
    const s = Math.max(...cars.map(c => c.s)); if (!lapSaid && s > track.Ltot * .4) { lapSaid = true; if (s < track.Ltot * .8) caster.say('lap1'); }
    const left = (track.Ltot - s % track.Ltot) / Math.max(20, ...cars.map(c => c.v)) / TIME_SCALE;      // 맨 앞 차가 결승선에 닿기까지(실제 초). 바퀴 안내·골인과 부딪히지 않을 때만 한마디 한다
    if (left > 2.3) { caster.say('idle'); if (night) caster.say('idleNight'); if (rain.on) caster.say('idleRain'); } if (left > 3.8) caster.say('idleLong');
  }
  if (on.length === cars.length && !finalSaid && cars.some(c => c.s > track.Ltot * (LAPS - .5))) { finalSaid = true; caster.say('final'); }
  if (on.length < cars.length || on.length < 2) { closeT = 0; return; }
  const [a, b] = ranking();
  if (raceT > 3 * TIME_SCALE && a.colorIdx !== leadIdx) { leadT += real; if (leadIdx < 0 || leadT > .35) { if (leadIdx >= 0) caster.say('lead'); leadIdx = a.colorIdx; leadT = 0; } } else leadT = 0;      // 엎치락뒤치락하는 동안에는 기다린다
  const near = b.s > track.Ltot && a.state !== 'crash' && b.state !== 'crash' && b.v > 20 && (a.s - b.s) / b.v / TIME_SCALE < .3;
  if ((a.s - b.s) / Math.max(30, b.v) / TIME_SCALE > 2) caster.say('far');
  closeT = near ? closeT + real : 0; if (closeT > .7) { closeT = 0; caster.say('close'); }
}
function castEvent(e, i) {
  const mine = i === selCar, t = e.type; if (resultShown || (cars[i].finished && t !== 'finish')) return;
  if (t === 'fall' || t === 'bounceout' || t === 'flyoff') caster.say('crash'); else if (t === 'kidslow' || t === 'kidout') caster.say('kid');
  else if (t === 'save' && mine && e.peak > 0.2) caster.say('save');
  else if (t === 'land' && mine) caster.say('jump'); else if (t === 'empty') caster.say('batt');
  else if (t === 'lap' && e.n < LAPS && cars.every((c, j) => j === i || c.laps < e.n)) caster.say(e.n === LAPS - 1 ? 'last' : 'lap2');      // 맨 앞 차가 새 바퀴에 들어설 때
  else if (t === 'caught') caster.say('caught');
  else if (t === 'finish') { const f = cars.filter((c, j) => j !== i && c.finished); if (!f.length) caster.say('goal'); else if (f.length === 1 && Math.abs(cars[i].finishTime - f[0].finishTime) < .25 * TIME_SCALE) caster.say('photo'); else if (mine) caster.say('goalMe'); }
  if (mine && /^(fall|bounceout|flyoff|kidslow|kidout|caught)$/.test(t)) stallAt = raceT;
}
function say(text, color = '#fff') { const m = $('msg'); m.textContent = text; m.style.color = color; msgT = 2.6; }

/* roster: 레이스 참가자 목록. [{ name, motor, tire, lane(0~2), speedMul }] — 0번이 "나" (색/단축키 1번) */
let roster = [], roomRoster = null;
function startRace(opts) {
  if (!ready || !loop.valid) return;
  if (opts && opts.roster) roomRoster = { list: opts.roster, laps: opts.laps, seed: opts.seed || 1 };     // 경기종료 때까지 이번 경기의 참가자 목록 유지
  if (!roomRoster) return;
  setStarting(false); initAudio(); garage.close(); keepAwake(true);
  roster = roomRoster.list; LAPS = LAPS_FIXED;
  if (!track) { track = loop.track; buildBuiltMesh(track); }
  vis.forEach(v => v.dispose()); vis = []; cars = [];
  roster.forEach((r, i) => { const kit = normalizeKit(r.kit || { motor: r.motor, tire: r.tire }), c = makeCar({ kit, seed: r.seed || i + 1 }, LANES[r.lane], r.name, i); c.speedMul = r.speedMul; c.s = 0; c.laps = 0; c.uid = r.uid; if (!r.uid || r.bot) setGo(c, botReaction(((r.seed || i + 1) ^ roomRoster.seed) >>> 0)); cars.push(c); vis.push(new CarVis(STYLES[i], kit)); });     // 출발선에서 시작 (GO 와 함께 초기 속도를 받는다)
  kidPlan = planKids(track, roomRoster.seed, LAPS); kidPlan.wet = [[-1e9, 1e9]];      // 출발 시각이 정해질 때까지는 품에 안겨 있다
  kidSaid = 0; kidBack = 0; kidHop.fill(0); kidHit.fill(0); kidCryAt.length = 0; kidJoy.fill(0); cars.forEach(c => { c.kids = kidPlan; });
  showSign(signSpot && (signClear(signSpot, kidPlan.spots) ? signSpot : findSignSpot(track, kidPlan.spots)));      // 끝내 비킬 자리가 없는 코스에서는 경기 동안 현수막을 치운다
  greenOff = false; mode = 'countdown'; counting = false; readyAt = 0; readyText = ''; countT = -1; raceT = 0; lastCount = 4; finishAt = 0; resultShown = false; selCar = 0;
  $('editor').classList.add('hide'); $('home').classList.add('hide'); $('race').classList.remove('hide'); $('camMenu').classList.add('hide'); $('result').classList.add('hide'); $('toast').classList.add('hide');
  $('msg').textContent = ''; $('center').textContent = ''; syncView(); caster.start(); openAt = performance.now(); leadIdx = -1; leadT = 0; lapSaid = finalSaid = false; closeT = 0; stallAt = -1; caster.say(cars.length === 1 ? 'solo' : cars.length === 3 && Math.random() < .5 ? 'grid' : 'ready');
  controls.enabled = false; controls.autoRotate = false; camMode = 0; resetLook(); controls.touches.ONE = THREE.TOUCH.ROTATE;
  root.position.set(0, 0, 0); root.rotation.y = 0;               // 레이스는 트랙 좌표계 그대로
  layoutGroup.visible = false; markerGroup.visible = false; selMesh.visible = false; ghostRoot.visible = ghostHi.visible = false;
  raceSeed = roomRoster.seed; if (!(opts && opts.again)) { baseSeed = raceSeed; } greenAt = COUNT + greenDelay(raceSeed); greenPerf = 0; holding = released = false; reaction = null;
  meIdx = V.role === 'spectator' ? -1 : cars.findIndex(c => c.uid && c.uid === backend.userSync().uid);
  if (meIdx >= 0) cars[meIdx].charge = cars[meIdx].charge0 = myCharge() / 1000;
  setRunning(false); battTold = false; earned = null; hideBattPop(); trackBattery();
  if (document.activeElement) document.activeElement.blur();
  layoutVenue(track.X.map((x, i) => [x, track.Z[i]]));
  cast = createBroadcast(track, ROAD_HALF); rec = createRecorder(cars.length); replay = null; $('replayTag').classList.add('hide');
  startUI(); if (meIdx < 0) say('선수들이 출발을 준비하고 있어요'); if (roomSnap) applyGo(roomSnap);
  poseCars(0); camH = Math.atan2(track.DX[0], track.DZ[0]); camera.fov = 58; camera.updateProjectionMatrix(); setCamMode(0);
  const lastCam = store.get(CAM_KEY, 0);                      // 마지막에 고른 카메라 버튼을 한 번 더 눌러 준다
  if (lastCam && lastCam !== 3) { const b = document.querySelector(`.camb[data-m="${lastCam}"]`); if (b) b.click(); }
}
let pendingClose = false;
/* ---- 출발 신호와 손 놓기 ---- */
function startUI() {
  const left = counting ? COUNT - countT : 9, on = mode === 'countdown' || (mode === 'race' && !resultShown && (!greenOff || (meIdx >= 0 && !released))); document.body.classList.toggle('lit', on);
  $('lights').classList.toggle('hide', !on); $('lights').className = 'hud' + (on ? '' : ' hide') + (greenPerf ? ' green' : left <= 0 ? ' yellow soon' : left <= 1 ? ' yellow' : left <= 2 ? ' red' : '');      // 숫자 3 = 꺼짐, 2 = 빨강, 1 = 노랑. 숫자가 끝나면 노랑이 깜빡이다가 초록
  const b = $('holdBtn'), show = meIdx >= 0 && !released && !resultShown; b.classList.toggle('hide', !show); const wait = readyAt && !counting; b.classList.toggle('held', holding || !!wait); b.classList.toggle('go', !!greenPerf);
  if (show) b.innerHTML = greenPerf ? (holding ? '<b>지금 떼세요!</b>' : '<b>출발하기!</b><small>지금 누르세요</small>') : wait ? `<b>기다리는 중… ${readyText}</b><small>모두 준비하면 카운트다운이 시작돼요</small>` : holding ? '<b>준비 완료!</b><small>초록불이 켜지면 손을 떼세요</small>' : counting ? '<b>초록불에 누르세요!</b><small>또는 지금부터 누르고 있다가 초록불에 떼기</small>' : '<b>출발 준비</b><small>누르면 카운트다운 시작' + (matchMedia('(pointer:coarse)').matches ? '' : ' · 스페이스') + '</small>';
}
let greenOff = false;
function grab() {
  if (mode === 'build' || released || meIdx < 0 || replay || resultShown) return;
  if (greenPerf) { letGo(performance.now()); return; }      // 잡지 않고 있었다면 초록불 뒤 누르는 순간 출발
  holding = true; sfx.grab(); haptic('light');
  if (!counting && !readyAt) { readyAt = Math.round(backend.now()); if (V.code) backend.sendGo(V.code, { s: raceSeed, p: readyAt, b: Math.round(cars[meIdx].charge0 * 1000) }); checkReady(); }      // 준비를 누르면 카운트다운이 시작된다
  startUI();
}
function letGo(at) {
  if (released || meIdx < 0 || mode === 'build' || resultShown) return;
  if (!holding && !greenPerf) return;
  if (!greenPerf && countT < COUNT) { holding = false; startUI(); return; }      // 3·2·1 이 끝나기 전에 손을 떼는 건 괜찮다. 노란불이 깜빡일 때 떼면 부정 출발
  const j = judge(greenPerf ? at - greenPerf : -1);
  if (j.grade === 'false') {
    const s = raceSeed; restartRound(null); if (V.code) backend.sendGo(V.code, { s, f: 1 }); return;
  }
  haptic('medium'); released = true; holding = false; reaction = j; raceT = Math.max(raceT, j.r / 1000 * TIME_SCALE);      // 창을 내려 두었다 와도 놓는 즉시 출발
  if (!garageLocked()) setRunning(true);
  caster.say(j.grade === 'perfect' ? 'perfect' : j.grade === 'good' ? '' : 'late');
  setGo(cars[meIdx], j.r); if (V.code) backend.sendGo(V.code, { s: raceSeed, r: j.r, p: readyAt, b: Math.round(cars[meIdx].charge0 * 1000) });
  say(`${j.label} · ${(j.r / 1000).toFixed(3)}초`, { perfect: '#6dffa8', good: '#9be7ff', late: '#ffd36b' }[j.grade] || '#ff8d8d'); startUI();
}
{
  const b = $('holdBtn');
  b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* */ } grab(); });
  b.addEventListener('pointerup', () => { if (holding) letGo(performance.now()); });
  b.addEventListener('pointercancel', () => { holding = false; startUI(); }); b.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => { if (e.code !== 'Space' || mode === 'build' || !$('result').classList.contains('hide')) return; e.preventDefault(); if (e.repeat) return; if (replay) { endReplay(); return; } grab(); });
  addEventListener('keyup', e => { if (e.code === 'Space' && holding) { e.preventDefault(); letGo(performance.now()); } });
  addEventListener('blur', () => { if (holding) { holding = false; startUI(); } });      // 창을 벗어난 건 부정 출발이 아니다
}
/** 부정 출발: 이 판을 취소하고 '출발 준비'부터 다시 한다. name 이 없으면 내가 한 것 */
function restartRound(name) {
  startRace({ roster: roomRoster.list, laps: roomRoster.laps, seed: nextSeed(raceSeed), again: true });
  say(`🚫 ${name ? name + ' ' : ''}부정 출발! 다시 준비하세요`, '#ff8d8d'); caster.stop(); caster.say('false'); beep(180, .5, 'square', .12);
}
/** 준비한 사람을 세어 카운트다운을 시작한다 */
function checkReady() {
  if (mode !== 'countdown' || counting || !roomSnap) return;
  const me = meIdx >= 0 ? cars[meIdx].uid : null, now = backend.now(), humans = roomSnap.players.map(p => (p.uid === me ? { ...p, bot: false, go: readyAt ? { s: raceSeed, p: readyAt } : null } : p));
  let st = readyState(humans, raceSeed, now); if (!st.all) st = { n: 0, all: 0, at: now };                       // 사람이 없는 경기(관전)는 바로 시작
  const key = st.n + '/' + st.all; if (st.at == null || now < st.at) { if (key !== readyText) { readyText = key; startUI(); } if (st.at == null) return; }
  kidPlan.wet = wetSpans(st.at + greenAt * 1000); counting = true; countT = Math.min(COUNT, (now - st.at) / 1000); startUI(); caster.say('lights');
}
/** 다른 참가자의 준비·출발·부정 출발을 받는다 */
function applyGo(snap) {
  if (mode === 'build' || resultShown || (snap.seed || 1) !== baseSeed) return;
  const f = readFalse(snap.players.filter(p => p.uid !== backend.userSync().uid), raceSeed); if (f) { restartRound(f.name); return; }
  cars.forEach((c, i) => {
    if (i === meIdx || !c.uid) return;
    const p = snap.players.find(q => q.uid === c.uid), g = readGo(p, raceSeed); if (g == null || p.bot) return;
    const late = c.t != null, r0 = roster[i];
    if (setGo(c, g, () => makeCar({ kit: normalizeKit(r0.kit || { motor: r0.motor, tire: r0.tire }), seed: r0.seed || i + 1 }, LANES[r0.lane], r0.name, i), readBatt(p, raceSeed)) && late) advanceCar(c, track, raceT, LAPS, 1e6, null);
  });
}
/** 경기 한 프레임: 모든 차를 각자의 시계로 raceT 까지 진행 */
function raceTick(real) {
  raceT += Math.min(1, real) * TIME_SCALE; const sec = raceT / TIME_SCALE;
  const max = Math.ceil(Math.min(0.1, real) * 120 * TIME_SCALE * 2.5) + 1;
  cars.forEach((c, i) => {
    const quiet = c.t != null && raceT - c.t > 3;                  // 한참 뒤처져 따라잡는 중에는 알림을 띄우지 않는다
    advanceCar(c, track, raceT, LAPS, max, x => { if (x.events.length) handleEvents(x, i, quiet); });
  });
  if (!greenOff && sec > 1.1) { greenOff = true; $('center').textContent = ''; startUI(); }
  trackBattery(); castRace(real);
  if (!resultShown && (cars.every(c => c.finished) || (finishAt && raceT - finishAt > 8 * TIME_SCALE))) finishRace();
}
/** 기록 저장을 먼저 끝내고, 하이라이트를 보여 준 뒤 결과를 띄운다 */
function finishRace() {
  if (leaveAsk) closeModal(); setRunning(false);
  resultShown = true; caster.hold(false); startUI(); countRace(); submitMyRecord(); venue.cheer(2.5);
  const clips = rec.clips(selCar, ranking()[0].colorIdx); if (!clips.length) { showResult(); return; }
  replay = { clips, i: -1, fov: camera.fov }; nextClip(); caster.say('replay');
}
function nextClip() {
  replay.i++; const c = replay.clips[replay.i]; if (!c) { endReplay(); return; }
  $('msg').textContent = ''; msgT = 0; $('spd').classList.add('hide');
  rec.start(c); cast.reset(); replay.snap = true; $('replayTag').querySelector('b').textContent = c.label; $('replayTag').classList.remove('hide');
}
function endReplay() { if (!replay) return; replay = null; $('replayTag').classList.add('hide'); $('spd').classList.remove('hide'); poseCars(0); setCamMode(camMode, true); showResult(); }
$('replaySkip').onclick = endReplay;
function replayTick(dt) {
  const groups = vis.map(v => v.group), c = replay.clips[replay.i];
  if (!rec.step(dt, groups)) { nextClip(); return; }
  vis.forEach(v => { v.model.visible = true; v.blob.visible = false; v.marker.visible = false; v.car.wheels.forEach(w => { w.rotation.x += dt * 14; }); });
  cast.view(camera, groups[c.car].position, dt, replay.snap, portraitK()); replay.snap = false;
}
/** 내가 달리는 중인가 (출발했고 아직 결과가 나오지 않았다) */
const racing = () => mode === 'race' && meIdx >= 0 && released && !resultShown;
let leaveAsk = false;
/** 경기에서 나가기: 달리는 중이면 잃는 것을 먼저 알리고, 내가 이미 골인했으면 결과를 바로 보여 준다 */
function askLeave() {
  if (mode === 'build' || leaveAsk) return; if (!racing()) { toEditor(); return; }
  if (cars[meIdx].finished) { finishRace(); return; }
  const text = garageLocked() ? '지금 나가면 이번 기록은 저장되지 않아요.'
    : battery.c ? '지금 나가면 배터리 1칸이 줄고, 번개 ⚡는 받을 수 없어요.' : '지금 나가면 번개 ⚡를 받을 수 없어요.';
  confirmBox('경기를 그만둘까요?', text, '그만두기', () => { if (mode !== 'build') toEditor(); }, '계속 달리기');
  leaveAsk = true; modalCleanup = () => { leaveAsk = false; }; $('cfNo').focus();
}
function toEditor() {       // 경기종료: 레이스 → 방으로 돌아가기
  replay = null; $('replayTag').classList.add('hide'); $('spd').classList.remove('hide');
  bridgeMat.opacity = 1; bridgeMat.depthWrite = true;
  if (racing() && !garageLocked()) { const c = battery.c; setBattery(quit(battery)); if (battery.c < c) toast('중간에 나가서 배터리 1칸이 줄었어요'); }
  setRunning(false); hideBattPop(); roomRoster = null; mode = 'build'; vis.forEach(v => v.dispose()); vis = []; cars = [];
  $('race').classList.add('hide'); $('result').classList.add('hide');
  controls.enabled = true; camera.fov = 55; camera.updateProjectionMatrix(); markerGroup.visible = true;
  engine({ on: false }); keepAwake(false); caster.stop();
  renderMyCar();
  if (pendingClose) { pendingClose = false; toast(closedMsg()); showHome(); return; }
  if (V.code) backend.resetRoom(V.code);
  applyScreen(); fitCamera(false);
  if (roomSnap && lostSeat(roomSnap)) rejoin();
}

const HOLD_H = 3.2;                                         // 떠 있는 높이(약 9cm): 바퀴가 벽 위로 올라온다
/** 출발 연출(화면에만 쓰는 값이라 기록에는 영향이 없다): 출발하고 t 초 뒤의 세기. 0.22초에 1 까지 치솟았다가 서서히 사라진다 */
const kick = t => { const x = t / .22; return x <= 0 || x > 12 ? 0 : x * Math.exp(1 - x) * .55 + (x < 1 ? x : Math.exp((1 - x) * .42)) * .45; };
const calm = matchMedia('(prefers-reduced-motion:reduce)');
/** 떠올라 있는가: 출발 준비를 누르기 전에는 바닥에 놓여 있다 */
const isUp = (c, i) => c.t == null && (counting || (i === meIdx ? !!readyAt || holding || released : !!(roomSnap && c.uid && roomSnap.players.some(p => p.uid === c.uid && p.go && p.go.s === raceSeed && p.go.p))));
/** 출발 준비(모터 회전) 중인가. 내 차는 버튼을 누르고 있을 때만, 다른 차는 출발할 때까지 */
const isHeld = (c, i) => isUp(c, i) && (i !== meIdx || holding || released);
function poseCars(dt) {
  cars.forEach((c, i) => {
    const v = vis[i], g = v.group, m = v.car; v.t += dt;
    v.model.visible = c.invul > 0 ? (Math.floor(performance.now() / 90) % 2 === 0) : true;
    const dist = c.v * dt * TIME_SCALE;
    m.wheels.forEach(w => { w.rotation.x += c.t == null ? dt * 46 * v.rev : dist / m.wheelR + (c.state === 'air' ? dt * 20 : 0); });      // 잡고 있는 동안에도 모터는 돈다
    m.rollers.forEach(r => { r.rotation.y += dist * (0.15 + Math.min(1, c.load) * 0.85) / m.rollerR; });
    m.spinners.forEach(r => { r.rotation.y += dist * 0.25; });
    if (c.state === 'crash') {
      // 바닥(또는 벽 위)에 닿으면 구르다가 바로 서거나 뒤집힌 채로 눕는다. 기운 만큼 들어 올려 바닥에 파묻히지 않게 한다
      if (dt > 0 && c.crashT > 0.35 && (c.c.y < 0.1 || c.caught || Math.abs(c.c.vy) < 0.01)) for (const ax of ['x', 'z']) v.spin[ax] += (Math.round(v.spin[ax] / Math.PI) * Math.PI - v.spin[ax]) * Math.min(1, 7 * dt);
      v.puff = 0; const cx = Math.cos(v.spin.x), cz = Math.cos(v.spin.z), over = (1 - cx * cz) / 2;
      g.position.set(c.c.x, c.c.y + Math.abs(Math.sin(v.spin.x)) * 2.05 + Math.abs(Math.sin(v.spin.z)) * 1.45 + over * 1.5, c.c.z);
      const sd = dt * TIME_SCALE * CRASH_TIME; v.spin.x += c.c.rx * sd; v.spin.y += c.c.ry * sd; v.spin.z += c.c.rz * sd;
      g.rotation.set(v.spin.x, v.yaw + v.spin.y, v.spin.z); return;
    }
    const p = sampleAt(track, c.s), air = c.state === 'air';
    const bend = p.R > 0 && !air && c.t != null && c.v > 7 ? -p.sign : 0;      // 코너: 원심력으로 바깥 벽에 롤러가 닿는다
    v.latVis += ((c.scrape ? c.scrapeSide * v.clear : bend * v.clear) - v.latVis) * Math.min(1, 14 * dt);
    const lat = laneLatAt(c, track, c.s) + v.latVis, nx = p.tz, nz = -p.tx;
    // 출발 전: 바닥에 있다가 출발 준비를 누르면 떠오르고(스프링처럼 살짝 넘쳤다가 자리 잡는다), 출발하면 내리꽂혀 튀어 나간다
    const held = isHeld(c, i), up = isUp(c, i);
    if (up && !v.up) { sfx.rise(i === selCar ? 1 : .3); if (i === selCar) haptic('medium'); } v.up = up;
    if (c.t != null && v.goT == null) { v.goT = 0; if (i === selCar) sfx.launch(); } if (c.t == null) v.goT = null; else v.goT += dt;
    if (c.t == null) { const h = v.hover; v.rise += ((up ? held ? 1 : .94 : 0) - h) * 42 * dt - v.rise * 7.5 * dt; v.hover = Math.max(0, h + v.rise * dt); if (!v.hover) v.rise = 0; v.fall = 0; }
    else if (v.hover > 0) { v.fall += dt * 44; v.hover = Math.max(0, v.hover - v.fall * dt); if (v.hover === 0) { sfx.drop(); v.landT = 0; v.puff = .7; if (i === selCar) { shake = Math.max(shake, calm.matches ? 0.1 : 0.55); haptic('heavy'); } } }
    v.rev += ((held ? 1 : up ? 0.3 : 0) - v.rev) * Math.min(1, 7 * dt); v.landT += dt;
    const T = v.t + i * 1.7, hk = c.t == null ? v.hover : 0, bounce = 0.42 * Math.exp(-9 * v.landT) * Math.abs(Math.sin(v.landT * 19));
    const lift = v.hover * HOLD_H + bounce + hk * (Math.sin(T * 1.9) * 0.09 + Math.sin(T * 4.7) * 0.035 + Math.sin(T * 210) * 0.012);      // 손떨림 + 모터 진동
    // 기울기: 바깥 바퀴를 축으로 안쪽이 들린다. 한계 전에는 원심력만큼 살짝만
    const want = c.leanSide * (c.lean + 0.045 * Math.min(1, c.load)); v.roll += (want - v.roll) * Math.min(1, 24 * dt);
    const go = c.t == null || air ? 0 : kick(v.goT), wheelie = go * 0.2;                       // 튀어 나가는 순간 앞바퀴가 들린다(뒷바퀴를 축으로)
    const buzz = air || c.t == null ? 0 : Math.sin(v.t * 97 + i) * 0.00022 * c.v;             // 노면 이음새를 타는 잔진동
    g.position.set(p.x + nx * lat, (isNaN(c.y) ? 0 : c.y) + 0.03 + lift + buzz + Math.sin(wheelie) * 1.5 + Math.sin(Math.abs(v.roll)) * m.halfW, p.z + nz * lat);
    // 옆으로 옮겨 가는 만큼 차 머리도 돌린다 (웨이브 · 레인체인지)
    const wave = isWave(track.seq[p.piece]); let k = wave ? waveSlope(track.seq[p.piece], p.s - track.pieceStart[p.piece]) : 0;
    if (track.seq[p.piece] === 'lane') k += (laneLatAt(c, track, c.s + 0.5) - laneLatAt(c, track, c.s - 0.5));
    v.yaw = Math.atan2(p.tx + p.tz * k, p.tz - p.tx * k);
    if (wave) v.yaw = Math.atan2(p.tx - p.tz * k, p.tz + p.tx * k);
    v.spin = { x: 0, y: 0, z: 0 };
    const pitch = air ? c.pitch : Math.atan(p.slope + laneLiftAt(c, track, c.s).slope);
    v.pitch = air ? pitch : (v.pitch || 0) + (pitch - (v.pitch || 0)) * (dt ? Math.min(1, 22 * dt) : 1);
    g.position.x += hk * nx * Math.sin(T * 1.3) * 0.08; g.position.z += hk * nz * Math.sin(T * 1.3) * 0.08;
    v.lift = lift;
    g.rotation.set(-v.pitch - wheelie + hk * (0.05 + 0.03 * Math.sin(T * 1.6)) + 0.09 * Math.exp(-10 * v.landT) * Math.sin(v.landT * 24), v.yaw + hk * 0.03 * Math.sin(T * 1.1), v.roll + hk * (0.045 * Math.sin(T * 1.5 + 1) + 0.006 * Math.sin(T * 190)));
    if (dt > 0 && v.goT != null && v.goT < 0.7 && v.hover === 0 && c.state === 'ground') for (const sd of [-1, 1]) for (let q = 0; q < 2; q++) {      // 뒷바퀴에서 튀는 불꽃
      const bx = p.x - p.tx * 1.7 + nx * (lat + sd * 1.2), bz = p.z - p.tz * 1.7 + nz * (lat + sd * 1.2), b = 14 + Math.random() * 20;
      emit(bx, c.y + 0.25, bz, -p.tx * b + nx * sd * Math.random() * 6, 3 + Math.random() * 9, -p.tz * b + nz * sd * Math.random() * 6, 0.25 + Math.random() * 0.3);
    }
    // 급출발 연기와 착지 먼지. 젖은 바닥에서는 옅다
    if (dt > 0) {
      const y = (isNaN(c.y) ? 0 : c.y) + 0.15, dry = 1 - rain.wet * 0.45, R = Math.random, fwd = c.v * TIME_SCALE * 0.55;      // 차를 조금 따라가야 추적 화면에서 보인다
      if (v.puff) { puffs.ring(g.position.x, y, g.position.z, v.puff * dry, p.tx * fwd, p.tz * fwd); v.puff = 0; }
      if (c.state === 'ground' && v.goT != null && v.goT < 0.75 && v.hover === 0) for (const sd of [-1, 1]) for (let q = puffs.count(60 * (1 - v.goT), dt); q > 0; q--)
        puffs.emit(p.x - p.tx * 1.8 + nx * (lat + sd * 1.3), y, p.z - p.tz * 1.8 + nz * (lat + sd * 1.3), p.tx * fwd + nx * sd * R() * 4, 2 + R() * 4, p.tz * fwd + nz * sd * R() * 4, 0.55 + R() * 0.5, 2.8 + R() * 2.2, dry);
    }
    // 코너 불꽃: 바깥쪽 앞뒤 롤러가 벽을 긁으며 튄다. 빠르고 한계에 가까울수록 많이, 크게
    if (bend && dt > 0 && c.state === 'ground') {
      if (i === selCar && c.v > 60 && c.load > .45 && raceT > 4 * TIME_SCALE && !resultShown) caster.say('spark');
      const hot = Math.min(1, 0.25 + c.v / 90 + Math.min(1, c.load) * 0.5 + (c.scrape ? 0.15 : 0)), sp = c.v * TIME_SCALE, R = Math.random;
      for (let q = (calm.matches ? 25 : 80 + 240 * hot) * dt + R(); q >= 1; q--) {
        const fr = R() < 0.65 ? 1.9 : -1.9, side = lat + bend * 1.95, ix = -bend * nx, iz = -bend * nz, b = sp * (0.15 + R() * 0.45), a = 2 + R() * 9;
        sparks.emit(p.x + p.tx * fr + nx * side, (isNaN(c.y) ? 0 : c.y) + 0.7 + R() * 0.5, p.z + p.tz * fr + nz * side, p.tx * b + ix * a, 5 + R() * 11 * (0.5 + hot), p.tz * b + iz * a, 0.22 + R() * 0.33, 0.07 + R() * R() * 0.15 * (0.6 + hot));
      }
    }
  });
  cars.forEach((c, i) => { const v = vis[i], p = v.group.position; v.marker.position.set(p.x, p.y + 5, p.z); v.blob.visible = c.state === 'ground' && c.lean < 0.1; v.blob.position.y = 0.06 - v.hover * HOLD_H; v.blob.scale.setScalar(1 + v.hover * 0.35); v.blob.material.opacity = blobMat.opacity * (1 - 0.55 * v.hover); });
}
function handleEvents(c, i, quiet) {
  const mine = i === selCar, vol = mine ? 1 : 0.35, out = () => { rec.mark('out', i); if (mine) { shake = 0.8; haptic('heavy'); } };
  for (const e of c.events) {
    const col = NAME_COL[i];
    if (e.type === 'finish') { rec.mark('finish', i); if (!finishAt) finishAt = raceT; }
    if (quiet) continue; castEvent(e, i);
    if (e.type === 'land') { sfx.land(vol); vis[i].puff = clampN(0.45 + (e.impact || 0) * 0.02, 0.45, 1); if (mine) { haptic('light'); say('점프 성공! 🚀', '#6dffa8'); shake = Math.max(shake, 0.4); } }
    else if (e.type === 'empty') { if (mine) sfx.empty(); else say(`🪫 ${c.name} 배터리 1%!`, '#ff8d8d'); }
    else if (e.type === 'lift') { if (mine) sfx.lift(); }
    else if (e.type === 'save') { sfx.hit(vol * 0.7); rec.mark('save', i); if (mine && e.peak > 0.2) { say('넘어갈 뻔! 버텼다 😮', '#ffd36b'); shake = Math.max(shake, 0.3); venue.cheer(0.5); } }
    else if (e.type === 'fall') { say(`${c.name} 점프 실패… 추락! 💥`, '#ff8d8d'); sfx.crash(); out(); }
    else if (e.type === 'wallhit') { sfx.hit(vol); if (mine) haptic('medium'); if (mine) shake = Math.max(shake, 0.5); }
    else if (e.type === 'caught') { say(`${c.name} 벽에 걸렸다! 🧱`, '#ffd36b'); sfx.hit(vol); }
    else if (e.type === 'hop') { sfx.land(vol * 0.6); vis[i].puff = 0.3; if (mine) shake = Math.max(shake, 0.25); }
    else if (e.type === 'bounceout') { say(`${c.name} 착지에서 튕겨 나갔다! 💥`, '#ff8d8d'); sfx.crash(); out(); venue.cheer(0.6); }
    else if (e.type === 'flyoff') { say(`${c.name} 코스 아웃! 💥`, '#ff8d8d'); sfx.crash(); out(); venue.cheer(0.6); }
    else if (e.type === 'kidslow' || e.type === 'kidout') {
      const off = e.type === 'kidout'; kidHit[kidPlan.visits[e.visit].kid] = 1; kidJoy[kidPlan.visits[e.visit].kid] = 0; kidCryAt[e.visit] = raceT; sfx.cry(vol); if (off) { sfx.crash(); out(); venue.cheer(0.6); } else { sfx.hit(vol); if (mine) { shake = Math.max(shake, 0.4); haptic('medium'); } }
      say(off ? `👶 아기가 ${c.name}의 차를 툭! 코스 아웃 💥` : `👶 아기가 ${c.name}의 차를 막았어요!`, off ? '#ff8d8d' : '#ffd36b');
    }
    else if (e.type === 'lap' && mine && e.n < LAPS) say(`${c.name} LAP ${e.n} · ${fmtS(e.time)}`, col);
    else if (e.type === 'finish') { say(`🏁 ${c.name} 골인!`, col); beep(880, .4, 'triangle', .14); venue.cheer(1.6); }
  }
}
/** 세로(좁은) 화면에서는 가로 시야가 좁으므로 카메라를 그만큼 뒤로 뺀다 (비율 1 이상이면 1) */
const portraitK = () => (camera.aspect < 1 ? Math.min(2.0, 1 + (1 - camera.aspect) * 0.95) : 1);
const camDefs = () => [8.6 * portraitK(), 3.9 * portraitK()];
const AERIAL_OFF = new THREE.Vector3(0, 66, 24);
function snapCam() {
  const c = cars[selCar], p = sampleAt(track, c.s), y = isNaN(c.y) ? 0 : c.y;
  if (camMode === 1) { const k = portraitK(); camPos.set(p.x + AERIAL_OFF.x * k, y + AERIAL_OFF.y * k, p.z + AERIAL_OFF.z * k); camLook.set(p.x, y, p.z); }
  else { const [d, h] = camDefs(); camPos.set(p.x - p.tx * d, y + h, p.z - p.tz * d); camLook.set(p.x + p.tx * 6, y + 1, p.z + p.tz * 6); }
  camera.position.copy(camPos); camera.lookAt(camLook); camOffOk = false;
}
function fitAerial() {
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9;
  for (let i = 0; i < track.n; i++) { mnx = Math.min(mnx, track.X[i]); mxx = Math.max(mxx, track.X[i]); mnz = Math.min(mnz, track.Z[i]); mxz = Math.max(mxz, track.Z[i]); }
  const cx = (mnx + mxx) / 2, cz = (mnz + mxz) / 2, r = Math.hypot(mxx - mnx, mxz - mnz) / 2 + 25;
  camera.fov = 50; camera.updateProjectionMatrix();
  const h = r / Math.tan(THREE.MathUtils.degToRad(25)) * 1.02 * Math.max(1, 0.85 / camera.aspect);
  controls.target.set(cx, 0, cz); camera.position.set(cx, h, cz + h * 0.18); controls.update();
}
const CAM_KEY = 'mini4wd.camMode';
const orbitCam = () => camMode === 2;      // 마우스로 궤도를 도는 카메라 (항공 전체)
const freeCam = createFreeCam(camera), freeAim = new THREE.Vector3(); let freeTold = false;
/** 사용자가 고른 카메라 모드만 저장. 자유 시점은 멈춘 화면이라 다음 경기로 이어 가지 않는다 */
function pickCam(m) {
  if (m === 3 && camMode === 3) return; setCamMode(m); if (m !== 3) { store.set(CAM_KEY, m); return; }
  if (!freeTold && !resultShown) { freeTold = true; say(matchMedia('(pointer:coarse)').matches ? '한 손가락 둘러보기 · 두 손가락 이동' : '방향키·왼쪽 드래그 이동 · 오른쪽 드래그 둘러보기'); }
}
/** keep: 자유 시점을 새로 잡지 않고 보던 자리로 돌아간다 */
function setCamMode(m, keep = false) {
  camMode = m; controls.enabled = orbitCam(); $('help').classList.toggle('free', m === 3); resetNudge();
  document.querySelectorAll('.camb').forEach(b => b.classList.toggle('on', +b.dataset.m === m));
  vis.forEach(v => { v.marker.visible = m === 1 || m === 2; });
  if (!cars.length) return;
  if (m === 4) { cast.reset(); return; }
  if (m === 2) fitAerial(); else if (m === 3) { if (!keep) freeCam.grab(track.X, track.Z); } else snapCam();
}
/** 레인체인지 근처에서는 추적 카메라가 고가 도로 속에 묻히지 않도록 고가 난간보다 높게 */
function laneCamMinY(c) {
  const lc = track && track.lc; if (!lc || !lc.length) return -Infinity;
  const L = track.Ltot, x = ((c.s % L) + L) % L;
  for (const seg of lc) if (x > seg.s0 - 16 && x < seg.s1 + 4) { const h = sampleAt(track, seg.s0).h; return (isNaN(h) ? 0 : h) + BRIDGE_H + 3.6; }
  return -Infinity;
}
/** 고가 밑(지상 레인)으로 지나는 중인가. 고가를 타는 3레인 차는 처음부터 끝까지 아니다 */
function underBridge(c) {
  const L = track.Ltot, lap = Math.floor(c.s / L) * L, x = c.s - lap;
  for (const g of track.lc) if (x > g.s0 - 16 && x < g.s1 - 6) return laneLatAt(c, track, lap + g.s0) > LANES[2] + 1;
  return false;
}
let camRise = 0; const camBase = new THREE.Vector3();
const RUSH_V0 = 30, RUSH_V1 = 64;      // 바람 줄기가 보이기 시작하는 속도와 가장 세지는 속도
/** 출발 속도선: 화면 가장자리로 뻗는 빛줄기 (추적 카메라에서만) */
let boostOn = false;
function boostFx() {
  const v = mode !== 'build' && !replay && camMode === 0 ? vis[selCar] : null, a = v && v.goT != null && !calm.matches ? Math.min(1, kick(v.goT) * 1.1) : 0, on = a > 0.03;
  if (on || boostOn) { const s = $('boost').style; s.display = on ? 'block' : 'none'; s.opacity = a; s.transform = `scale(${1 + v?.goT * 0.9 || 1}) rotate(${Math.floor((v?.goT || 0) * 24) * 7}deg)`; } boostOn = on;
}
/** 달리는 동안의 속도감: 빠를수록 화면 가장자리가 번지고 바람 줄기가 스쳐 간다 (추적 카메라에서만) */
const speedLines = createSpeedLines(scene), fxAt = new THREE.Vector3(); let rush = 0;
function speedFx(dt) {
  const c = cars[selCar], v = vis[selCar], on = v && c && mode === 'race' && !replay && camMode === 0 && !calm.matches && c.t != null && c.state !== 'crash' && !resultShown;
  const go = on && v.goT != null ? kick(v.goT) : 0, want = on ? Math.min(1, clampN((c.v - RUSH_V0) / (RUSH_V1 - RUSH_V0), 0, 1) + go * 0.6) : 0;
  rush = on ? rush + (want - rush) * Math.min(1, 4 * dt) : 0;
  if (rush > 0.02) fxAt.copy(v.group.position).project(camera);
  quality.speed(rush, fxAt.x / 2 + 0.5, fxAt.y / 2 + 0.5); speedLines.set(rush * (quality.blurs ? 0.5 : 0.95), dt, fxAt.x, fxAt.y, camera.aspect);
}
/* 방향키로 화면 옮기기(자유 시점이 아닌 카메라): 누르는 동안 앞뒤·좌우로 옮겨 가고, 손을 떼면 원래 시점으로 돌아온다 */
const nudge = { f: 0, r: 0, vf: 0, vr: 0, idle: 9, at: new THREE.Vector3() }, nDir = new THREE.Vector3(), nTo = new THREE.Vector3(), nUp = new THREE.Vector3();
const heldAny = (...k) => (k.some(x => held.has(x)) ? 1 : 0), keyMove = () => [heldAny('ArrowUp', 'KeyW') - heldAny('ArrowDown', 'KeyS'), heldAny('ArrowRight', 'KeyD') - heldAny('ArrowLeft', 'KeyA')];
function resetNudge() { nudge.f = nudge.r = nudge.vf = nudge.vr = 0; nudge.idle = 9; nudge.at.set(0, 0, 0); }
function nudgeCam(dt) {
  const [f, r] = keyMove(), n = Math.hypot(f, r) || 1; nudge.idle = f || r ? 0 : nudge.idle + dt;
  if (lookDrag && lookDrag.pan) nudge.idle = 0;      // 마우스로 끄는 동안에는 그 자리에 머문다
  if (!f && !r && !nudge.f && !nudge.r) return;
  camera.getWorldDirection(nDir); const y = Math.max(3, camera.position.y), reach = clampN(y / Math.max(0.2, -nDir.y), 14, 400), zoomed = clampN(camera.fov / 55, 0.35, 1), v = clampN(reach * 1.1, 28, 240) * zoomed, k = 1 - Math.exp(-12 * dt), max = Math.max(45, reach * 0.9) * zoomed;
  if (Math.hypot(nDir.x, nDir.z) < 0.02) nDir.copy(nUp.set(0, 1, 0).applyQuaternion(camera.quaternion)); nDir.y = 0; nDir.normalize();
  nudge.vf += (f / n * v - nudge.vf) * k; nudge.vr += (r / n * v - nudge.vr) * k; nudge.f += nudge.vf * dt; nudge.r += nudge.vr * dt;
  const len = Math.hypot(nudge.f, nudge.r); if (len > max) { nudge.f *= max / len; nudge.r *= max / len; }
  if (nudge.idle > 0.3) { const b = Math.exp(-4.5 * dt); nudge.f *= b; nudge.r *= b; if (Math.hypot(nudge.f, nudge.r) < 0.02) nudge.f = nudge.r = nudge.vf = nudge.vr = 0; }
  nTo.set(nDir.x * nudge.f - nDir.z * nudge.r, 0, nDir.z * nudge.f + nDir.x * nudge.r);
  if (camMode === 2) { nDir.copy(nTo).sub(nudge.at); camera.position.add(nDir); controls.target.add(nDir); } else camera.position.add(nTo);      // 항공 전체는 보는 점도 함께 옮긴다
  nudge.at.copy(nTo);
}
/** 마우스 왼쪽 드래그: 화면을 잡아끄는 만큼 옮긴다 (손을 떼면 방향키처럼 돌아온다) */
function nudgeDrag(dx, dy) {
  camera.getWorldDirection(nDir); const k = 2 * clampN(Math.max(3, camera.position.y) / Math.max(0.2, -nDir.y), 14, 400) * Math.tan(camera.fov / 114.6) / innerHeight; nudge.f += dy * k; nudge.r -= dx * k; nudge.idle = 0;
}
/* 대기 화면(방·홈): 같은 조작이지만 돌아갈 차가 없으므로 옮긴 자리에 그대로 머문다 */
const roomVel = { f: 0, r: 0 };
function moveRoom(f, r) {
  camera.getWorldDirection(nDir); if (Math.hypot(nDir.x, nDir.z) < 0.02) nDir.copy(nUp.set(0, 1, 0).applyQuaternion(camera.quaternion)); nDir.y = 0; nDir.normalize();
  const t = controls.target, b = venue.rect, x = clampN(t.x + nDir.x * f - nDir.z * r, b.x0 - 40, b.x1 + 40) - t.x, z = clampN(t.z + nDir.z * f + nDir.x * r, b.z0 - 40, b.z1 + 40) - t.z;
  t.x += x; t.z += z; camera.position.x += x; camera.position.z += z;
}
const roomDrag = (dx, dy) => { const k = 2 * camera.position.distanceTo(controls.target) * Math.tan(camera.fov / 114.6) / innerHeight; moveRoom(dy * k, -dx * k); };
function roomKeys(dt) {
  const [f, r] = keyMove(), n = Math.hypot(f, r) || 1, v = clampN(camera.position.distanceTo(controls.target) * 0.8, 28, 240), k = 1 - Math.exp(-12 * dt); if (f || r) { if (V.screen === 'room') V.spin = false; }
  roomVel.f += (f / n * v - roomVel.f) * k; roomVel.r += (r / n * v - roomVel.r) * k; if (Math.hypot(roomVel.f, roomVel.r) > 0.05) moveRoom(roomVel.f * dt, roomVel.r * dt);
}
function updateCamera(dt) { followCamera(dt); if (camMode !== 3) nudgeCam(dt); }
function followCamera(dt) {
  const c = cars[selCar], g = vis[selCar].group;
  if (camMode === 4) { cast.view(camera, g.position, dt, false, portraitK()); return; }
  if (camMode === 2) { controls.update(); return; }
  if (camMode === 3) { const on = heldAny; freeCam.tick(dt, ...keyMove(), on('Equal', 'NumpadAdd') - on('Minus', 'NumpadSubtract')); return; }
  // 떠오르는 차를 카메라가 다 따라가면 떠 보이지 않으므로, 뜬 높이의 일부만 따라간다
  const gv = vis[selCar], up = c.state === 'crash' ? 0 : gv.lift, base = camBase.copy(g.position), go = gv.goT == null ? 0 : kick(gv.goT) * (calm.matches ? 0.25 : 1); base.y -= up * 0.7;
  const k = 1 - Math.exp(-13 * dt);
  let tx, ty, tz;
  if (!camOffOk) { camOff.copy(camPos).sub(base); camOffOk = true; }
  const follow = () => { camOff.x += (tx - base.x - camOff.x) * k; camOff.y += (ty - base.y - camOff.y) * k; camOff.z += (tz - base.z - camOff.z) * k; camPos.copy(base).add(camOff); };
  if (camMode === 1) {   // 항공 추적: 방위 고정(북), 시점 회전은 lookYaw/lookPitch/lookZoom
    const len = AERIAL_OFF.length() * lookZoom * portraitK(), e = THREE.MathUtils.clamp(Math.atan2(AERIAL_OFF.y, AERIAL_OFF.z) + lookPitch, 0.15, 1.5);
    tx = base.x + Math.sin(lookYaw) * len * Math.cos(e); ty = base.y + len * Math.sin(e); tz = base.z + Math.cos(lookYaw) * len * Math.cos(e);
    follow();
    camera.position.copy(camPos); camera.lookAt(base.x, base.y, base.z);
    camera.fov += (55 - camera.fov) * Math.min(1, 5 * dt); camera.updateProjectionMatrix(); return;
  }
  // 추적: 차 뒤 기본 위치에서 lookYaw(좌우)·lookPitch(상하)·lookZoom(거리) 만큼 차 주위를 회전
  const p = sampleAt(track, c.s), yaw = c.state === 'crash' ? camH : Math.atan2(p.tx, p.tz);
  camH += wrapAngle(yaw - camH) * (1 - Math.exp(-8 * dt));
  camRise += (Math.min(1.2, Math.abs(wrapAngle(yaw - camH))) * 6 - camRise) * (1 - Math.exp(-5 * dt));      // 코너에서는 조금 올라가 벽 너머로 차가 보이게
  const [d, h0] = camDefs(), h = h0 + camRise + go * 3.2, back = d + c.v * 0.05 + go * 5.5 - Math.min(1, gv.hover) * d * 0.1;      // 출발하는 순간 차가 카메라를 떼어 놓고 튀어 나간다
  const len = Math.hypot(back, h) * lookZoom, e = THREE.MathUtils.clamp(Math.atan2(h, back) + lookPitch, 0.03, 1.45), az = camH + Math.PI + lookYaw;
  tx = base.x + Math.sin(az) * len * Math.cos(e); ty = Math.max(base.y + len * Math.sin(e), laneCamMinY(c)); tz = base.z + Math.cos(az) * len * Math.cos(e);
  follow(); camPos.y = Math.max(camPos.y, laneCamMinY(c));
  const fw = Math.max(0, 1 - (Math.abs(lookYaw) + Math.abs(lookPitch)) * 2);      // 시점을 돌리면 차 자체를 바라봄
  const dist = Math.hypot(camPos.x - base.x, camPos.z - base.z) || 1, mid = camPos.y - (camPos.y - g.position.y - 0.7) * (dist + 6 * fw) / dist, flo = base.y + 1.2;
  const camY = flo + (mid - flo) * Math.min(1, up / HOLD_H);      // 떠오르면 차가 화면 한가운데 오게 본다
  camLook.set(base.x + Math.sin(camH) * 6 * fw, camY, base.z + Math.cos(camH) * 6 * fw);
  camera.position.copy(camPos);
  if (shake > 0) { camera.position.x += (Math.random() - .5) * shake; camera.position.y += (Math.random() - .5) * shake; shake = Math.max(0, shake - dt * 2); }
  camera.lookAt(camLook);
  const fov = c.t == null ? (greenPerf ? 48 : counting ? 58 - 8 * Math.min(1, countT / COUNT) : 58) : Math.min(76, 58 + c.v * 0.17) + go * 20; camera.fov += (fov - camera.fov) * Math.min(1, (go > 0.05 ? 13 : 5) * dt);      // 숨을 참듯 조여 들다가 출발하면 확 넓어진다
  camera.updateProjectionMatrix();
}

/* ---- 시점 조작 (대기 화면과 주행 화면 공통): 방향키·마우스 왼쪽 드래그 = 앞뒤·좌우 이동, 오른쪽 드래그 = 둘러보기, 휠·+/- = 확대 ---- */
let lookYaw = 0, lookPitch = 0, lookZoom = 1;
const held = new Set(), CAM_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract'];
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
function resetLook() { lookYaw = 0; lookPitch = 0; lookZoom = 1; }
function applyKeyCam(dt) {
  if (mode === 'build') roomKeys(dt);
  if (!held.size || (mode !== 'build' && camMode === 3)) return;      // 자유 시점의 이동은 updateCamera 에서
  const zm = ((held.has('Equal') || held.has('NumpadAdd')) ? 1 : 0) - ((held.has('Minus') || held.has('NumpadSubtract')) ? 1 : 0);
  if (!zm) return;      // 방향키는 이동(roomKeys · nudgeCam · freeCam), 여기서는 +/- 확대만
  if (mode === 'build' || orbitCam()) {
    const off = camera.position.clone().sub(controls.target), sp = new THREE.Spherical().setFromVector3(off);
    sp.radius = clampN(sp.radius * Math.exp(-zm * 1.2 * dt), 15, 900);
    camera.position.copy(controls.target).add(off.setFromSpherical(sp)); camera.lookAt(controls.target);
  } else {
    lookZoom = clampN(lookZoom * Math.exp(-zm * 1.2 * dt), 0.4, 3);
  }
}
addEventListener('keydown', e => {
  if (e.target && ['SELECT', 'INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
  if (modalOpen()) return;
  if (CAM_KEYS.includes(e.code)) { if (e.code.startsWith('Arrow')) e.preventDefault(); held.add(e.code); }
  else if (/^Key[WASD]$/.test(e.code) && !e.ctrlKey && !e.metaKey && !e.altKey) held.add(e.code);
});
addEventListener('keyup', e => held.delete(e.code));
addEventListener('blur', () => held.clear());
let lookDrag = null, pinchDist = 0; const pinchMid = { x: 0, y: 0 };
canvas.addEventListener('contextmenu', ev => { if (mode !== 'build') ev.preventDefault(); });
const lookPts = new Map();                                   // 터치 중인 포인터들: 한 손가락 = 시점 회전, 두 손가락 = 핀치 확대
canvas.addEventListener('pointerdown', ev => {
  const left = ev.pointerType === 'mouse' && ev.button === 0;
  if (mode === 'build') { if (left && !E.drag && !(canEdit() && E.armed)) { lookDrag = { x: ev.clientX, y: ev.clientY, room: true }; canvas.setPointerCapture(ev.pointerId); } return; }      // 부품을 잡았거나 놓는 중이면 화면은 그대로
  if (orbitCam() && !left) return;
  lookPts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); canvas.setPointerCapture(ev.pointerId);
  if (lookPts.size === 2) { const [a, b] = [...lookPts.values()]; pinchDist = Math.hypot(a.x - b.x, a.y - b.y); pinchMid.x = (a.x + b.x) / 2; pinchMid.y = (a.y + b.y) / 2; lookDrag = null; }
  else lookDrag = { x: ev.clientX, y: ev.clientY, pan: left };      // 마우스 왼쪽은 이동, 오른쪽(과 터치)은 둘러보기
});
canvas.addEventListener('pointermove', ev => {
  if (lookPts.has(ev.pointerId)) lookPts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (lookPts.size === 2 && pinchDist > 0) {
    const [a, b] = [...lookPts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (camMode === 3) {
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; freeCam.pan(mx - pinchMid.x, my - pinchMid.y); pinchMid.x = mx; pinchMid.y = my;
      if (d > 4) { freeCam.dolly(clampN(1 - pinchDist / d, -.3, .3)); pinchDist = d; } return;
    }
    if (d > 4) { lookZoom = clampN(lookZoom * pinchDist / d, 0.4, 3); pinchDist = d; }
    return;
  }
  if (!lookDrag) return;
  if (lookDrag.room || (lookDrag.pan && camMode !== 3)) { (lookDrag.room ? roomDrag : nudgeDrag)(ev.clientX - lookDrag.x, ev.clientY - lookDrag.y); lookDrag.x = ev.clientX; lookDrag.y = ev.clientY; return; }
  if (camMode === 3) { freeCam[lookDrag.pan ? 'pan' : 'look'](ev.clientX - lookDrag.x, ev.clientY - lookDrag.y); lookDrag.x = ev.clientX; lookDrag.y = ev.clientY; return; }
  lookYaw -= (ev.clientX - lookDrag.x) * 0.006; lookPitch = clampN(lookPitch + (ev.clientY - lookDrag.y) * 0.005, -0.6, 1.2);
  lookDrag.x = ev.clientX; lookDrag.y = ev.clientY;
});
const endLookDrag = ev => {
  lookPts.delete(ev.pointerId); pinchDist = 0;
  if (lookPts.size === 1) { const [p] = [...lookPts.values()]; lookDrag = { x: p.x, y: p.y }; }       // 두 손가락 중 하나를 떼면 남은 손가락으로 계속 회전
  else if (lookDrag) { lookDrag = null; }
  try { canvas.releasePointerCapture(ev.pointerId); } catch { /* */ }
};
canvas.addEventListener('pointerup', endLookDrag); canvas.addEventListener('pointercancel', endLookDrag);
canvas.addEventListener('wheel', ev => { if (mode === 'build' || orbitCam()) return; ev.preventDefault(); if (camMode === 3) { freeCam.dolly(clampN(-ev.deltaY * 0.0012, -.3, .3)); return; } lookZoom = clampN(lookZoom * Math.exp(ev.deltaY * 0.001), 0.4, 3); }, { passive: false });
const NAME_COL = ['#a9ccff', '#ffa3ae', '#97f0b8'];      // 어두운 바탕 위에서 잘 읽히는 차 색(파랑·빨강·초록)
function updateStandings() {
  const rk = ranking(), el = $('stand');
  let h = `<div class="head"><svg class="ic" viewBox="0 0 24 24"><use href="#i-flag"/></svg>${LAPS}랩 · ${fmtS(raceT)}</div>`;
  rk.forEach((c, i) => {
    const st = c.state === 'crash' ? '💥' : c.state === 'air' ? '🚀' : c.scrape ? '🔥' : isEmpty(c) ? '🪫' : '';
    const info = c.finished ? fmtS(c.finishTime) : `LAP ${Math.max(1, Math.min(LAPS, c.laps + 1))}/${LAPS} · ${Math.round(c.v * KMH)}km/h`;
    h += `<div class="r ${c.colorIdx === selCar ? 'sel' : ''}" data-i="${c.colorIdx}"><b>${i + 1}</b><span class="dot" style="background:${hexs(STYLES[c.colorIdx].main)}"></span><span class="n">${c.name} ${st}</span><span class="t">${info}</span></div>`;
  });
  el.innerHTML = h; el.querySelectorAll('.r').forEach(r => r.onclick = () => { selCar = +r.dataset.i; });
}
function showResult() {
  const rk = ranking(), win = rk[0]; hideBattPop(); renderResBatt(); if (earned && earned.got) setTimeout(() => sfx.bolt(3), 350);
  $('resTitle').textContent = win.finished ? `🏆 ${win.name} 우승!` : '완주한 차가 없어요';
  $('resTable').innerHTML = '<tr><th>순위</th><th>차</th><th>기록</th><th>출발</th><th>베스트 랩</th><th>코스아웃</th></tr>' + rk.map((c, i) =>
    `<tr class="${c.colorIdx === meIdx ? 'me' : ''}"><td>${i + 1}</td><td style="color:${NAME_COL[c.colorIdx]};font-weight:800">${c.name}</td><td>${c.finished ? fmtS(c.finishTime) : c.goMs == null ? '출발 안 함' : '주행 중'}</td><td>${c.goMs == null ? '--' : (c.goMs / 1000).toFixed(3) + '초'}</td><td>${fmtS(c.bestLap)}</td><td>${c.crashes}</td></tr>`).join('');
  $('result').classList.remove('hide');
  if (win.finished) startConfetti(); if (win.finished) caster.say(win.colorIdx === meIdx ? 'win' : 'end');
}
/** 레이스 1회 완주 → 해금 확인. 새로 열린 부품을 결과 화면에 보여 준다 */
function countRace() {
  const el = $('resUnlock'); el.innerHTML = ''; el.classList.add('hide');
  if (V.role === 'spectator' || !released) return;      // 관전이거나 한 번도 출발하지 않았으면 세지 않는다
  const me = cars[meIdx];
  if (me && !garageLocked()) {
    const z = battery.z, solo = cars.length === 1, first = !solo && me.finished && ranking()[0] === me;
    setBattery(settle(battery, { solo, first })); earned = { solo, first, got: battery.z > z };
  }
  races++; store.set('mini4wd.races', races); updateUnlockDot(); renderMyCar();
  // 어떤 부품이 열렸는지는 커스텀 화면에서 확인 — 결과 팝업에는 해금 사실만 알린다
  const newParts = unlocksAt(races).length > 0, newGarage = races === GARAGE_UNLOCK, nx = nextUnlock(races);
  const next = garageLocked() ? `<div class="ru-next">미니카 커스텀까지 레이스 <b>${GARAGE_UNLOCK - races}회</b></div>`
    : nx ? `<div class="ru-next">다음 해금까지 레이스 <b>${nx.at - races}회</b></div>` : '<div class="ru-next">🎉 모든 부품을 해금했어요!</div>';
  const got = newGarage || newParts;
  el.innerHTML = got
    ? `<div class="ru-h">🔓 ${newGarage ? '미니카 커스텀이 열렸어요!' : '새 부품 해금!'} <small>(레이스 ${races}회 완주)</small></div><div class="ru-sub">미니카 커스텀에서 확인해 보세요</div>${next}`
    : `<div class="ru-h sm">🏁 레이스 ${races}회 완주</div>${next}`;
  el.classList.toggle('got', got); el.classList.remove('hide');
}
/* 우승 팝업: 색종이가 위에서 떨어지는 효과 (팝업이 닫히면 멈춘다) */
let confettiRaf = 0;
function startConfetti() {
  const cv = $('confetti'), g = cv.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
  const W = cv.width, H = cv.height, COLORS = ['#ffd23f', '#ff5d5d', '#4da0ff', '#6dffa8', '#ff9ad5', '#ffffff', '#ff9f43'];
  const N = innerWidth < 600 ? 90 : 160, rnd = (a, b) => a + Math.random() * (b - a);
  const mk = (initial) => ({ x: rnd(0, W), y: initial ? rnd(-H, 0) : rnd(-60, -10) * dpr, w: rnd(6, 12) * dpr, h: rnd(10, 18) * dpr, vy: rnd(120, 260) * dpr, vx: rnd(-40, 40) * dpr,
    rot: rnd(0, 6.28), vr: rnd(-6, 6), ph: rnd(0, 6.28), sw: rnd(0.8, 2), c: COLORS[(Math.random() * COLORS.length) | 0] });
  const ps = Array.from({ length: N }, () => mk(true));
  cancelAnimationFrame(confettiRaf);
  let last = performance.now();
  const tick = now => {
    if ($('result').classList.contains('hide')) { g.clearRect(0, 0, W, H); return; }
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    g.clearRect(0, 0, W, H);
    for (let i = 0; i < ps.length; i++) {
      let p = ps[i];
      p.y += p.vy * dt; p.ph += p.sw * dt * 3; p.x += (p.vx + Math.sin(p.ph) * 40 * dpr) * dt; p.rot += p.vr * dt;
      if (p.y > H + 30 * dpr) p = ps[i] = mk(false);
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.scale(1, Math.cos(p.ph * 1.7)); g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore();
    }
    confettiRaf = requestAnimationFrame(tick);
  };
  confettiRaf = requestAnimationFrame(tick);
}

/* ====================================================================
 *  키보드
 * ==================================================================== */
addEventListener('keydown', e => {
  if (garage.isOpen()) { if (e.code === 'Escape') garage.close(); return; }
  if (modalOpen()) { if (e.code === 'Escape') closeModal(); return; }
  if (e.target && ['SELECT', 'INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
  if (mode === 'build') {
    if (!canEdit()) return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); undo(e.shiftKey ? 1 : -1); return; }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') { e.preventDefault(); undo(1); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyZ') rotateKey(-1);
    else if (e.code === 'KeyX') rotateKey(1);
    else if (e.code === 'KeyF') flipKey();
    else if (e.code === 'KeyQ') { E.armed = null; E.anchorMode = false; recompute(false); }
    else if (e.code === 'Digit0') fitCamera(true);
    else if (e.code === 'Delete' || e.code === 'Backspace') { e.preventDefault(); deleteSelected(); }
    else if (e.code === 'Escape') { E.armed = null; E.selId = null; E.anchorMode = false; recompute(false); }
    else if (e.code === 'Enter' && E.armed) placeGhost();
    else if (/^Digit\d$/.test(e.code)) { const i = e.code === 'Digit0' ? 9 : +e.code.slice(-1) - 1; if (PAL_ORDER[i]) arm(PAL_ORDER[i]); }
    return;
  }
  if (e.repeat) return;
  if (e.code === 'KeyE' && !e.repeat) askLeave();
  if (e.code === 'KeyM') setMuted(!isMuted());
  if (e.code === 'KeyC') pickCam((camMode + 1) % 5);
  if (e.code === 'KeyV') pickCam(camMode === 2 ? 0 : 2);
  if (e.code === 'Digit0') resetCam();
  if (['Digit1', 'Digit2', 'Digit3'].includes(e.code) && +e.code.slice(-1) - 1 < cars.length) selCar = +e.code.slice(-1) - 1;
});
/* 카메라 변경 버튼 하나 → 누르면 나머지 카메라 버튼이 펼쳐진다 */
const closeCamMenu = () => $('camMenu').classList.add('hide');
$('camToggle').onclick = () => $('camMenu').classList.toggle('hide');
document.querySelectorAll('.camb').forEach(b => { b.onclick = () => { if (mode !== 'build' && cars.length) pickCam(+b.dataset.m); closeCamMenu(); }; });
/** 시점 초기화. 자유 시점은 내가 보던 차 바로 뒤로 돌아가 거기서 다시 멈춘다 */
function resetCam() { resetLook(); if (camMode === 3) { snapCam(); camera.fov = 58; camera.updateProjectionMatrix(); } if (camMode >= 2 && cars.length) setCamMode(camMode); }
$('camReset').onclick = () => { resetCam(); closeCamMenu(); };
$('toEditor').onclick = askLeave; $('editBtn').onclick = toEditor;

/* ====================================================================
 *  화면 흐름 (홈 → 방) / 랭킹 — 백엔드는 src/backend.js (현재는 더미)
 * ==================================================================== */
setSeedCourses(Object.entries(PRESETS).map(([name, seq]) => ({ name, seq })));
const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const mName = id => (MOTORS.find(m => m.id === id) || {}).name || id;
const tName = id => (TIRES.find(t => t.id === id) || {}).name || id;
const modalOpen = () => !$('modal').classList.contains('hide');
let modalCleanup = null;
function openModal(title, html) { $('modalTitle').textContent = title; $('modalBody').innerHTML = html; $('modal').classList.remove('hide'); }
function closeModal() { $('modal').classList.add('hide'); const f = modalCleanup; modalCleanup = null; if (f) f(); }
$('modalClose').onclick = closeModal;
/** 랭킹 보드 키: 코스(부품 순서) + ~v2(속도 조정 이후 실제 시간 기준). hint: 더미 기록 생성용 대략적 소요 시간 */
const boardKey = seq => courseKey(seq) + '~v3';
const boardHint = tr => l => tr.Ltot * l / 52 / TIME_SCALE;
const courseInfo = () => loop.valid ? { key: boardKey(loop.seq), hint: boardHint(loop.track) } : null;   // ~v3: 손 출발 + 새 물리 (~v2 기록은 그대로 보관) / ~v2: 실제 시간 기준 기록(속도 조정 이후) — 예전 기록과 섞이지 않게 보드 분리   // hint: 더미 기록 생성용 대략적 소요 시간
const DUMMY_NOTE = backend.rankKind === 'firebase' ? '' : '<div class="hint">※ 지금은 더미 데이터예요. 기록은 이 브라우저에만 저장됩니다.</div>';

/* ---- 랭킹 창 (홈 메뉴): 내 기록 + 코스별 전체 랭킹 ----
 * 코스별 랭킹은 사람마다 최고 기록 1개 → 새 사람이 완주할수록 참가자가 계속 늘어난다.
 * 서버 읽기를 아끼려고 탭을 누를 때만 불러오고, 창이 열려 있는 동안은 결과를 기억한다. */
const rankTr = (x, rank) => `<tr class="${x.me ? 'me' : ''}"><td>${rank <= 3 ? ['🥇', '🥈', '🥉'][rank - 1] : rank}</td><td>${esc(x.name)}${x.me ? ' <b>(나)</b>' : ''}</td><td>${fmt(x.time)}</td><td>${fmt(x.best)}</td><td class="rk-set">${mName(x.motor)} / ${tName(x.tire)}</td></tr>`;
/** 상위 기록 표. 내 줄은 강조하고, 상위에 없으면 맨 아래에 따로 붙인다 */
const rankTable = r => `<table class="rk"><tr><th>#</th><th>이름</th><th>기록</th><th>베스트 랩</th><th>세팅</th></tr>${r.rows.map(x => rankTr(x, x.rank)).join('')}${r.myBest && !r.rows.some(x => x.me) ? `<tr class="rk-gap"><td colspan="5">⋯</td></tr>${rankTr({ ...r.myBest, me: true }, r.myRank)}` : ''}</table>`;
function rankCourses() {
  const list = presetNames.map(name => ({ id: 'p:' + name, name, seq: PRESETS[name], level: PRESET_LEVEL[name] || 0 }));
  if (loop.valid && !list.some(c => courseKey(c.seq) === courseKey(loop.seq))) list.push({ id: 'cur', name: V.screen === 'room' ? '이 방의 코스' : '내가 만든 코스', seq: loop.seq.slice(), level: 0 });
  return list.map(c => { const tr = buildTrack(c.seq); return { ...c, key: boardKey(c.seq), hint: boardHint(tr), len: tr.Ltot }; });
}
async function showRankingHome(startId) {
  const courses = rankCourses(), cache = new Map(), laps = LAPS_FIXED;
  let cur = startId || 'me', token = 0;
  openModal('🏆 랭킹', '');
  const tabs = () => `<div class="rk-tabs">${[{ id: 'me', name: '👤 내 기록' }, ...courses].map(c => `<button class="btn rk-tab ${c.id === cur ? 'on' : ''}" data-id="${esc(c.id)}">${esc(c.name)}</button>`).join('')}</div>`;
  const render = html => {
    if (!modalOpen()) return;
    const sc = $('modalBody').querySelector('.rk-tabs'), x = sc ? sc.scrollLeft : 0;
    $('modalBody').innerHTML = tabs() + `<div class="rk-body">${html}</div>` + DUMMY_NOTE;
    const nt = $('modalBody').querySelector('.rk-tabs'); nt.scrollLeft = x;
    const on = nt.querySelector('.on'); if (on && !sc) on.scrollIntoView({ block: 'nearest', inline: 'center' });
    nt.querySelectorAll('[data-id]').forEach(b => b.onclick = () => { cur = b.dataset.id; show(); });
  };
  const load = c => { if (!cache.has(c.id)) cache.set(c.id, backend.topRecords({ courseKey: c.key, laps, hint: c.hint(laps), limit: c.lim || 10 }).catch(() => null)); return cache.get(c.id); };
  async function show() {
    const my = ++token;
    render('<div class="hint" style="padding:18px 0;text-align:center">불러오는 중…</div>');
    if (cur === 'me') {
      const rs = await Promise.all(courses.map(c => load(c)));
      if (my !== token) return;
      const done = rs.filter(r => r && r.myBest).length;
      render(`<div class="rk-sum">🏁 레이스 완주 <b>${races}회</b> · 기록이 있는 코스 <b>${done}/${courses.length}</b></div>
        <table class="rk"><tr><th>코스</th><th>내 최고 기록</th><th>순위</th></tr>${courses.map((c, i) => { const r = rs[i];
          return `<tr class="rk-row" data-go="${esc(c.id)}"><td>${esc(c.name)}${c.level ? ` <small class="rk-lv">${'★'.repeat(c.level)}</small>` : ''}</td><td>${r && r.myBest ? fmt(r.myBest.time) : '<span class="hint">—</span>'}</td><td>${r && r.myRank ? `<b>${r.myRank}</b>/${r.total}` : r ? `<span class="hint">${r.total}명 참가</span>` : '<span class="hint">오류</span>'}</td></tr>`; }).join('')}</table>
        <div class="hint" style="margin-top:6px">코스 이름을 누르면 그 코스의 전체 랭킹을 볼 수 있어요.</div>`);
      $('modalBody').querySelectorAll('[data-go]').forEach(t => t.onclick = () => { cur = t.dataset.go; show(); });
      return;
    }
    const c = courses.find(x => x.id === cur); if (!c) return;
    const r = await load(c);
    if (my !== token) return;
    if (!r) { render('<div class="hint" style="padding:18px 0;text-align:center">랭킹을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</div>'); return; }
    render(`<div class="rk-sum"><b>${esc(c.name)}</b>${c.level ? ` <span class="rk-lv">${'★'.repeat(c.level)}</span>` : ''} · ${c.seq.length}개 부품 · ${laps}랩<br>
        참가자 <b>${r.total}명</b> · ${r.myRank ? `내 순위 <b>${r.myRank}위</b> (${fmt(r.myBest.time)})` : '아직 내 기록이 없어요'}</div>
      ${r.rows.length ? rankTable(r)
        : '<div class="hint" style="padding:14px 0;text-align:center">아직 기록이 없어요. 첫 기록의 주인공이 되어 보세요!</div>'}`);
  }
  show();
}

/* ---- 랭킹 (결과 화면에서 열기) ---- */
async function showRanking() {
  const ci = courseInfo(), laps = LAPS_FIXED;
  if (!ci) { openModal('🏆 코스 랭킹', '<div class="hint">완성된 코스가 있어야 랭킹을 볼 수 있어요.</div>'); return; }
  openModal(`🏆 코스 랭킹 · ${laps}랩`, '<div class="hint">불러오는 중…</div>');
  const r = await backend.topRecords({ courseKey: ci.key, laps, hint: ci.hint(laps), limit: 10 });
  if (!modalOpen()) return;
  $('modalBody').innerHTML = `<div class="hint" style="margin:0 0 6px">코스 ${ci.key} · ${loop.seq.length}개 부품 · ${loop.track.Ltot.toFixed(0)}m ${r.myRank ? `· <b>내 순위 ${r.myRank}/${r.total}위</b>` : '· 아직 내 기록이 없어요'}</div>
    ${rankTable(r)}${DUMMY_NOTE}`;
}
async function submitMyRecord() {
  const el = $('resRank'); el.textContent = '';
  const me = cars[0], ci = courseInfo();
  if (V.role === 'spectator' || !me || !me.finished || !ci) return;
  const best = isFinite(me.bestLap) && me.bestLap > 0 ? me.bestLap : me.finishTime / LAPS;
  const r = await backend.submitRecord({ courseKey: ci.key, laps: LAPS, hint: ci.hint(LAPS), time: me.finishTime / TIME_SCALE, best: best / TIME_SCALE, motor: roster[0].motor, tire: roster[0].tire });
  el.innerHTML = r.improved ? `🏅 기록 저장! 이 코스(${LAPS}랩) <b>${r.rank}위 / ${r.total}명</b>` : `이 코스(${LAPS}랩) 내 최고 기록보다 느려요 · 현재 순위 ${r.rank}위 / ${r.total}명`;
}
$('resRankBtn').onclick = () => showRanking();
$('homeRank').onclick = () => showRankingHome();

/* ---- 배경음악: 접속하면 바로 재생 (브라우저가 막으면 첫 터치/키 입력에서 시작), 버튼으로 끄고 켜기 ---- */
const bgm = new Audio('assets/sounds/bgm.mp3'), BGM_VOL = 0.35; bgm.loop = true; bgm.volume = BGM_VOL; bgm.preload = 'auto';   // 음원은 최대 -1.7dB 로 키워 둠(원본은 -20dB 로 너무 작았음)
let bgmOn = store.get('mini4wd.bgm', true) !== false, bgmWait = false;
function bgmUI() { const b = $('bgmBtn'); b.querySelector('use').setAttribute('href', bgmOn ? '#i-snd' : '#i-mute'); b.title = bgmOn ? '배경음악 끄기' : '배경음악 켜기'; b.classList.toggle('off', !bgmOn); }
function bgmPlay() {
  if (!bgmOn || document.hidden) return;
  bgm.play().catch(() => {
    if (matchMedia('(max-width:820px), (max-height:560px)').matches) return;     // 모바일: 방 만들기 / 참여하기 버튼을 누를 때 시작
    if (bgmWait) return; bgmWait = true;                    // PC: 자동 재생이 막히면 처음 누르는 순간 시작
    const go = () => { bgmWait = false; removeEventListener('pointerdown', go, true); removeEventListener('keydown', go, true); bgmPlay(); };
    addEventListener('pointerdown', go, true); addEventListener('keydown', go, true);
  });
}
$('bgmBtn').onclick = () => { bgmOn = !bgmOn; store.set('mini4wd.bgm', bgmOn); if (bgmOn) bgmPlay(); else bgm.pause(); bgmUI(); };
const soundPause = on => { pauseAudio(on); if (on) { caster.stop(); bgm.pause(); } else bgmPlay(); };
document.addEventListener('visibilitychange', () => soundPause(document.hidden));
bgmUI(); bgmPlay();

/* ---- 화면 전환 ---- */
let roomUnsub = null, listUnsub = null, lastStartAt = 0, savedPieces = null, roomSnap = null, lastSyncKey = undefined;
/* ---- 모바일: 좌/우 패널을 아래 시트로 바꾸고 탭으로 전환 (데스크톱에서는 CSS 가 무시) ---- */
let mobTab = 'left';
function setMobTab(tab) {
  mobTab = tab; $('editor').dataset.tab = tab;           // 'left' | 'right' | 'none'(둘 다 닫음)
  $('mtLeft').classList.toggle('on', tab === 'left'); $('mtRight').classList.toggle('on', tab === 'right');
  syncView();
}
/** 휴대폰: 편집 바를 부품 ↔ 추천 코스로 바꾼다 */
function showPresets(on) {
  $('left').classList.toggle('showPresets', on); const b = $('presetBtn'); b.setAttribute('aria-expanded', on); b.innerHTML = on ? '🧩 부품 보기' : '🏁 추천 코스'; syncView();
}
$('presetBtn').onclick = () => showPresets(!$('left').classList.contains('showPresets')); showPresets(false);
$('mtLeft').onclick = () => setMobTab(mobTab === 'left' ? 'none' : 'left');          // 같은 탭을 다시 누르면 닫힘
$('mtRight').onclick = () => setMobTab(mobTab === 'right' ? 'none' : 'right');
$('xLeft').onclick = $('xRight').onclick = () => setMobTab('none');
/* 모바일: 참여 인원 / 시작 버튼은 방 정보 시트 밖의 고정 영역으로 옮기고, 데스크톱으로 돌아가면 원래 패널 자리로 되돌린다 */
const mqMobile = matchMedia('(max-width:820px), (max-height:560px)');
{
  const plist = $('plist'), startBox = $('startBox'), plNext = plist.nextSibling, sbNext = startBox.nextSibling, right = $('right'), leaveBtn = $('leaveBtn'), leaveRow = $('leaveRow');
  const relayout = () => {
    if (mqMobile.matches) { $('mobPlist').appendChild(plist); $('mobStart').appendChild(startBox); $('mobLeave').appendChild(leaveBtn); leaveRow.classList.add('hide'); }
    else { right.insertBefore(plist, plNext); right.insertBefore(startBox, sbNext); leaveRow.appendChild(leaveBtn); leaveRow.classList.remove('hide'); }
  };
  relayout(); mqMobile.addEventListener('change', relayout);
  new ResizeObserver(es => { for (const e of es) document.documentElement.style.setProperty('--mbh', Math.ceil(e.contentRect.height) + 'px'); syncView(); }).observe($('mobBottom'));
  new ResizeObserver(() => syncView()).observe($('left'));
}
function applyScreen() {
  const home = V.screen === 'home', host = V.role === 'host', editHost = host && !isFixedRoom();
  $('home').classList.toggle('hide', !home);
  $('editor').classList.toggle('hide', home);
  $('title').classList.toggle('hide', home);
  $('left').classList.toggle('hide', !editHost);
  $('startBox').classList.toggle('hide', !host);
  $('waitMsg').classList.toggle('hide', host || home);
  const spec = V.role === 'spectator';
  $('myCar').classList.toggle('hide', spec);
  $('waitMsg').textContent = spec ? '방장이 시작하면 경기를 볼 수 있어요…' : '방장이 시작하길 기다리는 중…';
  V.spin = !home;                      // 화면을 만지거나 옮기기 시작하면 회전이 멈춘다
  controls.autoRotate = true; controls.autoRotateSpeed = 0.8;
  controls.touches.ONE = canEdit() ? null : THREE.TOUCH.ROTATE;             // 터치: 방장이 아니면 한 손가락으로 시점 회전 (두 손가락: 확대/이동은 항상)
  $('editor').classList.toggle('noleft', !editHost); setMobTab(editHost ? mobTab : 'right');
  if (!editHost) { E.armed = null; E.selId = null; E.anchorMode = false; }
  recompute(false);
}

/* ---- 홈: 방 목록 ---- */
function showHome() {
  setStarting(false);      // 시작을 기다리는 중에 방이 닫혀도 팝업이 남지 않게
  if (roomUnsub) { roomUnsub(); roomUnsub = null; }
  if (savedPieces) { pieces = JSON.parse(savedPieces); savedPieces = null; E.selId = null; E.armed = null; E.anchorMode = false; pushHist(); }
  V.screen = 'home'; V.role = null; V.code = null; roomSnap = null; roomRoster = null; lastSyncKey = undefined; setNight(false);
  applyScreen(); fitCamera(false, true);
  if (listUnsub) listUnsub();
  listUnsub = backend.subscribeRoomList(renderRoomList);
}
function renderRoomList(rows) {
  if (V.screen !== 'home') return;
  const fx = rows.find(r => r.code === FIXED_ROOM.code) || { code: FIXED_ROOM.code, players: 0, max: 3, status: 'lobby' };
  rows = [{ ...fx, fixed: true, title: FIXED_ROOM.title, night: false, hasCourse: true, courseName: '2026 윈터컵 코스', seqLen: PRESETS[FIXED_ROOM.course].length }, ...rows.filter(r => r.code !== FIXED_ROOM.code)];
  $('roomList').innerHTML = rows.length ? rows.map(r => {
    const full = r.players >= r.max, busy = r.status !== 'lobby' && !(r.fixed && !r.players);      // 고정 방이 빈 채로 '시작' 상태면 들어가면서 되돌린다
    const joinBtn = `<button class="btn join" data-code="${r.code}" ${full || busy ? 'disabled' : ''}>${full ? '참여불가' : busy ? '진행 중' : '참여하기<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3l5 5-5 5"/></svg>'}</button>`;
    const watchBtn = full ? `<button class="btn blue" data-watch="${r.code}" ${busy ? 'disabled' : ''} title="${busy ? '진행 중인 방은 관전할 수 없어요' : ''}">👀 관전하기</button>` : '';
    return `<div class="crow"><div><b>${esc(r.title || r.hostName + '의 방')}</b>${r.night ? ' <span class="nightTag">🌙 밤</span>' : ''}<br><span class="hint">방장 ${r.fixed && !r.players ? '-' : esc(r.hostName)} · ${r.hasCourse ? `${esc(r.courseName || '커스텀 코스')}<span class="cnt"> · 부품 ${r.seqLen}개</span>` : '코스 만드는 중…'} · ${LAPS_FIXED}랩 · ${r.players}/${r.max}명</span></div>
      <div class="row" style="margin:0;flex-wrap:nowrap">${watchBtn}${joinBtn}</div></div>`;
  }).join('') : '<div class="hint empty" style="padding:10px 0">열려 있는 방이 없어요. 방을 만들어 보세요!</div>';
  $('roomList').querySelectorAll('[data-watch]').forEach(b => b.onclick = () => joinWith(b.dataset.watch, 'spectator', '관전하러 가는 중입니다'));
  $('roomList').querySelectorAll('[data-code]').forEach(b => b.onclick = () => joinWith(b.dataset.code, 'guest', '게임에 참가중입니다'));
}
/** 방에 들어갈 때까지 로딩을 띄운다. 15초가 지나면 포기하고, 그 뒤에 늦게 들어가졌으면 자리를 비워 준다 */
let joining = false;
async function joinWith(code, role, text) {
  if (joining) return; joining = true; bgmPlay(); $('joinText').textContent = text; $('joinWait').classList.remove('hide');
  let late = false, timer = 0;
  try {
    const go = role === 'spectator' ? backend.spectateRoom(code) : backend.joinRoom(code, myPayload());
    go.then(() => { if (late && V.code !== code) backend.leaveRoom(code); }, () => { });
    const s = await Promise.race([go, new Promise((_, no) => { timer = setTimeout(() => { late = true; no(new Error('연결이 늦어 참가하지 못했어요. 다시 눌러 주세요')); }, 15000); })]);
    enterRoom(s, role);
  } catch (e) { toast(e.message); }
  finally { clearTimeout(timer); joining = false; $('joinWait').classList.add('hide'); }
}
$('nick').value = backend.userSync().name;
$('privacyBtn').onclick = () => openModal('개인정보처리방침', '<iframe src="privacy.html" title="개인정보처리방침" style="display:block;width:100%;height:min(62dvh,560px);border:0;border-radius:10px;background:#fff"></iframe>');
$('nick').onchange = async () => { const u = await backend.setName($('nick').value); $('nick').value = u.name; };
/** 방 만들기: 방 제목을 입력받는 팝업 → 확인하면 방을 만들고 입장 */
function showCreateRoom() {
  const u = backend.userSync(), def = `${u.name}의 방`;
  let tod = 'day';                     // 기본은 항상 낮
  openModal('방 만들기', `<div class="hint" style="margin:0 0 10px">친구들이 방 목록에서 보게 될 방 제목을 입력하세요.</div>
    <div class="rtRow"><input id="rtInput" class="rtinput" maxlength="20" placeholder="${esc(def)}" autocomplete="off">
      <button type="button" class="todSw" id="todSw" role="switch"><span class="lb"></span><span class="tk"></span></button></div>
    <div class="row" style="margin-top:16px;flex-wrap:nowrap;gap:10px"><button class="btn green big half" id="rtOk">확인</button><button class="btn big half" id="rtCancel">취소</button></div>
    <div class="hint" id="rtErr" style="color:#ff8d8d"></div>`);
  const input = $('rtInput'); input.focus();
  const todUI = () => { const sw = $('todSw'), n = tod === 'night'; sw.classList.toggle('on', n); sw.setAttribute('aria-checked', n); sw.title = n ? '밤 레이스 (누르면 낮)' : '낮 레이스 (누르면 밤)'; sw.querySelector('.tk').textContent = n ? '☾' : '☀'; sw.querySelector('.lb').textContent = n ? '밤' : '낮'; };
  $('todSw').onclick = () => { tod = tod === 'night' ? 'day' : 'night'; todUI(); };
  todUI();
  const go = async () => {
    $('rtOk').disabled = true;
    try { const s = await backend.createRoom({ title: input.value.trim() || def, laps: LAPS_FIXED, night: tod === 'night', ...myPayload() }); closeModal(); enterRoom(s, 'host'); }
    catch (e) { $('rtErr').textContent = e.message; $('rtOk').disabled = false; }
  };
  $('rtOk').onclick = go; $('rtCancel').onclick = closeModal;
  input.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
}
$('makeRoom').onclick = () => { bgmPlay(); showCreateRoom(); };

/* ---- 방 ---- */
function enterRoom(s, role) {
  if (listUnsub) { listUnsub(); listUnsub = null; }
  const fixed = s.code === FIXED_ROOM.code;
  if (fixed && role !== 'spectator') role = s.hostUid === backend.userSync().uid ? 'host' : 'guest';
  statusKey = null; hideCenterPop(); mobTab = role === 'host' && !fixed ? 'left' : 'right';
  V.screen = 'room'; V.role = role; V.code = s.code; roomSnap = s; lastStartAt = 0; pendingClose = false; lastSyncKey = undefined;
  if (fixed) {                      // 고정 방: 내 편집 코스는 보관하고 윈터컵 코스로
    savedPieces = JSON.stringify(pieces); loadSeq(PRESETS[FIXED_ROOM.course], false);
  } else if (role !== 'host') {            // 방장이 만든 코스를 그대로 보여주기 위해 내 편집 중인 코스는 잠시 보관
    savedPieces = JSON.stringify(pieces); pieces = []; E.selId = null; E.armed = null; E.anchorMode = false; pushHist();
  } else { E.armed = null; E.anchorMode = false; }
  $('rTitle').textContent = roomTitleOf(s); $('startErr').textContent = ''; setNight(s.night);
  setStarting(false); resetStartChoice(); renderMyCar(); applyScreen(); fitCamera(false);
  roomUnsub = backend.subscribeRoom(s.code, onRoomSnap);
}
/* 앱을 오래 내려 두면 서버가 끊긴 사람의 자리를 비운다. 돌아왔을 때 방이 남아 있으면 다시 앉고, 아니면 홈으로 보낸다 */
const closedMsg = () => (V.role === 'host' ? '연결이 오래 끊겨 방이 닫혔어요' : '방장이 방을 닫았어요');
const lostSeat = s => V.screen === 'room' && V.role !== 'spectator' && !s.players.some(p => p.uid === backend.userSync().uid);
let rejoining = false;
async function rejoin() {
  if (rejoining) return; rejoining = true; const code = V.code;
  if (roomUnsub) { roomUnsub(); roomUnsub = null; }
  try { const s = await backend.joinRoom(code, myPayload()); if (savedPieces) { pieces = JSON.parse(savedPieces); savedPieces = null; } enterRoom(s, 'guest'); toast('다시 연결했어요'); }
  catch (e) { showHome(); toast('연결이 끊겨 방에서 나왔어요 · ' + e.message); }
  finally { rejoining = false; }
}
/** 방장: 코스가 완성/변경되면 방에 알려 참여자 화면에 반영 */
function onLoopChanged() {
  if (!(V.screen === 'room' && V.role === 'host' && V.code)) return;
  const key = loop.valid ? courseKey(loop.seq) : null;
  if (key !== lastSyncKey) { lastSyncKey = key; backend.setRoomCourse(V.code, loop.valid ? loop.seq : null); }
}
function onRoomSnap(s) {
  if (s.status === 'closed') { if (mode === 'build') { toast(closedMsg()); showHome(); } else pendingClose = true; return; }
  roomSnap = s; if (mode === 'build' && lostSeat(s)) { rejoin(); return; } setNight(s.night); applyGo(s);
  if (isFixedRoom() && V.role !== 'spectator') {      // 고정 방: 방장이 바뀌면 시작 버튼을 넘겨받는다
    const want = s.hostUid === backend.userSync().uid ? 'host' : 'guest';
    if (want !== V.role) {
      V.role = want;
      if (mode === 'build') { resetStartChoice(); applyScreen(); }
      if (want === 'host') { toast('👑 방장이 되었어요! 시작 버튼으로 레이스를 시작할 수 있어요'); lastSyncKey = undefined; onLoopChanged(); }
    }
  }
  if (isFixedRoom()) { /* 코스는 항상 윈터컵: 방장의 코스를 따라 바꾸지 않는다 */ }
  else if (V.role !== 'host') {           // 방장 화면과 똑같이: 방장의 코스를 불러와서 보여준다
    if (s.seq && (!loop.valid || courseKey(loop.seq) !== courseKey(s.seq))) loadSeq(s.seq, false);
    else if (!s.seq && pieces.length) { pieces = []; recompute(false); }
  }
  if (s.status === 'starting' && s.startAt !== lastStartAt && mode === 'build') { lastStartAt = s.startAt; startFromRoom(s); return; }
  if (mode === 'build') renderRoomPanel(s);
}
const roomTitleOf = s => { const hp = (s.players || []).find(p => p.uid === s.hostUid); return (s.title || `${hp ? hp.name : '?'}의 방`) + (s.night ? ' 🌙' : ''); };     // 방 목록과 같은 제목
function renderRoomPanel(s) {
  const me = backend.userSync().uid, host = V.role === 'host';
  $('rTitle').textContent = roomTitleOf(s);
  $('rInfo').textContent = host ? (s.seq ? `부품 ${s.seq.length}개 · ${loop.valid ? loop.track.Ltot.toFixed(0) + 'm' : ''}` : '왼쪽에서 코스를 만들어 주세요')
    : (s.seq ? `부품 ${s.seq.length}개 · ${LAPS_FIXED}랩` : '방장이 코스를 만드는 중이에요…') + (s.spectators && s.spectators.length ? ` · 👀 관전 ${s.spectators.length}명` : '');
  if (V.role === 'spectator') $('rInfo').textContent = '👀 관전 중 · ' + $('rInfo').textContent;
  const ps = s.players.slice().sort((x, y) => x.lane - y.lane);
  $('plist').innerHTML = `<div class="pl-head"><span>참여 인원</span><span class="cnt">${ps.length}/3</span></div>`
    + ps.map(p => `<div class="pl-row ${p.uid === me ? 'me' : ''}"><span class="pl-no" title="${p.lane + 1}레인">${p.lane + 1}</span><div><div class="pl-name">${p.uid === s.hostUid ? '👑 ' : ''}${esc(p.name)}${p.uid === me ? '<span class="pl-me">나</span>' : ''}</div><div class="pl-sub">${mName(p.motor)} / ${tName(p.tire)}</div></div></div>`).join('')
    + Array.from({ length: 3 - ps.length }, () => '<div class="pl-empty">빈 자리</div>').join('');
  if (host && s.players.length > 1 && choosing) { resetStartChoice(); toast('참여자가 들어왔어요. 시작을 누르면 함께 달려요'); }       // 참여자가 들어오면 선택 창을 닫고 일반 시작으로
}
/* 시작을 누른 뒤 경기 화면으로 넘어갈 때까지 화면 가운데에 '경기 준비중' 팝업을 띄운다 */
let startTimer = 0;
function setStarting(on) {
  clearTimeout(startTimer); const b = $('startBtn'); if (b.classList.contains('busy') === on) return;
  b.classList.toggle('busy', on); b.setAttribute('aria-disabled', on); if (on) $('joinText').textContent = '경기 준비중입니다'; $('joinWait').classList.toggle('hide', !on);
}
/** 혼자일 때 시작을 누르면 뜨는 선택 팝업 (혼자하기 / AI와 하기). ✕ 나 뒤로 가기로 닫으면 취소 */
let choosing = false;
function resetStartChoice() { if (choosing) closeModal(); }
function openStartChoice() {
  openModal('어떻게 달릴까요?', '<div class="hint" style="font-size:15px;margin:0 0 16px">아직 참여자가 없어요. 혼자 달리거나 AI와 겨룰 수 있어요.</div><div class="row" style="flex-wrap:nowrap;gap:10px;margin:0"><button class="btn blue big half" id="soloBtn">혼자하기</button><button class="btn green big half" id="aiBtn">AI와 하기</button></div>');
  choosing = true; modalCleanup = () => { choosing = false; }; $('soloBtn').onclick = () => hostStart(false); $('aiBtn').onclick = () => hostStart(true);
}
$('leaveBtn').onclick = async () => { const code = V.code; if (roomUnsub) { roomUnsub(); roomUnsub = null; } if (code) await backend.leaveRoom(code); showHome(); };

/* ====================================================================
 *  앱 전용: 뒤로 가기 · 앱 내리기/돌아오기 · 진동 스위치 · 인터넷 없음 안내
 * ==================================================================== */
function confirmBox(title, text, yes, onYes, no = '계속하기', onNo = null) {
  openModal(title, `<div class="hint" style="font-size:15px;margin:0 0 16px">${esc(text)}</div><div class="row" style="flex-wrap:nowrap;gap:10px;margin:0"><button class="btn ${/^계속/.test(no) ? 'green' : 'blue'} big half" id="cfNo">${esc(no)}</button><button class="btn ${/^계속/.test(no) ? 'red' : 'green'} big half" id="cfYes">${esc(yes)}</button></div>`);
  $('cfNo').onclick = () => { closeModal(); if (onNo) onNo(); }; $('cfYes').onclick = () => { closeModal(); onYes(); };
}
let backAt = -1e9;
/** 뒤로 가기: 열린 것부터 하나씩 닫고, 홈에서는 두 번 눌러야 끝난다 */
function goBack() {
  if (joining || adBusy || $('startBtn').classList.contains('busy')) return;
  if (garage.isOpen()) return garage.close();
  if (modalOpen()) return closeModal();
  if (mode !== 'build') {
    if (replay) return endReplay();
    if (!$('result').classList.contains('hide')) return toEditor();
    if (!$('camMenu').classList.contains('hide')) return closeCamMenu();
    return askLeave();
  }
  if (V.screen === 'room') {
    if (E.armed || E.selId != null) { E.armed = null; E.selId = null; E.anchorMode = false; return recompute(false); }
    return confirmBox('방에서 나갈까요?', V.role === 'host' && !isFixedRoom() ? '방장이 나가면 방이 닫혀요. 만든 코스는 저장돼요.' : '홈 화면으로 돌아가요.', '나가기', () => { if (V.screen === 'room' && mode === 'build') $('leaveBtn').click(); });
  }
  const t = performance.now(); if (t - backAt < 2000) return exitApp();
  backAt = t; toast('한 번 더 누르면 앱이 종료돼요');
}
if (isApp()) {
  document.body.classList.add('app');
  const hb = $('hapBtn'), hapUI = () => { hb.textContent = hapticEnabled() ? '📳 진동 켜짐' : '📴 진동 꺼짐'; hb.setAttribute('aria-pressed', hapticEnabled()); };
  hb.onclick = () => { setHaptic(!hapticEnabled()); hapUI(); }; hapUI();
  if (backend.kind !== 'firebase') { $('offline').classList.remove('hide'); $('offRetry').onclick = () => location.reload(); }
  bindApp({ back: goBack, pause: () => soundPause(true), resume: () => soundPause(false) });
}

/* ---- 시작 (방장) ---- */
$('startBtn').onclick = () => {
  if (!loop.valid || !roomSnap || $('startBtn').classList.contains('busy')) return;
  $('startErr').textContent = '';
  if (!garageLocked() && battery.c === 0 && canCharge(battery)) { confirmBox('🪫 배터리가 1%예요', '이대로 달리면 아주 느려요. 번개 1개로 충전하고 달릴까요?', '충전하기', () => { chargeBattery(); chooseStart(); }, '그냥 달리기', chooseStart); return; }
  chooseStart();
};
function chooseStart() {
  if (!roomSnap) return;
  if (roomSnap.players.length > 1) hostStart(false);                      // 참여자가 있으면 바로 시작 (AI 없음)
  else openStartChoice();   // 혼자면 혼자하기 / AI와 하기 선택
}
async function hostStart(ai) {
  const code = V.code, fail = msg => { if (mode === 'build' && V.code === code) { setStarting(false); $('startErr').textContent = msg; } };
  setStarting(true); resetStartChoice();
  try {
    await backend.setRoomCourse(code, loop.seq); await backend.startRoom(code, { ai });
    if (mode === 'build' && V.code === code) { clearTimeout(startTimer); startTimer = setTimeout(() => fail('시작하지 못했어요. 다시 눌러 주세요.'), 8000); }      // 시작 소식이 끝내 오지 않으면 버튼을 되돌린다
  } catch (e) { fail(e.message); }
}
/** 방 스냅샷 → 참가자 목록. 모든 접속자가 같은 snap(seed)으로 만들므로 AI 도 동일하게 나온다. */
function rosterFromRoom(snap) {
  const me = backend.userSync().uid, r = rng(snap.seed), used = new Set(snap.players.map(p => p.lane));
  const players = snap.players.map(p => ({ name: p.name, motor: p.motor, tire: p.tire, kit: p.kit || null, lane: p.lane, speedMul: 1, uid: p.uid, bot: !!p.bot }));
  if (snap.fillAI) {                 // 혼자 + "AI와 하기" 일 때만 빈 레인을 AI 가 채운다
    const ai = ['AI 레드', 'AI 그린']; let k = 0;
    for (const lane of [0, 1, 2]) {
      if (used.has(lane)) continue;
      const kit = normalizeKit(KIT_PRESETS[1 + Math.floor(r() * (KIT_PRESETS.length - 1))].kit);      // AI 는 추천 세팅 중 하나 (키트 기본 제외)
      players.push({ name: ai[k++], motor: kit.motor, tire: kit.tire, kit, lane, speedMul: 0.97 + r() * 0.03 });
    }
  }
  players.forEach(p => { p.seed = ((snap.seed || 1) * 31 + p.lane * 7919 + 1) >>> 0; });     // 코너 흔들림 난수: 방 시드 + 레인 → 모든 접속자에서 같다
  players.sort((a, b) => (b.uid === me) - (a.uid === me) || a.lane - b.lane);   // 나를 0번(파란 차)으로
  return players;
}
function startFromRoom(snap) {
  closeModal();
  if (!loop.valid || courseKey(loop.seq) !== courseKey(snap.seq)) loadSeq(snap.seq, false);
  startRace({ roster: rosterFromRoom(snap), laps: LAPS_FIXED, seed: snap.seed || 1 });
}
function loadSeq(seq, save) {
  pieces = layoutFromSeq(seq); E.selId = null; E.armed = null; E.anchorMode = false;
  if (save) commit(); else { pushHist(); recompute(false); }
  fitCamera(false);
}
/** 테스트/바로가기용: 홈을 건너뛰고 방을 만들어 혼자(또는 AI와) 바로 시작 */
async function quickStart(ai) {
  const s = await backend.createRoom({ laps: LAPS_FIXED, ...myPayload() });
  enterRoom(s, 'host'); await hostStart(ai);
}

/* ====================================================================
 *  메인 루프
 * ==================================================================== */
let last = performance.now();
/** 해(밤에는 달) 방향에서 (x, z) 둘레 r 만큼 그림자를 만든다 */
const sunX = new THREE.Vector3(), sunY = new THREE.Vector3();
function aimSun(x, z, r) {
  // 차를 따라 그림자 지도가 움직일 때 지도 화소 한 칸 단위로만 옮긴다. 안 그러면 가만히 있는 그림자의 가장자리가 매 프레임 자글거린다
  const px = 2 * r / sun.shadow.mapSize.x, snap = ax => { const d = sun.target.position.dot(ax); sun.target.position.addScaledVector(ax, Math.round(d / px) * px - d); };
  sun.target.position.set(x, 0, z); sunX.set(0, 1, 0).cross(venue.lightDir).normalize(); sunY.crossVectors(venue.lightDir, sunX).normalize(); snap(sunX); snap(sunY);
  sun.position.copy(sun.target.position).addScaledVector(venue.lightDir, 330);
  sun.shadow.normalBias = r > 100 ? 0.32 : 0.14;
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, far: 700 }); sun.shadow.camera.updateProjectionMatrix();
}
function setBattHud(q) {      // 5칸 중 남은 만큼. 쓰는 중인 칸은 달린 만큼 줄어든다
  $('batt').style.width = Math.max(3, q * 100) + '%'; const cl = $('batt').closest('.batt').classList;
  cl.toggle('mid', q > 0.2 && q <= 0.4); cl.toggle('low', q <= 0.2);
}
function frame(now) {
  requestAnimationFrame(frame);
  const real = Math.max(0, (now - last) / 1000), dt = Math.min(0.05, real); last = now;
  if (!ready) return;
  quality.tick(real * 1000, mode === 'build');
  applyKeyCam(dt); boostFx(); speedFx(dt);
  if (mode === 'build') {
    if (V.role === 'host' && V.spin && (E.armed || E.selId != null || E.drag)) V.spin = false;
    controls.autoRotate = V.screen === 'home' || V.spin;
    controls.update(); roomDolly(dt); placePieceBar();
    aimSun(controls.target.x, controls.target.z, 260);
  } else {
    if (mode === 'countdown') {
      if (counting) countT += Math.min(1, real); else { checkReady(); if (!readyAt && now - openAt < 70e3) { caster.say('waiting'); if (night) caster.say('waitNight'); if (rain.on) caster.say('waitRain'); } }
      const c = counting ? Math.max(0, Math.ceil(COUNT - countT)) : 4;
      if (c !== lastCount) { lastCount = c; $('center').textContent = c > 0 && c <= 3 ? c : ''; if (c <= 3) beep(c ? 520 : 390, c ? .18 : .4); startUI(); }
      if (countT >= greenAt) { greenPerf = now; mode = 'race'; $('center').textContent = 'GO!'; beep(1040, .5); startUI(); caster.say('go'); }
    } else if (!replay) raceTick(real);
    if (replay) replayTick(dt);
    else {
      poseCars(dt); updateCamera(dt); if (mode === 'race' && !resultShown && cars.some(c => c.t != null)) rec.record(dt, vis.map(v => v.group), raceT);
      const sc = cars[selCar], under = camMode === 0 && underBridge(sc);
      bridgeMat.opacity += ((under ? 0.32 : 1) - bridgeMat.opacity) * Math.min(1, 6 * dt); bridgeMat.depthWrite = bridgeMat.opacity > 0.97;
    }
    if (msgT > 0) { msgT -= dt; if (msgT <= 0) $('msg').textContent = ''; }
    standTimer -= dt; if (standTimer <= 0) { updateStandings(); standTimer = 0.1; }
    const sc = cars[selCar]; $('spdV').textContent = Math.round(sc.v * KMH); $('spdName').textContent = `${sc.name} · ${sc.motor.name}`; setBattHud(sc.charge);
    const g = vis[replay ? replay.clips[replay.i].car : selCar].group.position;
    if (camMode === 2 && !replay) {
      aimSun(controls.target.x, controls.target.z, 260);
    } else if (camMode === 3 && !replay) {
      freeCam.focus(freeAim); aimSun(freeAim.x, freeAim.z, freeCam.far ? 260 : SH);
    } else {
      aimSun(g.x, g.z, SH);
    }
    engine({ on: !replay && !resultShown && (sc.t != null || isHeld(sc, selCar)), v: sc.t == null ? 26 + 34 * Math.min(1, Math.max(0, countT) / COUNT) : sc.state === 'crash' ? 12 : sc.v + 45 * kick(vis[selCar].goT || 0), load: sc.scrape ? sc.load : 0, air: sc.state === 'air', crowd: 0.35 + (finishAt ? 0.5 : 0) });
  }
  bgm.volume = BGM_VOL * (1 - .5 * caster.tick(dt));      // 중계가 말하는 동안 배경음악을 줄인다
  tickRain(dt); updateParticles(dt); sparks.tick(dt); puffs.tick(dt); venue.tick(dt); poseKids(dt);
  quality.render();
}

/* ====================================================================
 *  초기화
 * ==================================================================== */
/** 불러오는 화면을 서서히 걷는다 */
function leaveLoading() {
  const el = $('loading'); el.style.pointerEvents = 'none';
  el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 350, fill: 'forwards' }).onfinish = () => el.remove();
}
{
  paintPalette(); ready = true; leaveLoading();
  const warm = () => { if (mode !== 'build' || document.hidden || venue.people.warm()) setTimeout(warm, 400); }; setTimeout(warm, 3000);      // 우산 든 관중은 대기 화면에서 하나씩 미리 만들어 둔다
  pieces = loadInitial();
  const qs = new URLSearchParams(location.search);
  if (qs.get('course') && PRESETS[qs.get('course')]) pieces = layoutFromSeq(PRESETS[qs.get('course')]);
  pushHist(); recompute(false); showHome();
  if (qs.has('autostart')) setTimeout(async () => { await quickStart(qs.get('ai') === '1'); if (qs.get('cam')) setTimeout(() => setCamMode(+qs.get('cam')), 400); }, 300);
  window.__game = { caster, camera, aimSun, venue, renderer, get look() { return { lookYaw, lookPitch, lookZoom }; }, get mode() { return mode; }, get pieces() { return pieces; }, get loop() { return loop; }, get screen() { return V; }, get cars() { return cars; }, get vis() { return vis; }, get sparks() { return sparks; }, puffs, get nudge() { return nudge; }, get sign() { return sign; }, get rush() { return rush; }, quality, rain, night: setNight, get kids() { return { kidPos, kidJoy, kidWet, kidCryAt }; }, get race() { return { raceT, greenPerf, raceSeed, baseSeed, countT, counting, readyAt, holding, reaction, released, meIdx, replay, resultShown, night, q: quality.level, info: renderer.info.render, camMode }; }, get groups() { return { layoutGroup, trackGroup, pieceGroups }; }, get scene() { return scene; }, get controls() { return controls; },  E, startRace, toEditor, recompute, quickStart, toScreen(x, z) { const v = new THREE.Vector3(x, 0, z).project(camera), r = canvas.getBoundingClientRect(); return { x: (v.x + 1) / 2 * r.width + r.left, y: (1 - v.y) / 2 * r.height + r.top }; } };
}
requestAnimationFrame(frame);
