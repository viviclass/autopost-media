'use strict';
// 唯一接觸模型 API 的地方。要換模型或供應商，只改這個檔案。
const MODELS = {
  fast: () => process.env.MODEL_FAST || 'claude-haiku-5-5',
  main: () => process.env.MODEL_MAIN || 'claude-sonnet-5-5',
};

const hasKey = () => !!process.env.ANTHROPIC_API_KEY;

// 各模型每百萬 token 價格（美元）請依官方價格自行更新，這裡只用來估算
const PRICE = {
  fast: { in: Number(process.env.PRICE_FAST_IN || 1), out: Number(process.env.PRICE_FAST_OUT || 5) },
  main: { in: Number(process.env.PRICE_MAIN_IN || 3), out: Number(process.env.PRICE_MAIN_OUT || 15) },
};

async function complete({ tier = 'fast', system, messages, maxTokens = 1200, mockText }) {
  if (!hasKey()) {
    await new Promise(r => setTimeout(r, 700 + Math.random() * 600));
    return { text: mockText || '（示範模式）尚未設定 ANTHROPIC_API_KEY。', usage: { in: 0, out: 0 }, cost: 0, mock: true };
  }
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({ model: MODELS[tier](), max_tokens: maxTokens, system, messages }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Claude API ${res.status}: ${body.slice(0, 300)}`);
  }
  const data = await res.json();
  const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  const u = { in: data.usage?.input_tokens || 0, out: data.usage?.output_tokens || 0 };
  const cost = (u.in * PRICE[tier].in + u.out * PRICE[tier].out) / 1e6;
  return { text, usage: u, cost, mock: false };
}

module.exports = { complete, hasKey, MODELS };
