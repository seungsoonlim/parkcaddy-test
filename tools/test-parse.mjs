// 파서 테스트: index.html 안의 parse()를 추출해서 검증한다.
// 실행: npm test  (= node tools/test-parse.mjs)
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const start = html.indexOf('const NUM_TOKENS');
const end = html.indexOf('/* ===== 5. 음성 인식');
if (start < 0 || end < 0) throw new Error('index.html에서 파서를 찾지 못함');
const code = html.slice(start, end);

const setup = `
const NAMES = ['김 사장','박 사장','이 사장','최 사장'];
let mode = 'num';
let roster = NAMES.map(n => ({ name: n, aliases: [n] }));
function saveRoster(r) { roster = r; }
`;
const run = new Function(setup + code + '; return { parse, parseAll, narrowQuestions, matchAnswer, setMode: m => mode = m, saveRoster };');
const { parse, parseAll, narrowQuestions, matchAnswer, setMode, saveRoster } = run();

let fail = 0;
function eq(label, actual, expected) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  const ok = a === e;
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}: ${a}${ok ? '' : ' (want ' + e + ')'}`);
}

setMode('num');
let p = parse('사고 4 4 4 5');
eq('사고 4 4 4 5 got', p.got, [4, 4, 4, 4]);
eq('사고 4 4 4 5 extra', p.extra, [5]);
p = parse('3 3 3 3 3');
eq('3 3 3 3 3 extra', p.extra, [3]);
p = parse('4544');
eq('4544', p.got, [4, 5, 4, 4]);
p = parse('넷 다섯 넷 넷');
eq('넷 다섯 넷 넷', p.got, [4, 5, 4, 4]);
p = parse('445');
eq('445 (3개)', p.got, [4, 4, 5, null]);

setMode('name');
p = parse('김 사장 사, 박 사장 오, 이 사장 사, 최 사장 사');
eq('이름 모드 기준 문장', p.got, [4, 5, 4, 4]);
p = parse('김 사장사 박 사장 오 이사장사 최 사장 사');
eq('이름+숫자 붙은 문장', p.got, [4, 5, 4, 4]);
p = parse('최 사장님');
eq('숫자가 이름에 묻힘(최 사장님)', p.got, [null, null, null, null]);
p = parse('김 사장 4 박 사장 3 이사장 3 최 사장 3');
eq('이름+아라비아 숫자', p.got, [4, 3, 3, 3]);

saveRoster([
  { name: '김정도', aliases: ['김 사장'] },
  { name: '박영수', aliases: ['박 사장'] },
  { name: '이광훈', aliases: ['이 사장'] },
  { name: '최철수', aliases: ['최 사장'] },
]);
p = parse('김종두 3타 박 사장사 이사장 3 최 사장 3');
eq('실제 이름 등록 + 비슷한 소리(김종두→김정도)', p.got, [3, 4, 3, 3]);

// ---- 좁혀 묻기 ----
setMode('num');
let all = parseAll(['4 4 4 4', '4 4 4 5']);
eq('parseAll 칸별 후보', all.cands, [[4], [4], [4], [4, 5]]);
eq('narrowQuestions (4? 5?)', narrowQuestions(all), [{ slot: 3, options: [4, 5] }]);
eq('후보가 같으면 안 묻음', narrowQuestions(parseAll(['4 4 4 4', '4 4 4 4'])), []);
eq('한 후보뿐인 칸은 안 묻음', narrowQuestions(parseAll(['445', '444'])), [{ slot: 2, options: [5, 4] }]);
eq('대답 "넷"', matchAnswer('넷', [4, 5]), 4);
eq('대답 "5"', matchAnswer('5', [4, 5]), 5);
eq('대답 "오"', matchAnswer('오', [4, 5]), 5);
eq('대답 "네 명이요"', matchAnswer('네 명이요', [4, 5]), 4);
eq('대답 "몰라"', matchAnswer('몰라', [4, 5]), null);

console.log(fail === 0 ? 'ALL PASS' : `${fail} FAIL`);
process.exit(fail ? 1 : 0);
