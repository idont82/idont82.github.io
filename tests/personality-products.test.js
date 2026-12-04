const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { pathToFileURL } = require('node:url');

const root = path.join(__dirname, '..');
const cardModule = pathToFileURL(path.join(root, 'assets', 'product-card.js')).href;
const loadCards = () => import(cardModule);

// 성격 테스트 매니페스트 항목. 인형뽑기와 달리 썸네일이 쿠팡이 준 절대 주소다.
const ENTRY = {
  char: 'E',
  name: '외향',
  productId: 8369793508,
  productName: '고속충전 대용량 보조배터리 30000mAh',
  thumbnail: 'https://ads-partners.coupang.com/image1/abc123',
  price: 19800,
  priceLabel: '19,800원',
  priceAsOf: '2026-12-04',
  rocket: true,
  link: 'https://link.coupang.com/a/one?subId=mbti',
};

test('a card keeps an absolute thumbnail instead of hunting for a theme file', async () => {
  const { cardHtml } = await loadCards();
  // 인형뽑기 썸네일은 파일 이름뿐이라 테마를 알아야 경로가 선다. 쿠팡이 준 주소는
  // 이미 완성된 주소다. 테마를 끼워 풀려고 하면 경로가 망가지고 그림이 사라진다.
  const html = cardHtml(ENTRY, { placement: 'personality_summary' });
  assert.ok(html.includes(ENTRY.thumbnail), '절대 주소 썸네일이 빠졌습니다.');
  assert.ok(!html.includes('/images/'), '테마 경로를 끼워 넣었습니다.');
});

test('a card can say what kind of product it is', async () => {
  const { cardHtml } = await loadCards();
  // 이 값으로 쿠팡 추적 스크립트가 어떤 글에서 난 클릭인지 가른다.
  // 기본값은 인형뽑기 것이라, 성격 테스트가 그대로 쓰면 둘이 섞인다.
  const html = cardHtml(ENTRY, {
    placement: 'personality_summary',
    productType: 'personality_recommendation',
  });
  assert.match(html, /data-coupang-product-type="personality_recommendation"/);
  assert.ok(!html.includes('mini_claw'), '인형뽑기 상품 종류가 남았습니다.');
});

test('each personality placement reports under its own subId', async () => {
  const { cardHtml } = await loadCards();
  // 네 자리가 한 subId 를 쓰면 리포트에서 어느 자리가 버는지 알 수 없다.
  const want = {
    personality_summary: 'mbti-summary',
    personality_axis: 'mbti-axis',
    personality_sidebar: 'mbti-side',
    personality_sticky: 'mbti-sticky',
  };
  const seen = new Set();
  for (const [placement, subId] of Object.entries(want)) {
    const html = cardHtml(ENTRY, { placement });
    const link = html.match(/href="([^"]+)"/)[1].replace(/&amp;/g, '&');
    assert.equal(new URL(link).searchParams.get('subId'), subId, `${placement} 의 subId 가 다릅니다.`);
    seen.add(subId);
  }
  assert.equal(seen.size, 4, '자리마다 다른 subId 를 써야 합니다.');
});

test('the claw machine placements are untouched', async () => {
  const { cardHtml } = await loadCards();
  // 어제 붙인 인형뽑기 추적이 이 변경으로 바뀌면 그쪽 리포트가 끊긴다.
  for (const [placement, subId] of Object.entries({
    game_coin: 'clawgame-coin',
    game_success: 'clawgame-win',
    game_collection: 'clawgame-collect',
  })) {
    const html = cardHtml({ ...ENTRY, link: 'https://link.coupang.com/a/one?subId=clawgame' }, { placement });
    const link = html.match(/href="([^"]+)"/)[1].replace(/&amp;/g, '&');
    assert.equal(new URL(link).searchParams.get('subId'), subId);
  }
});

