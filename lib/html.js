/**
 * 디자인 시스템 — 서버 렌더링 HTML/CSS. 의존성 0.
 *
 * 가변은 강조색 두 개뿐이다(--accent, --accent-contrast).
 * 나머지 색·타입 스케일·여백 리듬·레이아웃은 고정이다. 여기를 고치면 품질 하한선이 깨진다.
 *
 * 시그니처: 접수 현황 게이지.
 *   히어로(남은 자리) → 접수 완료(몇 번째 신청) → 관리자(전환 현황)
 *   같은 장치가 세 화면을 관통한다.
 */

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const nl2br = (s) => esc(s).replace(/\n/g, '<br>');

/* ── 토큰 ───────────────────────────────────────────────
   여기 값은 **바닥값**이다. 카트리지가 `lib/theme.js` 를 두면 그쪽이 덮는다.
   덮어도 무너지지 않는 것(접근성·반응형·한글 줄바꿈·초점 표시·터치 크기)은
   BASE 에 있고 테마가 건드리지 않는다.

   왜 이렇게 나누나 — 7개 앱이 하는 일이 다 다른데 얼굴이 같으면 갤러리로서 실패다.
   품질 하한선은 코어가 지키고, 생김새는 카트리지가 정한다.              */
const TOKENS = `
:root{
  --accent:#2f5fe0;
  --accent-contrast:#ffffff;

  --ink:#15171c; --ink-2:#454b55; --ink-3:#646b77;
  --line:#e5e8ee; --line-2:#f1f3f7;
  --paper:#ffffff; --bg:#f6f7fa;
  --ok:#0f7a3d; --ok-bg:#e8f6ee;
  --warn:#8a5a00; --warn-bg:#fff5e2;
  --stop:#a4342a; --stop-bg:#fdeeec;
  --wash:color-mix(in srgb, var(--accent) 7%, #ffffff);
  --edge:color-mix(in srgb, var(--accent) 22%, #ffffff);

  --fs-display:clamp(2.4rem, 1.4rem + 3.4vw, 3.9rem);
  --fs-num:clamp(2.6rem, 1.9rem + 2.7vw, 3.6rem);
  --fs-h2:1.28rem; --fs-h3:1.08rem;
  --fs-body:1rem; --fs-sm:.875rem; --fs-xs:.78rem;

  --s1:4px; --s2:8px; --s3:12px; --s4:16px; --s5:24px;
  --s6:32px; --s7:48px; --s8:64px; --s9:96px;

  --r-sm:10px; --r:14px; --r-lg:22px; --r-pill:999px;
  --shadow:0 1px 2px rgba(21,23,28,.04), 0 12px 32px -18px rgba(21,23,28,.18);
  --shadow-lg:0 2px 4px rgba(21,23,28,.05), 0 24px 56px -24px rgba(21,23,28,.28);
  --fw-medium:500; --fw-book:550; --fw-semib:650; --fw-bold:700; --fw-xbold:750; --fw-black:800;
  --sans:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',sans-serif;
  --page-max-width:920px;
  --chat-max-width:820px;
  --btn-h:46px;
  --btn-sm-h:34px;
  --focus-ring:0 0 0 3px;
}`;

