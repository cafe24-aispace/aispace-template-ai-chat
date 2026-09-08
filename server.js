/**
 * AI 상담 챗봇 — 카페24 AI SPACE 템플릿
 *
 * 설계 원칙(T0)
 *   · 필수 환경변수 0개. AI 키가 없으면 준비된 샘플 대화로 동작한다
 *   · 의존성 0개(Node 20 내장 모듈만)
 *   · 최초 기동 시 스스로 시드 — 지식 문서 3건과 지난 대화가 이미 들어 있다
 *   · 설정은 환경변수가 아니라 관리자 화면에서 바꾼다
 *   · 영속 데이터는 /app/user_data 하위
 *
 * 시그니처: 답하지 못한 질문.
 *   상담 화면에서 모르는 질문이 생기면 → 관리자 첫 화면에 모이고 → 지식 문서를 보강한다.
 *   이 루프가 이 앱을 계속 쓰게 만든다.
 */
const http = require('node:http');
const crypto = require('node:crypto');
const { db, save, nextId, info } = require('./lib/store');
const { esc, nl2br, layout, adminLayout, gauge, empty } = require('./lib/html');
const ai = require('./lib/ai');

const PORT = process.env.PORT || 3000;

const EMBED_JS = "/* 붙여넣는 상담 위젯 — <script src=\".../embed.js\" async></script> 한 줄이면 붙는다 */\n(function () {\n  var me = document.currentScript;\n  if (!me || !me.src) return;\n  var origin = new URL(me.src).origin;\n  if (document.getElementById('aic-fab')) return;\n\n  var css = 'position:fixed;right:20px;bottom:20px;z-index:2147483000;';\n  var btn = document.createElement('button');\n  btn.id = 'aic-fab';\n  btn.type = 'button';\n  btn.setAttribute('aria-label', '상담 열기');\n  btn.textContent = '상담';\n  btn.style.cssText = css + 'width:56px;height:56px;border-radius:9999px;border:0;cursor:pointer;' +\n    'background:#1a3300;color:#fcfaf5;font-weight:700;font-size:14px;' +\n    'font-family:-apple-system,BlinkMacSystemFont,\"Apple SD Gothic Neo\",\"Malgun Gothic\",sans-serif;' +\n    'box-shadow:0 8px 24px rgba(17,19,21,.28)';\n\n  var panel = document.createElement('div');\n  panel.style.cssText = css + 'bottom:88px;width:min(380px,calc(100vw - 40px));' +\n    'height:min(560px,calc(100vh - 120px));display:none;border-radius:20px;overflow:hidden;' +\n    'box-shadow:0 12px 48px rgba(17,19,21,.32);background:#fcfaf5';\n  var frame = document.createElement('iframe');\n  frame.src = origin + '/';\n  frame.title = '상담';\n  frame.style.cssText = 'width:100%;height:100%;border:0';\n  panel.appendChild(frame);\n\n  btn.addEventListener('click', function () {\n    var open = panel.style.display !== 'none';\n    panel.style.display = open ? 'none' : 'block';\n    btn.textContent = open ? '상담' : '닫기';\n  });\n  document.body.appendChild(panel);\n  document.body.appendChild(btn);\n})();\n";
const SESSION_SECRET = crypto.randomBytes(32).toString('hex');
const UNKNOWN_TAG = '__UNKNOWN__';

/* ── HTTP 유틸 ─────────────────────────────────────────── */
const html = (res, body, code = 200) => {
  res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(body);
};
const json = (res, obj, code = 200) => {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj));
};
const redirect = (res, to) => { res.writeHead(302, { Location: to }); res.end(); };

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 1e6) req.destroy(); });
    req.on('end', () => {
      const ct = req.headers['content-type'] || '';
      if (ct.includes('application/json')) { try { return resolve(JSON.parse(raw)); } catch { return resolve({}); } }
      resolve(Object.fromEntries(new URLSearchParams(raw)));
    });
  });
}
const cookies = (req) => Object.fromEntries((req.headers.cookie || '').split(';').map((c) => {
  const i = c.indexOf('='); return i < 0 ? ['', ''] : [c.slice(0, i).trim(), decodeURIComponent(c.slice(i + 1))];
}));
const sign = (v) => crypto.createHmac('sha256', SESSION_SECRET).update(v).digest('hex').slice(0, 32);
const isAdmin = (req) => { const c = cookies(req); return Boolean(c.sid) && c.sid === 'ok.' + sign('ok'); };

function checkPassword(input) {
  const s = db().settings;
  if (!s.admin_pw_hash) return false;
  const h = crypto.scryptSync(input, s.admin_pw_salt, 32).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(h), Buffer.from(s.admin_pw_hash));
}

