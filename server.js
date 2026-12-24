/**
 * AI 상담, 카페24 AI SPACE 템플릿
 *
 *   lib/answer.js  질문 하나에 답 만들기      lib/search.js  자료에서 찾기   lib/words.js  같은 뜻의 말
 *   lib/desk.js    상담의 규칙과 상태         lib/items.js   답 자료         lib/missed.js 답하지 못한 질문
 *   lib/hours.js   상담 시간                  lib/message.js 손님에게 보낼 문자
 *   lib/pages.js   상담 창, 로그인, 처음 준비  lib/settings.js 설정 화면     lib/html.js   화면 틀과 색
 *   lib/seed.js    예시와 세 가지 구성         lib/demo.js    관리자를 정하기 전의 예시 화면
 *   public/        talk 상담 창, desk 상담함, items 답 자료, missed 답하지 못한 질문, widget 다른 사이트에 붙는 버튼
 *
 * Node 20 내장 모듈만 쓰고, 반드시 넣어야 하는 환경변수는 없습니다. 데이터는 /app/user_data 아래 파일 하나에 저장합니다.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { db, save, info } = require('./lib/store');
const tour = require('./lib/tour');
const seed = require('./lib/seed');
const H = require('./lib/html');
const pages = require('./lib/pages');
const settings = require('./lib/settings');
const items = require('./lib/items');
const desk = require('./lib/desk');
const missed = require('./lib/missed');
const answer = require('./lib/answer');
const message = require('./lib/message');
const demo = require('./lib/demo');
const hours = require('./lib/hours');
const { sections, find } = require('./lib/search');
const ai = require('./lib/ai');

const PORT = process.env.PORT || 3000;
const conf = () => db().settings;
if (!conf().secret) {
  conf().secret = crypto.randomBytes(32).toString('hex');
  save();
} /* 다시 켜져도 로그인이 풀리지 않게 저장해 둡니다 */
const claimed = () => Boolean(conf().admin_pw_hash); /* 관리자 비밀번호를 정했는가 */
const started = () => Boolean(conf().started); /* 예시를 내 것으로 바꿨는가 */

/* ── 개인정보: 상담 창에서 이름과 연락처, 상담 글을 받는다 ── */
const wipeContact = (c) => {
  for (const k of ['privacy_at', 'privacy_v', 'contact_at']) delete c[k];
  Object.assign(c, { name: '', phone: '', told: [] });
};
const privacy = require('./lib/privacy').create({
  admin: H.admin,
  forms: [
    {
      id: 'leave',
      name: '연락처 남기기',
      where: '상담 창에서 담당자에게 남긴 뒤 나오는 양식',
      consent: true,
      at: 'contact_at',
      items: () => [
        { label: '이름', required: true },
        { label: '연락처', required: true },
      ],
      purpose: '문의한 내용의 확인과 답변 연락',
      keep: '답변을 마친 날부터 3개월',
      refuse: '연락처를 남길 수 없지만, 답은 상담 창에서 그대로 볼 수 있습니다',
      rows: () => db().convs.filter((c) => c.phone),
      drop: (fn) => {
        const list = db().convs.filter((c) => c.phone && fn(c));
        list.forEach(wipeContact);
        db().rev += 1;
        return list.length;
      },
    },
    {
      id: 'chat',
      name: '상담 글',
      where: '상담 창',
      consent: false,
      at: 'up',
      items: () => [{ label: '손님이 적은 글', required: true }, { label: '보고 있던 화면의 주소' }],
      purpose: '질문에 답하고 답 자료를 보완',
      keep: '마지막 상담부터 6개월',
      refuse: '',
      rows: () => db().convs,
      drop: (fn) => {
        const n = desk.drop(db(), fn);
        db().rev += 1;
        return n;
      },
    },
  ],
  ai: {
    on: () => answer.aiOn(),
    model: () => ai.resolveConfig(conf()).model,
    router: () => ai.isCafe24Router(ai.resolveConfig(conf())),
    visitor: true,
    sends: '손님이 적은 질문과 바로 앞의 대화, 찾은 답 자료가',
  },
  facts: [
    '상담 글과 연락처는 이 앱이 올라간 AI SPACE 공간의 데이터 파일에 저장합니다.',
    '손님의 브라우저에는 상담을 이어서 보기 위한 값 하나를 적어 둡니다. 손님 화면에서는 쿠키를 쓰지 않고, 쿠키는 관리자 로그인에만 씁니다.',
    '다른 사이트에 붙인 창에서는 손님이 보고 있던 화면의 주소를 함께 적습니다. 주소 뒤에 붙는 값은 떼어 냅니다.',
    '접속 주소는 너무 잦은 요청을 막는 데만 쓰고 저장하지 않습니다.',
    '글꼴은 jsDelivr 와 Google Fonts 에서 불러옵니다. 이때 접속 정보가 그 서비스에 전달됩니다.',
  ],
});
pages.use(privacy);
settings.use(privacy);

