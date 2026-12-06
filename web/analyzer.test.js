'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Analyzer = require('./analyzer.js');

test('quickDiagnose supports multi-select worries, 4 wider budget tiers, and rejects inherited keys', () => {
  const res = Analyzer.quickDiagnose({
    catProfile: 'sensitive',
    budgetTier: '45to70',
    worries: ['fake_protein', 'picky_palatant', 'fake_import']
  });
  assert.equal(res.catProfile, 'sensitive');
  assert.equal(res.budgetTier, '45to70');
  assert.deepEqual(res.worries, ['fake_protein', 'picky_palatant', 'fake_import']);
  assert.equal(res.pitfalls.length, 2);
  assert.equal(res.rules.length, 5); // profile + budget + 3 selected worries
  assert.match(res.badge, /45~70/);

  const topTier = Analyzer.quickDiagnose({
    catProfile: 'kitten',
    budgetTier: '70plus',
    worries: ['soft_stool']
  });
  assert.match(topTier.badge, /70 元\/斤以上/);

  const inherited = Analyzer.quickDiagnose({
    catProfile: 'constructor',
    budgetTier: 'toString',
    worries: ['__proto__', 'constructor']
  });
  assert.equal(inherited.catProfile, 'adult');
  assert.equal(inherited.budgetTier, '25to45');
  assert.deepEqual(inherited.worries, ['just_pick']);
});

