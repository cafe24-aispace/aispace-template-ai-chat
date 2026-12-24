/**
 * 답 자료에서 질문에 맞는 곳을 찾습니다. 외부 검색 서비스 없이 글자만으로 찾습니다.
 *
 *   1. 질문에서 뜻을 가르는 낱말만 남긴다(조사와 묻는 말끝을 뗍니다)
 *   2. 자료를 질문과 비슷한 표현, 소제목, 본문으로 나눠 낱말이 얼마나 들어 있는지 잰다(BM25 방식)
 *   3. 질문의 낱말 가운데 자료에 없는 것이 많으면 답하지 않습니다. 대신 비슷한 자료 제목을 고르게 합니다
 *
 * 결과: { how: 'sure' | 'maybe' | 'none', hits: [자료 조각], options: [자료], pool: [자료 조각] }
 */
const { SAME, SKIP, WEAK, TAILS, JOINED } = require('./words');

/* 이 값을 올리면 덜 답하고 더 정확해집니다 */
const SURE = 0.62; /* 질문의 낱말이 이만큼 자료에 있어야 답합니다 */
const MAYBE = 0.24; /* 이만큼 있으면 "이 중에 있나요"에 보입니다 */
const CLEAR = 1.12; /* 다음 자료보다 이만큼 앞서야 하나로 정합니다 */

/* ── 글자 다듬기 ── */
const clean = (text) =>
  String(text || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^0-9a-z가-힣]+/g, ' ')
    .trim();
const squash = (text) => clean(text).replace(/ /g, '');
const pairs = (s) => Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2));

const KNOWN = new Set(
  SAME.flat()
    .map((x) => x.w)
    .filter((w) => w.length > 1),
);
const LONE = new Set(
  SAME.flat()
    .map((x) => x.w)
    .filter((w) => w.length === 1),
); /* "개는", "차를"처럼 한 글자여도 뜻이 분명한 말 */

/** 낱말 하나에서 조사와 묻는 말끝을 뗍니다 */
function stem(word) {
  let w = word;
  for (let turn = 0; turn < 3 && !KNOWN.has(w); turn++) {
    const tail = TAILS.find((t) => w.endsWith(t) && w.length > t.length);
    if (!tail) break;
    const rest = w.slice(0, -tail.length);
    /* 한 글자만 남으면 조심합니다. "숯은"에서는 떼고 "지도"에서는 떼지 않습니다 */
    if (
      rest.length === 1 &&
      tail.length === 1 &&
      !'은는을를과와'.includes(tail) &&
      !LONE.has(rest) &&
      !WEAK.has(rest) &&
      !SKIP.has(rest)
    )
      break;
    w = rest;
  }
  return w;
}

/** 글에서 뜻을 가르는 낱말을 뽑습니다: [{ t: 낱말, w: 무게 }]. 손님의 질문이면 ask 를 켭니다 */
function terms(text, vocab, ask = false) {
  const out = [];
  const add = (t) => {
    if (!t || SKIP.has(t) || out.some((x) => x.t === t)) return;
    const number = /^\d+$/.test(t) || /^몇/.test(t) || /^[만천백십]+원?$/.test(t);
    out.push({ t, w: number ? 0.12 : WEAK.has(t) ? 0.2 : t.length === 1 && !LONE.has(t) ? 0.6 : 1 });
  };
  const words = clean(text)
    .replace(/(\d+)/g, ' $1 ')
    .replace(/([a-z]+)/g, ' $1 ')
    .split(/\s+/)
    .filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    /* 띄어 쓴 낱말: "체크 인" */
    if (i + 1 < words.length && words[i].length + words[i + 1].length <= 6) {
      const both = stem(words[i] + words[i + 1]);
      if (both.length > Math.max(2, words[i].length) && KNOWN.has(both) && !KNOWN.has(words[i])) {
        add(both);
        i++;
        continue;
      }
    }
    const word = words[i];
    if (i && /^(\d+|여러|몇|한|두|세)$/.test(words[i - 1]) && /^개(?!월)/.test(word))
      continue; /* "세 개"의 개는 세는 말입니다 */
    if (SKIP.has(word) || (word.length > 1 && TAILS.includes(word))) continue; /* "있나요"처럼 말끝만 따로 적은 것 */
    const s = stem(word);
    const parts = vocab && s.length >= 4 ? cut(s, vocab) : null;
    if (parts) parts.forEach(add);
    else if (
      ask &&
      /[비료]$/.test(s) &&
      s.length > 2 &&
      !KNOWN.has(s) &&
      vocab &&
      !vocab.has(s) &&
      vocab.has(s.slice(0, -1))
    ) {
      /* "주차비"는 주차와 요금 */
      add(s.slice(0, -1));
      if (KNOWN.has(s.slice(0, -1))) add('요금');
    } else add(s);
  }
  return out;
}

