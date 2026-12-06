'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Dy = require('./douyin_to_clues.js');

test('extractVideoIds parses raw IDs and full douyin video URLs without duplicates', () => {
  const ids = Dy.extractVideoIds(
    '7412345678901234567, https://www.douyin.com/video/7498765432109876543?mode=1 7412345678901234567 invalid'
  );
  assert.deepEqual(ids, ['7412345678901234567', '7498765432109876543']);
});

test('extractFavoriteVideoIds and parseJsonOutput preserve 19-digit video IDs without precision loss', () => {
  const parsed = Dy.parseJsonOutput(
    '{"ok":true,"data":{"list":[{"item_id":"7411111111111111111","title":"猫粮配料表避坑","high_quality_text":"逐字稿内容"},{"video_id":7422222222222222222,"desc":"烘焙粮测评"}]}}'
  );
  const list = Dy.extractFavoriteVideoIds(parsed);
  assert.equal(list.length, 2);
  assert.equal(list[0].id, '7411111111111111111');
  assert.equal(list[0].inlineText, '逐字稿内容');
  assert.equal(list[1].id, '7422222222222222222');
});

test('fetchVideoTranscript parses high_quality_text from CLI JSON output', () => {
  const text = Dy.fetchVideoTranscript('7411111111111111111', () =>
    JSON.stringify({ ok: true, data: { high_quality_text: '买猫粮别只看正面大字' } })
  );
  assert.equal(text, '买猫粮别只看正面大字');
});
