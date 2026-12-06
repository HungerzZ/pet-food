'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Miner = require('./mine_clues.js');

test('buildMiningPrompt embeds all 3 topology codewords and compliance rules', () => {
  const prompt = Miner.buildMiningPrompt('评论1：42%蛋白的粮吃了软便\n评论2：豌豆蛋白是不是智商税');
  assert.match(prompt, /猫粮虚标蛋白账/);
  assert.match(prompt, /配料四查法/);
  assert.match(prompt, /猫粮配料尺/);
  assert.match(prompt, /W-13 ~ W-18/);
  assert.match(prompt, /严禁点名造谣/);
});

test('mineCluesWithDeepSeek rejects empty input or missing key and calls OpenAI-compatible chat completions', async () => {
  await assert.rejects(() => Miner.mineCluesWithDeepSeek('   ', { apiKey: 'dummy' }), /为空/);

  const prevDs = process.env.DEEPSEEK_API_KEY;
  const prevVis = process.env.VISION_API_KEY;
  delete process.env.DEEPSEEK_API_KEY;
  delete process.env.VISION_API_KEY;
  try {
    await assert.rejects(() => Miner.mineCluesWithDeepSeek('有评论内容', { apiKey: '' }), /DeepSeek API Key/);
  } finally {
    if (prevDs !== undefined) process.env.DEEPSEEK_API_KEY = prevDs;
    if (prevVis !== undefined) process.env.VISION_API_KEY = prevVis;
  }

  let capturedBody = null;
  const out = await Miner.mineCluesWithDeepSeek('大家都在吵某款烘焙粮是不是虚标高蛋白', {
    apiKey: 'dummy-ds-key',
    fetchImpl: async (url, init) => {
      assert.equal(url, 'https://api.deepseek.com/v1/chat/completions');
      capturedBody = JSON.parse(init.body);
      return {
        ok: true,
        json: async () => ({
          choices: [{ message: { content: '## 一、大流量缝隙切口表\n- W-13 测试切口' } }]
        })
      };
    }
  });

  assert.equal(capturedBody.model, 'deepseek-chat');
  assert.match(out, /W-13/);
});

test('mineCluesByTopic works without any manual raw file', async () => {
  await assert.rejects(() => Miner.mineCluesByTopic('  ', { apiKey: 'dummy' }), /关键词/);
  const out = await Miner.mineCluesByTopic('猫粮 烘焙粮 膨化粮 避坑', {
    apiKey: 'dummy-ds-key',
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        choices: [{ message: { content: '## 一、大流量缝隙切口表\n- 烘焙粮软便' } }]
      })
    })
  });
  assert.match(out, /烘焙粮软便/);
});