/** 붙여 쓴 말을 아는 낱말로 나눕니다: "체크인시간"은 체크인과 시간이 됩니다. 다 나눠지지 않으면 그대로 둡니다 */
function cut(word, vocab) {
  if (vocab.has(word)) return null;
  const parts = [];
  let at = 0;
  let known = 0;
  while (at < word.length) {
    let hit = '';
    for (let n = Math.min(6, word.length - at); n >= 2 && !hit; n--) {
      const piece = word.slice(at, at + n);
      if (vocab.has(piece)) hit = piece;
    }
    if (hit) {
      parts.push(hit);
      known += hit.length;
      at += hit.length;
    } else at += 1;
  }
  return parts.length > 1 && known >= word.length - 1 ? parts : null;
}

/* ── 자료 준비 ── */
/** 문서를 소제목이 있는 조각으로 나눕니다. 빈 줄이 조각의 경계이고 "# "로 시작하는 줄이 소제목입니다 */
function sections(item) {
  const blocks = String(item.body || '')
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (item.type !== 'doc') return [{ h: '', text: blocks.join('\n\n') }];
  const out = [];
  let head = '';
  for (const block of blocks) {
    const lines = block.split('\n');
    const m = /^#{1,4}\s+(.+)$/.exec(lines[0].trim());
    if (m) head = m[1].trim();
    const text = (m ? lines.slice(1) : lines).join('\n').trim();
    if (text) {
      out.push({ h: head, text });
      head = '';
    }
  }
  return out;
}
/** 글 하나를 맞춰 보기 좋게 펼칩니다: 띄어쓰기를 없앤 글, 낱말 모음, 뜻을 가르는 낱말 */
function spread(text, vocab) {
  const list = terms(text, vocab);
  return {
    flat: squash(text),
    words: new Set(list.map((x) => x.t)),
    strong: list.filter((x) => x.w > 0.5),
    all: list.map((x) => x.t).join(''),
  };
}

/** 답에 쓰는 자료만 모아 조각으로 펼칩니다 */
function build(items) {
  const live = items.filter((x) => x.on && !x.check);
  const vocab = new Set(KNOWN);
  for (const w of WEAK) if (w.length > 1) vocab.add(w);
  for (const x of live) {
    for (const t of terms([x.title, ...(x.alts || []), x.body].join(' ')))
      if (t.w > 0.5 && t.t.length >= 2 && t.t.length <= 6) vocab.add(t.t);
  }
  const units = [];
  for (const item of live) {
    const names = [item.title, ...(item.alts || [])].map((n) => spread(n, vocab));
    sections(item).forEach((s, i) =>
      units.push({
        item,
        i,
        h: s.h,
        text: s.text,
        names,
        head: spread(s.h, vocab),
        body: spread(s.text, vocab),
        len: s.text.length,
      }),
    );
  }
  const avg = units.reduce((n, u) => n + u.len, 0) / (units.length || 1);
  return { units, vocab, avg, gist: new Map(), known: new Map() };
}

/* 자료를 고치기 전까지는 펼쳐 둔 것을 다시 씁니다 */
const ready = new WeakMap();
function indexOf(d) {
  const key = d.items.map((x) => `${x.id}.${x.up}.${x.on ? 1 : 0}${x.check ? 1 : 0}`).join();
  const old = ready.get(d);
  if (old && old.key === key) return old.index;
  const index = build(d.items);
  ready.set(d, { key, index });
  return index;
}

