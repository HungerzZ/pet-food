'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '..');
const WEB_DIR = path.join(ROOT_DIR, 'web');
const MAX_BODY_BYTES = 9 * 1024 * 1024;
const ALLOWED_DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=\r\n]+$/;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp'
};

function loadDotEnv(envFilePath) {
  if (!fs.existsSync(envFilePath)) return;
  const lines = fs.readFileSync(envFilePath, 'utf8').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function validateImageDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') return false;
  if (dataUrl.length > MAX_BODY_BYTES) return false;
  return ALLOWED_DATA_URL_RE.test(dataUrl);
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
      let validCount = 0;
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (rawNut[k] !== null && rawNut[k] !== '' && rawNut[k] !== undefined) {
          const num = Number(rawNut[k]);
          if (Number.isFinite(num) && num >= 0 && num <= 100) {
            cleaned[k] = num;
            validCount += 1;
          }
        }
      }
      if (validCount === 5) nutrition = cleaned;
    }
    return { ingredientsText, nutrition };
  } catch (_err) {
    return null;
  }
}

async function callVisionApi(imageDataUrl, extraText, options) {
  const opts = options || {};
  const apiBase = String(opts.apiBase || process.env.VISION_API_BASE || 'https://dashscope.aliyuncs.com/compatible-mode/v1').replace(/\/+$/, '');
  const apiKey = opts.apiKey || process.env.VISION_API_KEY || '';
  const model = opts.model || process.env.VISION_MODEL || 'qwen-vl-plus';
  const fetchImpl = opts.fetchImpl || globalThis.fetch;

  if (!apiKey) {
    const err = new Error('识图服务还没配置 VISION_API_KEY，请复制 .env.example 为 .env 并填入视觉模型密钥后重启服务。');
    err.statusCode = 503;
    throw err;
  }

  const prompt =
    '请仔细识别这张猫粮商品截图或包装背面照片中**真实可见**的文字，只返回严格 JSON（不要加多余解释），格式如下：\n' +
    '{"ingredientsText": "原料组成：...\\n添加剂组成：...", "nutrition": {"protein": 数值或null, "fat": 数值或null, "fiber": 数值或null, "ash": 数值或null, "moisture": 数值或null}}\n' +
    '要求：\n' +
    '1. 严格按图片原文抄录原料组成和添加剂组成，保留百分比与括号，绝对不要脑补图片里没写的内容；\n' +
    '2. 如果图片里看不到配料表，ingredientsText 返回空字符串 ""；\n' +
    '3. nutrition 里分别填粗蛋白、粗脂肪、粗纤维、粗灰分、水分的纯数字（不带%），图片没拍到的项填 null。';

  const userContent = [
    { type: 'text', text: extraText ? prompt + '\n用户补充说明：' + String(extraText).slice(0, 200) : prompt },
    { type: 'image_url', image_url: { url: imageDataUrl } }
  ];

  const resp = await fetchImpl(apiBase + '/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + apiKey
    },
    body: JSON.stringify({
      model: model,
      temperature: 0,
      messages: [{ role: 'user', content: userContent }]
    })
  });

  if (!resp.ok) {
    const err = new Error('视觉模型接口返回异常（HTTP ' + resp.status + '），请检查 .env 配置与模型额度。');
    err.statusCode = 502;
    throw err;
  }

  const payload = await resp.json();
  const content =
    payload &&
    payload.choices &&
    payload.choices[0] &&
    payload.choices[0].message &&
    payload.choices[0].message.content;

  const parsed = parseVisionJson(content);
  if (!parsed) {
    const err = new Error('没能从识图结果中解析出配料表，请换一张更清晰的配料截图重试。');
    err.statusCode = 502;
    throw err;
  }

  return parsed;
}

function sendJson(res, statusCode, body) {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload)
  });
  res.end(payload);
}

function readJsonBody(req) {
  return new Promise(function (resolve, reject) {
    const chunks = [];
    let total = 0;
    let settled = false;
    req.on('data', function (chunk) {
      if (settled) return;
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        settled = true;
        const err = new Error('上传图片体积过大，请控制在 6MB 以内。');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', function () {
      if (settled) return;
      settled = true;
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (_e) {
        const err = new Error('请求内容格式不正确。');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', function () {
      if (settled) return;
      settled = true;
      const err = new Error('读取上传数据失败。');
      err.statusCode = 400;
      reject(err);
    });
  });
}

function serveStaticFile(reqPath, method, res) {
  let cleanPath = (reqPath || '/').split('?')[0];
  if (cleanPath === '/') cleanPath = '/index.html';

  const decoded = decodeURIComponent(cleanPath);
  const fullPath = path.resolve(WEB_DIR, '.' + decoded);
  if (!fullPath.startsWith(WEB_DIR + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.readFile(fullPath, function (err, data) {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Content-Length': data.length
    });
    res.end(method === 'HEAD' ? undefined : data);
  });
}

function createServer(options) {
  return http.createServer(async function (req, res) {
    const urlPath = (req.url || '/').split('?')[0];

    if ((req.method === 'GET' || req.method === 'HEAD') && urlPath === '/health') {
      if (req.method === 'HEAD') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end();
        return;
      }
      sendJson(res, 200, { ok: true, service: 'hajimi-catfood-ruler' });
      return;
    }

    if (req.method === 'POST' && urlPath === '/api/extract') {
      try {
        const body = await readJsonBody(req);
        if (!body || !validateImageDataUrl(body.imageDataUrl)) {
          sendJson(res, 400, { ok: false, error: '请上传有效的 JPG / PNG / WebP 商品截图。' });
          return;
        }
        const extracted = await callVisionApi(body.imageDataUrl, body.extraText, options);
        sendJson(res, 200, {
          ok: true,
          ingredientsText: extracted.ingredientsText,
          nutrition: extracted.nutrition
        });
      } catch (err) {
        const code = err && err.statusCode ? err.statusCode : 500;
        sendJson(res, code, { ok: false, error: err && err.message ? err.message : '识图服务异常。' });
      }
      return;
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
      try {
        serveStaticFile(urlPath, req.method, res);
      } catch (_err) {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Bad Request');
      }
      return;
    }

    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
  });
}

if (require.main === module) {
  loadDotEnv(path.join(ROOT_DIR, '.env'));
  const port = Number(process.env.PORT) || 3456;
  const host = process.env.HOST || '127.0.0.1';
  const server = createServer();
  server.listen(port, host, function () {
    console.log('哈基米猫粮配料尺服务已启动：http://' + host + ':' + port);
  });
}

module.exports = {
  loadDotEnv,
  validateImageDataUrl,
  parseVisionJson,
  callVisionApi,
  createServer
};