/* ── 요청과 응답 ── */
const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com; font-src https://cdn.jsdelivr.net https://fonts.gstatic.com; img-src 'self' data:; base-uri 'none'; form-action 'self'; object-src 'none'; frame-ancestors ";
/** frame 은 이 화면을 iframe 으로 열 수 있는 곳입니다. 넣지 않으면 어디에서도 열 수 없습니다 */
function html(res, body, code = 200, frame = "'none'") {
  const h = {
    'Content-Type': 'text/html; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': CSP + frame,
  };
  if (frame === "'none'") h['X-Frame-Options'] = 'DENY';
  res.writeHead(code, h);
  res.end(body);
}
const go = (res, to, more = {}) => {
  res.writeHead(303, { Location: to, ...more });
  res.end();
};
const json = (res, o, code = 200) => {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(o));
};
const file = (res, type, name, body) => {
  res.writeHead(200, {
    'Content-Type': `${type}; charset=utf-8`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    'Content-Disposition': `attachment; filename="${name}"`,
  });
  res.end(body);
};

const raw = (req, max) =>
  new Promise((ok, no) => {
    const list = [];
    let n = 0;
    req.on('data', (c) => {
      n += c.length;
      if (n > max) {
        no(Object.assign(new Error('너무 큽니다'), { big: true }));
        req.destroy();
      } else list.push(c);
    });
    req.on('end', () => ok(Buffer.concat(list)));
    req.on('error', no);
  });
const readForm = async (req) => Object.fromEntries(new URLSearchParams((await raw(req, 3e5)).toString('utf8')));
/** 보낸 JSON. 읽지 못하면 null */
async function readJson(req) {
  try {
    const o = JSON.parse((await raw(req, 1024 * 1024)).toString('utf8'));
    return o && typeof o === 'object' && !Array.isArray(o) ? o : null;
  } catch (e) {
    if (e.big) throw e;
    return null;
  }
}
const cookies = (req) =>
  Object.fromEntries(
    (req.headers.cookie || '').split(';').map((c) => {
      const i = c.indexOf('=');
      return i < 0 ? ['', ''] : [c.slice(0, i).trim(), c.slice(i + 1)];
    }),
  );
const host = (req) => String(req.headers['x-forwarded-host'] || req.headers.host || '');
const isHttps = (req) =>
  String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim() === 'https';
const origin = (req) => `${isHttps(req) ? 'https' : 'http'}://${host(req).replace(/[^\w.:[\]-]/g, '')}`;
const sameOrigin = (req) => {
  try {
    return new URL(req.headers.origin).host === host(req);
  } catch {
    return false;
  }
};
const ipOf = (req) =>
  String(
    req.headers['x-real-ip'] ||
      String(req.headers['x-forwarded-for'] || '')
        .split(',')
        .pop() ||
      req.socket.remoteAddress ||
      '',
  ).trim();

/* 같은 곳에서 너무 자주 보내면 잠시 막습니다 */
const counts = new Map();
function often(key, max, ms) {
  const t = Date.now();
  const c = counts.get(key);
  if (counts.size > 5000) counts.clear();
  if (!c || c.until < t) {
    counts.set(key, { n: 1, until: t + ms });
    return false;
  }
  c.n += 1;
  return c.n > max;
}
const MIN = 60000;

/* ── 로그인 ── */
const same = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
const sign = (v) =>
  crypto
    .createHmac('sha256', conf().secret)
    .update(`${v}.${conf().admin_pw_hash}`)
    .digest('hex'); /* 비밀번호를 바꾸면 전에 로그인한 곳은 모두 풀립니다 */