test('the result page carries slots, a sticky bar, and the module that fills them', () => {
  const html = fs.readFileSync(path.join(root, 'tools', '64-personality-test.html'), 'utf8');

  // 네 자리 모두 상품이 들어갈 자리를 갖는다. 없으면 그 자리는 글자 링크로 남는다.
  for (const slot of ['summary', 'strength', 'balance', 'sidebar']) {
    assert.match(html, new RegExp(`data-rec-products-${slot}`), `${slot} 자리에 상품 칸이 없습니다.`);
  }

  // 하단 고정 바. 결과가 나온 뒤부터 보인다.
  assert.match(html, /data-sticky-product/);
  assert.match(html, /class="sticky-ad"/);

  // 인라인 스크립트는 모듈이 아니다. 상품 쪽은 따로 실어 이벤트로 잇는다.
  assert.match(html, /<script type="module" src="\/assets\/personality-products\.js"><\/script>/);
  assert.match(html, /personality:result/);

  // 고정 바가 마지막 내용을 가리지 않도록 아래 여백을 둔다.
  assert.match(html, /--sticky-ad-h/);
});

test('the filler module reads the manifest and waits for a result', () => {
  const js = fs.readFileSync(path.join(root, 'assets', 'personality-products.js'), 'utf8');

  assert.match(js, /assets\/personality\/manifest\.json/);
  assert.match(js, /personality:result/);
  // 매니페스트를 못 받아도 페이지는 그대로 돌아야 한다.
  assert.match(js, /catch/);
  // 자리마다 다른 placement 를 넘겨야 subId 가 갈린다.
  for (const placement of ['personality_summary', 'personality_axis', 'personality_sidebar', 'personality_sticky']) {
    assert.ok(js.includes(placement), `${placement} 을 쓰지 않습니다.`);
  }
});

// 결과 화면은 두 길로 온다. ?result= 로 바로 들어오는 길과, 36문항을 풀고
// 도착하는 길이다. 사람은 두 번째 길로 온다. 상품을 채우는 신호가 그 길에도
// 실려 있는지 본문에서 확인한다 - 한쪽만 이어 두면 정작 사람이 못 본다.
test('both routes to a result announce the axes that fill the products', () => {
  const html = fs.readFileSync(path.join(root, 'tools', '64-personality-test.html'), 'utf8');

  const render = html.match(/function renderResult\(([\s\S]*?)\n    \}/);
  assert.ok(render, 'renderResult not found');
  // 퀴즈를 끝내고 오는 길과 링크로 바로 오는 길이 둘 다 renderResult 를 지난다.
  // 신호가 여기 있으면 두 길 모두 상품을 받는다.
  assert.match(render[1], /announceResultAxes\(/, '결과를 그릴 때 축을 알리지 않습니다.');

  const direct = html.match(/function showDirectResult\(([\s\S]*?)\n    \}/);
  assert.ok(direct, 'showDirectResult not found');
  assert.match(direct[1], /renderResult\(/, '링크로 들어온 결과가 renderResult 를 안 거칩니다.');

  // 모듈이 페이지보다 늦게 와도 마지막 결과를 다시 보낸다.
  assert.match(html, /personality:products-ready/);
  assert.match(html, /lastAxes/);
});

test('the quiz is paged, so a result needs every page answered', () => {
  // 한 화면에 여섯 문항씩 나온다. 이걸 모르면 자동 검사가 같은 선택지만
  // 반복해 누르고도 통과했다고 착각한다 - 실제로 그렇게 틀렸다.
  const html = fs.readFileSync(path.join(root, 'tools', '64-personality-test.html'), 'utf8');
  assert.match(html, /perPage/);
  assert.match(html, /\$\('\[data-count-label\]'\)\.textContent = `\$\{answered\}\/\$\{questions\.length\}문항 완료`/);
  // 답은 라디오로 들어간다. label 만 보고 누르면 값이 안 잡힌다.
  assert.match(html, /<input type="radio" name="q\$\{index\}"/);
});
