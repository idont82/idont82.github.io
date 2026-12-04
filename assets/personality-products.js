// 성격 테스트 결과 화면에 실제 쿠팡 상품을 깔아 준다.
//
// 결과 화면의 추천은 오래도록 '추천템 보기' 글자 링크였다. 상품도 가격도 그림도
// 없이 쿠팡 검색 결과로 보내는 링크라, 구십 일 동안 이 페이지에서 난 클릭을
// 리포트에서 한 건도 찾을 수 없었다. 인형뽑기 쪽이 버는 이유는 단순하다 -
// 특정 상품을 가격과 함께 보여 준다.
//
// 페이지의 인라인 스크립트는 모듈이 아니다. 고쳐서 모듈로 만들면 400줄이 한꺼번에
// 움직인다. 대신 그쪽이 결과를 그릴 때 personality:result 이벤트를 쏘고, 이 모듈이
// 그걸 듣는다. 둘은 이벤트 하나로만 붙어 있다.

import { cardsHtml, cardHtml } from './product-card.js';

const MANIFEST_URL = '/assets/personality/manifest.json';
const PRODUCT_TYPE = 'personality_recommendation';

// 네 자리에 어떤 축의 상품을 깔지는 페이지가 정한다(recommendationKeys).
// 여기서는 자리 이름과 추적용 placement 만 짝지어 둔다.
const SLOTS = [
  { slot: 'summary', placement: 'personality_summary', limit: 2 },
  { slot: 'strength', placement: 'personality_axis', limit: 2 },
  { slot: 'balance', placement: 'personality_axis', limit: 2 },
  { slot: 'sidebar', placement: 'personality_sidebar', limit: 1 },
];

let byAxis = null;

// 매니페스트를 못 받아도 페이지는 그대로 돌아야 한다. 추천 글귀와 기존 링크는
// 이미 화면에 있으므로, 상품만 빠지고 레이아웃은 무너지지 않는다.
async function loadManifest() {
  try {
    const res = await fetch(MANIFEST_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const map = new Map();
    for (const item of data.items || []) {
      if (!map.has(item.char)) map.set(item.char, []);
      map.get(item.char).push(item);
    }
    return map;
  } catch (e) {
    console.warn('[추천상품] 매니페스트를 건너뜁니다:', e.message);
    return null;
  }
}

function fillSlots(axes) {
  if (!byAxis) return;

  SLOTS.forEach(({ slot, placement, limit }, i) => {
    const target = document.querySelector(`[data-rec-products-${slot}]`);
    if (!target) return;
    const items = byAxis.get(axes[i]) || [];
    target.innerHTML = cardsHtml(items, { placement, productType: PRODUCT_TYPE, limit });
  });
}

// 하단 고정 바. 사용자가 고른 대로 결과가 나온 뒤부터 보인다. 첫 번째 축의
// 상품 하나만 싣는다 - 줄이 길어지면 본문을 가린다.
function fillSticky(axes) {
  const bar = document.querySelector('[data-sticky-product]');
  if (!bar || !byAxis) return;
  const entry = (byAxis.get(axes[0]) || [])[0];
  if (!entry) return;
  bar.innerHTML = cardHtml(entry, {
    placement: 'personality_sticky',
    productType: PRODUCT_TYPE,
  });
  bar.hidden = false;
  // 고정 바가 깔린 만큼 본문 아래에 자리를 낸다. 안 그러면 마지막 줄을 덮는다.
  document.documentElement.style.setProperty('--sticky-ad-h', `${bar.offsetHeight}px`);
}

document.addEventListener('personality:result', (event) => {
  const axes = (event.detail && event.detail.axes) || [];
  if (axes.length < 4) return;
  fillSlots(axes);
  fillSticky(axes);
});

loadManifest().then((map) => {
  byAxis = map;
  // 모듈이 늦게 도착했을 때를 위해, 페이지가 마지막으로 그린 결과를 다시 받는다.
  document.dispatchEvent(new CustomEvent('personality:products-ready'));
});
