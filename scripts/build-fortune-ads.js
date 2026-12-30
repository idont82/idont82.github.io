// 오늘의 운세 룰렛이 읽을 쿠팡 상품 매니페스트를 만든다.
//
// 운세 분야(행운·금전·애정·업무/학업·건강·휴식·모험)와 공통 상품을
// 쿠팡 파트너스 검색 API로 찾고, 딥링크 API로 제휴 링크를 받아
// assets/fortune-ads.json 으로 굽는다. 화면은 이 파일만 읽는다.
//
// 사용법:
//   node scripts/build-fortune-ads.js
//   node scripts/build-fortune-ads.js --dry

const fs = require('node:fs');
const path = require('node:path');
const { readCredentials, searchProducts } = require('./coupang-search-products');
const { createDeeplinks } = require('./coupang-deeplink');

const OUT = path.join(__dirname, '..', 'assets', 'fortune-ads.json');
const API_FILE = path.join(__dirname, '..', 'coupang', 'api.txt');

const MIN_PRICE = 5000;
const MAX_PRICE = 35000;
const PER_CATEGORY = 2;
const SEARCH_LIMIT = 10;
const SUB_ID = 'fortune-roulette';

const CATEGORIES = [
  { id: 'lucky', name: '행운', queries: ['행운 키링', '행운 부적'] },
  { id: 'money', name: '금전', queries: ['가죽 지갑', '저금통'] },
  { id: 'love', name: '애정', queries: ['초콜릿 선물세트', '향수'] },
  { id: 'study', name: '업무·학업', queries: ['다이어리', '형광펜 세트'] },
  { id: 'health', name: '건강', queries: ['비타민', '건강 간식'] },
  { id: 'rest', name: '휴식', queries: ['아로마 캔들', '디퓨저'] },
  { id: 'adventure', name: '모험', queries: ['여행 파우치', '미니 가방'] },
  { id: 'common', name: '공통', queries: ['미니 화분', '간식 선물세트'] },
];

function ymd(d) {
  const p = (v) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function wonLabel(price) {
  return `${Number(price).toLocaleString('ko-KR')}원`;
}

function pickItems(items) {
  return items
    .filter((it) => it.productPrice >= MIN_PRICE && it.productPrice <= MAX_PRICE)
    .sort((a, b) => (b.isRocket === true) - (a.isRocket === true) || a.rank - b.rank);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// 쿠팡 상품 페이지는 itemId 와 vendorItemId 가 있어야 특정 상품을 연다.
// 검색 결과 URL 에서 꺼내 딥링크 대상 URL 에 붙인다.
function productPageUrl(product) {
  const base = `https://www.coupang.com/vp/products/${product.productId}`;
  try {
    const src = new URL(product.productUrl || '');
    const itemId = src.searchParams.get('itemId');
    const vendorItemId = src.searchParams.get('vendorItemId');
    if (itemId && vendorItemId) {
      return `${base}?itemId=${encodeURIComponent(itemId)}&vendorItemId=${encodeURIComponent(vendorItemId)}`;
    }
  } catch {}
  return base;
}

async function collectCategory(creds, category, seenIds) {
  const picked = [];
  for (const keyword of category.queries) {
    if (picked.length >= PER_CATEGORY) break;
    let found;
    try {
      found = await searchProducts({ ...creds, keyword, limit: SEARCH_LIMIT, imageSize: '512x512', subId: SUB_ID });
    } catch (e) {
      console.log(`    "${keyword}" 검색 실패 - ${e.message}`);
      continue;
    }
    for (const it of pickItems(found.items || [])) {
      if (picked.length >= PER_CATEGORY) break;
      if (seenIds.has(it.productId)) continue;
      if (!it.productImage || !/^https:\/\/ads-partners\.coupang\.com\//.test(it.productImage)) continue;
      seenIds.add(it.productId);
      picked.push({ ...it, keyword });
    }
    await sleep(150);
  }
  return picked;
}

(async () => {
  const args = process.argv.slice(2);
  const dry = args.includes('--dry');
  const creds = readCredentials(API_FILE);
  const today = ymd(new Date());
  const seenIds = new Set();
  const items = [];
  const thin = [];

  for (const category of CATEGORIES) {
    process.stdout.write(`  ${category.id.padEnd(10)} ${category.name.padEnd(6)} `);
    const picked = await collectCategory(creds, category, seenIds);
    if (picked.length < PER_CATEGORY) thin.push(`${category.id}(${picked.length})`);

    let links = [];
    if (picked.length) {
      const plain = picked.map(productPageUrl);
      try {
        const made = await createDeeplinks(plain, SUB_ID);
        links = made.map((m) => (m && m.shortenUrl) || '');
      } catch (e) {
        console.log(`딥링크 실패 - ${e.message}`);
        continue;
      }
    }

    picked.forEach((p, i) => {
      const link = links[i] || p.productUrl;
      if (!/^https:\/\/(?:link|www)\.coupang\.com\//.test(link)) return;
      items.push({
        cat: category.id,
        name: category.name,
        productId: p.productId,
        productName: p.productName,
        thumbnail: p.productImage,
        price: p.productPrice,
        priceLabel: wonLabel(p.productPrice),
        priceAsOf: today,
        rocket: Boolean(p.isRocket),
        keyword: p.keyword,
        link,
      });
    });
    console.log(`${picked.length}개`);
  }

  const manifest = { theme: 'fortune-roulette', asOfDate: today, items };
  console.log(`\n분야 ${CATEGORIES.length}개 / 상품 ${items.length}개`);
  if (thin.length) console.log(`부족한 분야: ${thin.join(' ')} - 검색어를 바꿔 다시 돌린다`);

  if (dry) {
    console.log(JSON.stringify(manifest, null, 2).slice(0, 1500));
    return;
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`저장: ${OUT}`);
})().catch((e) => { console.error(e.message); process.exit(1); });
