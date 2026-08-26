/**
 * 최초 기동 시 자가 시드 — 첫 화면이 완성품이어야 한다.
 * 지식 문서 3건과 지난 대화 몇 건이 이미 들어 있어서, 배포 직후 바로 써볼 수 있다.
 */
const crypto = require('node:crypto');

function makeAdminPassword() {
  const raw = crypto.randomBytes(6).toString('base64url');
  const salt = crypto.randomBytes(16).toString('hex');
  return { raw, salt, hash: crypto.scryptSync(raw, salt, 32).toString('hex') };
}

function buildSeed() {
  const pw = makeAdminPassword();
  const now = Date.now();
  const min = 60000;

  const docs = [
    {
      id: 1, title: '이용 안내',
      body: '평일 10시부터 19시까지 운영합니다. 점심시간은 12시 30분부터 13시 30분까지입니다.\n'
          + '주말과 공휴일은 쉽니다. 방문 전에 미리 연락 주시면 대기 없이 이용하실 수 있습니다.',
      updated_at: new Date(now - min * 60 * 24 * 3).toISOString(),
    },
    {
      id: 2, title: '오시는 길',
      body: '지하철 2호선 강남역 3번 출구에서 도보 5분 거리입니다.\n'
          + '건물 지하에 주차장이 있고 2시간까지 무료입니다. 주차 등록은 안내데스크에서 도와드립니다.',
      updated_at: new Date(now - min * 60 * 24 * 2).toISOString(),
    },
    {
      id: 3, title: '환불과 변경',
      body: '이용일 3일 전까지는 전액 환불됩니다. 2일 전부터 당일까지는 50%가 환불됩니다.\n'
          + '일정 변경은 한 번까지 무료이며, 그 이후에는 변경 수수료가 붙습니다.',
      updated_at: new Date(now - min * 60 * 24).toISOString(),
    },
  ];

  /* 지난 대화 — 그중 하나는 답하지 못한 질문이다(시그니처가 바로 보이도록) */
  const convos = [
    { id: 1, started_at: new Date(now - min * 180).toISOString(), last_at: new Date(now - min * 178).toISOString() },
    { id: 2, started_at: new Date(now - min * 90).toISOString(), last_at: new Date(now - min * 88).toISOString() },
    { id: 3, started_at: new Date(now - min * 25).toISOString(), last_at: new Date(now - min * 24).toISOString() },
    { id: 4, started_at: new Date(now - min * 60 * 30).toISOString(), last_at: new Date(now - min * 60 * 30 + min).toISOString() },
    { id: 5, started_at: new Date(now - min * 60 * 26).toISOString(), last_at: new Date(now - min * 60 * 26 + min).toISOString() },
    { id: 6, started_at: new Date(now - min * 60 * 20).toISOString(), last_at: new Date(now - min * 60 * 20 + min).toISOString() },
    { id: 7, started_at: new Date(now - min * 60 * 9).toISOString(), last_at: new Date(now - min * 60 * 9 + min).toISOString() },
  ];
  const messages = [
    { id: 1, conv_id: 1, role: 'user', content: '주차 되나요?', at: convos[0].started_at, unknown: false },
    { id: 2, conv_id: 1, role: 'assistant', content: '네, 건물 지하에 주차장이 있고 2시간까지 무료입니다. 주차 등록은 안내데스크에서 도와드립니다.', at: convos[0].last_at, unknown: false },
    { id: 3, conv_id: 2, role: 'user', content: '토요일에도 여나요?', at: convos[1].started_at, unknown: false },
    { id: 4, conv_id: 2, role: 'assistant', content: '주말과 공휴일은 쉽니다. 평일 10시부터 19시까지 운영합니다.', at: convos[1].last_at, unknown: false },
    { id: 5, conv_id: 3, role: 'user', content: '단체로 20명 예약하면 할인이 있나요?', at: convos[2].started_at, unknown: false },
    { id: 6, conv_id: 3, role: 'assistant', content: '죄송합니다. 그 부분은 제가 안내드릴 정보가 없습니다. 담당자에게 연락드리도록 전달하겠습니다.', at: convos[2].last_at, unknown: true },
    { id: 7, conv_id: 4, role: 'user', content: '점심시간에도 하나요?', at: convos[3].started_at, unknown: false },
    { id: 8, conv_id: 4, role: 'assistant', content: '점심시간은 12시 30분부터 13시 30분까지이며 그 시간에는 잠시 쉽니다. 앞뒤 시간으로 방문해 주시면 됩니다.', at: convos[3].last_at, unknown: false },
    { id: 9, conv_id: 5, role: 'user', content: '예약 변경은 어떻게 하나요?', at: convos[4].started_at, unknown: false },
    { id: 10, conv_id: 5, role: 'assistant', content: '일정 변경은 한 번까지 무료입니다. 그 이후에는 변경 수수료가 붙습니다.', at: convos[4].last_at, unknown: false },
    { id: 11, conv_id: 6, role: 'user', content: '환불 규정이 궁금해요', at: convos[5].started_at, unknown: false },
    { id: 12, conv_id: 6, role: 'assistant', content: '이용일 3일 전까지는 전액 환불되고, 2일 전부터 당일까지는 50%가 환불됩니다.', at: convos[5].last_at, unknown: false },
    { id: 13, conv_id: 7, role: 'user', content: '어디로 가면 되나요?', at: convos[6].started_at, unknown: false },
    { id: 14, conv_id: 7, role: 'assistant', content: '지하철 2호선 강남역 3번 출구에서 도보 5분 거리입니다. 건물 지하 주차장은 2시간까지 무료입니다.', at: convos[6].last_at, unknown: false },
  ];

  return {
    docs, convos, messages,
    settings: {
      admin_pw_salt: pw.salt, admin_pw_hash: pw.hash, admin_pw_firstshow: pw.raw,
      biz_name: '오픈랩',
      persona_role: '서비스 이용 안내',
      tone: '정중하게',
      greeting: '안녕하세요! 무엇을 도와드릴까요?',
      /* 빈 대화창은 완성품이 아니다 — 무엇을 물어도 되는지 세 개로 보여준다 */
      starters: '주차 되나요?\n토요일에도 여나요?\n환불은 어떻게 되나요?',
      banned: '',
      llm_base_url: '', llm_model: '', llm_api_key: '',
    },
  };
}

module.exports = { buildSeed, makeAdminPassword };
