/** 답 자료의 규칙: 넣기, 고치기, 지우기, 파일에서 읽기. 자료를 고치면 다음 질문부터 바로 답에 쓰입니다 */
const MAX = { items: 500, title: 120, alt: 60, alts: 20, body: 20000, cat: 20 };
const line = (v, n) =>
  String(v ?? '')
    .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n);
const clip = (v, n) =>
  String(v ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e]/g, '')
    .trim()
    .slice(0, n);
const now = () => new Date().toISOString();

const itemOf = (d, id) => d.items.find((x) => x.id === Number(id));
/** 손님에게 답으로 나가는 자료 */
const live = (d) => d.items.filter((x) => x.on && !x.check);

/** 받은 값을 다듬습니다. 틀리면 { error } */
function shape(v) {
  const type = v.type === 'doc' ? 'doc' : 'qa';
  const title = line(v.title, MAX.title);
  const body = clip(v.body, MAX.body);
  if (!title) return { error: type === 'doc' ? '제목을 적어 주세요.' : '질문을 적어 주세요.' };
  if (!body) return { error: type === 'doc' ? '본문을 적어 주세요.' : '답을 적어 주세요.' };
  const alts = [
    ...new Set(
      (Array.isArray(v.alts) ? v.alts : String(v.alts || '').split('\n'))
        .map((x) => line(x, MAX.alt))
        .filter((x) => x && x !== title),
    ),
  ].slice(0, MAX.alts);
  return { type, title, body, alts, cat: line(v.cat, MAX.cat) || '그 밖에' };
}

function add(d, v) {
  if (d.items.length >= MAX.items) return { error: `자료는 ${MAX.items}개까지 넣을 수 있습니다.` };
  const s = shape(v);
  if (s.error) return s;
  const item = {
    id: (d.iid = (d.iid || 0) + 1),
    ...s,
    on: v.on !== false,
    check: false,
    used: 0,
    at: now(),
    up: now(),
  };
  d.items.push(item);
  return { item };
}

/** 고쳐서 저장하면 확인한 것으로 봅니다 */
function edit(d, id, v) {
  const item = itemOf(d, id);
  if (!item) return { error: '없는 자료입니다. 이미 지웠을 수 있습니다.' };
  const s = shape(v);
  if (s.error) return s;
  Object.assign(item, s, { on: v.on !== false, check: false, up: now() });
  return { item };
}
function drop(d, id) {
  const i = d.items.findIndex((x) => x.id === Number(id));
  if (i < 0) return { error: '없는 자료입니다. 이미 지웠을 수 있습니다.' };
  return { item: d.items.splice(i, 1)[0] };
}
/** 비슷한 표현 하나를 더합니다 */
function addAlt(d, id, text) {
  const item = itemOf(d, id);
  if (!item) return { error: '없는 자료입니다.' };
  const alt = line(text, MAX.alt);
  if (!alt) return { error: '표현을 적어 주세요.' };
  if (alt !== item.title && !item.alts.includes(alt)) item.alts = [...item.alts, alt].slice(-MAX.alts);
  item.up = now();
  return { item };
}
/** 분류를 자료에 나온 순서대로 */
function cats(d) {
  const out = [...(d.cats || [])];
  for (const x of d.items) if (!out.includes(x.cat)) out.push(x.cat);
  return out.filter((c) => (d.cats || []).includes(c) || d.items.some((x) => x.cat === c));
}

/* ── 파일에서 읽기 ── */
/* 엑셀이 저장한 한글 CSV 는 UTF-8 이 아닐 때가 많습니다 */
const decode = (buf) => {
  for (const code of ['utf-8', 'euc-kr']) {
    try {
      return new TextDecoder(code, { fatal: true }).decode(buf).replace(/^\ufeff/, '');
    } catch {
      /* 다음 글자표로 */
    }
  }
  return buf.toString('utf8');
};
/** 쉼표로 나눈 표를 읽습니다. 따옴표 안의 쉼표와 줄바꿈도 읽습니다 */
function table(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (c !== '\r') cell += c;
  }
  row.push(cell);
  rows.push(row);
  return rows.map((r) => r.map((x) => x.trim())).filter((r) => r.some(Boolean));
}
const HEAD = {
  title: /^(질문|제목|문의|q|question|title)$/i,
  body: /^(답|답변|내용|본문|a|answer|body)$/i,
  cat: /^(분류|구분|카테고리|category)$/i,
  alts: /^(비슷한 ?표현|유사 ?질문|다른 ?표현|키워드|alts?)$/i,
};

/** 올린 파일을 읽어 넣을 자료로 바꿉니다. 저장하지는 않습니다 */
function read(name, buf) {
  const ext = (/\.([a-z]+)$/i.exec(name) || [])[1];
  const kind = String(ext || '').toLowerCase();
  if (!['txt', 'md', 'csv'].includes(kind))
    return { error: '.txt, .md, .csv 파일을 올려 주세요. 다른 파일은 글을 복사해 본문에 붙여넣으면 됩니다.' };
  if (buf.includes(0)) return { error: '글이 아닌 파일입니다. 글로 저장해 다시 올려 주세요.' };
  const text = decode(buf);
  const base = line(name.replace(/\.[a-z]+$/i, ''), MAX.title);
  if (kind !== 'csv') {
    const m = /^#\s+(.+)\n/.exec(text.trimStart());
    const body = clip(m ? text.trimStart().slice(m[0].length) : text, MAX.body);
    if (!body) return { error: '파일이 비어 있습니다.' };
    return {
      list: [{ type: 'doc', title: m ? line(m[1], MAX.title) : base, body, cat: '', alts: [] }],
      cut: text.length > MAX.body,
    };
  }
  const rows = table(text);
  const at = {};
  rows[0].forEach((h, i) => {
    for (const k of Object.keys(HEAD)) if (HEAD[k].test(h) && !(k in at)) at[k] = i;
  });
  const named = 'title' in at && 'body' in at;
  const col = named ? at : { title: 0, body: 1, cat: 2, alts: 3 };
  const list = [];
  let skipped = 0;
  for (const r of named ? rows.slice(1) : rows) {
    const s = shape({
      type: 'qa',
      title: r[col.title],
      body: r[col.body],
      cat: r[col.cat] || '',
      alts: String(r[col.alts] || '').split(/[\n;/|]/),
    });
    if (s.error) skipped += 1;
    else list.push(s);
  }
  if (!list.length)
    return { error: '질문과 답을 찾지 못했습니다. 첫 줄에 "질문"과 "답"이라고 적은 CSV 파일을 올려 주세요.' };
  return { list, skipped };
}

module.exports = { MAX, line, clip, itemOf, live, add, edit, drop, addAlt, cats, read };