const isAdmin = (req) => {
  const [exp, mac] = String(cookies(req).sid || '').split('.');
  return Boolean(claimed() && exp && mac && same(sign(exp), mac) && Number(exp) > Date.now());
};
/** 로그인한 것으로 하고 쿠키를 만듭니다. 문자에 넣을 우리 주소도 이때 적어 둡니다 */
function enter(req) {
  if (conf().base_url !== origin(req)) {
    conf().base_url = origin(req);
    save();
  }
  const exp = String(Date.now() + 14 * 86400000);
  return {
    'Set-Cookie': `sid=${exp}.${sign(exp)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=1209600${isHttps(req) ? '; Secure' : ''}`,
  };
}
async function login(req, res) {
  const b = await readForm(req);
  const key = `login ${ipOf(req)}`;
  const c = counts.get(key);
  if (!sameOrigin(req)) return html(res, pages.login('새로고침한 뒤 다시 해 주세요.'), 403);
  if (c && c.until > Date.now() && c.n >= 5)
    return html(res, pages.login('여러 번 틀려서 잠시 막았습니다. 10분 뒤에 다시 해 주세요.'), 429);
  if (!same(settings.hash(b.password || '', conf().admin_pw_salt), conf().admin_pw_hash)) {
    often(key, 5, 10 * MIN);
    return html(res, pages.login('비밀번호가 맞지 않습니다.'), 401);
  }
  counts.delete(key);
  return go(res, started() ? '/admin' : '/start', enter(req));
}

/** 처음 준비: 예시를 내 것으로 바꿉니다 */
function begin(req, res, b) {
  const d = db();
  const had = claimed();
  const bad = (m, code = 400) => html(res, pages.start(b, m, had), code);
  const kind = seed.KINDS[b.kind] ? b.kind : '';
  const name = items.line(b.org, 40);
  if (!kind) return bad('어디에서 쓰시는지 골라 주세요.');
  if (!name) return bad('가게나 회사 이름을 적어 주세요.');
  if (!had) {
    if (String(b.password || '').length < 8) return bad('비밀번호는 여덟 글자 이상으로 정해 주세요.');
    if (b.password !== b.again) return bad('두 번 넣은 비밀번호가 서로 다릅니다.');
  }
  const was = seed.KINDS[d.kind].org;
  const mine = {}; /* 올릴 때 미리 답해 둔 값은 그대로 둡니다 */
  for (const k of ['role', 'tone', 'greeting']) if (d.org[k] !== was[k]) mine[k] = d.org[k];
  const list = b.fill === 'empty' ? [] : seed.items(kind, true);
  Object.assign(d, {
    kind,
    cats: [...seed.KINDS[kind].cats],
    items: list,
    iid: list.length,
    convs: [],
    cid: 0,
    misses: [],
    mid: 0,
    rev: (d.rev || 0) + 1,
    org: {
      ...seed.org(kind),
      ...mine,
      name,
      staff: `${name} 담당자`.slice(0, 30),
      phone: items.line(b.phone, 20),
      palette: H.PALETTES[b.palette] ? b.palette : seed.KINDS[kind].org.palette,
    },
  });
  if (!had) settings.setPassword(b.password);
  conf().started = new Date().toISOString();
  demo.clear();
  save();
  return go(res, '/admin/answers', enter(req));
}

/* ── 데이터 고르기: 관리자를 정하기 전에는 방문자마다 자기 몫의 예시를 쓴다 ── */
function world(req, res, write = false) {
  if (started()) return db();
  const key = cookies(req).demo || '';
  if (!write) return demo.look(key);
  const r = demo.open(key);
  if (r.key !== key)
    res.setHeader(
      'Set-Cookie',
      `demo=${r.key}; HttpOnly; SameSite=Lax; Path=/; Max-Age=10800${isHttps(req) ? '; Secure' : ''}`,
    );
  return r.d;
}
/** 바뀐 것을 저장합니다. 예시 화면에서 바꾼 것은 파일에 쓰지 않습니다 */
const commit = (d) => {
  d.rev = (d.rev || 0) + 1;
  if (d === db()) save();
};

