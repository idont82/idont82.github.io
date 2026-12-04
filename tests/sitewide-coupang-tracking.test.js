const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
// 배포되지 않는 로컬 작업 폴더는 검사 대상이 아니다.
const ignoredDirs = new Set(['.git', '.worktrees', '.antigravitycli', 'node_modules', '.blogger-artifacts', '.superpowers']);
const coupangPattern = /(?:link|www|ads-partners)\.coupang\.com/;
const trackingScriptPattern = /\/assets\/coupang-tracking\.js|blog\/assets\/blog\.js|assets\/blog\.js/;

function collectHtmlFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (ignoredDirs.has(entry.name)) continue;
      files.push(...collectHtmlFiles(path.join(dir, entry.name)));
      continue;
    }

    if (entry.isFile() && entry.name.endsWith('.html')) {
      files.push(path.join(dir, entry.name));
    }
  }

  return files;
}

test('sitewide Coupang links include a click tracking script', () => {
  const missing = collectHtmlFiles(root)
    .filter((file) => coupangPattern.test(fs.readFileSync(file, 'utf8')))
    .filter((file) => !trackingScriptPattern.test(fs.readFileSync(file, 'utf8')))
    .map((file) => path.relative(root, file).replace(/\\/g, '/'));

  assert.deepStrictEqual(missing, []);
});

test('shared Coupang tracking script emits placement-aware GA4 events', () => {
  const script = fs.readFileSync(path.join(root, 'assets/coupang-tracking.js'), 'utf8');

  assert.match(script, /coupang_click/);
  assert.match(script, /coupang_placement/);
  assert.match(script, /coupang_product_type/);
  assert.match(script, /dataLayer\.push/);
  assert.match(script, /gtag\('event'/);
});

test('search pages get a mobile-first Coupang CTA enhancer', () => {
  const script = fs.readFileSync(path.join(root, 'assets/coupang-tracking.js'), 'utf8');
  const style = fs.readFileSync(path.join(root, 'search/assets/style.css'), 'utf8');

  assert.match(script, /function enhanceSearchMobileCta/);
  assert.match(script, /search-mobile-coupang-card/);
  assert.match(script, /coupangPlacement = 'search_mobile_top'/);
  assert.match(style, /\.search-mobile-coupang-card/);
});

test('claw game and guide Coupang links expose useful placement metadata', () => {
  const gameHtml = fs.readFileSync(path.join(root, 'claw-machine.html'), 'utf8');
  const gameJs = fs.readFileSync(path.join(root, 'claw-machine.js'), 'utf8');
  const guideHtml = fs.readFileSync(path.join(root, 'claw-machine-guide.html'), 'utf8');
  const productCardJs = fs.readFileSync(path.join(root, 'assets/product-card.js'), 'utf8');

  assert.match(gameHtml, /id="coinStatus"/);
  // 코인 푸터의 링크는 JS 가 주입하므로, 정적 HTML 은 주입 대상 컨테이너와 추적 스크립트를 가진다.
  assert.match(gameHtml, /id="bannerContainer"/);
  assert.match(gameHtml, /\/assets\/coupang-tracking\.js/);
  assert.match(gameJs, /coinStatus/);
  // 게임은 세 배치를 각각 요청하고, 카드 모듈이 각 앵커에 그 속성을 찍는다.
  // 세 surface(코인 푸터·뽑기 성공 카드·수집함)는 따로 집계돼야 한다.
  assert.match(gameJs, /placement:\s*'game_coin'/);
  assert.match(gameJs, /placement:\s*'game_success'/);
  assert.match(gameJs, /placement:\s*'game_collection'/);
  assert.match(productCardJs, /data-coupang-placement="\$\{escapeHtml\(placement\)\}"/);
  assert.match(guideHtml, /data-coupang-placement="\$\{item\.placement \|\| 'guide_area_middle'\}"/);
});

test('claw guide sends blog-backed areas to blog articles', () => {
  const guideHtml = fs.readFileSync(path.join(root, 'claw-machine-guide.html'), 'utf8');

  assert.match(guideHtml, /hongdae:\s*'\/blog\/hongdae-claw-tour\.html'/);
  assert.match(guideHtml, /jongro:\s*'\/blog\/jongro-claw-tour\.html'/);
  assert.match(guideHtml, /yeonsinnae:\s*'\/blog\/yeonsinnae-claw-tour\.html'/);
  assert.match(guideHtml, /window\.location\.href\s*=\s*blogAreaLinks\[areaId\]/);
});