/* ── 맞춰 보기 ── */
const kin = new Map(); /* 낱말마다 같은 뜻의 다른 말을 찾아 둔 것 */
function kinOf(t) {
  if (kin.has(t)) return kin.get(t);
  const out = new Set();
  for (const group of SAME) {
    const me = group.find((x) => (x.alone || x.w.length === 1 ? t === x.w : t.startsWith(x.w)));
    if (!me) continue;
    const rest = t.slice(me.w.length);
    const suffix = rest.length === 1 && JOINED.includes(rest) ? rest : ''; /* "택배비"는 "배송비"와 통합니다 */
    for (const x of group) if (x.w.length > 1 && x !== me) out.add(x.w + suffix);
    if (me.w.length > 1 && me.w !== t && !suffix) out.add(me.w);
  }
  if (kin.size > 5000) kin.clear();
  kin.set(t, [...out]);
  return kin.get(t);
}
/** 낱말 하나가 글 안에 있는 정도. 1 이면 그대로, 0.85 는 같은 뜻의 말, 그 아래는 글자가 일부만 겹친 것 */
function inside(t, f) {
  if (!f.flat) return 0;
  if (f.words.has(t)) return 1;
  if (t.length > 1 && f.flat.includes(t)) return new RegExp(`${t}(?![${JOINED}])`).test(f.flat) ? 1 : 0.75;
  if (kinOf(t).some((k) => f.flat.includes(k))) return t.length === 1 ? 1 : 0.85;
  if (t.length < 4) return 0;
  const list = pairs(t);
  const hit = list.filter((p) => f.flat.includes(p)).length / list.length;
  return hit >= 0.6 ? hit * 0.8 : 0;
}
const times = (t, f) => Math.min(5, f.flat.split(t).length - 1);

/** 질문의 낱말과 자료 조각 하나를 맞춰 봅니다. cover 는 같은 자료의 다른 조각까지 합쳐 질문의 낱말이 얼마나 있는지입니다 */
function measure(qs, u, avg, whole, joined, mates) {
  let sum = 0;
  let all = 0;
  let named = 0;
  let score = 0;
  for (const q of qs) {
    const name = Math.max(0, ...u.names.map((n) => inside(q.t, n)));
    const head = inside(q.t, u.head);
    const body = inside(q.t, u.body);
    const tf = Math.max(times(q.t, u.body), body ? 1 : 0);
    const bm = (body * (tf * 2.2)) / (tf + 1.2 * (0.4 + 0.6 * (u.len / avg)));
    sum += q.v * Math.max(name, ...mates.map((m) => Math.max(inside(q.t, m.head), inside(q.t, m.body))));
    all += q.v;
    named += q.v * Math.max(name, head);
    score += q.v * (name * 2 + head * 1.8 + bm);
  }
  const like = resemble(qs, u, whole, joined);
  return { u, cover: sum / all, name: named / all, like, score: score + like * all * 1.4 };
}
/** 질문 전체가 제목, 비슷한 표현, 소제목 가운데 하나와 얼마나 닮았는지 */
function resemble(qs, u, whole, joined) {
  let best = 0;
  const all = qs.reduce((s, q) => s + q.v, 0);
  for (const n of [...u.names, u.head]) {
    if (!n.flat) continue;
    if (n.flat === whole || (joined.length > 1 && n.all === joined)) {
      best = Math.max(best, 1.5);
      continue;
    }
    if (!n.strong.length) continue;
    const near = (x) =>
      Math.max(
        0,
        ...qs.map((q) =>
          q.t === x
            ? 1
            : kinOf(q.t).includes(x)
              ? 0.9
              : x.includes(q.t) || q.t.includes(x)
                ? Math.min(q.t.length, x.length) / Math.max(q.t.length, x.length)
                : 0,
        ),
      );
    const back = n.strong.reduce((s, x) => s + near(x.t), 0) / n.strong.length;
    const front = qs.reduce((s, q) => s + q.v * inside(q.t, n), 0) / all;
    best = Math.max(best, back * front);
  }
  return best;
}

