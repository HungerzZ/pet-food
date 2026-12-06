'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { loadDotEnv } = require('../server/server.js');

const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_OUTPUT_DIR = path.join(ROOT_DIR, 'topology', 'drafts');
const MAX_INPUT_CHARS = 18000;

function buildMiningPrompt(rawMaterial, topicName) {
  const topic = topicName || '猫粮·配料排雷与避坑';
  const trimmed = String(rawMaterial || '').trim().slice(0, MAX_INPUT_CHARS);

  return [
    '你是“AI 线索拓扑获客”项目的实战内容策划，全程用接地气的大白话，不堆专业黑话。',
    '当前试验切口：' + topic,
    '必须自然嵌入的 3 个换乘暗号（像真实铲屎官/内行分享，绝不能写硬广）：',
    '1. 暗号 A：猫粮虚标蛋白账（搭配：植物蛋白充数、隐形碳水估算）',
    '2. 暗号 B：配料四查法（前三位真肉、植物蛋白凑数、隐形碳水估算、争议添加剂）',
    '3. 暗号 C：猫粮配料尺（仅在中转层顺口提起，像自己做/收藏的免费排雷小工具，不能像硬广推销）',
    '',
    '合规铁律：',
    '- 严禁点名造谣骂任何真实品牌是“毒粮”；所有避坑只讲公开配料表规律和消费套路；',
    '- 严禁做医疗治病承诺；如涉及猫咪尿闭/持续呕吐等急症必须提醒立即就医。',
    '',
    '请根据下面抓取的大流量视频逐字稿与评论区素材，按 Markdown 输出两部分内容：',
    '## 一、大流量缝隙切口表（补入 W-13 ~ W-18）',
    '提炼 6 个“大家吵得最凶、但评论区没人讲透、用户看完会忍不住去问 AI 2~5 轮”的细小切口，用表格输出：编号 | 适合平台 | 评论区真实吵架点 | 切入角度 | 埋入暗号。',
    '',
    '## 二、首批 4 条可直接微调发布的线索草稿（多角度互补，绝不重复）',
    '- 草稿 1（小红书 · 外圈种怀疑）：踩坑吐槽口吻，只抛暗坑、埋暗号 A，不给全解；',
    '- 草稿 2（抖音图文/口播 · 外圈种怀疑）：30 秒快节奏大白话，拆穿一个文字游戏，埋暗号 A/B；',
    '- 草稿 3（知乎回答 · 中转层立标准+造麻烦感）：讲透「配料四查法」，摊开自己一款款扒详情页多费劲，自然带出「猫粮配料尺」；',
    '- 草稿 4（小红书干货 · 中转层晒方法）：配料表避雷速查图思路，自然带出「猫粮配料尺」。',
    '',
    '--- 原始大流量逐字稿与评论区素材如下 ---',
    trimmed
  ].join('\n');
}

function buildTopicPrompt(topicQuery) {
  return [
    '你是“AI 线索拓扑获客”项目的实战内容策划，全程用接地气的大白话，不堆专业黑话。',
    '检索主题关键词：' + String(topicQuery || '').trim(),
    '请基于抖音、小红书、知乎评论区围绕该主题大家吵得最凶的真实痛点，产出 6 个细小切口和 4 条跨平台草稿。',
    '必须自然嵌入的 3 个换乘暗号（像真实铲屎官分享，绝不写硬广、绝不点名抹黑真实品牌）：',
    '1. 暗号 A：猫粮虚标蛋白账（搭配：植物蛋白充数、隐形碳水估算）',
    '2. 暗号 B：配料四查法（前三位真肉、植物蛋白凑数、隐形碳水估算、争议添加剂）',
    '3. 暗号 C：猫粮配料尺（仅在中转层顺口提起，像自己收藏的免费小工具，不硬广推销）',
    '',
    '合规铁律：严禁点名造谣骂任何真实品牌是“毒粮”；严禁做医疗治病承诺；尿闭/持续呕吐等急症必须提醒立即就医。',
    '',
    '## 一、大流量缝隙切口表（6 条高频吵架点）',
    '用 Markdown 表格输出：序号 | 平台 | 评论区真实吵架点 | 切入角度 | 埋入暗号。',
    '',
    '## 二、4 条可直接微调发布的跨平台线索草稿（小红书外圈、抖音口播、知乎中转、小红书中转各 1 条）'
  ].join('\n');
}