/* 상담함을 열어 둔 사람이 있는지. 손님에게 "지금 상담함을 열어 두고 있다"고 말할 때만 씁니다 */
const watched = new WeakMap();
const watching = (d) => Date.now() - (watched.get(d) || 0) < 40000;

/* ── 손님 쪽 요청 ── */
const seen = (d, c, after = 0) => ({
  token: c.token,
  msgs: c.msgs.filter((m) => m.id > after).map(desk.guestMsg),
  want: c.want,
  staff: c.staff,
  contact: Boolean(c.phone),
  watching: watching(d),
  hours: hours.status(d.org),
});
async function guest(req, res, m, p, qs) {
  const no = (error, code = 400) => json(res, { error }, code);
  const book = /^\/api\/book\/(\d+)$/.exec(p);
  if (book && m === 'GET') {
    const d = world(req, res);
    const x = items.itemOf(d, book[1]);
    if (!x || !items.live(d).includes(x)) return no('지금은 없는 자료입니다.', 404);
    return json(res, { id: x.id, type: x.type, title: x.title, cat: x.cat, up: x.up, parts: sections(x) });
  }
  const at = /^\/api\/talk(?:\/([0-9a-f]{32})(?:\/(person|wrong|contact|delete))?)?$/.exec(p);
  if (!at) return no('없는 주소입니다.', 404);
  const [, token, act] = at;
  if (m === 'GET') {
    const d = world(req, res);
    const c = desk.byToken(d, token);
    return c && !act ? json(res, seen(d, c, Number(qs.get('after')) || 0)) : no('없는 상담입니다.', 404);
  }
  if (m !== 'POST') return no('없는 주소입니다.', 405);
  if (!sameOrigin(req)) return no('요청이 온 곳을 확인하지 못했습니다. 새로고침한 뒤 다시 해 주세요.', 403);
  const b = await readJson(req);
  if (!b) return no('보낸 내용을 읽지 못했습니다.');
  if (b.website)
    return json(res, { token: '', msgs: [], hours: {} }); /* 사람에게 보이지 않는 칸을 채운 것은 받지 않습니다 */
  const ip = ipOf(req);
  if (often(`talk ${ip}`, 40, 5 * MIN)) return no('질문이 너무 잦습니다. 잠시 뒤에 다시 적어 주세요.', 429);
  const d = world(req, res, true);

  if (!token) {
    /* 첫 질문 */
    if (!items.clip(b.text, desk.MAX.text) && !items.itemOf(d, b.pick)) return no('궁금한 것을 적어 주세요.');
    if (often(`new ${ip}`, 30, 60 * MIN)) return no('새 상담을 너무 많이 열었습니다. 잠시 뒤에 다시 해 주세요.', 429);
    const c = desk.create(d, b.from);
    const r = await desk.ask(d, c, b, ip);
    commit(d);
    return r.error ? no(r.error) : json(res, seen(d, c));
  }
  const c = desk.byToken(d, token);
  if (!c) return no('없는 상담입니다.', 404);
  const after = Number(b.after) || 0;
  if (act === 'delete') {
    desk.drop(d, (x) => x === c);
    commit(d);
    return json(res, { ok: true });
  }
  let r;
  if (act === 'person') r = desk.person(d, c, watching(d));
  else if (act === 'wrong') r = desk.wrong(d, c, b.msg);
  else if (act === 'contact') {
    const why = privacy.refuse('leave', b);
    r = why ? { error: why } : desk.contact(d, c, b, privacy.stamp('leave'));
  } else r = await desk.ask(d, c, b, ip);
  if (r.gone) return no('없는 상담입니다.', 404);
  if (r.error) return no(r.error);
  commit(d);
  return json(res, seen(d, c, after));
}

/* ── 관리 화면이 부르는 곳 ── */
const itemView = (x) => ({
  id: x.id,
  type: x.type,
  cat: x.cat,
  title: x.title,
  alts: x.alts,
  body: x.body,
  on: x.on,
  check: x.check,
  used: x.used,
  up: x.up,
});
const talkView = (d, c) => ({ ...desk.full(c), drafts: message.drafts(c, d.org) });
/** 왼쪽 목록에 붙는 숫자 */
const sums = (d) => ({ wait: d.convs.filter((c) => c.want).length, items: d.items.length, missed: missed.total(d) });
H.useCounts(() => sums(db()));

