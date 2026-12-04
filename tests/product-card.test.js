const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { pathToFileURL } = require('node:url');

const modulePath = pathToFileURL(path.join(__dirname, '..', 'assets', 'product-card.js')).href;
const load = () => import(modulePath);

// 매니페스트 항목 그대로다. thumbnail 은 파일 이름뿐이고, 경로는 cardHtml 이 푼다.
const ENTRY = {
  char: 'trex',
  name: '티라노',
  thumbnail: 'trex.webp',
  productName: '공룡 인형 티라노 40cm',
  priceLabel: '25,000원',
  priceAsOf: '2026-10-15',
  rocket: true,
  link: 'https://link.coupang.com/a/one?subId=clawgame',
};

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
  };
}

test('markSuccessCardShown is true once per session', async () => {
  const { markSuccessCardShown } = await load();
  const storage = memoryStorage();
  assert.equal(markSuccessCardShown(storage), true);
  assert.equal(markSuccessCardShown(storage), false);
  assert.equal(markSuccessCardShown(storage), false);
});

test('markSuccessCardShown returns false when storage reads throw', async () => {
  const { markSuccessCardShown } = await load();
  const blocked = {
    getItem() { throw new DOMException('blocked'); },
    setItem() { throw new DOMException('blocked'); },
  };
  assert.equal(markSuccessCardShown(blocked), false);
});

test('markSuccessCardShown returns false when storage is absent', async () => {
  const { markSuccessCardShown } = await load();
  assert.equal(markSuccessCardShown(null), false);
  assert.equal(markSuccessCardShown(undefined), false);
});

test('cardHtml resolves the thumbnail path from the theme, not the bare filename', async () => {
  const { cardHtml } = await load();
  const html = cardHtml(ENTRY, { placement: 'game_coin', theme: 'dino' });
  // 호출자가 미리 경로로 바꿔 넣는 규약이면 이 단정이 깨진다.
  assert.match(html, /src="assets\/models\/dino\/trex\.webp"/);
  assert.doesNotMatch(html, /src="trex\.webp"/);
});

test('cardHtml drops the image rather than rendering a broken one without a theme', async () => {
  const { cardHtml } = await load();
  const html = cardHtml(ENTRY, { placement: 'game_coin' });
  assert.doesNotMatch(html, /<img/);
  // 링크와 가격은 남는다.
  assert.match(html, /href="https:\/\/link\.coupang\.com\/a\/one\?subId=clawgame-coin"/);
  assert.match(html, /25,000원/);
});

test('cardsHtml passes the theme through to every card', async () => {
  const { cardsHtml } = await load();
  const items = [ENTRY, { ...ENTRY, char: 'stego', thumbnail: 'stego.webp' }];
  const html = cardsHtml(items, { placement: 'game_coin', theme: 'dino', limit: 3 });
  assert.match(html, /src="assets\/models\/dino\/trex\.webp"/);
  assert.match(html, /src="assets\/models\/dino\/stego\.webp"/);
});

test('cardHtml renders name, price, as-of date and the link', async () => {
  const { cardHtml } = await load();
  const html = cardHtml(ENTRY, { placement: 'game_success', theme: 'dino' });
  assert.match(html, /공룡 인형 티라노 40cm/);
  assert.match(html, /25,000원/);
  assert.match(html, /2026-10-15 기준/);
  assert.match(html, /로켓배송/);
  assert.match(html, /href="https:\/\/link\.coupang\.com\/a\/one\?subId=clawgame-win"/);
  assert.match(html, /data-coupang-placement="game_success"/);
  assert.match(html, /rel="[^"]*nofollow[^"]*sponsored[^"]*"/);
  assert.match(html, /target="_blank"/);
});

test('cardHtml escapes HTML in product names', async () => {
  const { cardHtml } = await load();
  const html = cardHtml({ ...ENTRY, productName: '인형 <script>alert(1)</script>' }, { placement: 'game_success', theme: 'dino' });
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
});

test('cardHtml omits the rocket badge when the product is not rocket', async () => {
  const { cardHtml } = await load();
  assert.doesNotMatch(cardHtml({ ...ENTRY, rocket: false }, { placement: 'game_coin', theme: 'dino' }), /로켓배송/);
});

test('cardHtml returns an empty string for a missing entry or link', async () => {
  const { cardHtml } = await load();
  assert.equal(cardHtml(null, { placement: 'game_success', theme: 'dino' }), '');
  assert.equal(cardHtml({ ...ENTRY, link: '' }, { placement: 'game_success', theme: 'dino' }), '');
});

