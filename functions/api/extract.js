/**
 * Cloudflare Pages / EdgeOne Pages 无服务器识图函数（POST /api/extract）
 * 部署后在平台后台环境变量配置：
 * - VISION_API_KEY（必填，你的 DeepSeek API Key）
 * - VISION_API_BASE（可选，默认 https://api.deepseek.com/v1）
 * - VISION_MODEL（可选，默认 deepseek-flash）
 */
const ALLOWED_DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=\r\n]+$/;
const MAX_PAYLOAD_CHARS = 9 * 1024 * 1024;

function jsonResponse(body, status) {
  return new Response(JSON.stringify(body), {
    status: status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' }
  });
}

function parseVisionJson(rawContent) {
  const text = String(rawContent || '').trim();
  if (!text) return null;
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const candidate = fenced ? fenced[1].trim() : text;
  try {
    const obj = JSON.parse(candidate);
    if (!obj || typeof obj !== 'object') return null;
    const ingredientsText = typeof obj.ingredientsText === 'string' ? obj.ingredientsText.trim() : '';
    const rawNut = obj.nutrition && typeof obj.nutrition === 'object' ? obj.nutrition : null;
    let nutrition = null;
    if (rawNut) {
      const keys = ['protein', 'fat', 'fiber', 'ash', 'moisture'];
      const cleaned = {};
      let count = 0;
      for (const k of keys) {
        if (rawNut[k] !== null && rawNut[k] !== '' && rawNut[k] !== undefined) {
          const num = Number(rawNut[k]);
          if (Number.isFinite(num) && num >= 0 && num <= 100) {
            cleaned[k] = num;
            count += 1;
          }
        }
      }
      if (count === 5) nutrition = cleaned;
    }
    return { ingredientsText, nutrition };
  } catch (_err) {
    return null;
  }
}

export async function onRequestPost(context) {
  const env = context.env || {};
  const apiKey = env.VISION_API_KEY || '';
  const apiBase = String(env.VISION_API_BASE || 'https://api.deepseek.com/v1').replace(/\/+$/, '');
  const model = env.VISION_MODEL || 'deepseek-flash';

  if (!apiKey) {
    return jsonResponse(
      { ok: false, error: '服务端未配置 VISION_API_KEY 环境变量，请在托管平台后台添加后重试。' },
      503
    );
  }

  let body;
  try {
    const rawText = await context.request.text();
    if (rawText.length > MAX_PAYLOAD_CHARS) {
      return jsonResponse({ ok: false, error: '上传图片体积过大，请控制在 6MB 以内。' }, 413);
    }
    body = JSON.parse(rawText);
  } catch (_err) {
    return jsonResponse({ ok: false, error: '请求格式不正确。' }, 400);
  }

  if (!body || typeof body.imageDataUrl !== 'string' || !ALLOWED_DATA_URL_RE.test(body.imageDataUrl)) {
    return jsonResponse({ ok: false, error: '请上传有效的 JPG / PNG / WebP 商品截图。' }, 400);
  }

  const prompt =
    '请仔细识别这张猫粮商品截图或包装背面照片中真实可见的文字，只返回严格 JSON（不要加多余解释），格式如下：\n' +
    '{"ingredientsText": "原料组成：...\\n添加剂组成：...", "nutrition": {"protein": 数值或null, "fat": 数值或null, "fiber": 数值或null, "ash": 数值或null, "moisture": 数值或null}}\n' +
    '要求：严格按图片原文抄录，绝对不要脑补图片里没写的内容；看不到配料表时 ingredientsText 返回 ""；nutrition 填纯数字或 null。';

  const extra = typeof body.extraText === 'string' && body.extraText.trim()
    ? '\n用户补充说明：' + body.extraText.trim().slice(0, 200)
    : '';

  const resp = await fetch(apiBase + '/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + apiKey
    },
    body: JSON.stringify({
      model: model,
      temperature: 0,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: prompt + extra },
            { type: 'image_url', image_url: { url: body.imageDataUrl } }
          ]
        }
      ]
    })
  });

  if (!resp.ok) {
    return jsonResponse({ ok: false, error: '视觉模型接口返回异常（HTTP ' + resp.status + '）。' }, 502);
  }

  const payload = await resp.json();
  const content =
    payload && payload.choices && payload.choices[0] && payload.choices[0].message && payload.choices[0].message.content;
  const parsed = parseVisionJson(content);
  if (!parsed) {
    return jsonResponse({ ok: false, error: '没能从识图结果中解析出配料表，请换一张清晰截图重试。' }, 502);
  }

  return jsonResponse({ ok: true, ingredientsText: parsed.ingredientsText, nutrition: parsed.nutrition }, 200);
}