const BASE = `
*,*::before,*::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font-family:var(--sans);
     font-size:var(--fs-body);line-height:1.65;-webkit-font-smoothing:antialiased;
     word-break:keep-all;overflow-wrap:break-word}
h1,h2,h3,p,figure{margin:0}
a{color:var(--accent);text-decoration:none}
a:hover{text-decoration:underline}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:var(--r-sm)}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}

.wrap{max-width:var(--page-max-width);margin:0 auto;padding:0 var(--s5)}
.stack>*+*{margin-top:var(--s5)}
.eyebrow{font-size:var(--fs-xs);font-weight:var(--fw-bold);letter-spacing:.02em;color:var(--ink-3)}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;
     clip-path:inset(50%);white-space:nowrap;border:0}
.skip{position:absolute;left:var(--s4);top:-60px;z-index:60;background:var(--paper);
     color:var(--ink);border:1px solid var(--line);border-radius:var(--r-sm);
     padding:var(--s2) var(--s4);font-size:var(--fs-sm);font-weight:var(--fw-semib)}
.skip{min-height:44px;display:inline-flex;align-items:center}
.skip:focus{top:var(--s4);text-decoration:none}
.num{font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1}
.muted{color:var(--ink-3)}

/* 버튼 — 강조색은 여기와 게이지, 링크에만 쓴다 */
.btn{display:inline-flex;align-items:center;justify-content:center;gap:var(--s2);
     min-height:var(--btn-h);padding:0 var(--s5);border-radius:var(--r-pill);border:1px solid transparent;
     font:inherit;font-size:var(--fs-sm);font-weight:var(--fw-semib);cursor:pointer;text-align:center;
     transition:background .15s ease,border-color .15s ease}
.btn:hover{text-decoration:none}
.btn-primary{background:var(--accent);color:var(--accent-contrast)}
.btn-primary:hover{background:color-mix(in srgb,var(--accent) 88%,var(--ink))}
.btn-ghost{background:var(--paper);color:var(--ink);border-color:var(--line)}
.btn-ghost:hover{background:var(--line-2)}
.btn-quiet{background:transparent;color:var(--ink-2);border-color:transparent;padding:0 var(--s3)}
.btn-quiet:hover{background:var(--line-2)}
.btn-danger{background:var(--paper);color:var(--stop);border-color:color-mix(in srgb,var(--stop) 28%,var(--paper))}
.btn-sm{min-height:var(--btn-sm-h);padding:0 var(--s4);font-size:var(--fs-xs);border-radius:var(--r-pill)}
@media(pointer:coarse){.btn-sm{min-height:44px;min-width:44px;padding:0 var(--s4)}}
.btn-block{width:100%}
.btn[disabled],.btn.is-off{opacity:.5;pointer-events:none}

/* 폼 */
.field{display:block}
.field+.field{margin-top:var(--s5)}
label{display:block;font-size:var(--fs-sm);font-weight:var(--fw-semib);color:var(--ink-2);margin-bottom:var(--s2)}
.req{color:var(--stop);margin-left:2px}
input,select,textarea{width:100%;min-height:46px;padding:var(--s3) var(--s4);
     border:1px solid var(--line);border-radius:var(--r);background:var(--paper);
     color:var(--ink);font:inherit;font-size:var(--fs-body)}
textarea{min-height:110px;padding-top:var(--s3);resize:vertical}
input::placeholder,textarea::placeholder{color:var(--ink-3)}
input:focus,select:focus,textarea:focus{border-color:var(--accent);
     box-shadow:var(--focus-ring) color-mix(in srgb,var(--accent) 16%,transparent)}
.hint{font-size:var(--fs-xs);color:var(--ink-3);margin-top:var(--s2)}
.row{display:flex;gap:var(--s3);align-items:center;flex-wrap:wrap}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:var(--s5);align-items:start}
.grid2>.field+.field{margin-top:0}
@media(max-width:560px){.grid2{grid-template-columns:1fr;gap:var(--s5)}}

/* 카드 — 캔버스 위에 떠 있는 층 */
.card{background:var(--paper);border:1px solid var(--line);border-radius:var(--r-lg);
      padding:var(--s6);box-shadow:var(--shadow)}
.card-title{font-size:var(--fs-h2);font-weight:var(--fw-bold);letter-spacing:-.01em;margin-bottom:var(--s4)}
@media(max-width:560px){.card{padding:var(--s5);border-radius:var(--r)}}

/* 알림 */
.note{padding:var(--s4) var(--s5);border-radius:var(--r);font-size:var(--fs-sm);border:1px solid}
.note-ok{background:var(--ok-bg);border-color:color-mix(in srgb,var(--ok) 25%,var(--paper));color:var(--ok)}
.note-warn{background:var(--warn-bg);border-color:color-mix(in srgb,var(--warn) 25%,var(--paper));color:var(--warn)}
.note-stop{background:var(--stop-bg);border-color:color-mix(in srgb,var(--stop) 25%,var(--paper));color:var(--stop)}

/* 상태 배지 */
.pill{display:inline-block;padding:3px 10px;border-radius:var(--r-pill);font-size:var(--fs-xs);
      font-weight:var(--fw-bold);white-space:nowrap;border:1px solid transparent}
.pill-pending{background:var(--warn-bg);color:var(--warn)}
.pill-contacted{background:var(--wash);color:var(--accent);border-color:var(--edge)}
.pill-confirmed{background:var(--ok-bg);color:var(--ok)}
.pill-cancelled{background:var(--line-2);color:var(--ink-3)}

/* 시그니처 — 접수 현황 게이지 */
.gauge{display:block}
.gauge-n{font-size:var(--fs-num);font-weight:var(--fw-black);line-height:1;letter-spacing:-.03em}
.gauge-label{font-size:var(--fs-sm);color:var(--ink-3);margin-top:var(--s2)}
.gauge-track{height:8px;border-radius:var(--r-pill);background:var(--line);overflow:hidden;margin-top:var(--s4)}
.gauge-fill{height:100%;background:var(--accent);border-radius:var(--r-pill)}

/* 빈 상태 */
.empty{text-align:center;padding:var(--s8) var(--s5);color:var(--ink-3)}
.empty-title{font-size:var(--fs-h3);font-weight:var(--fw-semib);color:var(--ink-2);margin-bottom:var(--s2)}
.empty p{font-size:var(--fs-sm);margin:0}

/* 표 */
.tablewrap{overflow-x:auto;-webkit-overflow-scrolling:touch}
table{width:100%;border-collapse:collapse;font-size:var(--fs-sm)}
th{text-align:left;font-size:var(--fs-xs);font-weight:var(--fw-bold);letter-spacing:.02em;color:var(--ink-3);
   padding:var(--s2) var(--s4);border-bottom:1px solid var(--line);white-space:nowrap}
td{padding:var(--s3) var(--s4);border-bottom:1px solid var(--line-2);vertical-align:middle;
   word-break:keep-all}
tr:last-child td{border-bottom:none}
/* 좁은 화면에서 표는 어절 단위 최소폭까지만 줄어들고(word-break:keep-all),
   그보다 좁으면 .tablewrap이 가로로 받는다. 임의의 min-width를 주면
   원래 들어맞던 3~4칼럼 표에까지 없던 스크롤이 생긴다. */
`;

