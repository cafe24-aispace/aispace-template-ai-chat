/** 화면의 뼈대. 색과 글꼴은 여기의 목록에서만 고르고, 모양은 public/app.css 와 public/talk.css 에 있습니다 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { db } = require('./store');

/* accent 버튼과 강조, tint 안내서 쪽의 바탕, mark 답의 근거에 긋는 형광펜 */
const PALETTES = {
  sea: { name: '바다', accent: '#0d6274', tint: '#e8f0f1', mark: '#fbe676' },
  ink: { name: '잉크 남색', accent: '#2a4a8f', tint: '#e9edf5', mark: '#d9ee7f' },
  brick: { name: '벽돌', accent: '#9a3b22', tint: '#f5edea', mark: '#ffd59b' },
  pine: { name: '솔잎', accent: '#1d6a4c', tint: '#e9f1ec', mark: '#f7e57d' },
  coal: { name: '먹', accent: '#22292c', tint: '#edefee', mark: '#f4e272' },
};
const FONTS = {
  sans: {
    name: '또렷한 고딕체',
    css: '"Pretendard Variable",Pretendard,-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic",sans-serif',
    weight: 720,
    space: '-.035em',
  },
  serif: {
    name: '차분한 명조체',
    css: '"Hahmlet","Apple SD Gothic Neo","Malgun Gothic",serif',
    weight: 560,
    space: '-.045em',
  },
};
const PRETENDARD =
  'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css';
const HAHMLET = 'https://fonts.googleapis.com/css2?family=Hahmlet:wght@400..700&display=swap';

const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const nl2br = (s) => esc(s).replace(/\r?\n/g, '<br>');

/* 파일이 바뀌면 주소의 v 가 바뀌어 브라우저가 새로 받습니다 */
const FILES = ['app.css', 'talk.css', 'ui.js', 'form.js', 'talk.js', 'desk.js', 'items.js', 'missed.js'];
const VER = crypto
  .createHash('sha1')
  .update(
    FILES.map((f) => {
      try {
        return fs.readFileSync(path.join(__dirname, '..', 'public', f));
      } catch {
        return '';
      }
    }).join(''),
  )
  .digest('hex')
  .slice(0, 8);

const paletteOf = (org) => PALETTES[org.palette] || PALETTES.sea;
const favicon = (p) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="${p.accent}"/><path d="M8 10h16M8 22h10" stroke="#fff" stroke-width="2.6"/><path d="M7 16h18" stroke="${p.mark}" stroke-width="5"/></svg>`)}`;

/** 모든 화면의 바깥 틀. css 와 js 에는 public 안의 파일 이름을 넣습니다 */
function layout(title, body, { css = '', cls = '', sheets = ['app.css'], scripts = [], desc = '' } = {}) {
  const org = db().org;
  const p = paletteOf(org);
  const f = FONTS[org.font] || FONTS.sans;
  return `<!DOCTYPE html>
<html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)}</title>${desc ? `<meta name="description" content="${esc(desc)}">` : ''}<link rel="icon" href="${favicon(p)}">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin><link rel="stylesheet" href="${PRETENDARD}">
${
  f === FONTS.serif
    ? `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="${HAHMLET}">\n`
    : ''
}${sheets.map((s) => `<link rel="stylesheet" href="/${s}?v=${VER}">`).join('')}
<style>:root{--accent:${p.accent};--tint:${p.tint};--mark:${p.mark};--display:${f.css};--dw:${f.weight};--ds:${f.space}}${css}</style></head>
<body class="${cls}">${body}${scripts.map((s) => `<script src="/${s}?v=${VER}" defer></script>`).join('')}</body></html>`;
}

const ICON = {
  desk: '<path d="M4 5h16v11H9l-5 4z"/>',
  book: '<path d="M5 4.5h11.5L19 7v12.5H5zM8.5 9h7M8.5 12.5h7M8.5 16h4"/>',
  ask: '<path d="M8.5 9.2a3.6 3.6 0 1 1 5.2 3.2c-1.1.6-1.7 1.2-1.7 2.4M12 18.2v.1"/>',
  cog: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  out: '<path d="M9 5H5v14h14v-4M13 5h6v6M19 5l-8 8"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
};
const icon = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

/** 왼쪽 목록이 있는 관리 화면. counts 는 목록 옆의 숫자입니다 */
function shell(title, main, { active = '', demo = false, counts = {}, scripts = ['form.js'], cls = '' } = {}) {
  const org = db().org;
  const item = (href, name, ic, n) =>
    `<a class="s-l" href="${href}"${active === href ? ' aria-current="page"' : ''}>${icon(ic)}<span>${name}</span><em data-n="${href}">${n || ''}</em></a>`;
  return layout(
    `${title}, ${org.name}`,
    `<a class="skip" href="#main">본문으로 건너뛰기</a>
<div class="app"><header class="bar">
  <button class="ibtn" id="menu" type="button" aria-label="목록 열기" aria-expanded="false">${icon('menu')}</button><b>${esc(title)}</b></header>
<aside class="side" id="side"><a class="org" href="/admin">${esc(org.name)}</a>
  <nav aria-label="관리">${item('/admin', '상담함', 'desk', counts.wait)}
    ${item('/admin/answers', '답 자료', 'book', counts.items)}
    ${item('/admin/missed', '답하지 못한 질문', 'ask', counts.missed)}</nav>
  <div class="s-b"><a class="s-l" href="/" target="_blank" rel="noopener">${icon('out')}<span>상담 창 열기</span></a>
  ${demo ? '<p>예시로 채운 화면입니다. 고친 내용은 이 브라우저에만 남습니다.</p><a class="btn btn-primary btn-block" href="/start">내 것으로 시작하기</a>' : `${item('/admin/settings', '설정', 'cog')}<p><a href="/admin/logout">로그아웃</a></p>`}</div></aside>
<div class="shade" id="shade"></div><main id="main" tabindex="-1">${main}</main></div>`,
    { cls: `has-app ${cls}`, scripts },
  );
}

const TABS = [
  ['/admin/settings', '가게와 말투'],
  ['/admin/settings/hours', '상담 시간'],
  ['/admin/settings/widget', '사이트에 붙이기'],
  ['/admin/privacy', '개인정보'],
  ['/admin/settings/ai', 'AI 연결'],
  ['/admin/settings/data', '백업과 비밀번호'],
];
/** 설정 화면의 틀. 개인정보 모듈도 이 틀을 씁니다 */
let countsNow = () => ({});
const useCounts = (fn) => {
  countsNow = fn;
};
function admin(title, body, active) {
  const tabs = TABS.map(
    ([href, name]) => `<a href="${href}"${href === active ? ' aria-current="page"' : ''}>${name}</a>`,
  ).join('');
  return shell(
    title,
    `<div class="page"><h1>설정</h1><nav class="tabs" aria-label="설정">${tabs}</nav><div class="stack">${body}</div></div>`,
    { active: '/admin/settings', counts: countsNow() },
  );
}

module.exports = { PALETTES, FONTS, esc, nl2br, layout, shell, admin, useCounts, icon, paletteOf, VER };
