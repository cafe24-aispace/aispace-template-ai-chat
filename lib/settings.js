/** 설정 화면: 가게와 말투, 상담 시간, 사이트에 붙이기, AI 연결, 백업과 비밀번호 */
const crypto = require('node:crypto');
const { db, save } = require('./store');
const { PALETTES, FONTS, esc, admin } = require('./html');
const { say, input, colors } = require('./pages');
const { SAY, aiOn, usedToday, limits, LIMIT } = require('./answer');
const { DAYS } = require('./hours');
const { answers } = require('./search');
const { line, clip } = require('./items');
const ai = require('./ai');
const qr = require('./qr');

let privacy = null; /* server.js 가 만들어 넘깁니다 */
const use = (p) => {
  privacy = p;
};
const conf = () => db().settings;

/* ── 가게와 말투 ── */
function shop(msg, err) {
  const o = db().org;
  const tones = [...new Set([...Object.keys(SAY), o.tone])];
  const blank = o.quick.filter((q) => !answers(db(), q));
  return admin(
    '가게와 말투',
    `${say(msg, err)}<form method="POST" action="/admin/settings" class="stack"><div class="card"><h2 class="card-title">가게와 말투</h2>
    <div class="grid2">${input('name', '가게나 회사 이름', o.name, 'required maxlength="40"')}
      ${input('role', '맡은 역할', o.role, 'maxlength="60"', '이름 아래에 보입니다. 예: 숙소 이용 안내')}</div>
    <div class="grid2">${input('staff', '답하는 사람 이름', o.staff, 'maxlength="30"', '직접 답할 때 손님에게 보이는 이름입니다.')}
      ${input('phone', '전화번호', o.phone, 'maxlength="20" inputmode="tel"', '비워 두면 보이지 않습니다.')}</div>
    <div class="field"><label for="tone">말투</label>
      <select id="tone" name="tone">${tones.map((t) => `<option${t === o.tone ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
      <div class="hint">답을 찾지 못했을 때처럼 앱이 스스로 하는 말과, AI를 연결했을 때 쓰는 글에 적용됩니다.</div></div></div>
  <div class="card"><h2 class="card-title">첫 화면</h2><div class="field"><label for="greeting">인사말</label>
    <textarea id="greeting" name="greeting" rows="2" maxlength="120">${esc(o.greeting)}</textarea></div>
    <div class="field"><label for="quick">빠른 질문</label>
      <textarea id="quick" name="quick" rows="6">${esc(o.quick.join('\n'))}</textarea>
      <div class="hint">한 줄에 하나씩 여덟 개까지 적습니다. 손님이 누르면 바로 묻습니다.</div></div>
    ${blank.length ? `<div class="note note-warn">답 자료에서 답을 찾지 못하는 빠른 질문은 상담 창에 보이지 않습니다: ${blank.map((q) => `<b>${esc(q)}</b>`).join(', ')}. <a href="/admin/answers">답 자료에 넣기</a></div>` : ''}
    <label class="ck"><input type="checkbox" name="index" value="1"${o.index === false ? '' : ' checked'}>상담 창 옆에 안내서 목차를 보입니다</label></div>
  <div class="card">
    <h2 class="card-title">색과 글꼴</h2>${colors(o.palette)}<fieldset class="field plainset">
    <legend class="lb">제목 글꼴</legend><div class="sw">${Object.entries(FONTS)
      .map(
        ([k, f]) =>
          `<label><input type="radio" name="font" value="${k}"${k === o.font ? ' checked' : ''}>${esc(f.name)}</label>`,
      )
      .join('')}</div></fieldset></div>
  <div><button class="btn btn-primary">저장</button></div></form>`,
    '/admin/settings',
  );
}
function saveShop(b) {
  const o = db().org;
  Object.assign(o, {
    name: line(b.name, 40) || o.name,
    role: line(b.role, 60),
    staff: line(b.staff, 30),
    phone: line(b.phone, 20),
    greeting: clip(b.greeting, 120) || o.greeting,
    index: b.index === '1',
  });
  if (SAY[b.tone]) o.tone = b.tone;
  if (PALETTES[b.palette]) o.palette = b.palette;
  if (FONTS[b.font]) o.font = b.font;
  o.quick = [
    ...new Set(
      clip(b.quick, 2000)
        .split('\n')
        .map((q) => line(q, 80))
        .filter(Boolean),
    ),
  ].slice(0, 8);
  save();
  return shop('저장했습니다.');
}

/* ── 상담 시간 ── */
function hours(msg, err) {
  const o = db().org;
  const order = [1, 2, 3, 4, 5, 6, 0];
  const row = (i) => {
    const h = o.hours[i];
    return `<div class="day" data-day><label class="ck">
      <input type="checkbox" name="on${i}" value="1"${h ? ' checked' : ''}>${DAYS[i]}요일</label>
      <input type="time" name="from${i}" value="${h ? h[0] : '10:00'}" aria-label="${DAYS[i]}요일 시작"><span>부터</span>
      <input type="time" name="to${i}" value="${h ? h[1] : '18:00'}" aria-label="${DAYS[i]}요일 끝"><span>까지</span></div>`;
  };
  return admin(
    '상담 시간',
    `${say(msg, err)}<form method="POST" action="/admin/settings/hours" class="card"><h2 class="card-title">상담 시간</h2>
    <p class="muted">담당자가 답하는 시간입니다. 이 시간이 아니어도 자료에서 찾은 답은 늘 나갑니다. 시간 밖에 담당자를 찾으면 언제부터 확인하는지 알려 주고 연락처를 받습니다.</p>
    <div class="days">${order.map(row).join('')}</div>
    <div class="field"><label for="off">쉬는 날 (선택)</label>
      <textarea id="off" name="off" rows="3" placeholder="${new Date().getFullYear() + 1}-01-01">${esc((o.off || []).join('\n'))}</textarea>
      <div class="hint">하루만 쉴 때 날짜를 한 줄에 하나씩 적습니다.</div></div>
    <button class="btn btn-primary">저장</button></form>`,
    '/admin/settings/hours',
  );
}
function saveHours(b) {
  const ok = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t || '');
  const list = [];
  for (let i = 0; i < 7; i++) {
    if (b[`on${i}`] !== '1') {
      list.push(null);
      continue;
    }
    const from = b[`from${i}`];
    const to = b[`to${i}`];
    if (!ok(from) || !ok(to) || from >= to)
      return { error: `${DAYS[i]}요일의 끝나는 시각을 시작하는 시각보다 늦게 적어 주세요.` };
    list.push([from, to]);
  }
  const off = clip(b.off, 2000)
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);
  if (off.some((x) => !/^\d{4}-\d{2}-\d{2}$/.test(x) || Number.isNaN(Date.parse(x))))
    return { error: '쉬는 날은 2030-01-01처럼 적어 주세요.' };
  Object.assign(db().org, { hours: list, off: [...new Set(off)].sort().slice(0, 60) });
  save();
  return {};
}

/* ── 사이트에 붙이기 ── */
const code = (origin) => `<script src="${origin}/widget.js" defer></script>`;
function widget(origin, msg, err, typed) {
  const w = db().widget;
  return admin(
    '사이트에 붙이기',
    `${say(msg, err)}<form method="POST" action="/admin/settings/widget" class="card"><h2 class="card-title">붙일 사이트</h2>
    <p class="muted">적은 주소에서만 상담 버튼이 열립니다. 다른 사이트가 마음대로 붙이지 못합니다.</p>
    <div class="field"><label for="sites">사이트 주소</label>
      <textarea id="sites" name="sites" rows="3" placeholder="https://www.example.com">${esc(typed ?? w.sites.join('\n'))}</textarea>
      <div class="hint">한 줄에 하나씩 적습니다. www가 붙은 주소와 붙지 않은 주소는 따로 적어 주세요.</div></div>
    <div class="grid2">${input('label', '버튼에 적을 글', w.label, 'required maxlength="12"')}<fieldset class="field plainset">
      <legend class="lb">버튼 자리</legend><div class="sw"><label>
      <input type="radio" name="side" value="right"${w.side === 'left' ? '' : ' checked'}>오른쪽 아래</label><label>
      <input type="radio" name="side" value="left"${w.side === 'left' ? ' checked' : ''}>왼쪽 아래</label></div></fieldset></div>
    <button class="btn btn-primary">저장</button></form>
  <div class="card"><h2 class="card-title">붙일 코드</h2>
    <p class="muted">사이트의 모든 화면에 나오는 부분, 보통 맨 아래 &lt;/body&gt; 바로 앞에 한 줄을 넣습니다.${w.sites.length ? '' : ' 먼저 위에 사이트 주소를 저장해 주세요.'}</p>
    <div class="codebox"><input id="code" readonly value="${esc(code(origin))}" aria-label="붙일 코드">
      <button class="btn btn-primary" type="button" data-copy="#code">코드 복사</button></div>
    <h3>붙인 모습</h3><p class="muted">아래 버튼을 눌러 보세요. 저장한 글과 자리, 색이 그대로 보입니다.</p>
      <iframe class="pre" src="/admin/settings/widget/preview" title="붙인 모습 미리보기"></iframe></div>
  <div class="card"><h2 class="card-title">QR 코드와 주소</h2>
    <div class="qr">${qr.svg(`${origin}/`, '상담 창 QR 코드')}<div>
    <p>방이나 계산대에 붙여 두면 휴대전화로 바로 묻습니다. 누르고 있으면 그림으로 저장할 수 있습니다.</p><div class="codebox">
    <input id="url" readonly value="${esc(origin)}/" aria-label="상담 창 주소">
    <button class="btn" type="button" data-copy="#url">주소 복사</button></div></div></div></div>`,
    '/admin/settings/widget',
  );
}
/** 사이트 주소를 https://www.example.com 모양으로 맞춥니다. 주소가 아니면 null */
function siteOf(v) {
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    return ['http:', 'https:'].includes(u.protocol) &&
      !u.username &&
      /^[a-z0-9.:[\]-]+$/.test(u.host) &&
      (u.host.includes('.') || u.hostname === 'localhost')
      ? u.origin
      : null;
  } catch {
    return null;
  }
}
function saveWidget(b) {
  const list = clip(b.sites, 4000)
    .split(/[\n,\s]+/)
    .filter(Boolean);
  const bad = list.find((x) => !siteOf(x));
  if (bad) return { error: `주소를 확인해 주세요: ${bad.slice(0, 80)}` };
  if (list.length > 20) return { error: '사이트는 스무 개까지 적을 수 있습니다.' };
  db().widget = {
    sites: [...new Set(list.map(siteOf))],
    label: line(b.label, 12) || '상담하기',
    side: b.side === 'left' ? 'left' : 'right',
  };
  save();
  return {};
}

/* ── AI 연결 ── */
function aiPage(msg, err) {
  const s = conf();
  const c = ai.resolveConfig(s);
  const env = Boolean(process.env.LLM_API_KEY);
  const max = limits();
  return admin(
    'AI 연결',
    `${say(msg, err)}<form method="POST" action="/admin/settings/ai" class="card"><h2 class="card-title">AI 연결</h2>
    <p class="muted">연결하지 않아도 자료에서 찾은 답이 그대로 나갑니다. 연결하면 찾은 자료만 근거로 질문에 맞게 글을 씁니다. 자료에 근거가 없으면 답하지 않습니다.</p>${privacy.aiGuide()}
    ${input('llm_api_key', '카페24 LLM Router 키', '', `type="password" autocomplete="off" placeholder="${env ? '환경변수로 넣어 두었습니다' : c.apiKey ? '넣어 두었습니다. 바꿀 때만 넣으세요' : 'sk-cafe24-...'}"${env ? ' disabled' : ''}`, '<a href="https://llm-router.cafe24.com/keys" target="_blank" rel="noopener">키 만들러 가기</a>')}
    <div class="grid2">${input('ai_day', '하루에 모두', max.day, 'type="number" min="1" max="100000"', `번까지 씁니다. 오늘 ${usedToday()}번 썼습니다.`)}
      ${input('ai_each', '한 사람이 하루에', max.each, 'type="number" min="1" max="1000"', '번까지 씁니다. 넘으면 자료에서 찾은 답이 그대로 나갑니다.')}</div>
    <label class="ck">
      <input type="checkbox" name="ai_on" value="1"${s.ai_off ? '' : ' checked'}>손님의 질문에 AI로 글을 씁니다${c.apiKey ? '' : ' (키를 넣은 뒤부터)'}</label>
    <details><summary class="more-s">모델과 주소 바꾸기</summary>
      <div class="grid2">${input('llm_model', '모델', s.llm_model, `placeholder="${ai.DEFAULTS.model}"`)}
      ${input('llm_base_url', '주소', s.llm_base_url, `placeholder="${ai.DEFAULTS.baseUrl}"`, '주소를 바꾸면 전에 넣은 키를 지웁니다.')}</div></details>
    <div class="row"><button class="btn btn-primary">저장</button>
      <button class="btn" formaction="/admin/settings/ai/test">저장하고 연결 확인</button></div></form>`,
    '/admin/settings/ai',
  );
}
/** 틀리면 까닭을, 맞으면 빈 글을 돌려줍니다. 주소가 바뀌면 전에 넣은 키를 새 주소로 보내지 않게 지웁니다 */
function keepAi(b) {
  const s = conf();
  const url = line(b.llm_base_url, 200).replace(/\/+$/, '');
  const key = line(b.llm_api_key, 300);
  if (url && !/^https:\/\//.test(url)) return '주소는 https:// 로 시작해야 합니다.';
  if (url !== (s.llm_base_url || '') && !key) s.llm_api_key = '';
  if (key) s.llm_api_key = key;
  const n = (v, base, top) => {
    const x = Math.round(Number(v));
    return x >= 1 ? Math.min(top, x) : base;
  };
  Object.assign(s, {
    llm_base_url: url,
    llm_model: line(b.llm_model, 100),
    ai_off: b.ai_on !== '1',
    ai_day: n(b.ai_day, LIMIT.day, 100000),
    ai_each: n(b.ai_each, LIMIT.each, 1000),
  });
  save();
  return '';
}

/* ── 백업과 비밀번호 ── */
function data(msg, err) {
  const d = db();
  return admin(
    '백업과 비밀번호',
    `${say(msg, err)}<div class="card"><h2 class="card-title">내려받기</h2>
      <p class="muted">답 자료 ${d.items.length}개와 상담 ${d.convs.length}건이 있습니다. 비밀번호와 AI 키, 상담을 이어 보는 주소는 들어가지 않습니다.</p>
    <div class="row">
      <a class="btn btn-primary" href="/admin/backup.json">모두 백업 받기</a><a class="btn" href="/admin/answers.csv">답 자료만 CSV로</a><a class="btn" href="/admin/talks.csv">상담만 CSV로</a></div>
      <p class="hint">답 자료 CSV는 답 자료 화면에서 다시 올릴 수 있습니다.</p></div>
  <form method="POST" action="/admin/settings/password" class="card"><h2 class="card-title">비밀번호 바꾸기</h2>
    <div class="grid3"><div class="field"><label for="old">지금 비밀번호</label>
    <input id="old" type="password" name="old" required autocomplete="current-password"></div>
    <div class="field"><label for="password">새 비밀번호</label>
    <input id="password" type="password" name="password" required minlength="8" autocomplete="new-password"></div>
    <div class="field"><label for="again">한 번 더</label>
    <input id="again" type="password" name="again" required minlength="8" autocomplete="new-password"></div></div>
    <p class="hint">바꾸면 다른 기기에서는 다시 로그인해야 합니다.</p><button class="btn btn-primary">바꾸기</button></form>
  <div class="card"><h2 class="card-title">오래된 상담 지우기</h2>
    <p class="muted">보유 기간이 지난 상담은 개인정보 화면에서 날짜를 정해 한꺼번에 지웁니다.</p><a class="btn" href="/admin/privacy#f-chat">개인정보 화면으로 가기</a></div>`,
    '/admin/settings/data',
  );
}

/* ── 관리자 비밀번호 ── */
const hash = (pw, salt) => crypto.scryptSync(String(pw), salt, 32).toString('hex');
const setPassword = (pw) => {
  const s = conf();
  s.admin_pw_salt = crypto.randomBytes(16).toString('hex');
  s.admin_pw_hash = hash(pw, s.admin_pw_salt);
};

module.exports = {
  use,
  shop,
  saveShop,
  hours,
  saveHours,
  widget,
  saveWidget,
  siteOf,
  aiPage,
  keepAi,
  data,
  hash,
  setPassword,
  aiOn,
};