async function manage(req, res, m, p, qs) {
  const no = (error, code = 400) => json(res, { error }, code);
  if (m === 'GET') {
    const d = world(req, res);
    if (p === '/api/desk') {
      if (qs.get('eye') === '1') watched.set(d, Date.now()); /* 화면을 보고 있을 때만 */
      if (Number(qs.get('rev')) === d.rev) return json(res, { same: true, rev: d.rev });
      const list = [...d.convs]
        .sort((a, b) => b.up.localeCompare(a.up))
        .slice(0, 500)
        .map(desk.row);
      return json(res, { rev: d.rev, list, stats: desk.stats(d), counts: sums(d), hours: hours.status(d.org) });
    }
    const one = /^\/api\/desk\/(\d+)$/.exec(p);
    if (one) {
      const c = desk.byId(d, one[1]);
      return c ? json(res, talkView(d, c)) : no('없는 상담입니다.', 404);
    }
    if (p === '/api/answers') return json(res, { list: d.items.map(itemView), cats: items.cats(d), counts: sums(d) });
    if (p === '/api/missed')
      return json(res, {
        list: missed.groups(d),
        cats: items.cats(d),
        titles: d.items.map((x) => ({ id: x.id, title: x.title })),
        counts: sums(d),
      });
    return no('없는 주소입니다.', 404);
  }
  if (m !== 'POST') return no('없는 주소입니다.', 405);
  if (!sameOrigin(req)) return no('요청이 온 곳을 확인하지 못했습니다. 새로고침한 뒤 다시 해 주세요.', 403);
  if (!started() && often(`demo ${ipOf(req)}`, 200, 10 * MIN)) return no('잠시 뒤에 다시 해 주세요.', 429);
  if (p === '/api/answers/read') {
    let buf;
    try {
      buf = await raw(req, 1024 * 1024);
    } catch {
      return no('파일은 1MB까지 올릴 수 있습니다.', 413);
    }
    const r = items.read(String(qs.get('name') || ''), buf);
    return r.error ? no(r.error) : json(res, r);
  }
  const b = await readJson(req);
  if (!b) return no('보낸 내용을 읽지 못했습니다.');
  const d = world(req, res, true);
  const done = (r, more = () => ({})) => {
    if (r.error) return no(r.error);
    commit(d);
    return json(res, { ok: true, ...more(r), counts: sums(d) });
  };

  if (p === '/api/try') {
    const q = items.clip(b.q, desk.MAX.text);
    if (!q) return no('질문을 적어 주세요.');
    return json(res, await answer.reply(d, q, { who: 'admin', count: false }));
  }
  if (p === '/api/answers') {
    const a = b.act;
    if (a === 'add') return done(items.add(d, b), (r) => ({ item: itemView(r.item) }));
    if (a === 'edit') return done(items.edit(d, b.id, b), (r) => ({ item: itemView(r.item) }));
    if (a === 'drop') return done(items.drop(d, b.id));
    if (a === 'ok') {
      const x = items.itemOf(d, b.id);
      if (x) {
        x.check = false;
        x.up = new Date().toISOString();
      }
      return done(x ? {} : { error: '없는 자료입니다.' });
    }
    if (a === 'okall') {
      for (const x of d.items)
        if (x.check) {
          x.check = false;
          x.up = new Date().toISOString();
        }
      return done({});
    }
    if (a === 'import') {
      const list = (Array.isArray(b.list) ? b.list : []).slice(0, items.MAX.items);
      let n = 0;
      let error = '';
      for (const v of list) {
        const r = items.add(d, v || {});
        if (r.error) {
          error = r.error;
          break;
        }
        n += 1;
      }
      return done(n ? {} : { error: error || '넣을 자료가 없습니다.' }, () => ({ n, left: list.length - n }));
    }
    return no('모르는 요청입니다.');
  }
  if (p === '/api/missed') {
    if (b.act === 'solve')
      return done(missed.solve(d, b.ids, b, Boolean(b.send)), (r) => ({ id: r.item.id, sent: r.sent }));
    if (b.act === 'attach') return done(missed.attach(d, b.ids, b.item), (r) => ({ id: r.item.id }));
    if (b.act === 'skip') return done(missed.skip(d, b.ids), (r) => r);
    return no('모르는 요청입니다.');
  }
  const at = /^\/api\/desk\/(\d+)\/([a-z]+)$/.exec(p);
  if (!at) return no('없는 주소입니다.', 404);
  const c = desk.byId(d, at[1]);
  if (!c) return no('없는 상담입니다.', 404);
  const view = () => ({ talk: talkView(d, c) });
  const act = {
    reply: () => done(desk.reply(d, c, b.text, b.ref), view),
    finish: () => done(desk.finish(c, b.done !== false), view),
    memo: () => {
      c.memo = items.clip(b.memo, 2000);
      return done({}, view);
    },
    told: () => (message.told(c, b.kind) ? done({}, view) : no('연락처가 없는 상담입니다.')),
    close: () => {
      c.token = '';
      return done({}, view);
    },
    drop: () => {
      desk.drop(d, (x) => x === c);
      return done({});
    },
    find: () => {
      const q = items.clip(b.q, desk.MAX.text);
      const r = find(d, q);
      const seenItem = new Set();
      const list = [];
      for (const u of [...r.hits, ...r.pool])
        if (!seenItem.has(u.item.id)) {
          seenItem.add(u.item.id);
          list.push({ id: u.item.id, title: u.item.title, text: u.text });
        }
      return json(res, { list: list.slice(0, 4) });
    },
    polish: async () => {
      const t = items.clip(b.text, desk.MAX.reply);
      if (!t) return no('다듬을 글을 먼저 적어 주세요.');
      if (often('polish', 60, 60 * MIN)) return no('잠시 뒤에 다시 해 주세요.', 429);
      const r = started()
        ? await answer.polish(d, t)
        : { error: 'AI는 내 것으로 시작한 뒤 설정에서 연결할 수 있습니다.' };
      return r.error ? no(r.error) : json(res, r);
    },
  };
  return Object.hasOwn(act, at[2]) ? act[at[2]]() : no('없는 주소입니다.', 404);
}

