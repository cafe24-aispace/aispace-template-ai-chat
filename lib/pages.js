/** 서버가 그리는 화면: 손님의 상담 창, 로그인, 처음 준비, 관리 화면의 바깥 틀 */
const { db } = require('./store');
const { PALETTES, esc, nl2br, layout, shell, paletteOf } = require('./html');
const { KINDS } = require('./seed');
const { status, week } = require('./hours');
const { live, cats } = require('./items');
const { answers } = require('./search');
const answer = require('./answer');

let privacy = null; /* server.js 가 만들어 넘깁니다 */
const use = (p) => {
  privacy = p;
};

const say = (msg, err) =>
  `${msg ? `<div class="note note-ok" role="status">${esc(msg)}</div>` : ''}${err ? `<div class="note note-stop" role="alert">${esc(err)}</div>` : ''}`;
const input = (id, label, v = '', more = '', hint = '') =>
  `<div class="field"><label for="${id}">${label}</label>
    <input id="${id}" name="${id}" value="${esc(v)}" maxlength="200" ${more}>${hint ? `<div class="hint">${hint}</div>` : ''}</div>`;
const colors = (cur) =>
  `<fieldset class="field plainset"><legend class="lb">색</legend><div class="sw">${Object.entries(PALETTES)
    .map(
      ([k, p]) =>
        `<label>
          <input type="radio" name="palette" value="${k}"${k === cur ? ' checked' : ''}><i style="background:linear-gradient(${p.accent} 62%,${p.mark} 62%)"></i>${esc(p.name)}</label>`,
    )
    .join('')}</div></fieldset>`;
/* 화면에 넘기는 값은 속성에 글자로 담습니다. 스크립트 안에 섞지 않습니다 */
const boot = (o) => `data-boot="${esc(JSON.stringify(o))}"`;

const CLOSE = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">
  <path d="M6 6l12 12M18 6L6 18"/></svg>`;

/* ── 손님의 상담 창 ── */
/** token 이 있으면 그 상담을 이어서 엽니다. frame 은 다른 사이트에 붙인 창입니다 */
function talk(d, { token = '', frame = false, demo = false } = {}) {
  const org = d.org;
  const list = live(d);
  const s = status(org);
  const index =
    org.index === false
      ? []
      : cats(d)
          .map((cat) => ({ cat, list: list.filter((x) => x.cat === cat).map((x) => ({ id: x.id, title: x.title })) }))
          .filter((g) => g.list.length);
  const o = {
    token,
    frame,
    demo,
    quick: org.quick.filter((q) => answers(d, q)),
    index,
    hours: s,
    ai: answer.aiOn(),
    leave: demo || privacy.open('leave'),
  };
  const later = s.open
    ? '사람이 답해야 하는 질문은 담당자에게 남길 수 있습니다.'
    : '그 전에도 안내서에서 찾아 답합니다.';
  const time = s.text ? `<p id="hours">${esc(s.text)}. ${later}</p>` : '';
  const bar =
    demo && !frame
      ? `<div class="demo">
        <p><span class="l">예시로 채운 상담 창입니다. 여기에서 나눈 대화는 이 브라우저에서만 보입니다.</span><span class="s">예시 화면</span></p>
        <div class="row"><a class="btn btn-sm btn-line" href="/admin">상담함 보기</a>
        <a class="btn btn-sm" href="/start">내 것으로 시작하기</a></div></div>`
      : '';
  const leave = `<form class="leave"><h3>연락처 남기기</h3><p class="muted">이 창을 닫아도 답을 받을 수 있습니다.</p>
    ${
      privacy.open('leave')
        ? `<div class="grid2"><div class="field"><label for="ln">이름</label>
      <input id="ln" name="name" required maxlength="30" autocomplete="name"></div><div class="field">
      <label for="lp">연락처</label>
      <input id="lp" name="phone" required maxlength="20" inputmode="tel" autocomplete="tel" placeholder="010-0000-0000"></div></div>`
        : ''
    }
    <p class="hp" aria-hidden="true"><label>비워 두세요<input name="website" tabindex="-1" autocomplete="off"></label></p>
    ${privacy.box(
      'leave',
      `<div class="row leave-b"><button class="btn btn-primary">연락처 남기기</button>
      <button class="btn btn-quiet" type="button" data-act="leave-close">닫기</button></div>`,
    )}</form>`;
  return layout(
    token ? `이어서 보는 상담, ${org.name}` : org.name,
    `<a class="skip" href="#q">질문 적는 곳으로 건너뛰기</a>${bar}
