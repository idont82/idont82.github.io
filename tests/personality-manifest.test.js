const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');
const manifestPath = path.join(root, 'assets', 'personality', 'manifest.json');

// 성향축 12개. 키는 페이지의 recs 객체와 같아야 한다 - 다르면 추천이 통째로 빈다.
const AXES = ['E', 'I', 'S', 'N', 'T', 'F', 'J', 'P', 'A', 'T2', 'C', 'S2'];

function manifest() {
  return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
}

test('every axis has products, and the page keys line up with the manifest', () => {
  const m = manifest();
  assert.equal(m.theme, 'personality');
  assert.match(m.asOfDate, /^\d{4}-\d{2}-\d{2}$/);

  const byAxis = new Map();
  for (const item of m.items) {
    if (!byAxis.has(item.char)) byAxis.set(item.char, []);
    byAxis.get(item.char).push(item);
  }
  for (const axis of AXES) {
    assert.ok(byAxis.get(axis)?.length >= 2, `${axis} 축에 상품이 2개 미만입니다.`);
  }
  // 매니페스트에만 있고 페이지가 모르는 축이 있으면 그 상품은 영영 안 보인다.
  const html = fs.readFileSync(path.join(root, 'tools', '64-personality-test.html'), 'utf8');
  const recs = html.match(/const recs = \{([\s\S]*?)\n    \};/);
  assert.ok(recs, 'recs not found');
  // 키 목록을 한 번에 뽑아 비교한다. 정규식 이스케이프에 기대지 않는다.
  const recKeys = new Set([...recs[1].matchAll(/^\s*([A-Z][A-Za-z0-9]*)\s*:/gm)].map((m) => m[1]));
  for (const axis of byAxis.keys()) {
    assert.ok(recKeys.has(axis), `페이지의 recs 에 ${axis} 가 없습니다.`);
  }
});

test('prices sit in the impulse-buy band and carry the date they were read', () => {
  const m = manifest();
  // 인형뽑기에서 49,800원짜리는 90일간 한 건도 안 팔렸다. 무료 콘텐츠를 보러 온
  // 사람이 충동구매하는 구간을 벗어나면 카드는 장식이 된다.
  for (const item of m.items) {
    assert.ok(item.price >= 10000 && item.price <= 30000,
      `${item.productName} 이 1~3만원 밖입니다 (${item.price}).`);
    assert.equal(item.priceLabel, `${item.price.toLocaleString('ko-KR')}원`);
    assert.match(item.priceAsOf, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test('each product can be looked up again later for a price refresh', () => {
  const m = manifest();
  // 인형뽑기 매니페스트에 productId 가 없어 가격 갱신이 막혔다. 반복하지 않는다.
  for (const item of m.items) {
    assert.ok(Number.isInteger(item.productId), `${item.productName} 에 productId 가 없습니다.`);
  }
  const ids = m.items.map((i) => i.productId);
  assert.equal(new Set(ids).size, ids.length, '같은 상품이 두 축에 걸쳐 있습니다.');
});

test('every link is an affiliate deeplink that carries the tracking subId', () => {
  const m = manifest();
  for (const item of m.items) {
    const url = new URL(item.link);
    assert.equal(url.hostname, 'link.coupang.com', `${item.productName} 이 제휴 링크가 아닙니다.`);
    // subId 가 없으면 쿠팡 리포트에서 이 페이지의 수익을 가려낼 수 없다.
    // 자리별 접미사는 화면이 붙인다 - 여기서는 밑동만 확인한다.
    assert.equal(url.searchParams.get('subId'), 'mbti', `${item.productName} 의 subId 가 다릅니다.`);
  }
});
