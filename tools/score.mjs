#!/usr/bin/env node
// 파크캐디 채점 스크립트
// 사용: node tools/score.mjs data/test-audio/engine-small.json [engine-turbo.json ...]
//
// 입력 형식: [{ "file": "clip_006_11m16s.wav", "text": "유광사비 3타" }, ...]
//            (또는 { "clip_006_11m16s.wav": "유광사비 3타" })
// 선택: data/test-audio/labels.json  { "clip_006_11m16s.wav": [4, 5, 4, 4], ... }
//       라벨이 있으면 칸 정확도·문장 정확도·조용한 오류율까지 계산한다.
//       라벨이 없으면 서술 지표(칸 채움, 초과 숫자, 되묻기 필요)만 계산한다.

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const START = HTML.indexOf('const NUM_TOKENS');
const END = HTML.indexOf('/* ===== 5. 음성 인식');
if (START < 0 || END < 0) throw new Error('index.html에서 파서를 찾지 못함');
const { parse } = new Function(`
const NAMES = ['김 사장','박 사장','이 사장','최 사장'];
let mode = 'num';
${HTML.slice(START, END)}
return { parse };
`)();

const labelsPath = path.join(ROOT, 'data/test-audio/labels.json');
const labels = fs.existsSync(labelsPath)
  ? JSON.parse(fs.readFileSync(labelsPath, 'utf8'))
  : null;

function load(file) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const rows = Array.isArray(raw) ? raw : Object.entries(raw).map(([f, t]) => ({ file: f, text: t }));
  return rows.map(r => ({ file: r.file, text: (r.text || '').trim() }));
}

function scoreOne(text, want) {
  const p = parse(text, 4);
  const got = p.got;
  const filled = got.filter(v => v !== null).length;
  const ok = want ? want.map((v, i) => got[i] === v) : null;
  return { got, extra: p.extra, filled, ok };
}

function summarize(rows, name) {
  const n = rows.length;
  const s = { n, full4: 0, withExtra: 0, needAsk: 0, slotsFilled: 0, slotTotal: n * 4 };
  let slotOk = 0, sentOk = 0, silentErr = 0, labeled = 0;
  const bad = [];
  for (const r of rows) {
    const want = labels && labels[r.file];
    const x = scoreOne(r.text, want);
    s.slotsFilled += x.filled;
    if (x.filled === 4) s.full4++;
    if (x.extra.length) s.withExtra++;
    if (x.filled < 4 || x.extra.length) s.needAsk++;
    if (want) {
      labeled++;
      const hit = x.ok.filter(Boolean).length;
      slotOk += hit;
      if (hit === 4) sentOk++;
      // 조용한 오류: 4칸이 다 찼는데(=저장 가능 상태) 하나라도 틀림
      if (x.filled === 4 && hit < 4) { silentErr++; bad.push(`${r.file} want ${want.join(',')} got ${x.got.join(',')} | ${r.text}`); }
    }
  }
  const out = [
    `== ${name} ==`,
    `클립 ${n}개`,
    `4칸 다 채움: ${s.full4}/${n} (${pct(s.full4, n)})`,
    `칸 채움: ${s.slotsFilled}/${s.slotTotal} (${pct(s.slotsFilled, s.slotTotal)})`,
    `숫자 초과(extra): ${s.withExtra}개 · 확인 필요(부족/초과): ${s.needAsk}개 (${pct(s.needAsk, n)})`,
  ];
  if (labeled) {
    out.push(`칸 정확도: ${slotOk}/${labeled * 4} (${pct(slotOk, labeled * 4)})`);
    out.push(`문장 정확도: ${sentOk}/${labeled} (${pct(sentOk, labeled)})`);
    out.push(`조용한 오류율: ${silentErr}/${labeled} (${pct(silentErr, labeled)})  ← 확인 없이 틀린 값 저장 가능`);
  } else {
    out.push('라벨(labels.json)이 없어 정확도·조용한 오류율은 생략');
  }
  if (bad.length) out.push('조용한 오류 예시:\n  ' + bad.slice(0, 8).join('\n  '));
  return out.join('\n');
}

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0) + '%';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('사용: node tools/score.mjs <transcripts.json> [...]');
  process.exit(1);
}
for (const f of files) {
  console.log(summarize(load(f), path.basename(f)));
  console.log();
}