/* ── 설정과 내려받기 (관리자만) ── */
const cell = (v) => {
  const s = String(v ?? '');
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};
const csv = (head, rows) => `\ufeff${[head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')}`;
function download(res, p) {
  const d = db();
  const day = hours.today();
  if (p === '/admin/answers.csv')
    return file(
      res,
      'text/csv',
      `answers-${day}.csv`,
      csv(
        ['질문', '답', '분류', '비슷한 표현'],
        d.items.map((x) => [x.title, x.body, x.cat, x.alts.join('\n')]),
      ),
    );
  if (p === '/admin/talks.csv') {
    const who = { guest: '손님', bot: '자료', staff: '담당자' };
    const time = (iso) => {
      const k = hours.kst(Date.parse(iso));
      return `${k.date} ${k.time}`;
    };
    return file(
      res,
      'text/csv',
      `talks-${day}.csv`,
      csv(
        ['상담', '이름', '연락처', '시각', '말한 사람', '글', '근거'],
        d.convs.flatMap((c) =>
          c.msgs.map((x) => [
            c.id,
            c.name,
            c.phone,
            time(x.at),
            who[x.who],
            x.text,
            (x.refs || []).map((r) => r.title).join(', '),
          ]),
        ),
      ),
    );
  }
  const { admin_pw_hash, admin_pw_salt, secret, llm_api_key, ...rest } = conf();
  return file(
    res,
    'application/json',
    `ai-chat-${day}.json`,
    JSON.stringify({ ...d, settings: rest, convs: d.convs.map(({ token, ...c }) => c) }, null, 2),
  );
}
async function setting(req, res, m, p) {
  if (['/admin/backup.json', '/admin/answers.csv', '/admin/talks.csv'].includes(p) && m === 'GET')
    return download(res, p);
  if (p === '/admin/settings/widget/preview' && m === 'GET') return html(res, pages.preview(), 200, "'self'");
  if (m === 'POST' && !sameOrigin(req))
    return html(res, pages.lost('새로고침한 뒤 다시 해 주세요', '요청이 온 곳을 확인하지 못했습니다.'), 403);
  const b = m === 'POST' ? await readForm(req) : {};
  const o = origin(req);
  if (p === '/admin/privacy' || p.startsWith('/admin/privacy/')) {
    const out = privacy.handle(m, p, b);
    return out ? (out.to ? go(res, out.to) : html(res, out)) : html(res, pages.lost(), 404);
  }
  if (m === 'GET') {
    const v = {
      '/admin/settings': settings.shop,
      '/admin/settings/hours': settings.hours,
      '/admin/settings/widget': () => settings.widget(o),
      '/admin/settings/ai': settings.aiPage,
      '/admin/settings/data': settings.data,
    }[p];
    return v ? html(res, v()) : html(res, pages.lost(), 404);
  }
  const act = {
    '/admin/settings': () => html(res, settings.saveShop(b)),
    '/admin/settings/hours': () => {
      const r = settings.saveHours(b);
      return html(res, settings.hours(r.error ? '' : '저장했습니다.', r.error), r.error ? 400 : 200);
    },
    '/admin/settings/widget': () => {
      const r = settings.saveWidget(b);
      return html(
        res,
        settings.widget(o, r.error ? '' : '저장했습니다.', r.error, r.error ? b.sites : undefined),
        r.error ? 400 : 200,
      );
    },
    '/admin/settings/ai': () => {
      const e = settings.keepAi(b);
      return html(res, settings.aiPage(e ? '' : '저장했습니다.', e), e ? 400 : 200);
    },
    '/admin/settings/ai/test': async () => {
      const e = settings.keepAi(b);
      if (e) return html(res, settings.aiPage('', e), 400);
      const r = await ai.testConnection(conf());
      return html(res, r.ok ? settings.aiPage(r.message) : settings.aiPage('', r.message));
    },
    '/admin/settings/password': () => {
      if (!same(settings.hash(b.old || '', conf().admin_pw_salt), conf().admin_pw_hash))
        return html(res, settings.data('', '지금 비밀번호가 맞지 않습니다.'), 400);
      if (String(b.password || '').length < 8 || b.password !== b.again)
        return html(res, settings.data('', '새 비밀번호는 여덟 글자 이상으로, 두 번 똑같이 적어 주세요.'), 400);
      settings.setPassword(b.password);
      save();
      res.setHeader('Set-Cookie', enter(req)['Set-Cookie']);
      return html(res, settings.data('비밀번호를 바꿨습니다. 다른 기기에서는 다시 로그인해야 합니다.'));
    },
  }[p];
  return act ? act() : html(res, pages.lost(), 404);
}

