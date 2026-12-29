# 미니카 3D 전체 고도화 구현 계획

**Goal:** 설계 문서의 출발·물리·화면·소리를 구현한다.
**Architecture:** 결정적 시뮬레이션(sim/start)과 화면(carmodel/venue/broadcast/audio/quality)을 분리하고 main.js 는 연결만 한다.
**Tech Stack:** three 0.170 (CDN), 빌드 없음, `node --test`
**Spec:** docs/superpowers/specs/2026-12-29-realism-upgrade-design.md

## Global Constraints
- 시뮬레이션 코드에 Math.random 금지. DB 규칙 변경 금지. 새 의존성 금지. 화면 문구는 한글.

## Review Focus
- 출발 값이 순서와 다르게/늦게 도착해도 기록이 같다 → start 테스트
- 지난 경기의 go 값은 무시된다 → start 테스트
- 버튼을 누른 채 창이 포커스를 잃어도 부정 출발이 아니다 → 브라우저 확인
- 추천 코스 전부에서 기본 세팅이 완주한다 → sim 테스트
- 관전자·AI 만 남아도 경기가 시작되고 끝난다 → 브라우저 확인

- [x] 1. 물리: `src/sim.js`, `tests/sim.test.js` — `car.lean, car.pitch, car.charge`, 이벤트 `lift`/`save`
- [x] 2. 출발: `src/start.js`, `tests/start.test.js` — `greenDelay(seed)`, `botReaction(seed)`, `judge(ms)`, `advanceCar(car,tr,raceT,max,onStep)`, `readGo(player,seed)`; 백엔드 `sendGo(code,{s,r})`
- [x] 3. 미니카: `src/carmodel.js` — `buildCar(kit, style)` → `{group, wheels, rollers, ...}`; 차고 미리보기 `src/carpreview.js`
- [x] 4. 경기장: `src/venue.js` — `createVenue(scene, renderer)` → `{layout(box), setNight(on), setQuality(q)}`
- [x] 5. 화질·후처리: `src/quality.js`
- [x] 6. 중계·리플레이: `src/broadcast.js`; 소리: `src/audio.js`
- [x] 7. main.js 연결, 브라우저 확인(PC·휴대폰 크기, 낮·밤)