test('analyzeCatFood works with ingredient list ONLY and blocks garbage unrecognized text from getting green', () => {
  const valid = Analyzer.analyzeCatFood({
    rawIngredients: '原料组成：鲜鸡肉(45%)、冻鸭肉(20%)、脱骨鸡胸肉(15%)、鸡油、南瓜粉。'
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.nutritionSource, 'none');
  assert.equal(valid.metrics, null);
  assert.equal(valid.summary.grade, 'green');
  assert.equal(valid.fourChecks.find((c) => c.key === 'hiddenCarbs').status, 'neutral');

  const garbage = Analyzer.analyzeCatFood({
    rawIngredients: 'foo、bar、baz'
  });
  assert.equal(garbage.ok, true);
  assert.equal(garbage.summary.grade, 'yellow');
  assert.match(garbage.summary.label, /未认出/);
});

test('extractNutritionFromText handles full-width percent/colon and preserves additives after nutrition block', () => {
  const text =
    '原料组成：鲜鸡肉(42%)、冻鸡胸肉(18%)、脱骨鸭肉(14%)\n营养成分表：粗蛋白质：≥43％ 粗脂肪：≥16％ 粗纤维：≤3.5％ 粗灰分：≤8.5％ 水分：≤10％\n添加剂组成：牛磺酸、BHA';
  const nut = Analyzer.extractNutritionFromText(text);
  assert.deepEqual(nut, { protein: 43, fat: 16, fiber: 3.5, ash: 8.5, moisture: 10 });

  const res = Analyzer.analyzeCatFood({ rawIngredients: text });
  assert.equal(res.ok, true);
  assert.equal(res.nutritionSource, 'auto');
  assert.equal(res.metrics.hiddenCarbs, 19);
  assert.equal(res.summary.grade, 'red');
  assert.equal(res.fourChecks.find((c) => c.key === 'additives').status, 'red');
});

test('parseIngredients detects space-delimited additive section and nested parens cleanly', () => {
  const spaceAddOnly = Analyzer.analyzeCatFood({
    rawIngredients: '添加剂组成 牛磺酸、维生素E'
  });
  assert.equal(spaceAddOnly.ok, false);
  assert.match(spaceAddOnly.error, /添加剂/);

  const nestedBha = Analyzer.analyzeCatFood({
    rawIngredients: '鲜鸡肉、冻鸭肉、脱骨鸡肉、鸡油（抗氧化剂（维生素E）、BHA）'
  });
  assert.equal(nestedBha.ok, true);
  assert.equal(nestedBha.summary.grade, 'red');
  assert.equal(nestedBha.fourChecks.find((c) => c.key === 'additives').status, 'red');

  const dualRed = Analyzer.analyzeCatFood({
    rawIngredients: '鲜鸡肉、冻鸭肉、脱骨鸡肉\n添加剂组成：抗氧化剂 BHA/BHT'
  });
  const addDetail = dualRed.fourChecks.find((c) => c.key === 'additives').detail;
  assert.match(addDetail, /BHA/);
  assert.match(addDetail, /BHT/);
});

test('classifyIngredient distinguishes 三文鱼肉粉 vs 鱼肉粉, excludes flavorings/derivatives, and scans compound plant protein', () => {
  assert.equal(Analyzer.classifyIngredient('三文鱼肉粉').category, 'explicit_meat_meal');
  assert.equal(Analyzer.classifyIngredient('鱼肉粉').category, 'vague_meat');
  assert.equal(Analyzer.classifyIngredient('鲜鱼肉').category, 'vague_meat');
  assert.equal(Analyzer.classifyIngredient('鸡肉香精').category, 'yellow_additive');
  assert.equal(Analyzer.classifyIngredient('牛肉香精').category, 'yellow_additive');
  assert.equal(Analyzer.classifyIngredient('三文鱼胶原蛋白').category, 'other');
  assert.equal(Analyzer.classifyIngredient('鸡蛋粉').category, 'other');

  const compoundPlant = Analyzer.analyzeCatFood({
    rawIngredients: '鲜鸡肉、冻鸭肉、鸡肝、复合蛋白（豌豆蛋白、小麦蛋白）'
  });
  const plantCheck = compoundPlant.fourChecks.find((c) => c.key === 'plantProtein');
  assert.equal(plantCheck.status, 'red');
  assert.match(plantCheck.detail, /豌豆蛋白/);
  assert.match(plantCheck.detail, /小麦蛋白/);
});

test('negative guarantee remainder yields null carbs while preserving independent high-fat warnings', () => {
  const res = Analyzer.analyzeCatFood({
    rawIngredients: '鲜鸡肉、冻鸭肉、脱骨鸡肉、鸡油',
    nutrition: { protein: 50, fat: 30, fiber: 10, ash: 10, moisture: 10 },
    catProfile: 'neutered'
  });
  assert.equal(res.ok, true);
  assert.equal(res.metrics.guaranteeOverlap, true);
  assert.equal(res.metrics.hiddenCarbs, null);
  assert.equal(res.metrics.dryMatterCarbs, null);
  assert.match(res.profileTips[0], /粗脂肪偏高/);
});

test('optional price and weight validate strictly when either is supplied', () => {
  const negWeight = Analyzer.analyzeCatFood({
    rawIngredients: '鲜鸡肉、冻鸭肉、脱骨鸡肉',
    priceYuan: 100,
    weightKg: -2
  });
  assert.equal(negWeight.ok, false);
  assert.match(negWeight.error, /重量/);

  const halfFilled = Analyzer.analyzeCatFood({
    rawIngredients: '鲜鸡肉、冻鸭肉、脱骨鸡肉',
    priceYuan: 100,
    weightKg: ''
  });
  assert.equal(halfFilled.ok, false);
  assert.match(halfFilled.error, /整袋价格/);
});

test('analyzeCatFood scores the 3 built-in samples cleanly via auto-extracted nutrition', () => {
  const cheap = Analyzer.analyzeCatFood(Analyzer.SAMPLES[0]);
  const inflated = Analyzer.analyzeCatFood(Analyzer.SAMPLES[1]);
  const solid = Analyzer.analyzeCatFood(Analyzer.SAMPLES[2]);

  assert.equal(cheap.ok, true);
  assert.equal(cheap.nutritionSource, 'auto');
  assert.equal(cheap.metrics.hiddenCarbs, 36);
  assert.equal(cheap.summary.grade, 'red');

  assert.equal(inflated.ok, true);
  assert.equal(inflated.fourChecks.find((c) => c.key === 'plantProtein').status, 'red');
  assert.ok(inflated.summary.score < solid.summary.score);

  assert.equal(solid.ok, true);
  assert.equal(solid.metrics.hiddenCarbs, 19);
  assert.equal(solid.summary.grade, 'green');
});

test('handles 2-char ASCII comparators, excludes flavor-only fish names, deduplicates subsumed rules, and caps impossible dry matter', () => {
  // 2-char ASCII comparators >= and <= match Unicode forms
  const asciiText = '鲜鸡肉、冻鸭肉、脱骨鸡肉\n粗蛋白>=43% 粗脂肪>=16% 粗纤维<=3.5% 粗灰分<=8.5% 水分<=10%';
  const asciiRes = Analyzer.analyzeCatFood({ rawIngredients: asciiText });
  assert.equal(asciiRes.ok, true);
  assert.equal(asciiRes.nutritionSource, 'auto');
  assert.equal(asciiRes.parsedMainIngredients.length, 3);
  assert.equal(asciiRes.metrics.hiddenCarbs, 19);

  // 三文鱼风味 / 三文鱼风味粉 must NOT earn meat or meat-meal credit
  assert.equal(Analyzer.classifyIngredient('三文鱼风味').category, 'yellow_additive');
  assert.equal(Analyzer.classifyIngredient('三文鱼风味粉').category, 'yellow_additive');
  const flavorOnly = Analyzer.analyzeCatFood({
    rawIngredients: '三文鱼风味、鳕鱼风味、金枪鱼风味'
  });
  assert.notEqual(flavorOnly.summary.grade, 'green');

  // Late 小麦谷朊粉 at position 6 must count as 1 late hit (yellow, -10), not 2 hits (red, -24)
  const lateGluten = Analyzer.analyzeCatFood({
    rawIngredients: '鲜鸡肉、冻鸭肉、脱骨鸡肉、鸡肝、鸡油、小麦谷朊粉'
  });
  assert.equal(lateGluten.fourChecks.find((c) => c.key === 'plantProtein').status, 'yellow');

  // Single 宠物饲料复合调味料 must deduct 6 (not 12 for overlapping 复合调味料)
  const singleSeasoning = Analyzer.analyzeCatFood({
    rawIngredients: '鲜鸡肉、冻鸭肉、脱骨鸡肉、宠物饲料复合调味料'
  });
  assert.equal(singleSeasoning.summary.score, 94);

  // Physically impossible dry-matter conversion (>100%) returns null instead of >100%
  const impossibleDm = Analyzer.analyzeCatFood({
    rawIngredients: '鲜鸡肉、冻鸭肉、脱骨鸡肉',
    nutrition: { protein: 75, fat: 10, fiber: 3, ash: 5, moisture: 30 }
  });
  assert.equal(impossibleDm.ok, true);
  assert.equal(impossibleDm.metrics.dryMatterProtein, null);
});

test('detectInputKind distinguishes e-commerce share links from ingredient lists', () => {
  const tbShare = Analyzer.detectInputKind('【淘宝】https://e.tb.cn/h.abc123 「某品牌鲜鸡肉低温烘焙猫粮2kg」 点击链接直接打开');
  assert.equal(tbShare.kind, 'link');
  assert.equal(tbShare.extractedTitle, '某品牌鲜鸡肉低温烘焙猫粮2kg');
  assert.equal(tbShare.url, 'https://e.tb.cn/h.abc123');

  const ing = Analyzer.detectInputKind('原料组成：鲜鸡肉(45%)、冻鸭肉(20%)、鸡肝');
  assert.equal(ing.kind, 'ingredients');
});
