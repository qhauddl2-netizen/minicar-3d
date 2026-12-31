import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { GAME_VERSION, RULES_HASH, versionError } from '../src/version.js';

test('물리·트랙 규칙이 바뀌면 GAME_VERSION 을 올렸는지', () => {
  const h = createHash('sha256');
  for (const f of ['sim', 'track', 'parts', 'start', 'kids', 'battery', 'weather']) h.update(readFileSync(new URL(`../src/${f}.js`, import.meta.url), 'utf8').replace(/\r\n/g, '\n'));
  const now = h.digest('hex').slice(0, 12);
  assert.equal(RULES_HASH, now, `대전 규칙 파일이 바뀌었습니다. src/version.js 에서 결과가 달라지는 변경이면 GAME_VERSION 을 올리고, RULES_HASH 를 '${now}' 로 바꾸세요.`);
});
test('버전이 다르면 이유를 알려 준다', () => {
  const v = GAME_VERSION;
  assert.equal(versionError([]), null); assert.equal(versionError([{ ver: v }]), null);
  assert.match(versionError([{ ver: v + 1 }], true), /앱을 업데이트/); assert.match(versionError([{ ver: v + 1 }], false), /새로고침/);
  assert.match(versionError([{ ver: v }, {}]), /예전 버전/);
});