test('priceLinkHtml shows the price and a tracked coupang link', async () => {
  const { priceLinkHtml } = await load();
  const html = priceLinkHtml(ENTRY, { placement: 'game_collection' });

  assert.match(html, /25,000원/);
  assert.match(html, /2026-10-15 기준/);
  assert.match(html, /href="https:\/\/link\.coupang\.com\/a\/one\?subId=clawgame-collect"/);
  assert.match(html, /data-coupang-placement="game_collection"/);
  assert.match(html, /rel="[^"]*nofollow[^"]*sponsored[^"]*"/);
  assert.match(html, /target="_blank"/);
  assert.match(html, /data-coupang-link/);
});

test('priceLinkHtml renders nothing at all without an entry, link or price', async () => {
  const { priceLinkHtml } = await load();
  // 모델이 없는 캐릭터는 수집함에서 지금과 똑같이 보여야 한다. 빈 자리도 남지 않는다.
  assert.equal(priceLinkHtml(null, { placement: 'game_collection' }), '');
  assert.equal(priceLinkHtml(undefined, { placement: 'game_collection' }), '');
  assert.equal(priceLinkHtml({ ...ENTRY, link: '' }, { placement: 'game_collection' }), '');
  assert.equal(priceLinkHtml({ ...ENTRY, priceLabel: '' }, { placement: 'game_collection' }), '');
});

test('priceLinkHtml escapes what it is given', async () => {
  const { priceLinkHtml } = await load();
  const html = priceLinkHtml(
    { ...ENTRY, priceLabel: '<script>alert(1)</script>' },
    { placement: 'game_collection' },
  );
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
});

test('cardsHtml renders up to the limit and drops unusable entries', async () => {
  const { cardsHtml } = await load();
  const items = [ENTRY, { ...ENTRY, char: 'b' }, { ...ENTRY, char: 'c' }, { ...ENTRY, char: 'd', link: '' }];
  const html = cardsHtml(items, { placement: 'game_coin', theme: 'dino', limit: 3 });
  assert.equal((html.match(/data-coupang-link/g) || []).length, 3);
});

test('cardsHtml returns an empty string for an empty list', async () => {
  const { cardsHtml } = await load();
  assert.equal(cardsHtml([], { placement: 'game_coin', theme: 'dino', limit: 3 }), '');
  assert.equal(cardsHtml(null, { placement: 'game_coin', theme: 'dino', limit: 3 }), '');
});

// 매니페스트 링크는 아홉 개가 전부 같은 subId 를 달고 나온다. 그대로 쓰면 쿠팡
// 리포트에 코인 푸터·성공 카드·수집함이 한 덩어리로 들어와, 어느 자리가 버는지
// 알 수 없다. 자리 이름을 subId 뒤에 붙여 리포트에서 갈라 본다.
test('each placement gets its own subId so the Coupang report can split them', async () => {
  const { cardHtml, priceLinkHtml } = await load();
  const subId = (html) => (html.match(/subId=([^"&]+)/) || [])[1];

  assert.equal(subId(cardHtml(ENTRY, { placement: 'game_coin', theme: 'dino' })), 'clawgame-coin');
  assert.equal(subId(cardHtml(ENTRY, { placement: 'game_success', theme: 'dino' })), 'clawgame-win');
  assert.equal(subId(priceLinkHtml(ENTRY, { placement: 'game_collection' })), 'clawgame-collect');
});

test('the rest of the affiliate link is left exactly as the manifest built it', async () => {
  const { cardHtml } = await load();
  const html = cardHtml(ENTRY, { placement: 'game_coin', theme: 'dino' });
  assert.match(html, /href="https:\/\/link\.coupang\.com\/a\/one\?subId=clawgame-coin"/);
});

test('a link without a subId is left alone rather than guessed at', async () => {
  const { cardHtml } = await load();
  const bare = { ...ENTRY, link: 'https://link.coupang.com/a/two' };
  const html = cardHtml(bare, { placement: 'game_coin', theme: 'dino' });
  assert.match(html, /href="https:\/\/link\.coupang\.com\/a\/two"/);
  assert.doesNotMatch(html, /subId/);
});

test('an unknown placement does not invent a subId', async () => {
  const { cardHtml } = await load();
  const html = cardHtml(ENTRY, { placement: 'somewhere_else', theme: 'dino' });
  assert.match(html, /href="https:\/\/link\.coupang\.com\/a\/one\?subId=clawgame"/);
});
