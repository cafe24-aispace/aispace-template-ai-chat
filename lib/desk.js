/**
 * 상담 하나하나의 규칙: 손님이 묻고, 자료로 답하고, 담당자가 이어받아 끝내기까지.
 *
 * 상태는 셋입니다
 *   wait 답 기다림   손님이 담당자에게 남겼는데 아직 답하지 않았습니다
 *   open 상담 중     자료로 답하고 있거나 담당자가 답해 둔 상담
 *   done 끝남        담당자가 끝냈거나 하루 동안 말이 없는 상담
 * 담당자가 이어받은 상담(staff)에서는 자료로 저절로 답하지 않습니다
 */
const crypto = require('node:crypto');
const answer = require('./answer');
const { line, clip, itemOf } = require('./items');
const { status, kst, today } = require('./hours');

const MAX = { text: 500, reply: 2000, msgs: 300, misses: 1000 };
const DAY = 86400000;
const now = () => new Date().toISOString();

const byToken = (d, token) =>
  /^[0-9a-f]{32}$/.test(String(token || '')) ? d.convs.find((c) => c.token === token) : undefined;
const byId = (d, id) => d.convs.find((c) => c.id === Number(id));
const stateOf = (c, t = Date.now()) => (c.want ? 'wait' : c.done || t - Date.parse(c.up) > DAY ? 'done' : 'open');
const label = (c) => c.name || `손님 ${c.id}`;

