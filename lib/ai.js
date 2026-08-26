/**
 * AI 프로바이더 어댑터 — 전 템플릿 공통 (설계문서 §2 와꾸).
 * 기본값은 카페24 LLM Router. base_url을 바꾸면 다른 프로바이더로 교체된다.
 * OpenAI 호환 규격이라 SDK 없이 fetch만으로 동작한다(의존성 0).
 */
const DEFAULTS = {
  baseUrl: 'https://llm-router.cafe24.com/api/v1',
  model: 'cafe24/auto',
};

/** env → DB 설정 → 코드 기본값 순으로 해석 (env가 항상 이긴다) */
function resolveConfig(settings = {}) {
  return {
    apiKey: process.env.LLM_API_KEY || settings.llm_api_key || '',
    baseUrl: process.env.LLM_BASE_URL || settings.llm_base_url || DEFAULTS.baseUrl,
    model: process.env.LLM_MODEL || settings.llm_model || DEFAULTS.model,
  };
}

const isConfigured = (cfg) => Boolean(cfg.apiKey);
const isCafe24Router = (cfg) => cfg.baseUrl.includes('llm-router.cafe24.com');

/** 상태코드를 고객이 알아들을 말로 — 여기가 이탈을 막는 지점이다 */
function explainError(status, cfg) {
  const buy = isCafe24Router(cfg) ? ' llm-router.cafe24.com 에서 확인하세요.' : '';
  switch (status) {
    case 401:
    case 403: return `API 키가 올바르지 않습니다. 관리자 > AI 설정에서 키를 다시 확인해 주세요.${buy}`;
    case 402: return `크레딧이 부족합니다. 충전 후 다시 시도해 주세요.${buy}`;
    case 404: return ' 지정한 모델을 찾을 수 없습니다. 관리자 > AI 설정에서 모델을 바꿔 보세요.';
    case 429: return '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.';
    default: return `AI 호출에 실패했습니다. (HTTP ${status})`;
  }
}

/**
 * 채팅 호출. 키가 없으면 mock 응답을 돌려준다 — 앱 흐름은 끊기지 않는다.
 * @param {Array}  messages [{role, content}]
 * @param {Object} opts     { settings, mock, model, temperature, maxTokens }
 */
async function chat(messages, opts = {}) {
  const cfg = resolveConfig(opts.settings);

  if (!isConfigured(cfg)) {
    return {
      ok: true,
      mocked: true,
      content: opts.mock || '(샘플 응답입니다. AI 기능을 켜려면 관리자 > AI 설정에서 API 키를 넣으세요.)',
    };
  }

  try {
    const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
      body: JSON.stringify({
        model: opts.model || cfg.model,
        messages,
        temperature: opts.temperature ?? 0.7,
        max_tokens: opts.maxTokens ?? 1024,
      }),
    });
    if (!res.ok) return { ok: false, mocked: false, error: explainError(res.status, cfg) };
    const data = await res.json();
    return { ok: true, mocked: false, content: data.choices?.[0]?.message?.content ?? '' };
  } catch (e) {
    return { ok: false, mocked: false, error: `AI 서버에 연결하지 못했습니다. (${e.message})` };
  }
}

/** 관리자 화면의 [연결 테스트] 버튼용 */
async function testConnection(settings) {
  const r = await chat([{ role: 'user', content: 'ping' }], { settings, mock: null });
  if (r.mocked) return { ok: false, message: 'API 키가 비어 있습니다.' };
  return r.ok ? { ok: true, message: '정상 연결되었습니다.' } : { ok: false, message: r.error };
}

module.exports = { chat, resolveConfig, isConfigured, isCafe24Router, testConnection, DEFAULTS };
