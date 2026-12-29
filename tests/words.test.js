import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanText } from '../src/words.js';
test('욕설은 가린다 (기호·숫자를 끼워도)', () => {
  for (const w of ['씨발', '시1발', '병.신', 'FUCK', 'ㅅㅂ', '개새끼', '보지', 'sex']) assert.match(cleanText('방 ' + w), /^방 ○+$/, w);
  assert.equal(cleanText('야 씨발 달려'), '야 ○○ 달려');
});
test('멀쩡한 말은 그대로', () => {
  for (const w of ['다시 발진', '시발점', '새끼고양이', '혼자지만 달려', '해보지마', '초보 환영! 오벌에서 한판', 'Essex', '번개탄12', '']) assert.equal(cleanText(w), w);
});