/** 손님이 보던 화면. 물음표 뒤에는 개인정보가 있을 수 있어서 떼어 냅니다 */
const place = (from) =>
  line(
    String(from || '')
      .split(/[?#]/)[0]
      .replace(/^https?:\/\//, ''),
    120,
  );

function create(d, from) {
  const c = {
    id: (d.cid = (d.cid || 0) + 1),
    token: crypto.randomBytes(16).toString('hex'),
    from: place(from),
    want: false,
    staff: false,
    done: false,
    name: '',
    phone: '',
    memo: '',
    told: [],
    at: now(),
    up: now(),
    seen: 0,
    seq: 0,
    msgs: [],
  };
  d.convs.push(c);
  return c;
}
function push(c, m) {
  const msg = { id: (c.seq += 1), at: now(), ...m };
  c.msgs.push(msg);
  c.up = msg.at;
  return msg;
}

/* ── 손님 ── */
/** 답하지 못한 질문을 적어 둡니다 */
function miss(d, c, q) {
  d.misses.push({ id: (d.mid = (d.mid || 0) + 1), q: line(q, MAX.text), at: now(), conv: c.id, pick: 0 });
  if (d.misses.length > MAX.misses) d.misses.splice(0, d.misses.length - MAX.misses);
}

/** 손님의 질문을 받고 답합니다. v 는 { text } 또는 고른 자료 { pick } */
async function ask(d, c, v, who) {
  const item = v.pick ? itemOf(d, v.pick) : null;
  const text = item ? item.title : clip(v.text, MAX.text);
  if (!text) return { error: '궁금한 것을 적어 주세요.' };
  if (c.msgs.length >= MAX.msgs) return { error: '이 상담은 더 이어 갈 수 없습니다. 새 상담을 시작해 주세요.' };
  const before = c.msgs.slice(-6);
  const again = c.done;
  if (again) {
    c.done = false;
    c.staff = false;
  } /* 끝난 상담에 다시 물으면 새로 답합니다 */
  push(c, { who: 'guest', text });

  if (c.staff) {
    /* 담당자가 이어받았으면 자료로 답하지 않고 담당자에게 넘깁니다 */
    c.want = true;
    return {};
  }
  if (item) {
    push(c, { who: 'bot', ...answer.pick(d, item.id) });
    const asked = before
      .filter((m) => m.who === 'guest')
      .pop(); /* 손님이 직접 고른 자료를 앞 질문의 답 후보로 적어 둡니다 */
    const m = asked && d.misses.filter((x) => x.conv === c.id && x.q === line(asked.text, MAX.text)).pop();
    if (m) m.pick = item.id;
    return {};
  }
  const r = await answer.reply(d, text, { before, who });
  if (!d.convs.includes(c)) return { gone: true }; /* 답을 쓰는 사이에 지운 상담 */
  if (r.miss) miss(d, c, text);
  if (r.miss && c.want && !(r.options || []).length) push(c, { who: 'bot', text: answer.say(d, 'also') });
  else push(c, { who: 'bot', ...r });
  return {};
}

/** 담당자에게 남겼을 때 하는 말. 사람이 바로 답할 것처럼 말하지 않습니다 */
function handed(d, watching) {
  const s = status(d.org);
  if (s.open && watching)
    return '담당자에게 남겼습니다. 지금 상담함을 열어 두고 있으니 곧 확인합니다. 답은 이 창에 나타납니다.';
  if (s.open)
    return `담당자에게 남겼습니다. 오늘 ${s.until}까지 상담 시간이지만 바로 답하지 못할 수 있습니다. 답은 이 창에 나타납니다.`;
  if (s.next)
    return `담당자에게 남겼습니다. 지금은 상담 시간이 아니어서 ${s.next}부터 확인합니다. 답은 이 창에 나타납니다.`;
  return '담당자에게 남겼습니다. 확인하는 대로 답하고, 답은 이 창에 나타납니다.';
}
function person(d, c, watching) {
  if (!c.msgs.some((m) => m.who === 'guest')) return { error: '무엇이 궁금한지 먼저 적어 주세요.' };
  if (c.want) return {};
  c.want = true;
  c.done = false;
  push(c, { who: 'bot', text: handed(d, watching), left: true });
  return {};
}
/** "원하던 답이 아닙니다"를 눌렀을 때: 답하지 못한 질문으로 적고 다른 길을 엽니다 */
function wrong(d, c, id) {
  const i = c.msgs.findIndex((m) => m.id === Number(id) && m.who === 'bot' && m.refs);
  if (i < 0 || c.msgs[i].wrong) return {};
  const m = c.msgs[i];
  const q = [...c.msgs.slice(0, i)].reverse().find((x) => x.who === 'guest');
  if (!q) return {};
  m.wrong = true;
  miss(d, c, q.text);
  const { find } = require('./search');
  const shown = m.refs.map((r) => r.id);
  const options = find(d, q.text)
    .options.filter((x) => !shown.includes(x.id))
    .map((x) => ({ id: x.id, title: x.title }));
  push(c, { who: 'bot', text: answer.say(d, options.length ? 'wrongMaybe' : 'wrong'), options, ask: true });
  return {};
}
function contact(d, c, v, stamp) {
  const name = line(v.name, 30);
  const phone = line(v.phone, 20);
  if (!name) return { error: '이름을 적어 주세요.' };
  if (phone.replace(/\D/g, '').length < 9)
    return { error: '연락처를 확인해 주세요. 숫자가 아홉 자리 이상이어야 합니다.' };
  Object.assign(c, { name, phone, contact_at: now(), ...stamp }, c.want ? {} : { want: true, done: false });
  push(c, { who: 'bot', text: `${name} 님의 연락처를 남겼습니다. 이 창을 닫아도 연락드릴 수 있습니다.`, left: true });
  return {};
}

/* ── 담당자 ── */
function reply(d, c, text, ref) {
  const t = clip(text, MAX.reply);
  if (!t) return { error: '답을 적어 주세요.' };
  const item = ref ? itemOf(d, ref) : null;
  push(c, {
    who: 'staff',
    by: d.org.staff || d.org.name,
    text: t,
    ...(item ? { refs: [{ id: item.id, title: item.title, p: [] }] } : {}),
  });
  Object.assign(c, { want: false, staff: true, done: false });
  if (item) item.used += 1;
  return {};
}
function finish(c, done) {
  c.done = done;
  if (done) {
    c.want = false;
    c.staff = false;
  } else c.up = now();
  return {};
}
/** 기록 하나를 지웁니다. 답하지 못한 질문에 남은 연결도 끊습니다 */
function drop(d, fn) {
  const gone = new Set(d.convs.filter(fn).map((c) => c.id));
  if (!gone.size) return 0;
  d.convs = d.convs.filter((c) => !gone.has(c.id));
  d.misses = d.misses.filter((m) => !gone.has(m.conv));
  return gone.size;
}

/* ── 화면에 보낼 모양 ── */
const guestMsg = ({ id, who, by, text, at, refs, options, miss: m, ask: a, left, wrong: w, ai }) => ({
  id,
  who,
  by,
  text,
  at,
  refs,
  options,
  miss: m,
  ask: a,
  left,
  wrong: w,
  ai,
});
/** 상담함 목록의 한 줄 */
function row(c) {
  const last = c.msgs[c.msgs.length - 1];
  const q = [...c.msgs].reverse().find((m) => m.who === 'guest');
  return {
    id: c.id,
    name: label(c),
    state: stateOf(c),
    text: q ? q.text.slice(0, 90) : '',
    last: last ? last.who : '',
    at: c.up,
    phone: Boolean(c.phone),
    fresh: c.want || (last && last.who === 'guest'),
    from: c.from,
  };
}
const full = (c) => ({
  ...row(c),
  start: c.at,
  msgs: c.msgs,
  tel: c.phone,
  realName: c.name,
  memo: c.memo,
  told: c.told,
  token: c.token,
  agreed: c.privacy_at ? { at: c.privacy_at, v: c.privacy_v } : null,
});

/** 상담함 위의 숫자 셋 */
function stats(d) {
  const day = today();
  const week = Date.now() - 7 * DAY;
  let good = 0;
  let bad = 0;
  for (const c of d.convs)
    for (const m of c.msgs)
      if (m.who === 'bot' && Date.parse(m.at) > week) {
        if (m.miss || m.wrong) bad += 1;
        else if (m.refs) good += 1;
      }
  return {
    today: d.convs.filter((c) => kst(Date.parse(c.at)).date === day).length,
    rate: good + bad ? Math.round((good / (good + bad)) * 100) : null,
    wait: d.convs.filter((c) => c.want).length,
  };
}

module.exports = {
  MAX,
  byToken,
  byId,
  stateOf,
  label,
  create,
  push,
  ask,
  person,
  wrong,
  contact,
  reply,
  finish,
  drop,
  guestMsg,
  row,
  full,
  stats,
  handed,
};
