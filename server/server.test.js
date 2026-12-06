'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Server = require('./server.js');

test('validateImageDataUrl accepts jpeg/png/webp data URLs and rejects invalid payloads', () => {
  assert.equal(Server.validateImageDataUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(Server.validateImageDataUrl('data:image/jpeg;base64,/9j/4AAQ='), true);
  assert.equal(Server.validateImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(Server.validateImageDataUrl('https://example.com/a.png'), false);
});

test('parseVisionJson parses raw and fenced JSON and ignores partial nutrition cleanly', () => {
  const fenced = Server.parseVisionJson(
    '```json\n{"ingredientsText":"原料组成：鲜鸡肉、冻鸭肉","nutrition":{"protein":42,"fat":16,"fiber":4,"ash":8,"moisture":10}}\n```'
  );
  assert.equal(fenced.ingredientsText, '原料组成：鲜鸡肉、冻鸭肉');
  assert.deepEqual(fenced.nutrition, { protein: 42, fat: 16, fiber: 4, ash: 8, moisture: 10 });

  const partial = Server.parseVisionJson(
    '{"ingredientsText":"原料组成：鲜鸡肉、冻鸭肉","nutrition":{"protein":42,"fat":null,"fiber":null,"ash":null,"moisture":null}}'
  );
  assert.equal(partial.ingredientsText, '原料组成：鲜鸡肉、冻鸭肉');
  assert.equal(partial.nutrition, null);
});

test('callVisionApi returns 503 error when API key is missing and parses mocked vision response', async () => {
  const prevKey = process.env.VISION_API_KEY;
  delete process.env.VISION_API_KEY;
  try {
    await assert.rejects(
      () => Server.callVisionApi('data:image/png;base64,iVBORw0KGgo=', '', { apiKey: '' }),
      (err) => err.statusCode === 503 && /VISION_API_KEY/.test(err.message)
    );
  } finally {
    if (prevKey !== undefined) process.env.VISION_API_KEY = prevKey;
  }

  const res = await Server.callVisionApi('data:image/png;base64,iVBORw0KGgo=', '', {
    apiKey: 'dummy-test-key',
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: '{"ingredientsText":"原料组成：鲜鸡肉、冻鸭肉、脱骨鸡肉","nutrition":null}'
            }
          }
        ]
      })
    })
  });
  assert.equal(res.ingredientsText, '原料组成：鲜鸡肉、冻鸭肉、脱骨鸡肉');
  assert.equal(res.nutrition, null);
});