const PUBLIC = `
.hero{padding:var(--s8) 0 var(--s7);background:
   radial-gradient(900px 460px at 88% -20%, var(--wash), transparent 70%), var(--bg)}
.hero h1{font-size:var(--fs-display);font-weight:var(--fw-black);letter-spacing:-.04em;line-height:1.08;
   margin:var(--s3) 0 var(--s4);max-width:18ch}
.hero .lede{font-size:1.06rem;color:var(--ink-2);max-width:56ch}

/* 현황과 행동을 한 덩어리로 — 남은 자리를 본 그 자리에서 신청한다 */
.hero-panel{background:var(--paper);border:1px solid var(--line);border-radius:var(--r-lg);
   margin:var(--s6) 0 0;box-shadow:var(--shadow);overflow:hidden}
.hero-panel-top{display:grid;grid-template-columns:minmax(200px,1fr) minmax(0,1.15fr);
   gap:var(--s6);padding:var(--s6);align-items:start}
.hero-facts{display:grid;gap:var(--s4);align-content:start;font-size:var(--fs-sm)}
.hero-facts dt{font-size:var(--fs-xs);font-weight:var(--fw-bold);letter-spacing:.02em;color:var(--ink-3)}
.hero-facts dd{margin:2px 0 0;color:var(--ink);font-weight:var(--fw-book)}
.hero-cta{display:flex;gap:var(--s3);align-items:center;flex-wrap:wrap;
   padding:var(--s5) var(--s6);border-top:1px solid var(--line-2);background:var(--wash)}
.hero-cta .btn-primary{min-height:52px;padding:0 var(--s7);font-size:var(--fs-body)}
@media(max-width:640px){
  .hero{padding:var(--s7) 0 var(--s6)}
  .hero-panel-top{grid-template-columns:1fr;gap:var(--s5);padding:var(--s5)}
  .hero-cta{padding:var(--s4) var(--s5)}
  .hero-cta .btn{flex:1}
}

.agenda{display:grid;grid-template-columns:76px 1fr;gap:0 var(--s5)}
.agenda dt{padding:var(--s4) 0;font-variant-numeric:tabular-nums;font-weight:var(--fw-bold);
   color:var(--ink);border-top:1px solid var(--line-2)}
.agenda dd{margin:0;padding:var(--s4) 0;border-top:1px solid var(--line-2);color:var(--ink-2)}
.agenda dt:first-of-type,.agenda dd:first-of-type{border-top:0}
@media(max-width:560px){
  .agenda{grid-template-columns:1fr;gap:0}
  .agenda dt{padding-bottom:0;border-top:1px solid var(--line-2)}
  .agenda dd{padding-top:var(--s1);border-top:0}
}

/* 접수증 — 완료 화면에서만 쓰는 절제된 모티프 */
.stub{background:var(--paper);border:1px solid var(--line);border-radius:var(--r-lg);overflow:hidden}
.stub-top{padding:var(--s6)}
.stub-cut{border-top:1px dashed var(--line);position:relative;height:0}
.stub-cut::before,.stub-cut::after{content:"";position:absolute;top:-9px;width:18px;height:18px;
   border-radius:var(--r-pill);background:var(--bg)}
.stub-cut::before{left:-9px}.stub-cut::after{right:-9px}
.stub-code{font-size:2rem;font-weight:var(--fw-black);letter-spacing:.06em;font-variant-numeric:tabular-nums}
.stub-bottom{padding:var(--s5) var(--s6);background:var(--line-2);font-size:var(--fs-sm);color:var(--ink-2)}

.site-name{font-size:1.15rem;font-weight:var(--fw-xbold);letter-spacing:-.02em}
.site-name a{color:var(--ink)}
.site-name a:hover{text-decoration:none;color:var(--accent)}
.foot{padding:var(--s7) 0 var(--s8);color:var(--ink-3);font-size:var(--fs-xs);text-align:center}
.section{padding:var(--s6) 0}
.section:first-of-type{padding-top:var(--s7)}
.section+.section{padding-top:0}
.pub{min-height:100vh}
.hl{background:var(--warn);color:var(--ink);padding:0 .12em;border-radius:2px}
`;

