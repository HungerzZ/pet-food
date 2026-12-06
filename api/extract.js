'use strict';

const { validateImageDataUrl, callVisionApi } = require('../server/server.js');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method Not Allowed' });
    return;
  }

  const body = req.body && typeof req.body === 'object' ? req.body : null;
  if (!body || !validateImageDataUrl(body.imageDataUrl)) {
    res.status(400).json({ ok: false, error: '请上传有效的 JPG / PNG / WebP 商品截图。' });
    return;
  }

  try {
    const extracted = await callVisionApi(body.imageDataUrl, body.extraText);
    res.status(200).json({
      ok: true,
      ingredientsText: extracted.ingredientsText,
      nutrition: extracted.nutrition
    });
  } catch (err) {
    const code = err && err.statusCode ? err.statusCode : 500;
    res.status(code).json({ ok: false, error: err && err.message ? err.message : '识图服务异常。' });
  }
};
