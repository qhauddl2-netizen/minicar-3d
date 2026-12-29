// 닉네임·방 제목의 욕설을 ○ 로 가린다. 저장할 때와 남의 것을 보여 줄 때 모두 거친다(옛 버전이 저장한 것도 가려진다).
const G = '[^가-힣a-zA-Z\\s]{0,2}';                      // 글자 사이에 숫자·기호를 끼운 것도 잡는다. 띄어쓰기는 '다시 발진' 같은 말 때문에 잇지 않는다
const J = w => [...w].join(G);
const ANY = ['씨발', '씨팔', '시팔', '씹', '병신', '븅신', '빙신', '지랄', '개새끼', '개새기', '개색기', '좆', '존나', '섹스', '엠창', '느금마', '창녀', '창년', '미친놈', '미친년', '썅', '쌍년', '쌍놈', '한남충', '김치녀', '니애미', '니애비', 'ㅅㅂ', 'ㅆㅂ', 'ㅂㅅ', 'ㅈㄹ', 'ㄱㅅㄲ', 'fuck', 'bitch', 'porn', 'nigger', 'nigga', 'cunt'];
const RULES = [
  new RegExp(ANY.map(J).join('|'), 'gi'),
  new RegExp(J('시발') + '(?!점|역|차|택시)', 'g'),
  /새끼(?!\s*(고양|강아|손|발가|돼지|줄|오리|곰))/g,
];
const ALONE = /(^|[^가-힣a-zA-Z])(보지|자지|sex|shit)(?![가-힣a-zA-Z])/gi;      // 다른 말의 일부일 때가 많아 홀로 쓰였을 때만
const mask = s => '○'.repeat([...s].length);
export function cleanText(text) {
  let s = String(text ?? ''); for (const r of RULES) s = s.replace(r, mask);
  return s.replace(ALONE, (_, a, b) => a + mask(b));
}