<div class="tk" id="talk" ${boot(o)}>
  <section class="tk-l" aria-label="상담">
    <header class="tk-h"><div class="tk-n"><b>${esc(org.name)}</b><span>${esc(org.role)}</span></div>
      <div class="tk-b">
        <button class="btn btn-quiet btn-sm" type="button" id="fresh" hidden>새 상담</button>
        <button class="btn btn-sm only-s" type="button" id="bookopen" aria-expanded="false">안내서</button>
        ${frame ? `<button class="ibtn" type="button" id="shut" aria-label="상담 창 닫기">${CLOSE}</button>` : ''}</div></header>
    <div class="tk-s" id="scroll"><div class="tk-w">
      <h1 class="hello" id="hello">${nl2br(org.greeting)}</h1>
      <ol class="log" id="log" aria-live="polite" aria-relevant="additions"></ol>
      <form class="say" id="say"><label class="sr" for="q">질문</label>
        <textarea id="q" name="text" rows="1" maxlength="500" placeholder="질문을 적어 주세요" required></textarea>
        <button class="btn btn-primary" id="send">묻기</button>
        <p class="hp" aria-hidden="true"><label>비워 두세요<input name="website" tabindex="-1" autocomplete="off"></label></p></form>
      <div class="quick" id="quick"></div>
      <div class="small" id="small">${time}${privacy.aiNotice()}
        ${demo ? '<p class="s">예시 화면에서 나눈 대화는 이 브라우저에서만 보입니다.</p>' : ''}</div>
      <noscript><p class="note note-warn">상담 창은 자바스크립트를 켜야 쓸 수 있습니다.
        ${org.phone ? `전화로 물어보실 수도 있습니다: ${esc(org.phone)}` : ''}</p></noscript>
    </div></div>
  </section>
  <aside class="bk" id="book" aria-label="안내서"><header class="bk-h">
    <button class="btn btn-quiet btn-sm" type="button" id="toc" hidden>목차 보기</button><b>안내서</b>
    <button class="ibtn only-s" type="button" id="bookshut" aria-label="안내서 닫기">${CLOSE}</button></header>
    <div class="bk-s" id="page" tabindex="-1"></div>
    <footer class="bk-f">${week(org).includes(':') ? `<span>상담 시간 ${esc(week(org))}</span>` : ''}
      ${org.phone ? `<a href="tel:${esc(String(org.phone).replace(/[^\d+]/g, ''))}">${esc(org.phone)}</a>` : ''}
      ${privacy.footLink()}${frame ? '' : '<a href="/admin">관리자</a>'}</footer></aside>
