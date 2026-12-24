/**
 * 연락처를 남긴 손님에게 보낼 문자. 이 앱이 직접 보내지는 않습니다.
 * 문구를 채워 두면 담당자가 휴대전화의 문자 앱을 열거나 복사해서 보내고, "연락함"을 눌러야 연락한 것으로 적습니다.
 */
const { db } = require('./store');

const base = () => String(db().settings.base_url || ''); /* 관리자가 로그인할 때 적어 둔 우리 주소 */
const cut = (t, n) => {
  const s = String(t || '')
    .replace(/\s+/g, ' ')
    .trim();
  return s.length > n ? `${s.slice(0, n)}…` : s;
};
const lastOf = (c, who) => [...c.msgs].reverse().find((m) => m.who === who);

const TEXT = {
  answer: (c, org) => {
    const m = lastOf(c, 'staff');
    return m ? `[${org.name}] ${c.name} 님, 문의하신 내용에 답해 드립니다.\n${m.text}` : '';
  },
  link: (c, org) =>
    base() && c.token
      ? `[${org.name}] ${c.name} 님, 남겨 주신 질문에 답했습니다. 아래 주소에서 보실 수 있습니다.\n${base()}/c/${c.token}`
      : '',
  call: (c, org) => {
    const q = lastOf(c, 'guest');
    return `[${org.name}] ${c.name} 님, 남겨 주신 문의 "${cut(q && q.text, 30)}"로 연락드립니다. 통화하기 좋은 시간을 알려 주세요.`;
  },
};
const LABEL = { answer: '답을 문자로 보내기', link: '답 보는 주소 보내기', call: '통화할 시간 묻기' };

/** 이 상담에 보낼 수 있는 문구들 */
function drafts(c, org) {
  if (!c.phone) return [];
  const list = Object.keys(TEXT)
    .map((kind) => ({ kind, name: LABEL[kind], text: TEXT[kind](c, org) }))
    .filter((x) => x.text);
  return lastOf(c, 'staff') ? list : list.filter((x) => x.kind === 'call'); /* 답하기 전에는 답했다고 적지 않습니다 */
}
/** 휴대전화에서 누르면 문자 앱이 받는 번호와 문구를 채운 채 열립니다 */
const sms = (phone, text) => `sms:${String(phone).replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(text)}`;
function told(c, kind) {
  if (!Object.hasOwn(LABEL, kind) || !c.phone) return false;
  c.told.push({ kind, at: new Date().toISOString() });
  return true;
}

module.exports = { TEXT, LABEL, drafts, sms, told };