/* ── 지식 검색 — 문서가 적으니 키워드 점수로 관련 문단만 고른다 ── */
function pickDocs(question, docs, limit = 4) {
  const words = String(question).toLowerCase().match(/[가-힣a-z0-9]{2,}/g) || [];
  if (!words.length) return docs.slice(0, limit);
  const scored = docs.map((d) => {
    const hay = (d.title + ' ' + d.body).toLowerCase();
    return { d, score: words.reduce((n, w) => n + (hay.includes(w) ? 1 : 0), 0) };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
  return (scored.length ? scored.map((x) => x.d) : docs).slice(0, limit);
}

/* ── 답변 생성 ─────────────────────────────────────────── */
/* 키가 없을 때의 샘플 응답도 지식 문서에서 고른다.
   그래야 "자료 안에서 답한다"는 동작을 키 없이도 확인할 수 있다. */
function mockReply(question, picked) {
  const note = '\n\n(샘플 응답입니다. 실제 AI로 답하려면 관리자 화면에서 API 키를 넣어주세요.)';
  if (!picked.length) {
    return '죄송합니다. 그 부분은 안내드릴 자료가 없습니다. 담당자에게 전달하겠습니다.' + note;
  }
  return picked[0].body.split('\n').slice(0, 2).join('\n') + note;
}

async function answer(question) {
  const d = db();
  const s = d.settings;
  const picked = pickDocs(question, d.docs);
  const knowledge = picked.map((x) => `[${x.title}]\n${x.body}`).join('\n\n') || '(등록된 자료 없음)';

  const system = [
    `너는 ${s.biz_name || '이곳'}의 상담원이다. ${s.persona_role || '이용 안내'}를 맡는다.`,
    `말투: ${s.tone || '정중하게'}. 한국어로 짧고 명확하게 답한다.`,
    s.banned ? `다음 내용은 언급하지 않는다: ${s.banned}` : '',
    '아래 자료 안에 있는 내용으로만 답한다. 자료에 없으면 지어내지 말고,',
    `답의 맨 앞에 ${UNKNOWN_TAG} 를 붙인 뒤 담당자에게 전달하겠다고 안내한다.`,
    '',
    '--- 자료 ---',
    knowledge,
  ].filter(Boolean).join('\n');

  const matched = pickDocs(question, d.docs, 1).filter((x) =>
    (x.title + ' ' + x.body).toLowerCase().split(/\s+/).some((w) =>
      (question.toLowerCase().match(/[가-힣a-z0-9]{2,}/g) || []).some((q) => w.includes(q))));

  const r = await ai.chat(
    [{ role: 'system', content: system }, { role: 'user', content: question }],
    { settings: s, mock: mockReply(question, matched), temperature: 0.3, maxTokens: 600 },
  );
  if (!r.ok) return { text: r.error, unknown: false, mocked: false };

  /* 샘플 모드에서도 자료가 없으면 '답하지 못한 질문'으로 남긴다 — 루프가 그대로 보인다 */
  const unknown = r.content.startsWith(UNKNOWN_TAG) || (r.mocked && matched.length === 0);
  return { text: r.content.replace(UNKNOWN_TAG, '').trim(), unknown, mocked: r.mocked,
           sources: unknown ? [] : matched.map((x) => x.title) };
}

/* ── 상담 화면 ─────────────────────────────────────────── */
const CHAT_CSS = `
/* 중앙 한 컬럼 — AI 어시스턴트의 표준 구성: 인사 → 입력 → 제안 칩 → 근거 */
.chat{max-width:var(--chat-max-width);margin:0 auto;padding:var(--s6) var(--s5) 80px}
.chat-col{display:block}
.hello{text-align:center;padding:80px 0 40px;animation:sb-rise .5s ease-out both}
@keyframes sb-rise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.hello h2{font-weight:var(--fw-black);letter-spacing:.04em;line-height:1.1;max-width:20ch;margin:0 auto}
.docs-src{margin-top:var(--s8);padding-top:var(--s6);border-top:1px solid var(--line-2)}
.foot{max-width:820px;margin:0 auto;padding:40px var(--s5) var(--s8);
  color:var(--ink-3);font-size:var(--fs-xs);text-align:center;line-height:1.5;
  border-top:1px solid var(--line-2)}
.foot span{font-family:var(--mono);font-size:var(--text-micro);letter-spacing:.06em}

.chat-head{display:flex;align-items:flex-end;justify-content:space-between;gap:var(--s4);
  padding:var(--s4) var(--s5);border:1px solid var(--line);border-radius:var(--r-lg);
  background:var(--paper);flex-wrap:wrap}
.chat-name{font-size:var(--text-subheading,1.5rem);font-weight:var(--fw-black);letter-spacing:.04em;line-height:1.25}
.chat-role{font-family:var(--mono);font-size:var(--fs-xs);color:var(--ink-3);margin-top:4px;letter-spacing:.06em;text-transform:uppercase}
.chat-stats{display:flex;gap:var(--s5);text-align:right}
.chat-stat b{display:block;font-family:var(--mono);font-size:var(--fs-lg,1.25rem);font-weight:var(--fw-medium);line-height:1.38}
.chat-stat span{font-size:var(--text-micro);color:var(--ink-3)}

.turn{padding:var(--s4) 0}
.turn-who{font-family:var(--mono);font-size:var(--text-micro);letter-spacing:.08em;color:var(--ink-3);margin-bottom:var(--s2);text-transform:uppercase}
.turn-who .num{letter-spacing:0}
.turn-body{font-size:var(--fs-body);line-height:1.6;white-space:pre-wrap;word-break:break-word}
.turn.me{display:flex;justify-content:flex-end}
.turn.me .turn-who{text-align:right}
.turn.me .turn-body{font-weight:var(--fw-medium)}

/* 근거 각주 — 이 템플릿의 시그니처 */
.src{display:inline-flex;align-items:center;gap:8px;margin-top:var(--s4);
  font-family:var(--mono);font-size:.72rem;color:var(--accent);
  border:1px solid var(--edge);padding:4px 10px;background:var(--wash);border-radius:var(--r-pill)}
.src i{font-style:normal;font-weight:var(--fw-bold)}
.src-none{margin-top:var(--s4);border:1px solid var(--warn);background:var(--warn-bg);
  padding:var(--s4);border-radius:var(--r)}
.src-none b{display:block;font-family:var(--mono);font-size:var(--text-micro);letter-spacing:.06em;color:var(--warn)}
.src-none p{margin:4px 0 0;font-size:var(--fs-xs);color:var(--ink-2)}

.composer{padding-top:var(--s6)}
.composer form{display:flex;gap:var(--s2);max-width:640px;margin:0 auto}
.composer input[name=q],.composer textarea{flex:1;min-height:56px;max-height:160px;resize:none;border:1px solid var(--ink);border-radius:var(--r-sm);background:var(--paper)}
.composer .btn{min-height:56px;flex:none}
.chat-foot{font-family:var(--mono);font-size:var(--text-micro);color:var(--ink-3);margin:var(--s4) auto 0;max-width:640px;letter-spacing:.02em;text-align:center;line-height:1.5}
.typing{display:inline-flex;gap:4px;align-items:center}
.typing i{width:6px;height:6px;border-radius:var(--r-pill);background:var(--ink-3);animation:blink 1.2s ease-in-out infinite}
.typing i:nth-child(2){animation-delay:.2s}.typing i:nth-child(3){animation-delay:.4s}
@keyframes blink{0%,60%,100%{opacity:.25}30%{opacity:1}}
@media(max-width:640px){
  .chat{padding:var(--s5) var(--s4) var(--s7)}
  .hello{padding:var(--s7) 0 var(--s6)}
  .hello h2{font-size:var(--text-subheading)}
  .composer>form{flex-wrap:wrap}
  .composer .btn{flex:1}
}

/* 제안 질문 */
.rail-h{font-family:var(--mono);font-size:var(--text-micro);letter-spacing:.08em;color:var(--ink-3);margin:0 0 var(--s4);text-transform:uppercase}
.starter-list{display:flex;flex-wrap:wrap;gap:var(--s2);justify-content:center}
.starter{display:inline-flex;align-items:center;min-height:44px;width:auto;max-width:100%;
  padding:0 var(--s4);border:1px solid var(--ink);border-radius:var(--r-pill);
  background:var(--paper);font:inherit;font-size:var(--fs-sm);color:var(--ink);cursor:pointer;text-align:left;
  transition:background .12s ease-out,transform .12s ease-out}
.starter:hover{background:var(--wash)}
.starter:active{transform:translateY(1px)}
.starter:focus-visible{outline:2px solid var(--accent);outline-offset:2px;position:relative;z-index:2}
.doc-list{border-top:1px solid var(--line)}
.doc-row{display:flex;justify-content:space-between;gap:var(--s4);padding:var(--s4) var(--s2);
  border-bottom:1px solid var(--line);font-size:var(--fs-sm)}
.doc-row span{color:var(--ink-3);font-family:var(--mono);font-size:var(--text-micro);white-space:nowrap}
`;

/* 스크립트가 없어도 눌리게 — 각 제안은 그 질문을 담은 진짜 폼이다 */
function starterBlock(s) {
  const list = String(s.starters || '').split('\n').map((v) => v.trim()).filter(Boolean).slice(0, 4);
  if (!list.length) return '';
  return `<div id="starters">
  <p class="rail-h">이런 걸 물어보실 수 있어요</p>
  <div class="starter-list">${list.map((q) => `<form method="POST" action="/chat">
    <input type="hidden" name="q" value="${esc(q)}">
    <button class="starter" type="submit">${esc(q)}</button>
  </form>`).join('')}</div>
</div>`;
}

function pageChat(history = [], note) {
  const d0 = db(); const s = d0.settings;
  const bots = d0.messages.filter((m) => m.role === 'assistant');
  const rate = bots.length ? Math.round((bots.filter((m) => !m.unknown).length / bots.length) * 100) : null;
  const daysAgo = (iso) => {
    const dd = Math.round((Date.now() - new Date(iso || 0)) / 86400000);
    return dd <= 0 ? '오늘' : `${dd}일 전`;
  };
  const hhmm = (iso) => (iso ? String(iso).slice(11, 16) : '');
  const greeting = s.greeting || '안녕하세요! 무엇을 도와드릴까요?';
  const greetingHtml = s.greeting ? esc(s.greeting) : '안녕하세요! <mark class="hl">무엇을</mark><br>도와드릴까요?';

  const turn = (m) => {
    const who = m.role === 'user' ? '고객' : '상담원';
    const t = m.at ? ` · <span class="num">${hhmm(m.at)}</span>` : '';
    let foot = '';
    if (m.role === 'assistant') {
      if (m.unknown) {
        foot = `<div class="src-none"><b>근거 없음 · 미답변으로 기록</b>
          <p>이 내용이 지식 문서에 없습니다. 관리자 화면에 이 질문이 쌓입니다.</p></div>`;
      } else if (m.sources && m.sources.length) {
        const meta = m.sources.map((t2, i2) => {
          const doc = d0.docs.find((x) => x.title === t2);
          return `<i>${i2 + 1}</i> ${esc(t2)}${doc ? ` · ${daysAgo(doc.updated_at)} 갱신` : ''}`;
        }).join(' &nbsp; ');
        foot = `<div><span class="src">${meta}</span></div>`;
      }
    }
    return `<div class="turn ${m.role === 'user' ? 'me' : ''}">
      <div class="turn-who">${who}${t}</div>
      <div class="turn-body">${esc(m.content)}</div>${foot}
    </div>`;
  };

  return layout(`${s.biz_name || 'AI'} 상담`, `
<main>
<div class="chat">
  <header class="chat-head">
    <div><h1 class="chat-name">${esc(s.biz_name || 'AI 상담')}</h1>
      <div class="chat-role">${esc(s.persona_role || '이용 안내')}</div></div>
    <div class="chat-stats">
      ${rate !== null ? `<div class="chat-stat"><b>${rate}%</b><span>30일 답변율</span></div>` : ''}
      <div class="chat-stat"><b>${d0.docs.length}</b><span>연결된 문서</span></div>
    </div>
  </header>

  <div class="chat-col">
    ${history.length ? '' : `<div class="hello" id="hello">
      <p class="hello-role">${esc(s.persona_role || '이용 안내')}</p>
      <h2>${greetingHtml}</h2>
    </div>`}
    <div id="log" aria-live="polite" aria-atomic="false">${history.map(turn).join('')}</div>
    ${note ? `<p class="hint">${esc(note)}</p>` : ''}
    <div class="composer">
      <form method="POST" action="/chat" id="f">
        <textarea name="q" id="q" placeholder="궁금한 점을 적어 주세요" required rows="1"
          aria-label="질문 입력"></textarea>
        <button class="btn btn-primary" type="submit" id="send">보내기</button>
      </form>
      ${history.length ? '' : starterBlock(s)}
      <p class="chat-foot">Enter 로 전송 · 답변은 연결된 문서 안에서만 만들어집니다</p>
      <p class="hint" style="margin-top:var(--s2)">AI가 답합니다. 정확한 확인이 필요하면 담당자에게 문의해 주세요.</p>
    </div>
    <section class="docs-src">
      <p class="rail-h">답의 근거가 되는 문서</p>
      <div class="doc-list">${d0.docs.map((doc) =>
    `<div class="doc-row">${esc(doc.title)}<span>${daysAgo(doc.updated_at)}</span></div>`).join('')}</div>
    </section>
  </div>
</div>
</main>
<footer class="foot">${esc(s.biz_name||'')} — ${esc(s.persona_role||'서비스 이용 안내')} <span>${esc((s.biz_name||'').toUpperCase())}</span></footer>
<script>
/* 스크립트가 없어도 폼 전송으로 동작한다. 여기서는 화면 전환 없이 주고받게만 한다. */
(function(){
  var f=document.getElementById('f'),q=document.getElementById('q'),
      log=document.getElementById('log'),send=document.getElementById('send');
  if(!f) return;
  function add(text,me){
    var d=document.createElement('div');d.className='turn'+(me?' me':'');
    var w=document.createElement('div');w.className='turn-who';w.textContent=me?'고객':'상담원';
    var b=document.createElement('div');b.className='turn-body';b.textContent=text;
    d.appendChild(w);d.appendChild(b);log.appendChild(d);
    d.scrollIntoView({block:'end'});return d;}
  q.addEventListener('input',function(){q.style.height='auto';q.style.height=Math.min(q.scrollHeight,160)+'px';});
  q.addEventListener('keydown',function(e){
    if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();f.requestSubmit();}});
  f.addEventListener('submit',function(e){
    e.preventDefault();
    var text=q.value.trim(); if(!text) return;
    var hi=document.getElementById('hello'); if(hi) hi.remove();
    var st=document.getElementById('starters'); if(st) st.remove();
    add(text,true); q.value=''; q.style.height='auto';
    send.disabled=true;
    var wait=add('',false), body=wait.querySelector('.turn-body');
    body.innerHTML='<span class="typing"><i></i><i></i><i></i></span>';
    fetch('/chat',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({q:text})})
      .then(function(r){return r.json();})
      .then(function(d){body.textContent=d.text||'답을 가져오지 못했습니다.';
        if(d.unknown){
          var nb=document.createElement('div');nb.className='src-none';
          nb.innerHTML='<b>근거 없음 · 미답변으로 기록</b><p>이 내용이 지식 문서에 없습니다. 관리자 화면에 이 질문이 쌓입니다.</p>';
          wait.appendChild(nb);
        } else if(d.sources&&d.sources.length){
          var sp=document.createElement('span');sp.className='src';
          sp.textContent=d.sources.map(function(t,i){return (i+1)+' '+t;}).join('  ');
          var wr=document.createElement('div');wr.appendChild(sp);wait.appendChild(wr);
        }
        wait.scrollIntoView({block:'end'});})
      .catch(function(){body.textContent='연결에 문제가 있었습니다. 잠시 후 다시 시도해 주세요.';})
      .finally(function(){send.disabled=false;q.focus();});
  });
})();
</script>`, { css: CHAT_CSS, desc: `${s.biz_name || ''} ${s.persona_role || '상담'}` });
}

/* ── 관리자 ────────────────────────────────────────────── */
const NAV = [
  ['/admin', '대화'],
  ['/admin/knowledge', '지식 문서'],
  ['/admin/persona', '상담원 설정'],
  ['/admin/ai', 'AI 설정'],
];
const adminPage = (title, body, active) => adminLayout(title, body, active, { nav: NAV, brand: 'AI 상담' });

function pageLogin(err) {
  const first = db().settings.admin_pw_firstshow;
  return layout('관리자 로그인', `<main style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:var(--s6) var(--s4)">
    <div style="width:100%;max-width:440px"><div class="card">
      <h1 class="card-title">관리자 로그인</h1>
      ${first ? `<div class="note note-warn" style="margin-bottom:var(--s5)">
        <strong>최초 접속 안내</strong><br>비밀번호는 <strong class="num">${esc(first)}</strong> 입니다.
        이 안내는 한 번만 표시됩니다.</div>` : ''}
      ${err ? `<div class="note note-stop" style="margin-bottom:var(--s5)">${esc(err)}</div>` : ''}
      <form method="POST" action="/admin/login">
        <div class="field"><label for="pw">비밀번호</label>
          <input id="pw" type="password" name="password" required autofocus></div>
        <div style="margin-top:var(--s6)"><button class="btn btn-primary btn-block">로그인</button></div>
      </form></div></div></main>`);
}

function pageAdminHome(host) {
  const d = db();
  const asked = d.messages.filter((m) => m.role === 'assistant').length;
  const unknown = d.messages.filter((m) => m.unknown);
  const answered = asked - unknown.length;
  const rate = asked ? Math.round((answered / asked) * 100) : 0;
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayConvos = d.convos.filter((c) => String(c.started_at).startsWith(todayStr)).length;

  const gap = unknown.slice(-1)[0];
  const convRows = [...d.convos].reverse().slice(0, 12).map((c) => {
    const ms = d.messages.filter((m) => m.conv_id === c.id);
    const first = ms.find((m) => m.role === 'user');
    const bot = ms.find((m) => m.role === 'assistant');
    const miss = ms.some((m) => m.unknown);
    const srcLbl = miss ? '<span class="pill st-miss">미답변</span>'
      : (bot && bot.sources && bot.sources.length
        ? `<span class="pill st-src">${esc(bot.sources[0])} 근거</span>` : '<span class="muted">—</span>');
    return `<tr>
      <td><a class="lead-name" href="/admin/conv/${c.id}">${esc((first?.content || '(비어 있음)').slice(0, 40))}</a>
        <div class="lead-sub">${ms.length}개 메시지 · 대화 #${c.id}</div></td>
      <td>${srcLbl}</td>
      <td class="num">${esc(String(c.last_at || '').slice(11, 16))}</td></tr>`;
  }).join('');

  return adminPage('대화', `
  <div class="meter">
    <div><b>${rate}<i>%</i></b><span>답변율 · 30일</span></div>
    <div><b class="${unknown.length ? 'hot' : ''}">${unknown.length}</b><span>답하지 못한 질문</span></div>
    <div><b>${todayConvos}</b><span>오늘 대화</span></div>
    <div><b>${d.docs.length}</b><span>지식 문서</span></div>
  </div>

  ${gap ? `<div class="gapbar">
    <div>
      <b>답하지 못한 질문 ${unknown.length}건 — 문서를 보강하면 다음부터 답합니다</b>
      <p>${esc(gap.content.slice(0, 80))}</p>
      <span class="hint num">${esc(String(gap.at || '').slice(5, 16).replace('T', ' '))} · 대화 #${gap.conv_id}</span>
    </div>
    <div class="row" style="flex:none">
      <a class="btn btn-primary" href="/admin/knowledge?draft=${encodeURIComponent(gap.content.slice(0, 120))}">문서에 추가</a>
      <a class="btn btn-ghost" href="/admin/conv/${gap.conv_id}">대화 보기</a>
    </div>
  </div>` : `<div class="note note-ok">답하지 못한 질문이 없습니다. 모든 질문에 답했습니다.</div>`}

  <div class="card"><h2 class="card-title">최근 대화</h2>
    ${convRows ? `<div class="tablewrap"><table>
      <tr><th>첫 질문</th><th>근거</th><th>마지막</th></tr>${convRows}</table></div>`
      : empty('아직 대화가 없습니다', '상담 화면 주소를 공유하면 대화가 여기 쌓입니다.')}
    </div>

  <div class="card"><h2 class="card-title">사이트에 붙이기</h2>
    <p class="hint" style="margin:0 0 var(--s4)">우리 웹사이트 아무 페이지에나 아래 한 줄을 넣으면
      오른쪽 아래에 상담 버튼이 생깁니다.</p>
    <div class="field"><label for="em1">스크립트 한 줄 (권장)</label>
      <input id="em1" readonly onclick="this.select()"
        value="&lt;script src=&quot;https://${esc(host)}/embed.js&quot; async&gt;&lt;/script&gt;"></div>
    <div class="field"><label for="em2">iframe 으로 직접 넣기</label>
      <input id="em2" readonly onclick="this.select()"
        value="&lt;iframe src=&quot;https://${esc(host)}/&quot; style=&quot;width:380px;height:560px;border:0;border-radius:20px&quot; title=&quot;상담&quot;&gt;&lt;/iframe&gt;"></div>
  </div>`, '/admin');
}

function pageConv(id) {
  const d = db();
  const c = d.convos.find((x) => x.id === Number(id));
  if (!c) return adminPage('대화', `<div class="card">${empty('대화를 찾을 수 없습니다', '목록에서 다시 선택해 주세요.')}</div>`, '/admin');
  const ms = d.messages.filter((m) => m.conv_id === c.id);
  return adminPage('대화 기록', `
  <p><a href="/admin" style="text-decoration:none">← 대화 목록</a></p>
  <div class="card"><h2 class="card-title">대화 기록</h2>
    ${ms.map((m) => `<div style="padding:var(--s4) 0;border-top:1px solid var(--line-2)">
      <div class="lead-sub">${m.role === 'user' ? '고객' : '상담원'} · ${esc(m.at.slice(0, 16).replace('T', ' '))}
        ${m.unknown ? '<span class="pill pill-pending">미답변</span>' : ''}</div>
      <div style="margin-top:var(--s2);white-space:pre-wrap">${esc(m.content)}</div></div>`).join('')}
  </div>`, '/admin');
}

function pageKnowledge(msg, draft) {
  const d = db();
  const rows = d.docs.map((x) => `<div class="card" style="padding:var(--s5)">
    <form method="POST" action="/admin/knowledge">
      <input type="hidden" name="id" value="${x.id}">
      <div class="field"><label for="t${x.id}">제목</label>
        <input id="t${x.id}" name="title" value="${esc(x.title)}" required></div>
      <div class="field"><label for="b${x.id}">내용</label>
        <textarea id="b${x.id}" name="body" style="min-height:128px">${esc(x.body)}</textarea></div>
      <div class="row" style="margin-top:var(--s4)">
        <button class="btn btn-sm btn-primary">저장</button>
        <button class="btn btn-sm btn-danger" formaction="/admin/knowledge/delete">삭제</button>
        <span class="muted" style="font-size:var(--fs-xs);margin-left:auto">
          인용 ${x.uses || 0}회 · 수정 ${esc(x.updated_at.slice(0, 10))}</span>
      </div>
    </form></div>`).join('');

  return adminPage('지식 문서', `
  ${msg ? `<div class="note note-ok">${esc(msg)}</div>` : ''}
  <div class="note note-warn">상담원은 <strong>여기 적힌 내용 안에서만</strong> 답합니다.
    자료에 없으면 지어내지 않고 "답하지 못한 질문"으로 남깁니다.</div>
  ${rows || `<div class="card">${empty('지식 문서가 없습니다', '아래에서 첫 문서를 추가해 보세요.')}</div>`}
  <div class="card"${draft ? ' id="new"' : ''}><h2 class="card-title">문서 추가</h2>
    ${draft ? `<div class="note note-warn" style="margin-bottom:var(--s4)"><strong>미답변에서 넘어왔습니다.</strong>
      질문: "${esc(draft)}" — 이 질문에 답이 될 내용을 적어 주세요.</div>` : ''}
    <form method="POST" action="/admin/knowledge">
      <div class="field"><label for="nt">제목</label>
        <input id="nt" name="title" placeholder="예: 환불 규정" required></div>
      <div class="field"><label for="nb">내용</label>
        <textarea id="nb" name="body" style="min-height:128px"
          placeholder="상담원이 답변에 사용할 내용을 붙여넣으세요.">${draft ? esc('질문: ' + draft + '\n답: ') : ''}</textarea></div>
      <div style="margin-top:var(--s5)"><button class="btn btn-primary">추가</button></div>
    </form></div>`, '/admin/knowledge');
}

function pagePersona(msg) {
  const s = db().settings;
  return adminPage('상담원 설정', `
  ${msg ? `<div class="note note-ok">${esc(msg)}</div>` : ''}
  <div class="card"><h2 class="card-title">상담원 설정</h2>
  <form method="POST" action="/admin/persona">
    <div class="grid2">
      <div class="field"><label for="bn">상호·서비스 이름</label>
        <input id="bn" name="biz_name" value="${esc(s.biz_name || '')}"></div>
      <div class="field"><label for="pr">무엇을 안내하나요</label>
        <input id="pr" name="persona_role" value="${esc(s.persona_role || '')}" placeholder="예: 예약 안내"></div>
    </div>
    <div class="field"><label for="tn">말투</label>
      <select id="tn" name="tone">
        ${['정중하게', '편하게', '간결하게'].map((v) =>
          `<option${s.tone === v ? ' selected' : ''}>${v}</option>`).join('')}
      </select></div>
    <div class="field"><label for="gr">첫 인사말</label>
      <input id="gr" name="greeting" value="${esc(s.greeting || '')}"></div>
    <div class="field"><label for="st">제안 질문</label>
      <textarea id="st" name="starters" rows="3">${esc(s.starters || '')}</textarea>
      <div class="hint">한 줄에 하나. 빈 대화창에 버튼으로 놓입니다. 최대 4개까지 보입니다.</div></div>
    <div class="field"><label for="bd">언급하지 않을 내용</label>
      <input id="bd" name="banned" value="${esc(s.banned || '')}" placeholder="예: 경쟁사 이름, 정확한 가격">
      <div class="hint">쉼표로 구분해 적으면 답변에서 피합니다.</div></div>
    <div style="margin-top:var(--s5)"><button class="btn btn-primary">저장</button></div>
  </form></div>`, '/admin/persona');
}

function pageAI(msg, err) {
  const s = db().settings;
  const cfg = ai.resolveConfig(s);
  const fromEnv = Boolean(process.env.LLM_API_KEY);
  return adminPage('AI 설정', `
  ${msg ? `<div class="note note-ok">${esc(msg)}</div>` : ''}
  ${err ? `<div class="note note-stop">${esc(err)}</div>` : ''}
  ${!ai.isConfigured(cfg) ? `<div class="note note-warn">
    <strong>지금은 샘플 응답으로 동작합니다.</strong> API 키를 넣으면 실제 AI가 답합니다.</div>` : ''}
  <div class="card"><h2 class="card-title">AI 설정</h2>
  <form method="POST" action="/admin/ai">
    <div class="field"><label for="pv">프로바이더</label>
      <select id="pv" name="preset" aria-describedby="pv-hint">
        <option value="cafe24"${ai.isCafe24Router(cfg) ? ' selected' : ''}>카페24 LLM Router (권장)</option>
        <option value="openai"${cfg.baseUrl.includes('api.openai.com') ? ' selected' : ''}>OpenAI</option>
        <option value="custom">직접 입력</option>
      </select>
      <div class="hint" id="pv-hint">키 하나로 100여 개 모델을 씁니다. 선불 크레딧을 충전해 사용합니다.
        · <a href="https://llm-router.cafe24.com/keys" target="_blank" rel="noopener">키 발급받기</a></div>
    </div>
    <div class="field"><label for="ak">API 키</label>
      <input id="ak" type="password" name="llm_api_key" autocomplete="off" aria-describedby="ak-hint"
        placeholder="${s.llm_api_key || fromEnv ? '설정됨 — 바꿀 때만 입력하세요' : 'sk-cafe24-...'}">
      <div class="hint" id="ak-hint">${fromEnv ? '지금은 <b>환경변수</b>의 키를 쓰고 있습니다.' : '입력한 키는 저장 후 다시 표시되지 않습니다.'}</div>
    </div>
    <div class="grid2">
      <div class="field"><label for="bu">Base URL</label>
        <input id="bu" name="llm_base_url" value="${esc(s.llm_base_url || '')}" placeholder="${esc(ai.DEFAULTS.baseUrl)}"></div>
      <div class="field"><label for="md">모델</label>
        <input id="md" name="llm_model" value="${esc(s.llm_model || '')}" placeholder="${esc(ai.DEFAULTS.model)}"></div>
    </div>
    <div class="row" style="margin-top:var(--s5)">
      <button class="btn btn-primary">저장</button>
      <button class="btn btn-ghost" formaction="/admin/ai/test">연결 테스트</button>
    </div>
  </form>
  <p class="hint" style="margin-top:var(--s5)">지금 적용값 — <code>${esc(cfg.baseUrl)}</code> ·
    모델 <code>${esc(cfg.model)}</code> · 키 ${ai.isConfigured(cfg) ? '설정됨' : '<b>없음 (샘플 응답)</b>'}</p>
  </div>`, '/admin/ai');
}

/* ── 라우팅 ───────────────────────────────────────────── */
async function route(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  const m = req.method === 'HEAD' ? 'GET' : req.method;
  const d = db();

  if (m === 'GET' && p === '/') return html(res, pageChat());
  /* 임베드 위젯 — 고객사 사이트에 <script> 한 줄로 붙는다 */
  if (m === 'GET' && p === '/embed.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'public, max-age=3600' });
    return res.end(EMBED_JS);
  }

  if (m === 'POST' && p === '/chat') {
    const b = await readBody(req);
    const q = String(b.q || '').trim();
    if (!q) return json(res, { text: '질문을 입력해 주세요.' });

    const now = new Date().toISOString();
    const conv = { id: nextId(d.convos), started_at: now, last_at: now };
    d.convos.push(conv);
    d.messages.push({ id: nextId(d.messages), conv_id: conv.id, role: 'user', content: q, at: now, unknown: false });

    const a = await answer(q);
    conv.last_at = new Date().toISOString();
    d.messages.push({ id: nextId(d.messages), conv_id: conv.id, role: 'assistant',
      content: a.text, at: conv.last_at, unknown: a.unknown, sources: a.sources || [] });
    for (const t of a.sources || []) {
      const doc = d.docs.find((x) => x.title === t);
      if (doc) doc.uses = (doc.uses || 0) + 1;
    }
    if (d.messages.length > 2000) d.messages.splice(0, d.messages.length - 2000);
    save();

    const wantsJson = (req.headers['content-type'] || '').includes('application/json');
    if (wantsJson) return json(res, { text: a.text, unknown: a.unknown, sources: a.sources || [] });
    return html(res, pageChat([{ role: 'user', content: q },
      { role: 'assistant', content: a.text, unknown: a.unknown, sources: a.sources }]));
  }

  if (p === '/admin/login') {
    if (m === 'GET') return html(res, pageLogin());
    const b = await readBody(req);
    if (!checkPassword(b.password || '')) return html(res, pageLogin('비밀번호가 올바르지 않습니다.'));
    if (d.settings.admin_pw_firstshow) { delete d.settings.admin_pw_firstshow; save(); }
    res.writeHead(302, { Location: '/admin', 'Set-Cookie': `sid=ok.${sign('ok')}; HttpOnly; SameSite=Lax; Path=/` });
    return res.end();
  }
  if (p === '/admin/logout') {
    res.writeHead(302, { Location: '/admin/login', 'Set-Cookie': 'sid=; Max-Age=0; Path=/' });
    return res.end();
  }

  if (p.startsWith('/admin')) {
    if (!isAdmin(req)) return redirect(res, '/admin/login');
    /* 데이터 백업 — 재배포로 사라지기 전의 유일한 구제 수단 */
    if (p === '/admin/backup') {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="backup-ai-chat-${new Date().toISOString().slice(0, 10)}.json"`,
      });
      return res.end(JSON.stringify(db(), null, 2));
    }


    if (m === 'GET' && p === '/admin') return html(res, pageAdminHome(req.headers.host || '내주소'));
    if (m === 'GET' && p.startsWith('/admin/conv/')) return html(res, pageConv(p.split('/')[3]));

    if (p === '/admin/knowledge') {
      if (m === 'GET') return html(res, pageKnowledge(null, url.searchParams.get('draft')));
      const b = await readBody(req);
      const title = (b.title || '').trim();
      if (!title) return html(res, pageKnowledge('제목을 입력해 주세요.'));
      if (b.id) {
        const doc = d.docs.find((x) => x.id === Number(b.id));
        if (doc) { doc.title = title; doc.body = b.body || ''; doc.updated_at = new Date().toISOString(); }
      } else {
        d.docs.push({ id: nextId(d.docs), title, body: b.body || '', updated_at: new Date().toISOString() });
      }
      save();
      return html(res, pageKnowledge('저장했습니다.'));
    }
    if (m === 'POST' && p === '/admin/knowledge/delete') {
      const b = await readBody(req);
      const i = d.docs.findIndex((x) => x.id === Number(b.id));
      if (i >= 0) { d.docs.splice(i, 1); save(); }
      return html(res, pageKnowledge('삭제했습니다.'));
    }

    if (p === '/admin/persona') {
      if (m === 'GET') return html(res, pagePersona());
      const b = await readBody(req);
      Object.assign(d.settings, {
        biz_name: b.biz_name || '', persona_role: b.persona_role || '',
        tone: b.tone || '정중하게', greeting: b.greeting || '', banned: b.banned || '',
        starters: b.starters || '',
      });
      save();
      return html(res, pagePersona('저장했습니다.'));
    }

    if (p === '/admin/ai') {
      if (m === 'GET') return html(res, pageAI());
      const b = await readBody(req);
      if (b.preset === 'cafe24') d.settings.llm_base_url = '';
      else if (b.preset === 'openai') d.settings.llm_base_url = 'https://api.openai.com/v1';
      else if (b.llm_base_url) d.settings.llm_base_url = b.llm_base_url.trim();
      if ((b.llm_api_key || '').trim()) d.settings.llm_api_key = b.llm_api_key.trim();
      d.settings.llm_model = (b.llm_model || '').trim();
      save();
      return html(res, pageAI('저장했습니다.'));
    }
    if (m === 'POST' && p === '/admin/ai/test') {
      const r = await ai.testConnection(d.settings);
      return html(res, r.ok ? pageAI(r.message) : pageAI(null, r.message));
    }
  }

  if (p === '/health') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); }

  res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(layout('찾을 수 없음', `<main style="padding:var(--s8) var(--s5)"><div class="wrap" style="max-width:520px">
    <div class="card">${empty('페이지를 찾을 수 없습니다', '주소를 다시 확인해 주세요.')}
    <div class="row" style="justify-content:center"><a class="btn btn-ghost" href="/">상담 화면으로</a></div>
    </div></div></main>`));
}

http.createServer((req, res) => {
  route(req, res).catch((e) => {
    console.error('[ai-chat] 오류:', e);
    if (!res.headersSent) { res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('서버 오류가 발생했습니다.'); }
  });
}).listen(PORT, () => {
  const st = info(); const s = db().settings;
  console.log(`[ai-chat] listening on ${PORT}`);
  console.log(`[ai-chat] storage=${st.mode} dir=${st.dir} boots=${st.boots} persistent=${st.persistent}`);
  if (s.admin_pw_firstshow) console.log(`[ai-chat] 관리자 초기 비밀번호: ${s.admin_pw_firstshow}  (최초 로그인 후 사라집니다)`);
  console.log(`[ai-chat] AI 키 ${ai.isConfigured(ai.resolveConfig(s)) ? '설정됨' : '없음 → 샘플 응답'}`);
});
