/**
 * ai-chat 테마 — AI 어시스턴트의 현행 표준(Claude·Copilot) 문법.
 * 크림 캔버스 · 세리프 인사 · 떠 있는 라운드 프롬프트 카드 · pill 제안 칩.
 * 소나무 초록은 액센트로 남는다. 근거 각주·미답변 호박 박스는 이 앱의 차별점이라 유지.
 */
module.exports = {
  HEAD: `<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@600;700&family=JetBrains+Mono:wght@400;500;700&display=swap" rel="stylesheet">`,
  TOKENS: `:root{
  --accent:#1f5347; --accent-contrast:#ffffff;
  --ink:#1c1b18; --ink-2:#4a4f55; --ink-3:#646b73;
  --line:#e2ddd1; --line-2:#eae6dc;
  --paper:#f6f3ec; --bg:#efece4;
  --nm-d:#d5cfc0; --nm-l:#ffffff;
  --wash:#e9f0ec; --edge:#c3d6cf;
  --warn:#8a5a00; --warn-bg:#fbf3e2;
  --serif:'Noto Serif KR',Georgia,'AppleMyungjo',serif;
  --mono:'JetBrains Mono',ui-monospace,Menlo,monospace;
}`,
  SKIN: `
/* 인사와 상호명 — 세리프가 목소리를 만든다 */
.chat-name,.hero h1{font-family:var(--serif);font-weight:700;letter-spacing:-.02em}
.chat-name{font-size:1.5rem}
.chat-head{border-bottom:0;padding-bottom:var(--s2)}
.eyebrow,.num{font-family:var(--mono)}
.pill{font-family:var(--mono);font-size:.68rem}
.pill.st-miss{background:var(--warn-bg);color:var(--warn);border:1px solid #e6cf9a}
.pill.st-src{background:var(--wash);color:var(--accent);border:1px solid var(--edge)}
/* 대화 — 내 말은 옅은 말풍선, 답은 지면 그대로 (Claude 문법) */
.turn{border-bottom:0;padding:var(--s4) 0}
.turn.me .turn-body{font-weight:500;background:var(--line-2);display:inline-block;
  padding:var(--s3) var(--s5);border-radius:20px 20px 4px 20px;max-width:52ch}
/* ══ 뉴모피즘 — 크림 표면에서 눌리고 돌출되는 부드러운 촉감 ══ */
/* 프롬프트 — 눌린(inset) 입력 표면 */
.composer input[name=q],.composer textarea{border:1px solid var(--line-2);border-radius:20px;
  background:var(--bg);padding:var(--s4) var(--s5);
  box-shadow:inset 5px 5px 12px var(--nm-d),inset -5px -5px 12px var(--nm-l)}
.composer input[name=q]:focus,.composer textarea:focus{border-color:var(--edge);
  box-shadow:inset 5px 5px 12px var(--nm-d),inset -5px -5px 12px var(--nm-l),
    0 0 0 3px color-mix(in srgb,var(--accent) 16%,transparent)}
.composer .btn{border-radius:var(--r-pill)}
.composer .btn-primary{box-shadow:6px 6px 14px var(--nm-d),-6px -6px 14px var(--nm-l)}
/* 제안 질문 — 돌출 pill 칩 */
.starter{display:inline-flex;align-items:center;min-height:40px;width:auto;max-width:100%;
  padding:0 var(--s4);border:1px solid rgba(255,255,255,.7);border-radius:var(--r-pill);background:var(--bg);
  font:inherit;font-size:var(--fs-sm);color:var(--ink-2);cursor:pointer;text-align:left;
  box-shadow:5px 5px 12px var(--nm-d),-5px -5px 12px var(--nm-l)}
.starter:hover{color:var(--accent)}
.starter:active{box-shadow:inset 4px 4px 10px var(--nm-d),inset -4px -4px 10px var(--nm-l)}
/* 카드·계기판도 같은 표면 언어 */
.card{border:1px solid rgba(255,255,255,.7);
  box-shadow:8px 8px 20px var(--nm-d),-8px -8px 20px var(--nm-l)}
.doc-row{border-bottom-color:var(--line)}
.starter-list{display:flex;flex-wrap:wrap;gap:var(--s2);justify-content:center;border-top:0}
#starters{margin-top:var(--s4);text-align:center}
#starters .rail-h{margin-bottom:var(--s3)}
.hello h2{font-family:var(--serif)}
.composer form{max-width:680px;margin:0 auto}
.chat-foot,.composer>.hint{text-align:center}
/* 근거 각주 */
.src{border:1px solid var(--edge);background:var(--wash);color:var(--accent);
  border-radius:var(--r-pill);padding:4px 12px;font-family:var(--mono);font-size:.7rem}
.src-none{border-radius:var(--r);border:1px solid #e6cf9a}
.rail-h{font-family:var(--mono)}
.topbar{background:var(--bg);border-bottom:1px solid var(--line)}
.navlink[aria-current="page"]{background:var(--wash);color:var(--accent)}
/* 계기판 — 카드 하나에 숫자 4개 */
.meter{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));
  border:1px solid rgba(255,255,255,.7);border-radius:var(--r-lg);background:var(--bg);
  box-shadow:8px 8px 20px var(--nm-d),-8px -8px 20px var(--nm-l);overflow:hidden}
.meter>div{padding:var(--s4) var(--s5);border-left:1px solid var(--line-2)}
.meter>div:first-child{border-left:0}
.meter b{display:block;font-family:var(--mono);font-size:1.8rem;font-weight:500;letter-spacing:-.03em}
.meter b i{font-style:normal;font-size:1rem}
.meter b.hot{color:var(--warn)}
.meter span{font-size:var(--fs-xs);color:var(--ink-3)}
/* 미답변 배너 */
.gapbar{display:flex;justify-content:space-between;align-items:center;gap:var(--s5);flex-wrap:wrap;
  border:1px solid #e6cf9a;background:var(--warn-bg);border-radius:var(--r);padding:var(--s4) var(--s5)}
.gapbar b{font-size:var(--fs-sm);color:var(--warn)}
.gapbar p{margin:4px 0 2px;font-weight:650}
.kpi-n{font-family:var(--mono);font-weight:500}
`,
};