const ADMIN = `
.topbar{background:var(--paper);border-bottom:1px solid var(--line);position:sticky;top:0;z-index:20}
.topbar-in{max-width:1240px;margin:0 auto;padding:0 var(--s5);display:flex;align-items:center;
   gap:var(--s1);min-height:58px;flex-wrap:wrap}
.brandmark{font-weight:var(--fw-xbold);font-size:var(--fs-sm);letter-spacing:-.01em;margin-right:var(--s4)}
.navlink{display:inline-flex;align-items:center;min-height:40px;color:var(--ink-2);
   font-size:var(--fs-sm);font-weight:var(--fw-book);padding:0 var(--s3);border-radius:var(--r-sm)}
@media(pointer:coarse){.navlink{min-height:44px}}
.navlink:hover{background:var(--line-2);text-decoration:none}
.navlink[aria-current="page"]{background:var(--wash);color:var(--accent);font-weight:var(--fw-bold)}
.navset{display:flex;align-items:center;gap:var(--s1);flex-wrap:wrap}
.spacer{margin-left:auto}
.admin{max-width:1240px;margin:var(--s6) auto var(--s9);padding:0 var(--s5)}
.admin .stack>*+*{margin-top:var(--s5)}
/* 눈에 안 보이는 화면 제목이 첫 요소의 여백을 밀지 않게 한다 */
.admin .stack>.sr-only+*{margin-top:0}
.page-h{font-size:1.42rem;font-weight:var(--fw-xbold);letter-spacing:-.02em;line-height:1.25}
.page-h .page-sub{display:block;font-size:var(--fs-sm);font-weight:var(--fw-medium);color:var(--ink-3);
   letter-spacing:0;margin-top:2px}

.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:var(--s4)}
.kpi{background:var(--paper);border:1px solid var(--line);border-radius:var(--r);padding:var(--s4) var(--s5)}
.kpi-n{font-size:1.75rem;font-weight:var(--fw-xbold);letter-spacing:-.02em;font-variant-numeric:tabular-nums;line-height:1.1}
.kpi-l{font-size:var(--fs-xs);color:var(--ink-3);margin-top:var(--s1)}
.kpi-hot .kpi-n{color:var(--accent)}

.bar{display:flex;align-items:center;gap:var(--s3);padding:var(--s1) 0}
.bar-k{width:58px;font-size:var(--fs-xs);color:var(--ink-3);font-variant-numeric:tabular-nums}
.bar-track{flex:1;height:18px;background:var(--line-2);border-radius:var(--r-sm);overflow:hidden}
.bar-fill{height:100%;background:var(--accent)}
.bar-v{width:34px;text-align:right;font-size:var(--fs-sm);font-variant-numeric:tabular-nums}

/* 시그니처 게이지 + 목록 — 관리자 첫 화면의 2단. 좁은 화면에서는 위아래로 접는다 */
.split{display:grid;grid-template-columns:minmax(180px,1fr) minmax(0,1.5fr);
   gap:var(--s6);align-items:start}
@media(max-width:720px){.split{grid-template-columns:1fr;gap:var(--s5)}}

.lead-name{display:inline-block;font-weight:var(--fw-semib);padding-block:var(--s2)}
@media(pointer:coarse){.lead-name{padding-block:var(--s3)}}
td .btn-danger{background:transparent;border-color:var(--line);color:var(--ink-3)}
td .btn-danger:hover{background:var(--stop-bg);border-color:color-mix(in srgb,var(--stop) 28%,var(--paper));color:var(--stop)}
.lead-sub{font-size:var(--fs-xs);color:var(--ink-3);margin-top:1px}
.overdue{color:var(--stop);font-weight:var(--fw-bold)}
@media(max-width:720px){
  .topbar-in{min-height:auto;padding:var(--s3) var(--s4)}
  .admin{margin-top:var(--s5)}
}
.back-top{position:fixed;bottom:var(--s6);right:var(--s5);z-index:40;
  display:none;align-items:center;justify-content:center;
  width:44px;height:44px;border-radius:var(--r-sm);border:0;cursor:pointer;
  background:var(--color-forest-ink,#1a3300);color:var(--color-cream-paper,#fcfaf5);
  font-size:18px;line-height:1;box-shadow:0 2px 8px rgba(0,0,0,.18);
  transition:opacity .15s ease,transform .15s ease}
.back-top:hover{opacity:.85;transform:translateY(-2px)}
.back-top.visible{display:inline-flex}
`;

