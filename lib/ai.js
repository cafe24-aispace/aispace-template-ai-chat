/**
 * AI 모델 부르기. 기본은 카페24 LLM Router 이고, 주소를 바꾸면 OpenAI 호환 규격을 쓰는 다른 서비스로 바뀐다.
 */
const DEFAULTS = {
  baseUrl: 'https://llm-router.cafe24.com/api/v1',
  model: 'cafe24/auto',
};

/** 환경변수, 설정 화면, 기본값 순서로 고른다. 환경변수가 있으면 항상 그것을 쓴다 */
function resolveConfig(settings = {}) {
  return {
    apiKey: process.env.LLM_API_KEY || settings.llm_api_key || '',
    baseUrl: process.env.LLM_BASE_URL || settings.llm_base_url || DEFAULTS.baseUrl,
    model: process.env.LLM_MODEL || settings.llm_model || DEFAULTS.model,
  };
}

const isConfigured = (cfg) => Boolean(cfg.apiKey);
const isCafe24Router = (cfg) => cfg.baseUrl.includes('llm-router.cafe24.com');

/** 오류를 무엇을 고치면 되는지로 바꿔 적는다 */
function explainError(status, cfg) {
  const buy = isCafe24Router(cfg) ? ' llm-router.cafe24.com 에서 확인할 수 있습니다.' : '';
  switch (status) {
    case 401:
    case 403:
      return `API 키가 맞지 않습니다. 설정의 AI 연결에서 키를 다시 확인해 주세요.${buy}`;
    case 402:
      return `크레딧이 부족합니다. 충전 후 다시 시도해 주세요.${buy}`;
    case 404:
      return '적어 둔 모델을 찾지 못했습니다. 설정의 AI 연결에서 모델 이름을 확인해 주세요.';
    case 429:
      return '요청이 너무 많습니다. 잠시 뒤 다시 시도해 주세요.';
    default:
      return `AI가 답하지 못했습니다. 잠시 뒤 다시 해 주세요. (오류 ${status})`;
  }
}

/**
 * 모델에게 묻는다. 키가 없으면 부르지 않고 mocked 를 켜서 돌려준다. 이때 content 는 비어 있다.
 * @param {Array}  messages [{ role, content }]
 * @param {Object} opts     { settings, model, temperature, maxTokens, timeout }
 */
async function chat(messages, opts = {}) {
  const cfg = resolveConfig(opts.settings);

  if (!isConfigured(cfg)) return { ok: true, mocked: true, content: '' };

  try {
    const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      signal: AbortSignal.timeout(opts.timeout ?? 90000) /* 답이 없으면 끝없이 기다리지 않는다 */,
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
    const late = e.name === 'TimeoutError';
    return {
      ok: false,
      mocked: false,
      error: late
        ? 'AI가 제때 답하지 않았습니다. 잠시 뒤 다시 해 주세요.'
        : 'AI 서버에 연결하지 못했습니다. 설정의 AI 연결에서 주소를 확인해 주세요.',
    };
  }
}

/** 설정 화면의 연결 확인 단추가 쓴다 */
async function testConnection(settings) {
  const r = await chat([{ role: 'user', content: 'ping' }], { settings, timeout: 30000 });
  if (r.mocked) return { ok: false, message: 'API 키가 비어 있습니다.' };
  return r.ok ? { ok: true, message: '연결됐습니다.' } : { ok: false, message: r.error };
}

module.exports = { chat, resolveConfig, isConfigured, isCafe24Router, testConnection, DEFAULTS };