/** 낱말마다 무게를 매깁니다. 여러 자료에 흔한 말은 가볍고, 어디에도 없는 말은 무겁습니다 */
function weigh(list, units) {
  const N = units.length;
  return list.map((q) => {
    if (q.w < 0.5) return { ...q, v: q.w };
    const df = units.filter((u) => [u.body, u.head, ...u.names].some((f) => inside(q.t, f) >= 0.8)).length;
    return { ...q, df, v: q.w * Math.min(2.2, Math.max(0.5, Math.log(1 + (N - df + 0.5) / (df + 0.5)))) };
  });
}

function look(text, index) {
  const list = terms(text, index.vocab, true);
  const strong = list.filter((x) => x.w > 0.5);
  if (!list.length || !index.units.length) return { how: 'none', hits: [], options: [], pool: [], strong };
  const qs = weigh(list, index.units);
  const whole = squash(text);
  const joined = list.map((x) => x.t).join('');
  const ranked = index.units
    .map((u) =>
      measure(
        qs,
        u,
        index.avg,
        whole,
        joined,
        index.units.filter((x) => x.item === u.item),
      ),
    )
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
  const byItem = ranked.filter((r, i) => ranked.findIndex((x) => x.u.item === r.u.item) === i);
  const options = byItem
    .filter((r) => (strong.length ? r.cover >= MAYBE && (r.name > 0.12 || r.cover >= 0.45) : r.name >= 0.5))
    .slice(0, 3)
    .map((r) => r.u.item);
  const out = {
    how: options.length ? 'maybe' : 'none',
    hits: [],
    options,
    pool: ranked
      .filter((r) => r.cover >= 0.12)
      .slice(0, 6)
      .map((r) => r.u),
    strong,
  };
  const best = byItem[0];
  const next = byItem[1];
  if (!best) return out;
  /* 제목이나 비슷한 표현에 있으면 답합니다. 본문에만 있을 때는 문서의 그 조각에만 나오는 말이어야 합니다 */
  const rare =
    best.u.item.type === 'doc' &&
    qs.every((q) => q.w < 0.5 || (q.df <= 2 && [q.t, ...kinOf(q.t)].some((t) => best.u.body.words.has(t))));
  const placed = best.name >= 0.4 || (best.cover >= 0.8 && strong.length >= 2) || rare;
  const clear = !next || best.score >= next.score * CLEAR || best.like >= 1.5 || best.like > next.like + 0.25;
  const sure = strong.length ? best.cover >= SURE && placed && clear : best.like >= 0.9 && clear;
  return sure ? { ...out, how: 'sure', hits: sectionsOf(best.u.item, qs, index.units, text) } : out;
}
/* 때를 묻는지 금액을 묻는지에 따라 먼저 볼 소제목 */
const AIMS = [
  { ask: /언제|며칠|얼마나 (걸|오래)/, head: /(때|날|기간|시간|시각|일정)$/ },
  { ask: /얼마(?!나)|비용|금액|요금|가격/, head: /(금액|요금|비용|값|가격)$/ },
];
/** 문서에서 보일 조각을 고릅니다. 몇 조각에만 나오는 낱말을 무겁게 보고, 뚜렷한 조각이 없으면 첫 조각을 보입니다 */
function sectionsOf(item, qs, units, text) {
  const list = units.filter((u) => u.item === item);
  if (list.length < 2) return list;
  /* "배송비"에 들어 있는 "배송"처럼 다른 낱말의 일부인 것은 세지 않습니다 */
  const whole = (q, f) => (inside(q.t, f) === 0.75 ? 0 : inside(q.t, f));
  const aimed = (u) => AIMS.some((a) => a.ask.test(text) && a.head.test(u.h));
  const has = (q, u) => Math.max(whole(q, u.head) * (aimed(u) ? 2 : 1.5), whole(q, u.body));
  const spreadOf = new Map(qs.map((q) => [q, list.filter((u) => has(q, u) >= 0.75).length || 1]));
  const point = (u, set) => set.reduce((n, q) => n + (q.v * has(q, u)) / spreadOf.get(q) ** 1.5, aimed(u) ? 0.05 : 0);
  const pick = (set, from) => from.reduce((a, b) => (point(b, set) > point(a, set) * 1.15 + 0.02 ? b : a));
  const first = pick(qs, list);
  /* 남은 낱말이 다른 조각에 있으면 그 조각도 함께 보입니다: "수건과 칫솔이 있나요" */
  const left = qs.filter((q) => q.w > 0.5 && has(q, first) < 0.7 && list.some((u) => has(q, u) >= 0.7));
  if (!left.length) return [first];
  const second = pick(
    left,
    list.filter((u) => u !== first),
  );
  return [first, second].sort((a, b) => a.i - b.i);
}

