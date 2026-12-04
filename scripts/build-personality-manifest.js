// 64유형 성격 테스트 결과 화면이 읽을 상품 매니페스트를 만든다.
//
// 성향축 12개마다 쿠팡에서 상품을 찾아 1~3만원대만 남기고, 딥링크를 받아
// assets/personality/manifest.json 으로 굽는다. 화면은 이 파일만 읽는다.
//
// 사용법:
//   node scripts/build-personality-manifest.js            # 전체
//   node scripts/build-personality-manifest.js E I        # 지정한 축만
//   node scripts/build-personality-manifest.js --dry      # 저장하지 않고 결과만 본다
//
// 자격증명은 coupang/api.txt 에서 기존 스크립트가 런타임에 읽는다(gitignored).

const fs = require('node:fs');
const path = require('node:path');
const { readCredentials, searchProducts } = require('./coupang-search-products');
const { createDeeplinks } = require('./coupang-deeplink');

const OUT = path.join(__dirname, '..', 'assets', 'personality', 'manifest.json');
const API_FILE = path.join(__dirname, '..', 'coupang', 'api.txt');

// 가격 띠. 인형뽑기에서 49,800원짜리가 90일간 한 건도 안 팔렸다.
// 무료 콘텐츠를 보러 온 사람이 충동구매하는 구간으로 좁힌다.
const MIN_PRICE = 10000;
const MAX_PRICE = 30000;

// 축 12개. 키는 화면의 recs 객체와 같아야 한다 - 다르면 매칭이 통째로 빈다.
// 검색어는 지금 페이지가 쓰던 것을 그대로 가져왔다. 바꾸면 추천 문구와 어긋난다.
const AXES = [
  { key: 'E',  name: '외향',       queries: ['보조배터리', '미니 파우치'] },
  { key: 'I',  name: '내향',       queries: ['무드등', '수면안대'] },
  { key: 'S',  name: '감각',       queries: ['수납함', '라벨기'] },
  { key: 'N',  name: '직관',       queries: ['드로잉 노트', '만년필'] },
  { key: 'T',  name: '사고',       queries: ['모니터 받침대', '멀티 충전기'] },
  { key: 'F',  name: '감정',       queries: ['디퓨저', '캔들'] },
  { key: 'J',  name: '판단',       queries: ['플래너', '데스크 캘린더'] },
  { key: 'P',  name: '인식',       queries: ['여행 파우치', '여행용 세면도구'] },
  { key: 'A',  name: '자신감',     queries: ['요가매트', '폼롤러'] },
  { key: 'T2', name: '민감반응',   queries: ['온열 안대', '아로마 오일'] },
  { key: 'C',  name: '협업',       queries: ['커플 머그', '보드게임'] },
  { key: 'S2', name: '자기주도',   queries: ['미니 가습기', '데스크 스탠드'] },
];

const PER_AXIS = 2;          // 축당 남길 상품 수
const SEARCH_LIMIT = 10;     // 쿠팡 검색 한 번에 받는 최대치
const SUB_ID = 'mbti';       // 자리별 접미사는 화면에서 붙인다

function ymd(d) {
  const p = (v) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function wonLabel(price) {
  return `${Number(price).toLocaleString('ko-KR')}원`;
}

// 1~3만원 밖은 버린다. 로켓배송을 앞에 세운다 - 받는 날짜가 보이면 덜 망설인다.
function pickItems(items) {
  return items
    .filter((it) => it.productPrice >= MIN_PRICE && it.productPrice <= MAX_PRICE)
    .sort((a, b) => (b.isRocket === true) - (a.isRocket === true) || a.rank - b.rank);
}

async function collectAxis(creds, axis, seenIds) {
  const picked = [];
  for (const keyword of axis.queries) {
    if (picked.length >= PER_AXIS) break;
    let found;
    try {
      found = await searchProducts({ ...creds, keyword, limit: SEARCH_LIMIT, imageSize: '512x512', subId: SUB_ID });
    } catch (e) {
      console.log(`    "${keyword}" 검색 실패 - ${e.message}`);
      continue;
    }
    for (const it of pickItems(found.items || [])) {
      if (picked.length >= PER_AXIS) break;
      // 같은 상품이 두 축에 걸리면 추천이 겹쳐 보인다. 먼저 잡은 축이 가진다.
      if (seenIds.has(it.productId)) continue;
      seenIds.add(it.productId);
      picked.push({ ...it, keyword });
    }
  }
  return picked;
}

(async () => {
  const args = process.argv.slice(2);
  const dry = args.includes('--dry');
  const only = args.filter((a) => !a.startsWith('--'));
  const targets = only.length ? AXES.filter((a) => only.includes(a.key)) : AXES;
  if (!targets.length) throw new Error(`알 수 없는 축: ${only.join(' ')}`);

  const creds = readCredentials(API_FILE);
  const today = ymd(new Date());
  const seenIds = new Set();
  const items = [];
  const thin = [];

  for (const axis of targets) {
    process.stdout.write(`  ${axis.key.padEnd(3)} ${axis.name.padEnd(6)} `);
    const picked = await collectAxis(creds, axis, seenIds);
    if (picked.length < PER_AXIS) thin.push(`${axis.key}(${picked.length})`);

    // 검색이 주는 productUrl 은 이미 AFFSDP 제휴 링크다. 그대로 넘기면 딥링크 API 가
    // "url convert failed" 로 거절한다. 평범한 상품 주소로 되돌려 넘겨야
    // link.coupang.com/a/... 짧은 링크가 나온다 - 인형뽑기 쪽과 같은 형태다.
    let links = [];
    if (picked.length) {
      const plain = picked.map((p) => `https://www.coupang.com/vp/products/${p.productId}`);
      try {
        const made = await createDeeplinks(plain, SUB_ID);
        links = made.map((m) => (m && m.shortenUrl) || (typeof m === 'string' ? m : ''));
      } catch (e) {
        console.log(`딥링크 실패 - ${e.message}`);
        continue;
      }
    }

    picked.forEach((p, i) => {
      items.push({
        char: axis.key,
        name: axis.name,
        productId: p.productId,          // 가격 갱신에 필요하다. 인형뽑기는 이게 없어 막혔다
        productName: p.productName,
        thumbnail: p.productImage,
        price: p.productPrice,
        priceLabel: wonLabel(p.productPrice),
        priceAsOf: today,
        rocket: Boolean(p.isRocket),
        keyword: p.keyword,
        link: links[i] || p.productUrl,   // 짧은 링크 실패 시 검색이 준 제휴 링크로 떨어진다
      });
    });
    console.log(`${picked.length}개`);
  }

  const manifest = { theme: 'personality', asOfDate: today, items };
  console.log(`\n축 ${targets.length}개 / 상품 ${items.length}개`);
  if (thin.length) console.log(`부족한 축: ${thin.join(' ')} - 검색어를 바꿔 다시 돌린다`);

  if (dry) {
    console.log(JSON.stringify(manifest, null, 2).slice(0, 1200));
    return;
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`저장: ${OUT}`);
})().catch((e) => { console.error(e.message); process.exit(1); });