/* 카트리지의 테마. html.js 는 각 카트리지의 lib/ 로 복사되므로
   './theme' 은 그 카트리지 자신의 테마를 가리킨다. 없으면 바닥값 그대로 간다. */
let THEME = { TOKENS: '', SKIN: '', HEAD: '' };
try { THEME = { TOKENS: '', SKIN: '', HEAD: '', ...require('./theme') }; } catch { /* 테마 없음 */ }

function page({ title, desc, css, body, bodyClass = '' }) {
  return `<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${desc ? `<meta name="description" content="${esc(desc)}">` : ''}
<meta name="color-scheme" content="light">
${THEME.HEAD}
<style>${TOKENS}${THEME.TOKENS}${BASE}${css}${THEME.SKIN}</style></head><body class="${bodyClass}">${body}</body></html>`;
}

/** 공개 화면. opts.css 로 템플릿 고유 스타일을 덧붙인다(토큰·베이스는 고정).
 *  main 랜드마크와 건너뛰기 링크는 코어가 보장한다 — 카트리지가 잊어도 남는다.
 *  이미 <main>을 직접 쓰는 본문은 opts.raw 로 감싸기를 건너뛴다. */
const layout = (title, body, opts = {}) => {
  const skip = '<a class="skip" href="#main">본문으로 건너뛰기</a>';
  const inner = body.includes('<main')
    ? body.replace('<main', '<main id="main"')   // 본문이 직접 쓴 <main>에 대상만 심는다
    : `<main id="main">${body}</main>`;
  return page({ title, desc: opts.desc, css: PUBLIC + (opts.css || ''), body: opts.raw ? body : skip + inner, bodyClass: 'pub' });
};

