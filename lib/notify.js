/**
 * 알림 발송 — mock/real 자동 전환 (설계문서 §2-7).
 * NOTIFY_API_KEY 가 없으면 실제로 보내지 않고 이력만 남긴다.
 * 앱 흐름은 끊기지 않고, "막혀 있다"가 화면에 보여 구매 동기가 생긴다.
 */
const { db, save, nextId } = require('./store');

const isConfigured = () => Boolean(process.env.NOTIFY_API_KEY);

const TEMPLATES = {
  applied: { name: '신청 접수 확인', body: '{name}님, {title} 신청이 접수되었습니다. 확인코드: {code}' },
  confirmed: { name: '참가 확정 안내', body: '{name}님, {title} 참가가 확정되었습니다. {date} / {place}' },
  reminder: { name: '행사 D-1 리마인드', body: '{name}님, 내일 {title}이 열립니다. {date} / {place}' },
  cancelled: { name: '신청 취소 안내', body: '{name}님, {title} 신청이 취소 처리되었습니다.' },
};

function render(body, ctx) {
  return body.replace(/\{(\w+)\}/g, (_, k) => ctx[k] ?? '');
}

/**
 * @param {string} templateKey TEMPLATES 의 키
 * @param {Array}  targets     [{name, phone, code}]
 * @returns {Object} 발송 결과 (mock 여부 포함)
 */
async function send(templateKey, targets, extra = {}) {
  const d = db();
  const tpl = TEMPLATES[templateKey];
  if (!tpl) return { ok: false, error: '알 수 없는 템플릿입니다.' };

  const ctx = {
    title: d.event.title,
    date: d.event.date_text,
    place: d.event.place,
    ...extra,
  };
  const mode = isConfigured() ? 'real' : 'mock';

  // real 모드에서는 여기서 발송 대행사 API를 호출한다.
  // 계약한 채널에 맞춰 이 블록만 교체하면 된다.
  if (mode === 'real') {
    // await fetch(process.env.NOTIFY_ENDPOINT, { ... })
  }

  const entry = {
    id: nextId(d.notify_log),
    to: targets.length === 1 ? `${targets[0].name} (${targets[0].phone})` : `${targets.length}명`,
    template: tpl.name,
    mode,
    sent_at: new Date().toISOString(),
    note: render(tpl.body, { ...ctx, name: targets[0]?.name || '', code: targets[0]?.code || '' }),
  };
  d.notify_log.unshift(entry);
  if (d.notify_log.length > 200) d.notify_log.length = 200;
  save();

  return { ok: true, mode, count: targets.length, entry };
}

module.exports = { send, isConfigured, TEMPLATES };
