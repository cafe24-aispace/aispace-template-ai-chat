/** 답하지 못한 질문. 비슷한 것끼리 묶어 자주 묻는 순서로 보이고, 답을 적으면 답 자료가 됩니다 */
const { alike, indexOf, find } = require('./search');
const items = require('./items');
const desk = require('./desk');

const kept = new WeakMap();
/** 묶어 둔 것. 질문이나 자료가 바뀔 때만 다시 묶습니다 */
function sets(d) {
  const index = indexOf(d);
  const key = `${d.mid}.${d.misses.length}`;
  const old = kept.get(d);
  if (!old || old.index !== index || old.key !== key) kept.set(d, { index, key, list: gather(d, index) });
  return kept.get(d).list;
}
/** [{ q: 대표 질문, n: 횟수, last: 마지막으로 물은 때, texts, ids, near: 이미 있는 비슷한 자료, picked, convs: 기다리는 상담 }] */
const groups = (d) =>
  sets(d)
    .map((asked) => view(d, asked))
    .sort((a, b) => b.n - a.n || b.last.localeCompare(a.last));
const total = (d) => sets(d).length;

/** 최근 질문부터 비슷한 것끼리 모읍니다 */
function gather(d, index) {
  const out = [];
  for (const m of [...d.misses].reverse()) {
    const g = out.find((x) => x.slice(0, 6).some((y) => y.q === m.q || alike(y.q, m.q, index)));
    if (g) g.push(m);
    else out.push([m]);
  }
  return out;
}
function view(d, asked) {
  const texts = [...new Set(asked.map((m) => m.q))];
  const q = [...texts].sort((a, b) => /[?？]$/.test(b) - /[?？]$/.test(a) || a.length - b.length)[0];
  const picked = asked
    .map((m) => m.pick)
    .filter(Boolean)
    .pop();
  const pick = picked ? items.itemOf(d, picked) : null;
  const near = [...new Set([...(pick ? [pick] : []), ...find(d, q).options])]
    .slice(0, 3)
    .map((x) => ({ id: x.id, title: x.title }));
  return {
    q,
    n: asked.length,
    last: asked[0].at,
    texts,
    ids: asked.map((m) => m.id),
    near,
    picked: pick ? pick.id : 0,
    convs: waiting(d, asked).map((c) => ({ id: c.id, name: desk.label(c) })),
  };
}
/** 그 질문을 남기고 아직 답을 기다리는 상담 */
const waiting = (d, asked) =>
  [...new Set(asked.map((m) => m.conv))].map((id) => desk.byId(d, id)).filter((c) => c && c.want);

const take = (d, ids) => {
  const set = new Set((Array.isArray(ids) ? ids : []).map(Number));
  return d.misses.filter((m) => set.has(m.id));
};
const clear = (d, list) => {
  d.misses = d.misses.filter((m) => !list.includes(m));
};

/** 답을 적어 자료로 만듭니다. send 를 켜면 기다리는 상담 창에도 답을 남깁니다 */
function solve(d, ids, v, send) {
  const list = take(d, ids);
  if (!list.length) return { error: '이미 정리한 질문입니다.' };
  const r = items.add(d, { ...v, type: 'qa' });
  if (r.error) return r;
  let sent = 0;
  if (send)
    for (const c of waiting(d, list)) {
      desk.reply(d, c, r.item.body, r.item.id);
      sent += 1;
    }
  clear(d, list);
  return { item: r.item, sent };
}
/** 이미 있는 자료에 이 표현들을 더합니다 */
function attach(d, ids, itemId) {
  const list = take(d, ids);
  if (!list.length) return { error: '이미 정리한 질문입니다.' };
  if (!items.itemOf(d, itemId)) return { error: '없는 자료입니다.' };
  for (const q of new Set(list.map((m) => m.q))) items.addAlt(d, itemId, q);
  clear(d, list);
  return { item: items.itemOf(d, itemId) };
}
const skip = (d, ids) => {
  const list = take(d, ids);
  clear(d, list);
  return { n: list.length };
};

module.exports = { groups, total, solve, attach, skip };