/** 관리자 화면 */
function adminLayout(title, body, active = '', opts = {}) {
  const nav = (opts.nav || [
    ['/admin', '리드'],
    ['/admin/stats', '통계'],
    ['/admin/event', '행사 정보'],
    ['/admin/form', '신청 폼'],
    ['/admin/notify', '안내 발송'],
    ['/admin/ai', 'AI 설정'],
  ]).map(([href, label]) =>
    `<a class="navlink" href="${href}"${active === href ? ' aria-current="page"' : ''}>${esc(label)}</a>`).join('');

  const heading = opts.heading === false ? '' :
    `<h1 class="${opts.showHeading ? 'page-h' : 'sr-only'}">${esc(title)}${
      opts.showHeading && opts.sub ? `<span class="page-sub">${esc(opts.sub)}</span>` : ''}</h1>`;

  return page({
    title: `${title} · 관리자`,
    bodyClass: 'adm',
    css: ADMIN + (opts.css || ''),
    body: `<a class="skip" href="#main">본문으로 건너뛰기</a>
<header class="topbar"><div class="topbar-in">
  <span class="brandmark">${esc(opts.brand || "관리")}</span>
  <nav aria-label="관리 메뉴" class="navset">${nav}</nav>
  <span class="spacer"></span>
  <a class="navlink" href="/" target="_blank" rel="noopener">사이트 보기</a>
  <a class="navlink" href="/admin/backup" download title="JSON 파일 백업 다운로드">백업 받기</a>
  <a class="navlink" href="/admin/logout">로그아웃</a>
</div></header>
<main class="admin" id="main"><div class="stack">${heading}${body}</div></main>
<button class="back-top" aria-label="맨 위로" onclick="window.scrollTo({top:0,behavior:'smooth'})">↑</button>
<script>(function(){var b=document.querySelector('.back-top');if(!b)return;window.addEventListener('scroll',function(){b.classList.toggle('visible',window.scrollY>300)},{passive:true});})();</script>`,
  });
}

/** 시그니처 게이지 — 세 화면에서 같은 모양으로 쓴다 */
function gauge({ n, label, pct, sub }) {
  const p = Math.max(0, Math.min(100, Math.round(pct)));
  return `<div class="gauge">
  <div class="gauge-n num">${esc(n)}</div>
  <div class="gauge-label">${esc(label)}</div>
  <div class="gauge-track" role="img" aria-label="${esc(label)} ${p}%"><div class="gauge-fill" style="width:${p}%"></div></div>
  ${sub ? `<div class="hint">${esc(sub)}</div>` : ''}
</div>`;
}

/** 빈 상태 — 무엇을 하면 되는지까지 말한다 */
const empty = (title, msg) =>
  `<div class="empty"><div class="empty-title">${esc(title)}</div><p>${esc(msg)}</p></div>`;

module.exports = { esc, nl2br, layout, adminLayout, gauge, empty, THEME };
