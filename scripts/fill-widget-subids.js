// 쿠팡 관심 배너 위젯의 빈 subId 를 페이지별 꼬리표로 채운다.
//
// 위젯은 <iframe> 으로 끼워 넣은 쿠팡 광고다. 안에 뭐가 나올지는 방문자의 관심사에 따라
// 쿠팡이 정하고, 우리가 정하는 건 subId 뿐이다. 그게 비어 있으면 쿠팡 리포트에서
// 이 클릭이 어느 페이지에서 났는지 알 수 없다 - 지금 257개가 전부 비어 있다.
//
// 바꾸는 것은 subId 값 하나뿐이다. 위젯 id, 크기, trackingCode 는 건드리지 않는다.
//
// 사용법:
//   node scripts/fill-widget-subids.js --dry     # 무엇이 바뀌는지만 본다
//   node scripts/fill-widget-subids.js           # 실제로 고친다

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');

// 쿠팡 리포트에서 subId 가 길면 잘려 보인다. 짧게 유지한다.
const MAX_LEN = 32;
// 본체 길이. 뒤에 -1..-4 자리번호가 더 붙으므로 전체는 MAX_LEN 안에 들어온다.
const BODY_LEN = 20;

// git 이 추적하는 html 만 고친다. 작업 부스러기(.facebook-artifacts 같은 것)는
// .gitignore 에 걸려 배포되지도 않으므로 꼬리표를 붙일 이유가 없다.
function listHtml() {
  // quotePath=false 가 없으면 git 이 한글 파일 이름을 따옴표와 8진수로 바꿔 내놓아
  // 그 경로를 열 수 없다. 이 저장소에는 한글 이름 html 이 세 개 있다.

  const out = execFileSync('git', ['-c', 'core.quotePath=false', 'ls-files', '*.html'], { cwd: ROOT, encoding: 'utf8' });
  return out.split(/\r?\n/).filter(Boolean).map((rel) => path.join(ROOT, rel));
}

// 페이지 주소에서 꼬리표를 만든다. 접두사 w- 는 위젯 클릭을 상품 카드 클릭과
// 갈라 보기 위한 것이다 - 둘이 섞이면 어느 쪽이 버는지 알 수 없다.
function subIdFor(relPath) {
  // 경로 구분자는 path 가 알아서 본다. 정규식으로 역슬래시를 다루면 플랫폼마다 어긋난다.
  const file = path.basename(relPath, '.html');
  const parent = path.basename(path.dirname(relPath));
  // index.html 은 여러 폴더에 있다. 그때는 폴더 이름이 그 페이지의 이름이다.
  const raw = file === 'index' ? (parent && parent !== '.' ? parent : 'home') : file;
  const name = raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  // 20자면 86개 페이지가 하나도 안 겹친다(측정값). 나머지는 자리번호 몫으로 남긴다.
  return `w-${name.slice(0, BODY_LEN)}`.replace(/-+$/, '');
}

// 같은 페이지에 위젯이 여럿이면 자리를 갈라야 사이드바와 본문을 구분할 수 있다.
// 이 꼬리가 잘려 나가면 세 자리가 한 값으로 뭉친다 - 그래서 본체를 먼저 줄인다.
function withSlot(base, index, total) {
  if (total <= 1) return base;
  return `${base}-${index + 1}`;
}

const WIDGET = /(widgets\.html\?[^"']*?(?:&amp;|&)subId=)([^&"']*)/g;

function main() {
  const dry = process.argv.includes('--dry');
  const files = listHtml();
  let changedFiles = 0;
  let changedWidgets = 0;
  const skipped = [];
  const sample = [];
  const seen = new Map();

  for (const abs of files) {
    const rel = path.relative(ROOT, abs);
    let text;
    try { text = fs.readFileSync(abs, 'utf8'); } catch { continue; }
    const hits = [...text.matchAll(WIDGET)];
    if (!hits.length) continue;

    const base = subIdFor(rel);
    // 잘라낸 꼬리표가 두 페이지에서 겹치면 리포트에서 둘이 한 줄로 합쳐진다.
    if (seen.has(base) && seen.get(base) !== rel) {
      skipped.push(`${rel} (꼬리표 ${base} 가 ${seen.get(base)} 와 겹친다)`);
      continue;
    }
    seen.set(base, rel);

    let i = 0;
    let touched = 0;
    const next = text.replace(WIDGET, (full, head, value) => {
      const slot = withSlot(base, i, hits.length);
      i += 1;
      // 이미 값이 있으면 손대지 않는다. 사람이 손으로 넣어 둔 것일 수 있다.
      if (value) return full;
      touched += 1;
      if (sample.length < 8) sample.push(`${rel.padEnd(52)} ${slot}`);
      return head + slot;
    });

    if (touched) {
      changedFiles += 1;
      changedWidgets += touched;
      if (!dry) fs.writeFileSync(abs, next, 'utf8');
    }
  }

  console.log(`${dry ? '[미리보기] ' : ''}페이지 ${changedFiles}개 / 위젯 ${changedWidgets}개`);
  for (const s of sample) console.log(`  ${s}`);
  if (skipped.length) {
    console.log(`\n건너뜀 ${skipped.length}개:`);
    for (const s of skipped) console.log(`  ${s}`);
  }
}

main();
