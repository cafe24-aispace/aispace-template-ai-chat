/**
 * 개인정보. 방문자의 정보를 받는 양식의 동의 문구, 처리방침, 기록 지우기를 맡는다.
 *
 * 지키는 것
 *   · 처리방침은 페이지(/privacy)만 만들어 준다. 내용은 운영자가 직접 쓴다. 비어 있으면 준비 중이라고 알린다
 *   · 동의 문구는 참고용 샘플을 채워 두되, 운영자가 검토하고 [적용]을 눌러야 접수가 열린다.
 *     그 전에는 폼이 닫혀 있고 서버도 받지 않는다
 *   · 동의 칸은 비어 있는 상태로 보여 주고, 서버에서도 확인한다. 기록마다 동의 시각과 문구 판 번호를 남긴다
 *   · 수집 항목은 폼에서 그대로 읽는다. 항목을 더하면 동의 문구도 같이 바뀌고 새 판이 된다
 *   · 방문자가 적은 글이 AI 모델로 가는 앱이면 방문자와 운영자에게 각각 알린다
 *   · 보유 기간이 지난 기록과 지워 달라는 기록을 지울 수 있다
 */
const { esc, nl2br, layout } = require('./html');
const { db, save } = require('./store');

const AI_GUIDE = 'https://llmrouter.cafe24.com/';
const SAMPLE = 'AI가 작성한 참고용 샘플입니다. 운영자가 직접 검토하고 수정한 뒤 적용해 주세요.';
const AI_NOTICE =
  '입력한 내용은 답을 만들기 위해 해외에 있는 AI 모델 공급자에게 전달될 수 있습니다. 이름, 연락처, 주민등록번호 같은 개인정보는 적지 마세요.';

/* 앱마다 바탕이 밝기도 어둡기도 하다. 바탕과 테두리를 글자색에서 만들어 어느 쪽에서도 동의 문구가 읽히게 한다 */
const CSS = `<style>
.pv{margin-top:var(--s6);padding:var(--s5);border:1px solid color-mix(in srgb,currentColor 28%,transparent);border-radius:var(--r);background:color-mix(in srgb,currentColor 5%,transparent);font-size:14px;line-height:1.65;color:var(--ink)}
.pv dl{margin:0;display:grid;grid-template-columns:84px minmax(0,1fr);gap:var(--s2) var(--s3)}
.pv dt{font-weight:700}.pv dd{margin:0;overflow-wrap:anywhere}
.pv p{margin:var(--s3) 0 0}
.pv .pv-h{margin:0 0 var(--s4);font-weight:700;font-size:15px;color:var(--ink)}
.pv label.pv-ck{display:flex;align-items:center;gap:var(--s3);min-height:44px;margin-top:var(--s3);font-size:14px;font-weight:650;color:var(--ink);cursor:pointer}
.pv input[type=checkbox]{width:20px;height:20px;min-height:0;margin:0;flex:none;accent-color:var(--accent)}
.pv a,.pv-ai a{color:inherit;text-decoration:underline;text-underline-offset:3px}
.pv-ai{margin:var(--s3) 0 0;font-size:13px;line-height:1.6;color:var(--ink-2)}
.pv-sum{cursor:pointer;min-height:44px;display:flex;align-items:center;gap:var(--s2);font-size:14px;font-weight:650;color:var(--ink);list-style:none}
.pv-sum::-webkit-details-marker{display:none}
.pv-sum::before{content:"";width:7px;height:7px;flex:none;border:solid var(--ink-3);border-width:0 2px 2px 0;transform:rotate(-45deg);transition:transform .15s}
details[open]>.pv-sum::before{transform:rotate(45deg)}
.pv-form{margin-top:var(--s5)}
.pv-list{margin:var(--s2) 0 0;padding-left:1.2em;font-size:14px;line-height:1.7;color:var(--ink-2)}
.pv-kv{margin:0 0 var(--s5);display:grid;grid-template-columns:104px minmax(0,1fr);gap:var(--s2) var(--s4);font-size:14px;line-height:1.65}
.pv-kv dt{font-weight:700;color:var(--ink)}.pv-kv dd{margin:0;color:var(--ink-2);overflow-wrap:anywhere}
@media(max-width:520px){.pv dl,.pv-kv{grid-template-columns:1fr;gap:2px}.pv dd,.pv-kv dd{margin-bottom:var(--s3)}}
</style>`;

