// IndexNow(Bing·Naver·Yandex 등)에 URL 색인을 요청한다.
// 루트의 키 파일이 배포된 뒤에 실행해야 한다.
// 사용법: node scripts/indexnow.js https://idont82.github.io/korean-quiz-game.html

const https = require('node:https');

const HOST = 'idont82.github.io';
const KEY = '0cb06701570b7c27a606fcf2fcb5a19d';
const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;

function submit(urls) {
  const body = JSON.stringify({ host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList: urls });
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'api.indexnow.org',
      path: '/indexnow',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json;charset=utf-8',
        'Content-Length': Buffer.byteLength(body),
      },
    }, (res) => {
      let text = '';
      res.on('data', (chunk) => { text += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, body: text }));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

(async () => {
  const urls = process.argv.slice(2).filter((u) => u.startsWith(`https://${HOST}/`));
  if (!urls.length) {
    console.error('사용법: node scripts/indexnow.js https://idont82.github.io/페이지.html');
    process.exit(1);
  }
  const result = await submit(urls);
  console.log(`IndexNow ${result.status}${result.body ? ` ${result.body.slice(0, 200)}` : ''}`);
  if (result.status !== 200 && result.status !== 202) process.exit(1);
})();
