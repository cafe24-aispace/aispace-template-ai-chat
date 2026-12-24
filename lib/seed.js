/**
 * 처음 켜질 때 채워 넣는 예시와, "어디에서 쓰시나요"에서 고르는 세 가지 구성.
 * 구성마다의 글은 lib/kinds/ 아래 파일에 있습니다. 이름과 연락처는 모두 지어낸 값입니다.
 */
const crypto = require('node:crypto');

const KINDS = { stay: require('./kinds/stay'), shop: require('./kinds/shop'), school: require('./kinds/school') };
const HOUR = 3600000;
const back = (h) => new Date(Date.now() - h * HOUR).toISOString();

/** 고른 구성의 답 자료. check 를 켜면 확인하기 전까지 손님에게 나가지 않습니다 */
function items(kind, check = false) {
  const used = [31, 18, 9, 27, 8, 12, 22, 24, 15, 11, 19, 16];
  return KINDS[kind].items.map((x, i) => ({
    id: i + 1,
    type: x.type,
    cat: x.cat,
    title: x.title,
    alts: [...x.alts],
    body: x.body,
    on: true,
    check,
    used: check ? 0 : used[i % used.length],
    at: back(900 - i * 7),
    up: back(check ? 0 : 40 + i * 53),
  }));
}

/** 예시 상담과 답하지 못한 질문 */
function talks(kind, list) {
  const { SAY } = require('./answer');
  const { sections } = require('./search');
  const K = KINDS[kind];
  const say = SAY[K.org.tone];
  const convs = [];
  const misses = [];
  let mid = 0;
  const add = (q, at, conv) => misses.push({ id: (mid += 1), q, at, conv, pick: 0 });
  K.misses.forEach(([q, ago]) => add(q, back(ago), 0));

  K.convs.forEach((c, n) => {
    const last = Date.now() - c.ago * HOUR;
    const msgs = [];
    let question = '';
    const times = [];
    let t = last; /* 마지막 말에서 거꾸로 세어 시각을 정합니다 */
    for (let i = c.says.length - 1; i >= 0; i--) {
      times[i] = t;
      t -= c.says[i][0] === 's' ? 14 * 60000 : c.says[i][0] === 'g' ? 70000 : 1000;
    }
    c.says.forEach(([who, text, part = 0], i) => {
      const at = new Date(times[i]).toISOString();
      const put = (m) => msgs.push({ id: msgs.length + 1, at, ...m });
      if (who === 'g') {
        question = text;
        put({ who: 'guest', text });
      }
      if (who === 's') put({ who: 'staff', by: K.org.staff, text });
      if (who === 't') put({ who: 'bot', text: say.thanks });
      if (who === 'w') put({ who: 'bot', text: '담당자에게 남겼습니다. 답은 이 창에 나타납니다.', left: true });
      if (who === 'x') {
        put({ who: 'bot', text: say.miss, miss: true, ask: true, options: [] });
        add(question, at, n + 1);
      }
      if (who === 'b') {
        const item = list.find((x) => x.title === text);
        put({ who: 'bot', text: sections(item)[part].text, refs: [{ id: item.id, title: item.title, p: [part] }] });
      }
    });
    const staff = c.says.some(([w]) => w === 's');
    convs.push({
      id: n + 1,
      token: crypto.randomBytes(16).toString('hex'),
      from: c.from,
      want: Boolean(c.want),
      staff: staff && !c.done,
      done: Boolean(c.done),
      name: c.name,
      phone: c.phone,
      memo: c.memo,
      told: [],
      at: msgs[0].at,
      up: msgs[msgs.length - 1].at,
      seen: 0,
      seq: msgs.length,
      msgs,
    });
  });
  misses.sort((a, b) => a.at.localeCompare(b.at));
  return { convs: convs.reverse(), cid: convs.length, misses, mid };
}

/** 이름, 말투, 상담 시간. 고른 구성의 값을 그대로 옮깁니다 */
const org = (kind) => {
  const o = KINDS[kind].org;
  return { ...o, quick: [...o.quick], hours: o.hours.map((h) => (h ? [...h] : null)), off: [], index: true };
};

function buildSeed() {
  const kind = KINDS[process.env.TEMPLATE_KIND] ? process.env.TEMPLATE_KIND : 'stay';
  const list = items(kind);
  return {
    kind,
    org: org(kind),
    cats: [...KINDS[kind].cats],
    items: list,
    iid: list.length,
    ...talks(kind, list),
    rev: 1,
    widget: { sites: [], label: '상담하기', side: 'right' },
    settings: {
      started: '',
      base_url: '',
      secret: '',
      admin_pw_salt: '',
      admin_pw_hash: '',
      llm_base_url: '',
      llm_model: '',
      llm_api_key: '',
      ai_off: false,
      ai_day: 200,
      ai_each: 20,
    },
  };
}

module.exports = { KINDS, items, org, buildSeed };
