/**
 * 둘러보기 전용. 환경변수 DEMO_ONLY 에 1 을 넣으면 누구나 볼 수 있는 예시로만 열린다.
 * 관리자를 정하는 화면 대신 안내를 보여 준다. 저장하지 않고 날마다 예시를 새로 만드는 일은 lib/store.js 가 한다.
 */
const on = process.env.DEMO_ONLY === '1';
const DOORS = ['/start', '/login', '/admin/start', '/admin/login'];
const REPO = require('../package.json').repository.url.replace(/^git\+|\.git$/g, '');

const PAGE = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>둘러보기용 예시입니다</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<style>
* { box-sizing: border-box; margin: 0; }
body { min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #f5f5f3; color: #1c1d1f;
  font: 400 1rem/1.65 'Pretendard Variable', Pretendard, system-ui, sans-serif; word-break: keep-all; }
main { width: 100%; max-width: 460px; padding: 36px 32px; background: #fff; border: 1px solid #e2e2de; border-radius: 14px; }
h1 { font-size: 1.375rem; line-height: 1.4; letter-spacing: -.01em; }
p { margin-top: 12px; color: #55575c; }
div { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 28px; }
a { flex: 1 1 160px; padding: 12px 18px; border: 1px solid #1c1d1f; border-radius: 9px; color: #1c1d1f; font-weight: 600; text-align: center; text-decoration: none; }
a:first-child { background: #1c1d1f; color: #fff; }
a:focus-visible { outline: 3px solid #7aa7ff; outline-offset: 2px; }
</style>
</head>
<body>
<main>
<h1>둘러보기용 예시입니다</h1>
<p>누구나 볼 수 있는 주소라서 여기에서는 관리자를 정할 수 없습니다. 같은 앱을 내 AI SPACE에 올리면 이름과 색을 정해 바로 시작할 수 있습니다.</p>
<div><a href="${REPO}">템플릿 받기</a><a href="/">예시로 돌아가기</a></div>
</main>
</body>
</html>`;

/** 관리자를 정하는 주소면 안내를 보내고 true 를 돌려준다. DEMO_ONLY 가 없으면 아무 일도 하지 않는다 */
function closed(req, res, path) {
  if (!on || !DOORS.includes(path)) return false;
  res.writeHead(req.method === 'POST' ? 403 : 200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy':
      "default-src 'none'; style-src 'unsafe-inline' https://cdn.jsdelivr.net; font-src https://cdn.jsdelivr.net; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
  });
  res.end(req.method === 'HEAD' ? undefined : PAGE);
  return true;
}

module.exports = { on, closed };