async function callDeepSeekText(prompt, options) {
  const opts = options || {};
  const apiBase = String(
    opts.apiBase || process.env.TEXT_API_BASE || process.env.VISION_API_BASE || 'https://api.deepseek.com/v1'
  ).replace(/\/+$/, '');
  const apiKey = opts.apiKey || process.env.DEEPSEEK_API_KEY || process.env.VISION_API_KEY || '';
  const model = opts.model || process.env.TEXT_MODEL || 'deepseek-chat';
  const fetchImpl = opts.fetchImpl || globalThis.fetch;

  if (!apiKey) {
    throw new Error('未找到 DeepSeek API Key，请确认项目根目录 .env 中已填写 VISION_API_KEY 或 DEEPSEEK_API_KEY。');
  }

  const resp = await fetchImpl(apiBase + '/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + apiKey
    },
    body: JSON.stringify({
      model: model,
      temperature: 0.7,
      messages: [
        { role: 'system', content: '你是一个擅长用大白话写小红书、抖音、知乎真实经验帖的实操助手，不写浮夸硬广，不做品牌抹黑。' },
        { role: 'user', content: prompt }
      ]
    })
  });

  if (!resp.ok) {
    throw new Error('DeepSeek 接口返回异常（HTTP ' + resp.status + '），请检查 .env 里的 Key 和模型名。');
  }

  const payload = await resp.json();
  const content =
    payload &&
    payload.choices &&
    payload.choices[0] &&
    payload.choices[0].message &&
    payload.choices[0].message.content;

  if (!content || !String(content).trim()) {
    throw new Error('DeepSeek 未返回有效内容，请稍后重试。');
  }

  return String(content).trim();
}

async function mineCluesWithDeepSeek(rawMaterial, options) {
  const text = String(rawMaterial || '').trim();
  if (!text) {
    throw new Error('输入素材为空，请提供评论素材，或使用 --topic "主题关键词" 直接生成。');
  }
  const prompt = buildMiningPrompt(text, options && options.topicName);
  return callDeepSeekText(prompt, options);
}

async function mineCluesByTopic(topicQuery, options) {
  const q = String(topicQuery || '').trim();
  if (!q) {
    throw new Error('请提供要挖掘的主题关键词，例如：--topic "猫粮 烘焙粮 软便 避坑"');
  }
  const prompt = buildTopicPrompt(q);
  return callDeepSeekText(prompt, options);
}

function formatTimestamp(date) {
  const d = date || new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return (
    d.getFullYear() +
    pad(d.getMonth() + 1) +
    pad(d.getDate()) +
    '_' +
    pad(d.getHours()) +
    pad(d.getMinutes()) +
    pad(d.getSeconds())
  );
}

async function runCli(argv) {
  loadDotEnv(path.join(ROOT_DIR, '.env'));

  const arg1 = argv[2];
  if (!arg1) {
    console.error('用法 1（免找文件，直接按关键词挖）：node scripts/mine_clues.js --topic "猫粮 烘焙粮 避坑"');
    console.error('用法 2（接抖音 CLI 导出的素材文件）：node scripts/mine_clues.js <素材文件路径> [输出文件路径]');
    process.exitCode = 1;
    return;
  }

  let markdown = '';
  let outArg = '';
  if (arg1 === '--topic') {
    const topic = argv[3];
    outArg = argv[4] || '';
    console.log('正在调用 DeepSeek 围绕主题「' + (topic || '') + '」挖掘切口并生成草稿...');
    markdown = await mineCluesByTopic(topic);
  } else {
    const inputPath = path.resolve(process.cwd(), arg1);
    if (!fs.existsSync(inputPath)) {
      console.error('找不到输入文件：' + inputPath);
      process.exitCode = 1;
      return;
    }
    outArg = argv[3] || '';
    const rawMaterial = fs.readFileSync(inputPath, 'utf8');
    console.log('正在调用 DeepSeek 扒取细小切口并生成多角度线索草稿...');
    markdown = await mineCluesWithDeepSeek(rawMaterial);
  }

  const outPath = outArg
    ? path.resolve(process.cwd(), outArg)
    : path.join(DEFAULT_OUTPUT_DIR, 'clues_' + formatTimestamp(new Date()) + '.md');

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, markdown + '\n', 'utf8');
  console.log('完成！已输出到：' + outPath);
}

if (require.main === module) {
  runCli(process.argv).catch(function (err) {
    console.error('执行失败：' + (err && err.message ? err.message : String(err)));
    process.exitCode = 1;
  });
}

module.exports = {
  buildMiningPrompt,
  buildTopicPrompt,
  mineCluesWithDeepSeek,
  mineCluesByTopic,
  formatTimestamp
};
