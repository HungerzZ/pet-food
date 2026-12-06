'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { loadDotEnv } = require('../server/server.js');
const { mineCluesWithDeepSeek, formatTimestamp } = require('./mine_clues.js');

const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_OUTPUT_DIR = path.join(ROOT_DIR, 'topology', 'drafts');
const DEFAULT_CLI_WINDOWS = path.join(
  process.env.LOCALAPPDATA || '',
  'douyin-open-cli',
  'bin',
  'douyin-open-cli.exe'
);

function resolveCliBinary() {
  if (process.env.DOUYIN_OPEN_CLI_BIN && fs.existsSync(process.env.DOUYIN_OPEN_CLI_BIN)) {
    return process.env.DOUYIN_OPEN_CLI_BIN;
  }
  if (process.platform === 'win32' && DEFAULT_CLI_WINDOWS && fs.existsSync(DEFAULT_CLI_WINDOWS)) {
    return DEFAULT_CLI_WINDOWS;
  }
  return 'douyin-open-cli';
}

function extractVideoIds(rawList) {
  const ids = [];
  const seen = {};
  const parts = String(rawList || '').split(/[\s,，;；]+/);
  for (let i = 0; i < parts.length; i++) {
    const token = parts[i].trim();
    if (!token) continue;
    const urlMatch = /\/video\/(\d{10,25})/.exec(token);
    const id = urlMatch ? urlMatch[1] : /^\d{10,25}$/.test(token) ? token : '';
    if (id && !seen[id]) {
      seen[id] = true;
      ids.push(id);
    }
  }
  return ids;
}

function parseJsonOutput(stdout) {
  const text = String(stdout || '').trim();
  const start = text.indexOf('{');
  if (start === -1) {
    throw new Error('CLI 未返回 JSON 输出：' + text.slice(0, 120));
  }
  // Preserve 16+ digit integer video IDs as strings before JSON.parse to avoid IEEE-754 precision loss
  const safeJson = text
    .slice(start)
    .replace(/("(?:item_id|video_id|aweme_id|id)"\s*:\s*)(\d{16,25})(?=\s*[,}\]])/g, '$1"$2"');
  return JSON.parse(safeJson);
}

function extractFavoriteVideoIds(favoritesJson) {
  const ids = [];
  const seen = {};
  const data = favoritesJson && favoritesJson.data ? favoritesJson.data : favoritesJson;
  const list =
    (data && (data.list || data.items || data.videos || data.aweme_list || data.collect_list)) ||
    (Array.isArray(data) ? data : []);

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!item || typeof item !== 'object') continue;
    const rawId = item.item_id || item.video_id || item.aweme_id || item.id;
    const idStr = rawId ? String(rawId).trim() : '';
    if (/^\d{10,25}$/.test(idStr) && !seen[idStr]) {
      seen[idStr] = true;
      ids.push({
        id: idStr,
        title: String(item.title || item.desc || '').trim(),
        inlineText: String(item.high_quality_text || '').trim()
      });
    }
  }
  return ids;
}

function runCliJson(args, execImpl) {
  const runner = execImpl || execFileSync;
  const bin = resolveCliBinary();
  const out = runner(bin, args, { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
  return parseJsonOutput(out);
}

function fetchVideoTranscript(videoId, execImpl) {
  const res = runCliJson(['video', 'text', '--video-id', String(videoId)], execImpl);
  if (!res || res.ok === false) {
    return null;
  }
  const d = res.data || {};
  const text = d.high_quality_text || d.text || (d.data && d.data.high_quality_text) || '';
  return String(text || '').trim() || null;
}

async function runCli(argv) {
  loadDotEnv(path.join(ROOT_DIR, '.env'));

  const mode = argv[2];
  if (!mode || (mode !== '--favorites' && mode !== '--ids')) {
    console.error('用法 1（自动拉抖音收藏视频逐字稿 → DeepSeek 出草稿）：');
    console.error('  node scripts/douyin_to_clues.js --favorites [数量，默认10]');
    console.error('用法 2（按指定抖音视频 ID 或链接拉逐字稿 → DeepSeek 出草稿）：');
    console.error('  node scripts/douyin_to_clues.js --ids "7411111111111111111,https://www.douyin.com/video/7422222222222222222"');
    process.exitCode = 1;
    return;
  }

  let targets = [];
  if (mode === '--favorites') {
    const count = Math.max(1, Math.min(30, Number(argv[3]) || 10));
    console.log('正在通过 douyin-open-cli 拉取最近 ' + count + ' 条收藏视频...');
    const favJson = runCliJson(['user', 'favorites', '--count', String(count)]);
    targets = extractFavoriteVideoIds(favJson);
    if (targets.length === 0) {
      console.error('当前账号收藏列表为空（新号还没收藏视频）。可以先在抖音刷到猫粮视频点个⭐收藏，或用 --ids 传入公开视频链接/ID。');
      process.exitCode = 1;
      return;
    }
  } else {
    const ids = extractVideoIds(argv[3]);
    if (ids.length === 0) {
      console.error('未识别到有效的抖音视频 ID 或 /video/<ID> 链接。');
      process.exitCode = 1;
      return;
    }
    targets = ids.map(function (id) {
      return { id: id, title: '', inlineText: '' };
    });
  }

  const blocks = [];
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    let transcript = t.inlineText;
    if (!transcript) {
      console.log('正在提取视频逐字稿 (' + (i + 1) + '/' + targets.length + ')：' + t.id);
      try {
        transcript = fetchVideoTranscript(t.id);
      } catch (_err) {
        transcript = null;
      }
    }
    if (transcript) {
      blocks.push('【视频 ' + t.id + (t.title ? ' · ' + t.title : '') + '】\n' + transcript);
    }
  }

  if (blocks.length === 0) {
    console.error('未能提取到可用视频逐字稿（可能视频无语音文本或不可用）。');
    process.exitCode = 1;
    return;
  }

  console.log('已提取 ' + blocks.length + ' 条逐字稿，正在交给 DeepSeek 扒切口并生成草稿...');
  const markdown = await mineCluesWithDeepSeek(blocks.join('\n\n'));
  const outPath = path.join(DEFAULT_OUTPUT_DIR, 'douyin_clues_' + formatTimestamp(new Date()) + '.md');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, markdown + '\n', 'utf8');
  console.log('完成！已生成草稿：' + outPath);
}

if (require.main === module) {
  runCli(process.argv).catch(function (err) {
    console.error('执行失败：' + (err && err.message ? err.message : String(err)));
    process.exitCode = 1;
  });
}

module.exports = {
  extractVideoIds,
  extractFavoriteVideoIds,
  parseJsonOutput,
  fetchVideoTranscript
};
