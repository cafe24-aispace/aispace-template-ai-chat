/**
 * ai-chat theme — saybriefly: creative agency sketchbook on cream paper.
 * Forest Ink (#1a3300) structural backbone · Cream Paper (#fcfaf5) canvas
 * Bricolage Grotesque 800 for display · Inter for functional UI · Roboto Mono for micro-labels.
 */
module.exports = {
  HEAD: `<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard-dynamic-subset.min.css">
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,800&family=Inter:wght@300;400;500;600;700&family=Roboto+Mono:wght@400;500&display=swap" rel="stylesheet">`,
  TOKENS: `:root{
  /* saybriefly color tokens */
  --color-forest-ink:#1a3300;
  --color-highlighter-yellow:#ffe95c;
  --color-cream-paper:#fcfaf5;
  --color-pencil-gray:#b6b6b6;
  --color-whisper-gray:#f1f1f1;
  --color-sticky-note-teal:#a8e5e5;
  --color-sticky-note-mint:#d5f5c2;
  --color-sticky-note-blush:#f6d0ff;
  --color-terracotta:#cb5521;
  /* base token overrides */
  --accent:var(--color-forest-ink);
  --accent-contrast:var(--color-cream-paper);
  --ink:var(--color-forest-ink);
  --ink-2:color-mix(in srgb,var(--color-forest-ink) 82%,var(--color-cream-paper));
  --ink-3:color-mix(in srgb,var(--color-forest-ink) 70%,var(--color-cream-paper));
  --line:var(--color-pencil-gray);
  --line-2:color-mix(in srgb,var(--color-pencil-gray) 40%,var(--color-cream-paper));
  --paper:var(--color-cream-paper);
  --bg:var(--color-cream-paper);
  --warn:color-mix(in srgb,var(--color-terracotta) 72%,var(--color-forest-ink));--warn-bg:color-mix(in srgb,var(--color-highlighter-yellow) 45%,var(--color-cream-paper));
  /* font tokens */
  --font-bricolage-grotesque:'Bricolage Grotesque','Archivo Black',ui-sans-serif,sans-serif;
  --font-inter:'Inter',ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;
  --font-roboto-mono:'Roboto Mono',ui-monospace,SFMono-Regular,Menlo,Monaco,monospace;
  --serif:var(--font-bricolage-grotesque);
  --mono:var(--font-roboto-mono);
  --sans:'Pretendard','Inter',ui-sans-serif,system-ui,-apple-system,'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',sans-serif;
  /* saybriefly typography scale tokens */
  --text-micro:11px;--text-caption:14px;--text-body-sm:16px;--text-body:18px;--text-body-lg:20px;
  --text-subheading:28px;--text-heading-sm:40px;--text-heading:55px;--text-heading-lg:66px;--text-display:90px;
  --color-black:#000;
  /* radius tokens */
  --radius-nav:16px;
  --radius-cards:12px;
  --radius-buttons:6px;
  --radius-tags:9999px;
  --r-sm:6px;--r:12px;--r-lg:16px;
  /* shadow tokens */
  --shadow-subtle:rgba(0,0,0,0.05) 0px 1px 2px 0px;
  --shadow-subtle-2:rgba(0,0,0,0.1) 0px 1px 3px 0px,rgba(0,0,0,0.1) 0px 1px 2px -1px;
  --shadow:var(--shadow-subtle);--shadow-lg:var(--shadow-subtle-2);
  /* wash/edge — yellow tint for active states */
  --wash:color-mix(in srgb,var(--color-sticky-note-mint) 55%,var(--color-cream-paper));--edge:color-mix(in srgb,var(--color-forest-ink) 30%,var(--color-cream-paper));
  /* typography scale */
  --fs-body:18px;--fs-sm:16px;--fs-xs:14px;--fs-lg:20px;
  /* layout */
  --page-max-width:1200px;
  --section-gap:64px;
  --card-padding:24px;
  --element-gap:16px;
  --fw-normal:400; --fw-medium:500; --fw-semib:650; --fw-bold:700; --fw-black:800;
  --focus-ring:0 0 0 3px;
  --spacing-40:40px;--spacing-80:80px;--chat-max-width:820px;
}`,
  SKIN: `
/* buttons — saybriefly: 6px radius, Forest Ink fill */
.btn{border-radius:var(--radius-buttons);min-height:48px;font-size:var(--text-body-sm);font-weight:var(--fw-medium);transition:background .12s ease-out,border-color .12s ease-out,transform .12s ease-out}
.btn:active{transform:translateY(1px)}
.btn-primary{background:var(--color-forest-ink);color:var(--color-cream-paper);box-shadow:var(--shadow-subtle);font-weight:var(--fw-medium)}
.btn-primary:hover{background:color-mix(in srgb,var(--color-forest-ink) 88%,var(--color-highlighter-yellow))}
.btn-primary::before{content:"\\2192";font-family:var(--font-roboto-mono);font-weight:var(--fw-medium)}
.btn-ghost{color:var(--color-forest-ink);border-color:var(--color-forest-ink)}
/* display heading — Bricolage Grotesque 800 per saybriefly few-shot spec */
.hello h2{font-family:var(--font-bricolage-grotesque);font-weight:var(--fw-black);letter-spacing:.04em;line-height:1.1;font-size:var(--text-heading-sm);max-width:20ch;margin:0 auto}
.chat-name{font-family:var(--font-bricolage-grotesque);font-weight:var(--fw-black);letter-spacing:.04em;font-size:var(--text-subheading);line-height:1.25}
.chat-head{border:1px solid var(--color-pencil-gray);border-radius:var(--radius-nav);background:var(--color-cream-paper);padding:var(--s4) var(--s5)}
.eyebrow,.num{font-family:var(--font-roboto-mono)}
.pill{font-family:var(--font-roboto-mono);font-size:var(--text-micro)}
.pill.st-miss{background:var(--warn-bg);color:var(--warn);border:1px solid color-mix(in srgb,var(--warn) 30%,var(--paper))}
.pill.st-src{background:var(--wash);color:var(--accent);border:1px solid var(--edge)}
/* 대화 — sender right-aligned, answer on paper */
.turn{border-bottom:0;padding:var(--s4) 0}
.turn.me{display:flex;flex-direction:column;align-items:flex-end;padding-top:var(--s5)}
.turn.me .turn-body{font-weight:var(--fw-medium);background:var(--wash);display:inline-block;
  padding:var(--s2) var(--s4);border-radius:var(--radius-cards);max-width:52ch;text-align:left;
  border:1px solid var(--edge)}
/* 프롬프트 입력 */
.composer input[name=q],.composer textarea{border:1px solid var(--color-forest-ink);border-radius:var(--radius-buttons);
  background:var(--color-cream-paper);padding:var(--s4)}
.composer input[name=q]:focus,.composer textarea:focus{outline:none;border-color:var(--color-forest-ink);
  box-shadow:var(--focus-ring) var(--color-highlighter-yellow);position:relative;z-index:2}
.composer .btn{border-radius:var(--radius-buttons)}
.composer .btn-primary{box-shadow:var(--shadow-subtle)}
/* 제안 질문 — pill 형태, few-shot spec */
.starter{display:inline-flex;align-items:center;min-height:44px;width:auto;max-width:100%;
  padding:0 var(--s4);border:1px solid var(--color-forest-ink);border-radius:var(--radius-tags);
  background:var(--color-cream-paper);font:inherit;font-size:var(--fs-sm);color:var(--color-forest-ink);cursor:pointer;text-align:left;
  transition:background .12s ease-out,transform .12s ease-out}
.starter:hover{background:var(--wash)}
.starter:active{transform:translateY(1px)}
.starter:focus-visible{outline:2px solid var(--color-forest-ink);outline-offset:2px}
/* 카드 */
.card{border:1px solid var(--line);box-shadow:var(--shadow-subtle);border-radius:var(--radius-cards);padding:var(--card-padding)}
.doc-row{border-bottom-color:var(--line);transition:background .15s ease-out,padding-left .15s ease-out;cursor:pointer}
.doc-row:hover{background:var(--wash);padding-left:var(--s3)}
.starter-list{display:flex;flex-wrap:wrap;gap:var(--s2);justify-content:center;border-top:0}
#starters{margin-top:var(--s5);text-align:center;max-width:640px;margin-left:auto;margin-right:auto}
#starters .rail-h{margin-bottom:var(--s4)}
.composer form{max-width:640px;margin:0 auto}
.chat-foot,.composer>.hint{text-align:center}
/* 근거 각주 */
.src{border:1px solid var(--color-forest-ink);background:var(--color-sticky-note-mint);color:var(--color-forest-ink);
  border-radius:var(--radius-tags);padding:var(--s1) var(--s3);font-family:var(--font-roboto-mono);font-size:var(--text-micro)}
.src-none{border-radius:var(--radius-cards);border:1px solid var(--warn)}
.rail-h{font-family:var(--font-roboto-mono)}
code{font-family:var(--font-roboto-mono)}
.hl{background:var(--color-highlighter-yellow)}
/* topbar — floating pill per saybriefly top_nav spec */
.topbar{background:var(--color-cream-paper);border:1px solid var(--color-pencil-gray);
  border-radius:var(--radius-nav);margin:var(--s4);position:sticky;top:var(--s4);z-index:20}
/* adm topbar: higher specificity ensures floating pill overrides ADMIN full-width bar */
body.adm header.topbar{border:1px solid var(--color-pencil-gray);border-radius:var(--radius-nav);margin:var(--s4);top:var(--s4)}
/* admin container max-width + section-gap top margin aligned to saybriefly spec */
.admin,.topbar-in{max-width:var(--page-max-width)}
.admin{margin-top:var(--section-gap)}
/* navlink hover transition */
.navlink{transition:background .15s ease,color .15s ease;text-decoration:none}
.navlink[aria-current="page"]{background:var(--color-highlighter-yellow);color:var(--color-forest-ink);font-weight:var(--fw-bold)}
/* 계기판 */
.meter{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));
  border:1px solid var(--line);border-radius:var(--radius-cards);background:var(--paper);
  box-shadow:var(--shadow-subtle);overflow:hidden}
.meter>div{padding:var(--s4) var(--s5);border-left:1px solid var(--line-2)}
.meter>div:first-child{border-left:0}
.meter b{display:block;font-family:var(--font-roboto-mono);font-size:var(--text-subheading);font-weight:var(--fw-medium);letter-spacing:-.03em}
.meter b i{font-style:normal;font-size:var(--text-body-sm)}
.meter b.hot{color:var(--warn)}
.meter span{font-size:var(--fs-xs);color:var(--ink-3)}
/* layout overrides */
.wrap{max-width:var(--page-max-width)}
.section{padding:var(--section-gap) 0}
.admin .grid2{gap:var(--element-gap)}
/* 미답변 배너 */
.gapbar{display:flex;justify-content:space-between;align-items:center;gap:var(--s5);flex-wrap:wrap;
  border:1px solid color-mix(in srgb,var(--warn) 30%,var(--paper));background:var(--warn-bg);
  border-radius:var(--r);padding:var(--s4) var(--s5)}
.gapbar b{font-size:var(--fs-sm);color:var(--warn)}
.gapbar p{margin:var(--s1) 0 0;font-weight:var(--fw-semib)}
.kpi-n{font-family:var(--font-roboto-mono);font-weight:var(--fw-normal)}
/* adm card: saybriefly cards radius=12px, card_padding=24px — overrides html.js ADMIN defaults */
.admin .card{border-radius:var(--radius-cards);padding:var(--card-padding)}
.bar-track{height:var(--s4)}
.lead-name{transition:color .15s ease}
.turn-body{line-height:1.6}
.gauge-track{border-radius:var(--radius-tags)}
.typing i{border-radius:var(--radius-tags);width:6px;height:6px}
body{padding-bottom:env(safe-area-inset-bottom,0px);line-height:1.5;min-width:320px}
input,select,textarea{transition:border-color .15s ease,box-shadow .15s ease}
input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid var(--color-forest-ink);outline-offset:2px;border-radius:var(--r-sm)}
input::placeholder,textarea::placeholder{color:var(--ink-3)}
@media (prefers-reduced-motion:reduce){
  .starter,.btn,.navlink,.lead-name{transition:none}
  .typing i{animation:none;opacity:.6}
  .hello{animation:none}
}
/* admin field spacing — hint top 12px = field gap 12px (symmetric) */
.admin .field+.field{margin-top:var(--s3)}
.admin .grid2>.field+.field{margin-top:0}
.admin .field+.grid2,.admin .grid2+.field{margin-top:var(--s3)}
/* login card min-width */
body:has(form[action="/admin/login"]) .card{min-width:320px}
/* admin heading — saybriefly --text-subheading(28px) token override of ADMIN 1.42rem raw rem */
.admin .page-h{font-size:var(--text-subheading);line-height:1.25;letter-spacing:-.02em}
/* admin card title — saybriefly --text-body-lg(20px) + Inter (not Bricolage display) */
.admin .card-title, h1.card-title, h2.card-title{font-size:var(--text-body-lg);font-family:var(--sans);letter-spacing:-.01em;margin-bottom:var(--s3)}
/* pill padding — 8px-grid aligned: var(--s1)=4px var(--s3)=12px */
.pill{padding:var(--s1) var(--s3)}
/* hello-role — 노란 pill badge, few-shot spec */
.hello-role{display:inline-block;background:var(--color-highlighter-yellow);color:var(--color-forest-ink);
  border-radius:var(--radius-buttons);padding:var(--s1) var(--s2);
  font-size:var(--text-caption);font-weight:var(--fw-medium);margin-bottom:var(--s5);text-transform:none}
/* typography token overrides */
.chat-stat b{font-size:var(--text-body-lg)}
.chat-role{font-family:var(--font-roboto-mono);font-size:var(--text-micro);letter-spacing:.06em;text-transform:uppercase;margin-top:var(--s1)}
/* a — saybriefly: underline by default, none on hover + offset */
a{text-decoration:underline;text-underline-offset:3px}
a:hover{text-decoration:none}
.btn,.btn:hover{text-decoration:none}
/* .skip — forest-ink border, 14px/500 per few-shot */
.skip{border:1px solid var(--color-forest-ink);font-size:var(--text-caption);font-weight:var(--fw-medium);border-radius:var(--radius-buttons)}
/* .hint — public chat: centered 640px / admin: left-aligned */
.hint{font-size:var(--text-caption);line-height:1.5;max-width:640px;margin:0 auto;text-align:center}
.admin .hint{text-align:left;margin:var(--s2) 0 0;max-width:none}
/* login page — vertical center */
body:has(form[action="/admin/login"]) main{display:grid;place-items:center;min-height:calc(100vh - 80px)}
/* .starter-list form margin reset per few-shot */
.starter-list form{margin:0!important}
/* spacing gap — server.js CHAT_CSS raw px 토큰 경유 재선언 */
.chat{padding-bottom:var(--spacing-80)}
.hello{padding:var(--spacing-80) 0 var(--spacing-40)}
.foot{padding-top:var(--spacing-40);max-width:var(--chat-max-width)}
.chat-role{margin-top:var(--s1)}
.src{gap:var(--s2);padding:var(--s1) var(--s3)}
.src-none p{margin:var(--s1) 0 0}

`,
};