/** 적힌 시각의 한국 날짜. 새벽에 받은 동의가 전날로 보이지 않게 한다 */
const day = (iso) => {
  const t = Date.parse(iso || '');
  return Number.isFinite(t) ? new Date(t + 9 * 3600000).toISOString().slice(0, 10) : '';
};
const cut = (v, n) =>
  String(v || '')
    .replace(/\r/g, '')
    .trim()
    .slice(0, n);

/**
 * forms: [{ id, name, where, items(): [{label, required}], purpose, keep, refuse, consent, rows(): [], at, drop(fn): 지운 수 }]
 *   consent 가 false 면 동의를 받는 폼이 아니라 글이 쌓이는 화면이다(상담, 만들기 요청)
 * ai: { on(): 키가 있는가, model(): 모델 이름, router(): 카페24 LLM Router 인가, sends: 무엇이 가는지, visitor: 방문자 글이 바로 가는가 }
 * facts: 처리방침을 쓸 때 참고할, 이 앱이 실제로 하는 일
 */
function create({ forms, ai = null, facts = [], admin, css = '' }) {
  const form = (id) => forms.find((f) => f.id === id);
  function state() {
    const d = db();
    d.privacy = d.privacy || {};
    const p = d.privacy;
    p.forms = p.forms || {};
    p.versions = p.versions || {};
    return p;
  }
  const conf = (id) => {
    const f = form(id);
    const c = state().forms[id] || {};
    return {
      purpose: c.purpose || f.purpose,
      keep: c.keep || f.keep,
      extra: c.extra || '',
      applied: c.applied || '',
      items: c.items || '',
    };
  };
  function itemText(f) {
    const it = f.items();
    const need = it.filter((x) => x.required).map((x) => x.label);
    const opt = it.filter((x) => !x.required).map((x) => x.label);
    return [need.length ? `필수: ${need.join(', ')}` : '', opt.length ? `선택: ${opt.join(', ')}` : '']
      .filter(Boolean)
      .join(' / ');
  }
  function parts(id) {
    const f = form(id);
    const c = conf(id);
    return {
      items: itemText(f),
      purpose: c.purpose,
      keep: c.keep,
      refuse: `동의를 거부할 수 있습니다. 거부하면 ${f.refuse}.`,
      extra: c.extra,
    };
  }
  const plain = (t) =>
    [`수집 항목: ${t.items}`, `이용 목적: ${t.purpose}`, `보유 및 이용 기간: ${t.keep}`, t.refuse, t.extra]
      .filter(Boolean)
      .join('\n');

  /** 지금 문구의 판 번호. 문구가 달라졌으면 새 판으로 적어 둔다 */
  function version(id) {
    const p = state();
    const list = (p.versions[id] = p.versions[id] || []);
    const text = plain(parts(id));
    const last = list[list.length - 1];
    if (last && last.text === text) return last.v;
    const v = (last ? last.v : 0) + 1;
    list.push({ v, at: new Date().toISOString(), text });
    return v;
  }

  /* ── 방문자 화면 ── */
  /** 폼 아래에 넣는 동의 칸과 보내기 버튼. 적용 전이면 닫혀 있다고 알리고 버튼을 내지 않는다 */
  function box(id, submit) {
    const f = form(id);
    if (!conf(id).applied) {
      return `${CSS}<div class="pv" role="note"><p class="pv-h">아직 접수를 시작하지 않았습니다</p>
        <p>운영자가 개인정보 동의 문구를 확인하면 접수가 열립니다.</p>
        <p>운영자라면 <a href="/admin/privacy">관리 화면의 개인정보 메뉴</a>에서 문구를 확인하고 적용해 주세요.</p></div>`;
    }
    const t = parts(id);
    return `${CSS}<div class="pv">
      <p class="pv-h">개인정보 수집 및 이용 동의 (필수)</p>
      <dl><dt>수집 항목</dt><dd>${esc(t.items)}</dd><dt>이용 목적</dt><dd>${esc(t.purpose)}</dd>
        <dt>보유 기간</dt><dd>${esc(t.keep)}</dd></dl>
      <p>${esc(t.refuse)}</p>${t.extra ? `<p>${nl2br(t.extra)}</p>` : ''}
      <label class="pv-ck" for="pv-${esc(f.id)}"><input type="checkbox" id="pv-${esc(f.id)}" name="privacy_agree" value="1" required>
        <span>위 내용을 확인했고 동의합니다</span></label>
      <p style="margin-top:0"><a href="/privacy" target="_blank" rel="noopener">개인정보 처리방침 보기</a></p>
    </div>${submit}`;
  }
  /** 접수가 열려 있는가. 닫혀 있으면 폼 대신 box() 의 안내만 보인다 */
  const open = (id) => Boolean(conf(id).applied);
  /** 서버 확인. 받아도 되면 '', 아니면 이유 */
  function refuse(id, body) {
    if (!conf(id).applied) return '아직 접수를 시작하지 않았습니다. 운영자가 확인한 뒤 다시 이용해 주세요.';
    if (String((body || {}).privacy_agree || '') !== '1') return '개인정보 수집 및 이용에 동의해야 접수할 수 있습니다.';
    return '';
  }
  /** 기록에 붙이는 동의 표시 */
  const stamp = (id) => ({ privacy_at: new Date().toISOString(), privacy_v: version(id) });
  /** 방문자 글이 AI 로 가는 화면의 안내 */
  function aiNotice() {
    if (!ai || !ai.visitor) return '';
    const text = ai.on() ? state().ai_notice || AI_NOTICE : '이름, 연락처, 주민등록번호 같은 개인정보는 적지 마세요.';
    return `${CSS}<p class="pv-ai">${nl2br(text)} <a href="/privacy" target="_blank" rel="noopener">개인정보 처리방침</a></p>`;
  }
  const footLink = () =>
    '<a href="/privacy" style="color:inherit;text-decoration:underline;text-underline-offset:3px">개인정보 처리방침</a>';

  function pagePolicy() {
    const p = state();
    return layout(
      '개인정보 처리방침',
      `<main class="section"><div class="wrap" style="max-width:760px">
      <p><a href="/">← 처음으로</a></p>
      <div class="card" style="margin-top:var(--s4)"><h1 class="card-title">개인정보 처리방침</h1>
        ${
          p.policy
            ? `<div style="line-height:1.8;overflow-wrap:anywhere">${nl2br(p.policy)}</div>
          <p class="hint" style="margin-top:var(--s6)">${esc(day(p.policy_at))} 수정</p>`
            : '<p class="muted">개인정보 처리방침을 준비하고 있습니다. 궁금한 점은 운영자에게 문의해 주세요.</p>'
        }
      </div></div></main>`,
      { css },
    );
  }

  /* ── 관리 화면 ── */
  const waiting = () => forms.filter((f) => f.consent && !conf(f.id).applied);
  const moved = (f) => {
    const c = conf(f.id);
    return Boolean(f.consent && c.applied && c.items && c.items !== itemText(f));
  };
  /** 관리 첫 화면에 붙이는 알림. 할 일이 없으면 빈 글 */
  function alert() {
    const w = waiting();
    const out = [];
    if (w.length)
      out.push(`<div class="note note-warn"><strong>${esc(w.map((f) => f.name).join(', '))} 접수가 아직 닫혀 있습니다.</strong>
      개인정보 동의 문구를 검토하고 적용하면 열립니다. <a href="/admin/privacy">동의 문구 확인하기</a></div>`);
    else if (!state().policy)
      out.push(`<div class="note note-warn"><strong>개인정보 처리방침이 비어 있습니다.</strong>
      방문자 정보를 받는 사이트는 처리방침을 공개해야 합니다. <a href="/admin/privacy#policy">처리방침 쓰기</a></div>`);
    return out.join('');
  }
  /** 정보가 모이는 관리 화면 옆에 붙이는 안내: 무엇을, 왜, 언제까지 */
  function tip(id) {
    const f = form(id);
    const t = parts(id);
    return `${CSS}<details><summary class="pv-sum">${esc(f.name)}에서 받는 개인정보 안내</summary>
      <dl class="pv-kv"><dt>수집 항목</dt><dd>${esc(t.items)}</dd><dt>이용 목적</dt><dd>${esc(t.purpose)}</dd>
      <dt>보유 기간</dt><dd>${esc(t.keep)}</dd></dl>
      <p class="hint">항목은 꼭 필요한 것만 받고, 보유 기간이 지나면 지워 주세요. <a href="/admin/privacy">개인정보 메뉴에서 바꾸기</a></p></details>`;
  }
  /** 운영자에게 알리는 국외 이전 안내 */
  function aiGuide() {
    if (!ai) return '';
    const router = ai.router();
    const auto = router && /auto/i.test(ai.model() || '');
    return `${CSS}<div class="note note-warn"><strong>AI를 켜면 ${esc(ai.sends)} 해외에 있는 AI 모델 공급자에게 전달될 수 있습니다.</strong>
      <p style="margin:var(--s2) 0 0">그 안에 방문자의 개인정보가 들어 있으면 개인정보 국외 이전에 해당할 수 있습니다. 아래 항목을 확인해 처리방침에 적고, 필요하면 방문자 동의를 받아 주세요.</p>
      <ul class="pv-list"><li>이전받는 업체와 연락처</li><li>이전되는 국가</li><li>이전되는 개인정보 항목</li><li>이전 시기와 방법</li><li>이용 목적</li><li>보유 및 이용 기간</li></ul>
      <p style="margin:var(--s3) 0 0">${
        auto
          ? '지금 모델은 자동 선택이라 요청마다 모델과 공급자가 달라질 수 있습니다. 공급자를 하나로 정하려면 설정의 AI 연결에서 모델을 지정해 주세요.'
          : `지금 모델은 ${esc(ai.model() || '기본값')}입니다. 모델을 바꾸면 이전받는 업체도 달라질 수 있습니다.`
      }
      ${router ? `<a href="${AI_GUIDE}" target="_blank" rel="noopener">AI 공급자 상세 안내</a>` : '연결한 AI 서비스의 개인정보 안내에서 위 항목을 확인해 주세요.'}</p></div>`;
  }
  /** 기록 하나 지우기 버튼 */
  const dropButton = (id, rec, back) => `<form method="POST" action="/admin/privacy/drop"
    data-ask="이 기록을 지울까요? 되돌릴 수 없습니다."><input type="hidden" name="form" value="${esc(id)}">
    <input type="hidden" name="rec" value="${esc(rec)}"><input type="hidden" name="back" value="${esc(back)}">
    <button class="btn btn-sm btn-danger" type="submit">기록 지우기</button></form>`;
  const agreedText = (rec) =>
    rec.privacy_at ? `${day(rec.privacy_at)} 동의, 문구 ${rec.privacy_v}판` : '동의 기록 없음';

  function pageAdmin(msg, err) {
    const p = state();
    const card = (f) => {
      const c = conf(f.id);
      const rows = f.rows();
      const oldest = rows
        .map((x) => day(x[f.at]))
        .filter(Boolean)
        .sort()[0];
      const log = [...(p.versions[f.id] || [])].reverse();
      const k = esc(f.id);
      return `<div class="card" id="f-${k}">
      <div class="row" style="justify-content:space-between;margin-bottom:var(--s4)">
        <h2 class="card-title" style="margin:0">${esc(f.name)}</h2>
        ${f.consent ? (c.applied ? `<span class="pill pill-confirmed">${esc(day(c.applied))} 적용</span>` : '<span class="pill pill-pending">검토 전, 접수 닫힘</span>') : ''}
      </div>
      ${moved(f) ? '<div class="note note-warn" style="margin-bottom:var(--s4)"><strong>수집 항목이 바뀌었습니다.</strong> 동의 문구에는 새 항목이 이미 들어가 있습니다. 이용 목적과 보유 기간이 맞는지 확인하고 다시 적용해 주세요.</div>' : ''}
      <dl class="pv-kv"><dt>받는 화면</dt><dd>${esc(f.where)}</dd><dt>수집 항목</dt><dd>${esc(itemText(f))}</dd>
        ${f.consent ? '' : `<dt>이용 목적</dt><dd>${esc(c.purpose)}</dd><dt>보유 기간</dt><dd>${esc(c.keep)}</dd>`}
        <dt>보관 중</dt><dd>${rows.length}건${oldest ? `, 가장 오래된 기록 ${esc(oldest)}` : ''}</dd></dl>
      ${
        f.consent
          ? `<div class="note note-warn"><strong>${SAMPLE}</strong>
          실제로 하는 일과 다르면 고쳐야 합니다.</div>
        <form class="pv-form" method="POST" action="/admin/privacy/apply"><input type="hidden" name="form" value="${k}">
          <div class="field"><label for="pu-${k}">이용 목적</label><input id="pu-${k}" name="purpose" required maxlength="300" value="${esc(c.purpose)}">
            <div class="hint">받은 정보를 실제로 쓰는 일만 적습니다. 광고 문자나 메일을 보내려면 따로 동의를 받아야 합니다.</div></div>
          <div class="field"><label for="ke-${k}">보유 및 이용 기간</label><input id="ke-${k}" name="keep" required maxlength="200" value="${esc(c.keep)}">
            <div class="hint">끝나는 때가 분명해야 합니다. 이 기간이 지나면 아래에서 기록을 지워 주세요.</div></div>
          <div class="field"><label for="ex-${k}">더 알릴 내용 (선택)</label><textarea id="ex-${k}" name="extra" maxlength="1000" rows="3">${esc(c.extra)}</textarea></div>
          <p class="hint">방문자에게는 위 내용 뒤에 “${esc(parts(f.id).refuse)}”가 함께 보입니다.</p>
          <div style="margin-top:var(--s5)"><button class="btn btn-primary">${c.applied ? '검토했고 이 문구로 바꿉니다' : '검토했고 이 문구로 접수를 엽니다'}</button></div>
        </form>`
          : ''
      }
      <details style="margin-top:var(--s4)"><summary class="pv-sum">보유 기간이 지난 기록 지우기</summary>
        <form method="POST" action="/admin/privacy/purge"><input type="hidden" name="form" value="${k}">
          <div class="field"><label for="be-${k}">이 날짜보다 먼저 들어온 기록을 지웁니다</label><input id="be-${k}" type="date" name="before" required></div>
          <div class="field"><label><input type="checkbox" name="sure" value="1" required style="width:auto;min-height:auto;margin-right:var(--s2)">되돌릴 수 없다는 점을 확인했습니다</label></div>
          <div style="margin-top:var(--s4)"><button class="btn btn-danger">지우기</button></div></form></details>
      ${
        log.length
          ? `<details><summary class="pv-sum">동의 문구 이력 ${log.length}판</summary>${log
              .map(
                (x) => `<div style="padding:var(--s3) 0;border-top:1px solid var(--line-2);font-size:14px">
        <b>${x.v}판</b> <span class="muted">${esc(day(x.at))}</span><div class="muted" style="white-space:pre-wrap">${esc(x.text)}</div></div>`,
              )
              .join('')}</details>`
          : ''
      }
    </div>`;
    };
    return admin(
      '개인정보',
      `${CSS}
    ${msg ? `<div class="note note-ok">${esc(msg)}</div>` : ''}${err ? `<div class="note note-stop">${esc(err)}</div>` : ''}
    ${forms.map(card).join('')}
    ${
      ai
        ? `<div class="card" id="ai"><h2 class="card-title">AI로 보내는 정보</h2>
      <p class="muted" style="font-size:14px;margin-bottom:var(--s4)">${ai.on() ? 'AI가 켜져 있습니다.' : 'AI 키를 넣지 않아 지금은 AI 모델로 보내는 정보가 없습니다. 키를 넣기 전에 아래 내용을 확인해 주세요.'}</p>
      ${aiGuide()}
      ${
        ai.visitor
          ? `<form method="POST" action="/admin/privacy/ai" style="margin-top:var(--s5)">
        <div class="field"><label for="ain">입력창 아래에 보이는 안내 문구</label>
          <textarea id="ain" name="ai_notice" maxlength="600" rows="3">${esc(p.ai_notice || AI_NOTICE)}</textarea>
          <div class="hint">${SAMPLE} 비워 두면 샘플 문구가 보입니다.</div></div>
        <div style="margin-top:var(--s4)"><button class="btn btn-primary">안내 문구 저장</button></div></form>`
          : ''
      }</div>`
        : ''
    }
    <div class="card" id="policy"><h2 class="card-title">개인정보 처리방침</h2>
      <p class="muted" style="font-size:14px;margin-bottom:var(--s4)">이 앱은 처리방침을 보여 줄 페이지(<a href="/privacy" target="_blank" rel="noopener">/privacy</a>)만 만들어 드립니다. 내용은 운영자가 직접 써 주세요.</p>
      <details><summary class="pv-sum">처리방침에 들어가야 하는 내용</summary><ul class="pv-list">
        <li>처리 목적, 수집 항목, 처리 및 보유 기간</li><li>파기 절차와 방법</li><li>제3자 제공과 처리 위탁(호스팅 업체 등)</li>
        <li>국외 이전(AI를 켰다면)</li><li>정보주체의 권리와 행사 방법</li><li>쿠키처럼 자동으로 모으는 것과 거부 방법</li>
        <li>개인정보 보호책임자의 이름과 연락처</li></ul></details>
      ${facts.length ? `<details><summary class="pv-sum">이 앱이 실제로 하는 일</summary><ul class="pv-list">${facts.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
      <form class="pv-form" method="POST" action="/admin/privacy/policy"><div class="field"><label for="pol">처리방침 내용</label>
        <textarea id="pol" name="policy" rows="14" maxlength="60000" placeholder="여기에 처리방침을 붙여 넣거나 직접 써 주세요.">${esc(p.policy || '')}</textarea></div>
        <div style="margin-top:var(--s4)"><button class="btn btn-primary">처리방침 저장</button></div></form></div>`,
      '/admin/privacy',
    );
  }

  /** 관리 요청 처리. 로그인과 요청 출처 확인은 부르는 쪽이 먼저 한다. 화면(HTML) 또는 {to: 주소}, 해당 없으면 null */
  function handle(method, path, b) {
    if (path === '/admin/privacy' && method === 'GET') return pageAdmin();
    if (method !== 'POST' || !path.startsWith('/admin/privacy/')) return null;
    const what = path.slice('/admin/privacy/'.length);
    const p = state();
    if (what === 'policy') {
      p.policy = cut(b.policy, 60000);
      p.policy_at = new Date().toISOString();
      save();
      return pageAdmin(p.policy ? '처리방침을 저장했습니다.' : '처리방침을 비웠습니다.');
    }
    if (what === 'ai') {
      p.ai_notice = cut(b.ai_notice, 600);
      save();
      return pageAdmin('안내 문구를 저장했습니다.');
    }
    const f = form(String(b.form || ''));
    if (!f) return pageAdmin('', '어느 화면인지 알 수 없습니다. 다시 시도해 주세요.');
    if (what === 'apply' && f.consent) {
      const purpose = cut(b.purpose, 300);
      const keep = cut(b.keep, 200);
      if (!purpose || !keep) return pageAdmin('', '이용 목적과 보유 기간을 적어 주세요.');
      p.forms[f.id] = {
        purpose,
        keep,
        extra: cut(b.extra, 1000),
        applied: new Date().toISOString(),
        items: itemText(f),
      };
      version(f.id);
      save();
      return pageAdmin(`${f.name} 동의 문구를 적용했습니다. 접수가 열려 있습니다.`);
    }
    if (what === 'purge') {
      const before = String(b.before || '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(before) || b.sure !== '1')
        return pageAdmin('', '날짜를 고르고 확인 칸에 표시해 주세요.');
      const n = f.drop((x) => Boolean(day(x[f.at])) && day(x[f.at]) < before);
      save();
      return pageAdmin(`${f.name} 기록 ${n}건을 지웠습니다.`);
    }
    if (what === 'drop') {
      const n = f.drop((x) => String(x.id) === String(b.rec));
      save();
      const back = /^\/admin(\/[\w/-]*)?$/.test(String(b.back || '')) ? b.back : '/admin';
      return n ? { to: back } : pageAdmin('', '그 기록을 찾지 못했습니다.');
    }
    return null;
  }

  return {
    box,
    open,
    refuse,
    stamp,
    aiNotice,
    footLink,
    pagePolicy,
    alert,
    tip,
    aiGuide,
    dropButton,
    agreedText,
    handle,
  };
}

module.exports = { create, SAMPLE, AI_NOTICE, AI_GUIDE };