/* ── 다른 사이트에 붙는 버튼 ── */
const PUBLIC = path.join(__dirname, 'public');
const WIDGET = fs.readFileSync(path.join(PUBLIC, 'widget.js'), 'utf8');
function widgetJs(res) {
  const d = db();
  const p = H.paletteOf(d.org);
  const o = {
    label: d.widget.label,
    side: d.widget.side,
    color: p.accent,
    title: `${d.org.name} 상담 창`,
    sites: d.widget.sites,
  };
  res.writeHead(200, {
    'Content-Type': 'text/javascript; charset=utf-8',
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(WIDGET.replace('/*CONFIG*/ {}', () => JSON.stringify(o).replace(/</g, '\\u003c')));
}

/* ── 길 나누기 ── */
const FILES = {
  '/app.css': 'text/css',
  '/talk.css': 'text/css',
  '/ui.js': 'text/javascript',
  '/form.js': 'text/javascript',
  '/talk.js': 'text/javascript',
  '/desk.js': 'text/javascript',
  '/items.js': 'text/javascript',
  '/missed.js': 'text/javascript',
};
async function route(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  const m = req.method === 'HEAD' ? 'GET' : req.method;
  const qs = url.searchParams;
  if (p === '/health') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    return res.end('ok');
  }
  if (tour.closed(req, res, p)) return undefined;
  if (FILES[p]) {
    res.writeHead(200, {
      'Content-Type': `${FILES[p]}; charset=utf-8`,
      'Cache-Control': qs.get('v') === H.VER ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    return fs.createReadStream(path.join(PUBLIC, p.slice(1))).pipe(res);
  }
  if (p === '/widget.js') return widgetJs(res);
  if (p.startsWith('/api/talk') || p.startsWith('/api/book')) return guest(req, res, m, p, qs);

  /* 손님 화면 */
  const show = !started();
  if (m === 'GET') {
    if (p === '/') return html(res, pages.talk(world(req, res), { demo: show }), 200, "'self'");
    if (p === '/embed')
      return html(
        res,
        pages.talk(world(req, res), { frame: true, demo: show }),
        200,
        ["'self'", ...db().widget.sites].join(' '),
      );
    if (p === '/privacy') return html(res, privacy.pagePolicy());
    const t = /^\/c\/([0-9a-f]{32})$/.exec(p);
    if (t) {
      const d = world(req, res);
      return desk.byToken(d, t[1])
        ? html(res, pages.talk(d, { token: t[1], demo: show }), 200, "'self'")
        : html(res, pages.lost('닫힌 상담입니다', '주소가 바뀌었거나 상담을 지웠습니다.'), 404);
    }
  }

  /* 관리자를 정하기 */
  const boss = isAdmin(req);
  if (p === '/start') {
    if (started()) return go(res, '/admin');
    if (claimed() && !boss) return go(res, '/admin/login');
    if (m !== 'POST') return html(res, pages.start({}, '', claimed()));
    const b = await readForm(req);
    if (!sameOrigin(req)) return html(res, pages.start(b, '새로고침한 뒤 다시 해 주세요.', claimed()), 403);
    if (started() || (claimed() && !isAdmin(req)))
      return go(res, '/admin/login'); /* 읽는 사이에 다른 사람이 먼저 정했습니다 */
    return begin(req, res, b);
  }
  if (p === '/admin/login')
    return !claimed()
      ? go(res, '/start')
      : m === 'POST'
        ? login(req, res)
        : boss
          ? go(res, '/admin')
          : html(res, pages.login());
  if (p === '/admin/logout') return go(res, '/', { 'Set-Cookie': 'sid=; Max-Age=0; Path=/' });

  /* 관리 화면. 시작하기 전에는 예시를 누구나 둘러봅니다 */
  if (p.startsWith('/api/'))
    return started() && !boss
      ? json(res, { error: '로그인이 풀렸습니다. 다시 로그인해 주세요.', login: true }, 401)
      : manage(req, res, m, p, qs);
  if (p === '/admin' || p.startsWith('/admin/')) {
    if (started() && !boss) return go(res, '/admin/login');
    if (pages.VIEWS[p] && m === 'GET') {
      const d = world(req, res);
      return html(
        res,
        pages.view(p, d, { demo: show, counts: sums(d), notice: started() && p !== '/admin/answers' ? todo() : '' }),
      );
    }
    return started() ? setting(req, res, m, p) : go(res, '/start');
  }
  return html(res, pages.lost(), 404);
}
/** 상담함 위에 띄우는, 아직 하지 않은 일 하나 */
function todo() {
  const wait = db().items.filter((x) => x.check).length;
  if (wait)
    return `확인하지 않은 답 자료가 ${wait}개 있습니다. 확인한 것부터 손님에게 나갑니다. <a href="/admin/answers">답 자료 확인하기</a>`;
  if (!privacy.open('leave'))
    return '손님이 연락처를 남기는 양식이 닫혀 있습니다. 동의 문구를 검토하고 적용하면 열립니다. <a href="/admin/privacy">동의 문구 확인하기</a>';
  return '';
}

http
  .createServer((req, res) => {
    route(req, res).catch((e) => {
      if (!e.big) console.error('[ai-chat] 오류:', e);
      if (!res.headersSent) {
        res.writeHead(e.big ? 413 : 500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(e.big ? '보낸 내용이 너무 많습니다.' : '문제가 생겼습니다. 잠시 뒤 다시 해 주세요.');
      }
    });
  })
  .listen(PORT, () => {
    const st = info();
    console.log(`[ai-chat] listening on ${PORT}`);
    console.log(`[ai-chat] storage=${st.mode} dir=${st.dir} boots=${st.boots} persistent=${st.persistent}`);
    if (!claimed()) console.log('[ai-chat] 관리자를 아직 정하지 않았습니다. /start 에서 먼저 정해 주세요.');
  });
