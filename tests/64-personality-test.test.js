const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');
const pagePath = path.join(root, 'tools', '64-personality-test.html');

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

test('64 personality test page exposes the expected test contract', () => {
  const html = read(pagePath);
  const questionMatches = html.match(/axis:\s*'[^']+'/g) || [];

  assert.equal(questionMatches.length, 36, 'test should contain 36 scored questions');
  for (const axis of ['EI', 'SN', 'TF', 'JP', 'AT', 'CS']) {
    assert.match(html, new RegExp(`axis:\\s*'${axis}'`), `${axis} axis should be scored`);
  }

  assert.match(html, /64유형 성격 테스트/);
  assert.match(html, /기본 16유형/);
  assert.match(html, /확장 64유형/);
  assert.match(html, /공식 MBTI 검사가 아닌/);
  assert.match(html, /data-result-code/);
  assert.match(html, /data-extended-code/);
  assert.match(html, /data-character-name/);
  assert.match(html, /data-type-directory/);
  assert.match(html, /const typeCharacters/);
  assert.match(html, /new URLSearchParams\(window\.location\.search\)/);
  assert.match(html, /function parseResultParam/);
  assert.match(html, /function showDirectResult/);
});

test('64 personality test page has social image metadata for search previews', () => {
  const html = read(pagePath);

  assert.match(html, /<meta property="og:image" content="https:\/\/idont82\.github\.io\/blog\/images\/mbti-64-personality-thumbnail\.png">/);
  assert.match(html, /<meta property="og:image:width" content="1200">/);
  assert.match(html, /<meta property="og:image:height" content="630">/);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
  assert.match(html, /<meta name="twitter:image" content="https:\/\/idont82\.github\.io\/blog\/images\/mbti-64-personality-thumbnail\.png">/);
  assert.match(html, /<link rel="image_src" href="https:\/\/idont82\.github\.io\/blog\/images\/mbti-64-personality-thumbnail\.png">/);
  assert.ok(fs.existsSync(path.join(root, 'blog', 'images', 'mbti-64-personality-thumbnail.png')));
});

test('64 personality test result includes user-based Coupang recommendation banners', () => {
  const html = read(pagePath);

  assert.match(html, /class="result-layout"/);
  assert.match(html, /class="result-sidebar"/);
  assert.match(html, /data-recommendation-slot="summary"/);
  assert.match(html, /data-recommendation-slot="strength"/);
  assert.match(html, /data-recommendation-slot="balance"/);
  assert.match(html, /data-recommendation-slot="sidebar"/);
  assert.match(html, /data-mobile-result-ad/);
  assert.match(html, /data-inline-result-ad/);
  assert.match(html, /ads-partners\.coupang\.com\/widgets\.html\?id=989908/);
  assert.match(html, /class="blog-ad-frame"/);
  assert.match(html, /title="쿠팡 파트너스 관심 배너"/);
  assert.match(html, /data-coupang-link/);
  assert.match(html, /data-coupang-placement="personality_result_banner"/);
  assert.match(html, /data-coupang-placement="personality_result_sidebar"/);
  assert.match(html, /data-coupang-product-type="personality_recommendation"/);
  assert.match(html, /쿠팡 파트너스 활동의 일환으로/);
  assert.match(html, /rel="sponsored nofollow"/);
});

test('64 personality test uses a polished app-style quiz layout', () => {
  const html = read(pagePath);

  assert.match(html, /--surface-glass:/);
  assert.match(html, /class="hero-metrics"/);
  assert.match(html, /class="metric-card"/);
  assert.match(html, /class="question-shell"/);
  assert.match(html, /class="question-index"/);
  assert.match(html, /class="choice-dot"/);
  assert.match(html, /data-choice-value="\$\{value\}"/);
  assert.match(html, /class="result-hero"/);
  assert.match(html, /class="result-code-grid"/);
  assert.match(html, /class="type-link-code"/);
  assert.doesNotMatch(html, /class="choice-value"/);
});

