// 64유형 성격 테스트 결과 화면에 쓸 동물 아바타 16종을 gpu3d 서버에서 그린다.
//
// 접속 정보는 gpu3d/api.txt 에서 런타임에 읽는다(저장소에는 .gitignore 로 빠져 있다).
// 토큰은 어디에도 출력하지 않는다 - 오류 메시지에서도 가린다.
//
// 사용법:
//   node scripts/generate-personality-animals.js                 # 16종 전부
//   node scripts/generate-personality-animals.js wolf owl        # 지정한 것만
//   node scripts/generate-personality-animals.js --count 4       # 한 종당 후보 장수
//
// 결과는 images/personality-animals/<key>-<index>.png 로 떨어진다.
// 고를 때는 눈으로 보고 쓸 것 하나만 남긴다. webp 변환은 별도 단계다.

const fs = require('node:fs');
const path = require('node:path');
const { readGpu3dConfig } = require('./assets/gpu3d-client.js');

const OUT_DIR = path.join(__dirname, '..', 'images', 'personality-animals');

// 16유형에 붙어 있는 동물. 키는 파일 이름, type 은 어느 유형의 것인지 추적용.
// 이름은 tools/64-personality-test.html 의 charMap 과 맞춰 둔다.
const ANIMALS = [
  { key: 'beaver',   type: 'ISTJ', ko: '성실한 비버',      en: 'beaver' },
  { key: 'koala',    type: 'ISFJ', ko: '다정한 코알라',    en: 'koala' },
  { key: 'owl',      type: 'INFJ', ko: '깊은 부엉이',      en: 'owl' },
  { key: 'raven',    type: 'INTJ', ko: '전략가 까마귀',    en: 'raven' },
  { key: 'leopard',  type: 'ISTP', ko: '민첩한 표범',      en: 'leopard' },
  { key: 'cat',      type: 'ISFP', ko: '감각적인 고양이',  en: 'cat' },
  { key: 'deer',     type: 'INFP', ko: '몽상가 사슴',      en: 'deer' },
  { key: 'fox',      type: 'INTP', ko: '호기심 많은 여우', en: 'fox' },
  { key: 'hawk',     type: 'ESTP', ko: '대담한 매',        en: 'hawk' },
  { key: 'dolphin',  type: 'ESFP', ko: '활기찬 돌고래',    en: 'dolphin' },
  { key: 'otter',    type: 'ENFP', ko: '자유로운 수달',    en: 'otter' },
  { key: 'monkey',   type: 'ENTP', ko: '재치 있는 원숭이', en: 'monkey' },
  { key: 'wolf',     type: 'ESTJ', ko: '리더 늑대',        en: 'wolf' },
  { key: 'dog',      type: 'ESFJ', ko: '따뜻한 강아지',    en: 'dog' },
  { key: 'elephant', type: 'ENFJ', ko: '안내하는 코끼리',  en: 'elephant' },
  { key: 'lion',     type: 'ENTJ', ko: '당당한 사자',      en: 'lion' },
];

// 16장이 한 세트로 보여야 한다. 동물 이름 말고는 한 글자도 바꾸지 않는다.
// 페이지가 라이트·보라 톤이라 팔레트를 거기에 맞춘다.
function promptFor(animal) {
  return [
    `flat vector avatar of a cute ${animal.en} head,`,
    'simple geometric shapes, thick rounded outlines,',
    'soft purple and lavender palette, pastel background circle,',
    'centered, front view, symmetrical, friendly expression,',
    'minimal flat illustration, sticker style,',
    'no text, no letters, no watermark, no shadow',
  ].join(' ');
}

// 같은 시드 + 같은 문장 틀이라야 16장의 결이 맞는다.
const SEED = 20261204;
const WIDTH = 768;
const HEIGHT = 768;

function parseArgs(argv) {
  const args = argv.slice(2);
  let count = 2;
  const keys = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--count') { count = Number(args[i + 1]); i += 1; continue; }
    keys.push(args[i]);
  }
  return { count, keys };
}

async function drawOne(cfg, mask, animal, count) {
  const body = {
    prompt: promptFor(animal),
    count,
    width: WIDTH,
    height: HEIGHT,
    seed: SEED,
    pose: false, // 사람이 아니다 - 자세 검사를 켜면 멀쩡한 그림이 반려된다
  };

  const created = await fetch(`${cfg.base}/images`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!created.ok) {
    const text = await created.text().catch(() => '');
    throw new Error(`생성 요청 실패 HTTP ${created.status} ${mask(text).slice(0, 200)}`);
  }
  const { imageJobId } = await created.json();
  if (!imageJobId) throw new Error('응답에 imageJobId 가 없다');

  // 서버가 한 번에 하나씩 GPU 에 올리므로 줄을 서는 시간이 길 수 있다.
  const deadline = Date.now() + 15 * 60 * 1000;
  for (;;) {
    await new Promise((r) => setTimeout(r, 4000));
    const res = await fetch(`${cfg.base}/images/${imageJobId}`, {
      headers: { Authorization: `Bearer ${cfg.token}` },
    });
    if (!res.ok) throw new Error(`상태 조회 실패 HTTP ${res.status}`);
    const job = await res.json();
    if (job.status === 'done') return { imageJobId, images: job.images || [] };
    if (job.status === 'failed') {
      throw new Error(`작업 실패: ${(job.error && job.error.code) || 'UNKNOWN'}`);
    }
    if (Date.now() > deadline) throw new Error('대기 시간 초과');
  }
}

async function download(cfg, imageJobId, index, dest) {
  const res = await fetch(`${cfg.base}/images/${imageJobId}/${index}`, {
    headers: { Authorization: `Bearer ${cfg.token}` },
  });
  if (!res.ok) throw new Error(`내려받기 실패 HTTP ${res.status}`);
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}

// 토큰이 어떤 경로로든 화면에 나오지 않게 막는다. 맨 바깥 catch 까지 덮어야 하므로
// 설정을 읽자마자 모듈 수준에 둔다 - 안쪽에서만 가리면 예상 못 한 예외가 새어 나간다.
let maskToken = (s) => String(s);

(async () => {
  const cfg = readGpu3dConfig();
  maskToken = (s) => String(s).split(cfg.token).join('<토큰>');
  const mask = maskToken;

  const { count, keys } = parseArgs(process.argv);
  const targets = keys.length
    ? ANIMALS.filter((a) => keys.includes(a.key))
    : ANIMALS;
  if (!targets.length) throw new Error(`알 수 없는 키: ${keys.join(' ')}`);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  console.log(`${targets.length}종 × ${count}장 생성 시작 (${WIDTH}x${HEIGHT}, seed ${SEED})`);

  const failed = [];
  for (const animal of targets) {
    process.stdout.write(`  ${animal.key.padEnd(9)} ${animal.ko.padEnd(12)} `);
    try {
      const { imageJobId, images } = await drawOne(cfg, mask, animal, count);
      for (const one of images) {
        const dest = path.join(OUT_DIR, `${animal.key}-${one.index}.png`);
        await download(cfg, imageJobId, one.index, dest);
      }
      console.log(`${images.length}장`);
    } catch (e) {
      console.log(`실패 - ${mask(e.message)}`);
      failed.push(animal.key);
    }
  }

  console.log(`\n저장 위치: ${OUT_DIR}`);
  if (failed.length) {
    console.log(`실패한 것: ${failed.join(' ')}`);
    console.log('다시 돌리려면: node scripts/generate-personality-animals.js ' + failed.join(' '));
    process.exitCode = 1;
  }
})().catch((e) => {
  console.error(maskToken(e.message));
  process.exit(1);
});
