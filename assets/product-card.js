import { thumbnailUrl } from './plushie-model-utils.js';

const SESSION_KEY = 'clawSuccessCardShown';

// 매니페스트가 구워 둔 링크는 아홉 개가 전부 같은 subId 를 달고 나온다. 그대로 두면
// 쿠팡 리포트에서 코인 푸터·성공 카드·수집함이 한 덩어리가 되어, 어느 자리가 버는지
// 알 수 없다. 자리 이름을 subId 뒤에 붙여 리포트에서 갈라 본다.
const PLACEMENT_SUB_IDS = {
  game_coin: 'coin',
  game_success: 'win',
  game_collection: 'collect',
  // 성격 테스트 결과 화면의 네 자리. 요약·축 추천·사이드바·하단 고정 바가
  // 한 subId 를 쓰면 어디서 버는지 가릴 수 없다.
  personality_summary: 'summary',
  personality_axis: 'axis',
  personality_sidebar: 'side',
  personality_sticky: 'sticky',
};

// 링크는 쿠팡이 만든 단축 주소다. subId 말고는 아무것도 건드리지 않는다.
// 모르는 자리거나 subId 가 없는 링크는 손대지 않고 그대로 돌려준다 —
// 추적을 잃는 편이 링크를 망가뜨리는 것보다 낫다.
function linkWithPlacement(link, placement) {
  const suffix = PLACEMENT_SUB_IDS[placement];
  if (!suffix) return link;
  try {
    const url = new URL(link);
    const base = url.searchParams.get('subId');
    if (!base) return link;
    url.searchParams.set('subId', `${base}-${suffix}`);
    return url.toString();
  } catch {
    return link;
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// 시크릿 모드나 쿠키 차단에서 sessionStorage 접근은 던진다. 그때는 카드를 띄우지 않고 게임만 돌린다.
export function markSuccessCardShown(storage) {
  if (!storage) return false;
  try {
    if (storage.getItem(SESSION_KEY)) return false;
    storage.setItem(SESSION_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

// entry 는 매니페스트 항목 그대로다. entry.thumbnail 은 파일 이름뿐이라
// 테마를 알아야 경로가 된다. 호출자가 미리 바꿔 넣는 대신 여기서 푼다.
export function cardHtml(entry, { placement, theme, productType = 'mini_claw' }) {
  if (!entry || !entry.link) return '';

  const rocket = entry.rocket ? '<span class="pc-rocket">로켓배송</span>' : '';
  // 인형뽑기 썸네일은 파일 이름뿐이라 테마를 알아야 경로가 선다. 쿠팡 검색이 주는
  // 썸네일은 이미 완성된 주소다 - 그걸 테마로 풀려고 하면 경로가 망가진다.
  const absolute = /^https?:\/\//.test(String(entry.thumbnail || ''));
  // 테마도 없고 절대 주소도 아니면 깨진 그림 대신 썸네일만 뺀다. 링크와 가격은 남는다.
  const src = absolute ? entry.thumbnail : (theme && entry.thumbnail ? thumbnailUrl(theme, entry) : '');
  const thumb = src
    ? `<img class="pc-thumb" src="${escapeHtml(src)}" alt="${escapeHtml(entry.name)}" loading="lazy">`
    : '';

  return [
    `<a class="pc-card" href="${escapeHtml(linkWithPlacement(entry.link, placement))}" target="_blank"`,
    ' rel="nofollow sponsored noopener" referrerpolicy="unsafe-url" data-coupang-link',
    ` data-coupang-placement="${escapeHtml(placement)}" data-coupang-product-type="${escapeHtml(productType)}">`,
    thumb,
    `<span class="pc-name">${escapeHtml(entry.productName)}</span>`,
    `<span class="pc-price">${escapeHtml(entry.priceLabel)}</span>`,
    `<span class="pc-asof">${escapeHtml(entry.priceAsOf)} 기준</span>`,
    rocket,
    '<span class="pc-cta">쿠팡에서 보기</span>',
    '</a>',
  ].join('');
}

// 수집함처럼 카드 한 장을 다 둘 자리가 없는 곳을 위한 한 줄짜리 가격·링크.
// 이스케이프와 추적 속성은 카드와 같은 코드를 쓴다.
export function priceLinkHtml(entry, { placement }) {
  if (!entry || !entry.link || !entry.priceLabel) return '';
  return [
    `<a class="coll-buy" href="${escapeHtml(linkWithPlacement(entry.link, placement))}" target="_blank"`,
    ' rel="nofollow sponsored noopener" referrerpolicy="unsafe-url" data-coupang-link',
    ` data-coupang-placement="${escapeHtml(placement)}" data-coupang-product-type="mini_claw">`,
    `<span class="coll-price">${escapeHtml(entry.priceLabel)}</span>`,
    `<span class="coll-asof">${escapeHtml(entry.priceAsOf)} 기준</span>`,
    '<span class="coll-cta">쿠팡에서 보기</span>',
    '</a>',
  ].join('');
}

export function cardsHtml(items, { placement, theme, productType, limit = 3 }) {
  if (!Array.isArray(items)) return '';
  return items
    .filter((entry) => entry && entry.link)
    .slice(0, limit)
    .map((entry) => cardHtml(entry, { placement, theme, productType }))
    .join('');
}