</div><template id="leave">${leave}</template>`,
    {
      cls: `tk-page${frame ? ' frame' : ''}`,
      sheets: ['app.css', 'talk.css'],
      scripts: ['ui.js', 'talk.js'],
      desc: `${org.name} ${org.role}`,
    },
  );
}

/* ── 로그인과 처음 준비 ── */
function login(err = '') {
  return layout(
    `로그인, ${db().org.name}`,
    `<main class="gate"><form method="POST" action="/admin/login" class="card">
      <h1>${esc(db().org.name)}</h1><p class="muted">상담함에 로그인합니다.</p>${say('', err)}
    <div class="field"><label for="password">관리자 비밀번호</label>
      <input id="password" type="password" name="password" required autocomplete="current-password"></div>
    <button class="btn btn-primary btn-block">로그인</button><p class="hint"><a href="/">상담 창으로 돌아가기</a></p></form></main>`,
  );
}

function start(v = {}, err = '', claimed = false) {
  const d = db();
  const kind = KINDS[v.kind] ? v.kind : d.kind;
  const was = KINDS[d.kind].org.name;
  const card = ([k, x]) => `<label>
    <input type="radio" name="kind" value="${k}" data-pal="${x.org.palette}"${k === kind ? ' checked' : ''}><b>${esc(x.title)}</b>
    <small>${esc(x.hint)}</small>
    <span class="mini-q" aria-hidden="true">${x.items
      .slice(0, 7)
      .filter((_, i) => [0, 3, 5].includes(i))
      .map((i) => `<u>${esc(i.title)}</u><i>${esc(i.body.replace(/^#.*\n/, '').split('\n')[0])}</i>`)
      .join('')}</span></label>`;
  const pw = claimed
    ? ''
    : `<div class="grid2"><div class="field"><label for="password">관리자 비밀번호</label>
      <input id="password" type="password" name="password" required minlength="8" autocomplete="new-password">
      <div class="hint">여덟 글자 이상</div></div><div class="field"><label for="again">비밀번호 한 번 더</label>
      <input id="again" type="password" name="again" required minlength="8" autocomplete="new-password"></div></div>`;
  return layout(
    '처음 준비',
    `<main class="setup"><h1>이 화면만 채우면 내 상담 창이 됩니다</h1><p class="muted">모두 나중에 바꿀 수 있습니다. 더 둘러보고 싶으시면 <a href="/">예시 화면으로 돌아가기</a></p>${say('', err)}
  <form method="POST" action="/start" class="stack"><section class="card">
    <h2 class="card-title">어디에서 쓰시나요</h2><p class="muted">고른 곳에 손님이 자주 묻는 질문 열두 개를 틀로 넣어 드립니다.</p>
    <div class="kinds">${Object.entries(KINDS).map(card).join('')}</div></section>
  <section class="card"><h2 class="card-title">${claimed ? '이름과 색' : '이름과 비밀번호'}</h2>
    <div class="grid2">${input('org', '가게나 회사 이름', v.org || (d.org.name === was ? '' : d.org.name), `required maxlength="40" placeholder="${esc(KINDS[kind].org.name)}"`)}
      ${input('phone', '손님에게 보일 전화번호 (선택)', v.phone || '', 'inputmode="tel" placeholder="010-0000-0000"')}</div>
    ${pw}
    ${colors(PALETTES[v.palette] ? v.palette : KINDS[kind].org.palette)}</section>
  <section class="card"><h2 class="card-title">답 자료를 어떻게 시작할까요</h2><div class="pick"><label>
    <input type="radio" name="fill" value="sample"${v.fill === 'empty' ? '' : ' checked'}><span><b>예시 질문을 틀로 쓰기</b>
    <small>질문은 그대로 두고 답만 우리 내용으로 고칩니다. 하나씩 확인하기 전에는 손님에게 나가지 않습니다.</small></span></label>
    <label>
      <input type="radio" name="fill" value="empty"${v.fill === 'empty' ? ' checked' : ''}><span><b>빈 자료로 시작하기</b>
      <small>가지고 있는 문답이나 안내문을 파일로 올리거나 직접 적습니다.</small></span></label></div></section>
  <div><button class="btn btn-primary btn-lg">시작하기</button></div></form></main>`,
    { scripts: ['form.js'] },
  );
}

/* ── 관리 화면. 가운데는 public 의 스크립트가 채운다 ── */
const VIEWS = {
  '/admin': ['상담함', 'desk.js'],
  '/admin/answers': ['답 자료', 'items.js'],
  '/admin/missed': ['답하지 못한 질문', 'missed.js'],
};
function view(path, d, { demo, counts, notice = '' }) {
  const [title, script] = VIEWS[path];
  const o = {
    demo,
    name: d.org.name,
    staff: d.org.staff || d.org.name,
    ai: answer.aiOn() || Boolean(db().settings.llm_api_key || process.env.LLM_API_KEY),
  };
  return shell(
    title,
    `${notice ? `<div class="strip">${notice}</div>` : ''}<div class="desk" id="desk" ${boot(o)}>
      <p class="loading">불러오는 중입니다</p></div><noscript>
      <p class="loading">이 화면은 자바스크립트를 켜야 쓸 수 있습니다.</p></noscript>`,
    { active: path, demo, counts, scripts: ['ui.js', 'form.js', script], cls: 'full' },
  );
}

const lost = (msg = '없는 화면입니다', more = '주소를 다시 확인해 주세요.') =>
  layout(
    '찾을 수 없습니다',
    `<main class="gate"><div class="card"><h1>${esc(msg)}</h1><p class="muted">${esc(more)}</p>
      <p><a class="btn" href="/">상담 창으로 가기</a></p></div></main>`,
  );

/** 붙인 모습 미리보기: 남의 사이트처럼 꾸민 빈 화면에 상담 버튼을 띄웁니다 */
function preview() {
  const p = paletteOf(db().org);
  return layout(
    '붙인 모습 미리보기',
    `<div class="mock" aria-hidden="true">
      <div class="mock-h"><i></i><span></span><span></span><span></span></div>
      <div class="mock-b"><i style="background:${p.tint}"></i>
      <div><b></b><span></span><span></span><span class="s"></span></div></div>
      <div class="mock-c"><i></i><i></i><i></i></div></div><script src="/widget.js" defer></script>`,
    { cls: 'mock-p' },
  );
}

module.exports = { use, say, input, colors, talk, login, start, view, VIEWS, lost, preview };
