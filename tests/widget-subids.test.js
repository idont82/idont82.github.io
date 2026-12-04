const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');

// 쿠팡 관심 배너 위젯. subId 가 비어 있으면 리포트에서 이 클릭이 어느 페이지에서
// 났는지 알 수 없다 - 사이트 전체 제휴 클릭의 절반 가까이가 그 상태였다.
const WIDGET = /widgets\.html\?[^"']*?(?:&amp;|&)subId=([^&"']*)/g;

function trackedHtml() {
  // quotePath=false 가 없으면 git 이 한글 파일 이름을 따옴표와 8진수로 바꿔 내놓아
  // 그 경로를 열 수 없다. 이 저장소에는 한글 이름 html 이 세 개 있다.

  return execFileSync('git', ['-c', 'core.quotePath=false', 'ls-files', '*.html'], { cwd: root, encoding: 'utf8' })
    .split(/\r?\n/)
    .filter(Boolean);
}

function widgetsIn(rel) {
  const text = fs.readFileSync(path.join(root, rel), 'utf8');
  return [...text.matchAll(WIDGET)].map((m) => m[1]);
}

test('no published page leaves a widget subId empty', () => {
  const empty = [];
  for (const rel of trackedHtml()) {
    for (const value of widgetsIn(rel)) {
      if (!value) empty.push(rel);
    }
  }
  assert.deepEqual(empty, [], `빈 subId 가 남아 있습니다: ${empty.slice(0, 5).join(', ')}`);
});

test('each page owns its tag, and widgets on one page are told apart', () => {
  const owner = new Map();
  for (const rel of trackedHtml()) {
    const values = widgetsIn(rel);
    if (!values.length) continue;

    // 두 페이지가 같은 꼬리표를 쓰면 리포트에서 한 줄로 합쳐져 출처를 잃는다.
    for (const value of values) {
      const base = value.replace(/-\d+$/, '');
      const prev = owner.get(base);
      assert.ok(!prev || prev === rel, `꼬리표 ${base} 를 ${prev} 와 ${rel} 이 함께 씁니다.`);
      owner.set(base, rel);
    }

    // 한 페이지에 여럿이면 자리마다 번호가 붙어야 사이드바와 본문을 가를 수 있다.
    if (values.length > 1) {
      assert.equal(new Set(values).size, values.length,
        `${rel} 의 위젯 ${values.length}개가 같은 subId 를 씁니다.`);
    }
  }
});

test('tags stay short enough to survive the Coupang report', () => {
  for (const rel of trackedHtml()) {
    for (const value of widgetsIn(rel)) {
      // 길면 리포트에서 잘려 서로 구분이 안 된다.
      assert.ok(value.length <= 32, `${rel} 의 subId 가 ${value.length}자입니다: ${value}`);
      // 접두사 w- 는 위젯 클릭을 상품 카드 클릭과 갈라 보기 위한 것이다.
      assert.match(value, /^w-[a-z0-9-]+$/, `${rel} 의 subId 모양이 다릅니다: ${value}`);
    }
  }
});

test('filling the tag changes nothing else about the widget', () => {
  // 위젯 id 와 trackingCode 가 바뀌면 광고가 안 나오거나 수익이 다른 계정으로 간다.
  let widgets = 0;
  for (const rel of trackedHtml()) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8');
    for (const m of text.matchAll(/widgets\.html\?([^"']*)/g)) {
      const q = m[1].replace(/&amp;/g, '&');
      if (!/subId=/.test(q)) continue;
      widgets += 1;
      assert.match(q, /trackingCode=AF7523287/, `${rel} 의 trackingCode 가 다릅니다.`);
      assert.match(q, /id=(989908|992213)/, `${rel} 의 위젯 id 가 다릅니다.`);
    }
  }
  assert.ok(widgets > 200, `위젯이 ${widgets}개뿐입니다 - 세는 범위가 줄었습니다.`);
});