test('64 personality test keeps browser back navigation inside the quiz flow', () => {
  const html = read(pagePath);

  assert.match(html, /function setViewState/);
  assert.match(html, /history\.pushState/);
  assert.match(html, /window\.addEventListener\('popstate'/);
  assert.match(html, /view:\s*'start'/);
  assert.match(html, /view:\s*'test'/);
  assert.match(html, /view:\s*'result'/);
});

test('64 personality test page is discoverable from sitemap', () => {
  const sitemap = read(path.join(root, 'sitemap.xml'));

  assert.ok(
    sitemap.includes('https://idont82.github.io/tools/64-personality-test.html'),
    'sitemap should include tools/64-personality-test.html'
  );
});

test('local static server strips query strings before resolving files', () => {
  const server = read(path.join(root, 'server.js'));

  assert.match(server, /new URL\(req\.url,/);
  assert.match(server, /decodeURIComponent\(requestUrl\.pathname\)/);
});

// 결과 화면의 캐릭터는 'ES' 두 글자였다. 16유형마다 동물 이름이 이미 붙어 있는데
// 그림이 없어서 이름만 떠 있었다. SVG 스프라이트 하나로 16종 + 확장축 레이어 4개를
// 올려 64유형이 전부 다른 그림을 갖게 한다.
test('result avatar draws the type animal from the shared sprite', () => {
  const html = read(pagePath);

  // 아바타는 스프라이트의 심볼을 use 로 꺼내 쓴다. 파일 요청은 한 번뿐이다.
  assert.match(html, /data-character-avatar/);
  assert.match(html, /animals\.svg/);

  // 16유형 전부가 동물 키를 갖는다. 하나라도 빠지면 그 유형만 빈 칸이 된다.
  const sprite = fs.readFileSync(path.join(root, 'assets', 'personality', 'animals.svg'), 'utf8');
  const CODES = ['ISTJ', 'ISFJ', 'INFJ', 'INTJ', 'ISTP', 'ISFP', 'INFP', 'INTP',
                 'ESTP', 'ESFP', 'ENFP', 'ENTP', 'ESTJ', 'ESFJ', 'ENFJ', 'ENTJ'];
  const map = html.match(/const typeAnimals = \{([\s\S]*?)\};/);
  assert.ok(map, 'typeAnimals not found');
  // 표를 통째로 읽어 코드 -> 동물 로 푼다. 정규식 이스케이프에 기대지 않는다.
  const pairs = new Map(
    [...map[1].matchAll(/([A-Z]{4})\s*:\s*'([a-z]+)'/g)].map((m) => [m[1], m[2]]),
  );
  for (const code of CODES) {
    const animal = pairs.get(code);
    assert.ok(animal, `${code} 에 동물이 없습니다.`);
    assert.ok(sprite.includes(`id="animal-${animal}"`), `스프라이트에 animal-${animal} 이 없습니다.`);
  }
  // 열여섯 유형이 서로 다른 동물을 가져야 한다. 둘이 같으면 한쪽은 남의 얼굴을 쓴다.
  assert.equal(new Set(pairs.values()).size, 16, '동물이 겹칩니다.');

  // 확장축 네 가지가 모두 레이어를 갖는다. 없으면 64유형이 16가지로 뭉개진다.
  for (const id of ['trait-a', 'trait-t', 'mate-c', 'solo-s']) {
    assert.ok(sprite.includes(`id="${id}"`), `스프라이트에 ${id} 이 없습니다.`);
  }
  assert.match(html, /trait-\$\{/);
  assert.match(html, /mate-c/);
  assert.match(html, /solo-s/);
});

test('every one of the 16 directory entries carries its animal', () => {
  const html = read(pagePath);
  const dir = html.match(/function renderTypeDirectory\(\)\s*\{([\s\S]*?)\n    \}/);
  assert.ok(dir, 'renderTypeDirectory not found');
  // 목록 칸에도 같은 스프라이트를 쓴다. 작은 크기라 레이어는 올리지 않는다.
  assert.match(dir[1], /animal-\$\{/);
});