/* "가는데 주차되나요", "몇 시예요? 주차는요?"처럼 이어 붙인 질문을 나눕니다 */
const pieces = (text) =>
  String(text || '')
    .replace(/(는데요?|은데요?|인데요?|거든요|니까|그리고|이고|하고요|구요|고요)(?=[\s,.])/g, '$1|')
    .split(/[|?!.\n]+/)
    .map((s) => s.trim())
    .filter((s) => clean(s));

/**
 * 질문에 맞는 자료를 찾습니다.
 * before 에 앞 질문을 넣으면 "그럼 얼마예요?"처럼 앞말을 가리키는 질문도 이어서 찾습니다.
 */
function find(d, text, before = '') {
  const index = indexOf(d);
  const first = look(text, index);
  if (first.how === 'sure') return first;
  const parts = pieces(text);
  if (parts.length > 1) {
    const asked = parts.map((p) => look(p, index)).filter((r) => r.strong.length);
    const sure = asked.filter((r) => r.how === 'sure');
    if (sure.length > 1 && sure.length === asked.length)
      return { ...first, how: 'sure', hits: [...new Set(sure.flatMap((r) => r.hits))].slice(0, 3) };
    const last = look(parts[parts.length - 1], index);
    if (last.how === 'sure' && last.strong.length) return last;
  }
  if (before && first.strong.length <= 1 && terms(text, index.vocab).length) {
    const both = look(`${before} ${text}`, index);
    const known = first.strong.every((q) => both.hits.some((u) => inside(q.t, u.body) || inside(q.t, u.head)));
    if (both.how === 'sure' && known) return both;
  }
  return first;
}

/** 질문에서 뜻을 가르는 낱말과 무게. 자료 어디에도 없는 낱말이 답하지 못한 까닭이므로 더 무겁게 봅니다 */
function gist(text, index) {
  if (!index.gist.has(text)) {
    index.gist.set(
      text,
      terms(text, index.vocab)
        .filter((q) => q.w > 0.5 && q.t !== '여러')
        .map((q) => ({
          t: q.t,
          v: index.units.some((u) => [u.body, u.head, ...u.names].some((f) => inside(q.t, f) >= 0.8)) ? 1 : 1.6,
        })),
    );
  }
  return index.gist.get(text);
}

/** 두 질문이 같은 것을 묻는지 봅니다. 답하지 못한 질문을 묶을 때 씁니다 */
function alike(a, b, index) {
  const x = gist(a, index);
  const y = gist(b, index);
  if (!x.length || !y.length) return squash(a) === squash(b);
  const same = (p, q) =>
    p === q ||
    kinOf(p).some((k) => q.startsWith(k)) ||
    (Math.min(p.length, q.length) >= 2 && (p.includes(q) || q.includes(p)));
  const all = (list) => list.reduce((s, q) => s + q.v, 0);
  const share = (p, q) => all(p.filter((m) => q.some((n) => same(m.t, n.t))));
  const hit = Math.min(share(x, y), share(y, x));
  return hit / Math.min(all(x), all(y)) >= 0.5 && hit / Math.max(all(x), all(y)) >= 0.25;
}

/** 이 질문에 바로 답할 수 있는지. 빠른 질문처럼 같은 글을 자주 확인할 때 씁니다 */
function answers(d, text) {
  const { known } = indexOf(d);
  if (known.size > 500) known.clear();
  if (!known.has(text)) known.set(text, find(d, text).how === 'sure');
  return known.get(text);
}

module.exports = { find, answers, sections, alike, indexOf, terms, clean, squash };
