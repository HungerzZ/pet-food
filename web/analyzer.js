(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CatFoodAnalyzer = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const POLICY = {
    NUTRITION_BOUNDS: [
      { key: 'protein', label: '粗蛋白', min: 1, max: 80 },
      { key: 'fat', label: '粗脂肪', min: 1, max: 50 },
      { key: 'fiber', label: '粗纤维', min: 0, max: 25 },
      { key: 'ash', label: '粗灰分', min: 0, max: 25 },
      { key: 'moisture', label: '水分', min: 0, max: 30 }
    ],
    CARBS_GREEN_MAX: 20,
    CARBS_YELLOW_MAX: 28,
    MIN_PROTEIN_WARN: 30,
    KITTEN_DRY_PROTEIN_REF: 38,
    NEUTERED_CARBS_WARN: 24,
    NEUTERED_FAT_WARN: 19,
    SENSITIVE_CARBS_WARN: 25,
    LOW_PRICE_PER_JIN_CUTOFF: 12,
    LOW_PRICE_PENALTY: 8,
    GREEN_SCORE_MIN: 80,
    YELLOW_SCORE_MIN: 60
  };

  const PLANT_PROTEIN_RULES = [
    { keyword: '豌豆蛋白', label: '豌豆蛋白' },
    { keyword: '玉米蛋白粉', label: '玉米蛋白粉' },
    { keyword: '玉米麸质粉', label: '玉米麸质粉' },
    { keyword: '小麦蛋白', label: '小麦蛋白' },
    { keyword: '小麦谷朊粉', label: '小麦谷朊粉' },
    { keyword: '谷朊粉', label: '谷朊粉' },
    { keyword: '大豆蛋白', label: '大豆蛋白' },
    { keyword: '植物蛋白', label: '植物蛋白' },
    { keyword: '马铃薯蛋白', label: '马铃薯蛋白' },
    { keyword: '土豆蛋白', label: '土豆蛋白' },
    { keyword: '大米蛋白', label: '大米蛋白' },
    { keyword: '豆粕', label: '豆粕' },
    { keyword: '花生粕', label: '花生粕' },
    { keyword: '膨化大豆', label: '膨化大豆' }
  ];

  const RED_ADDITIVE_RULES = [
    { pattern: /(^|[^a-z])bha([^a-z]|$)/i, label: 'BHA（争议防腐剂）', reason: '争议人工合成抗氧化剂' },
    { pattern: /(^|[^a-z])bht([^a-z]|$)/i, label: 'BHT（争议防腐剂）', reason: '争议人工合成抗氧化剂' },
    { keyword: '丁基羟基茴香醚', label: 'BHA（争议防腐剂）', reason: '争议人工合成抗氧化剂' },
    { keyword: '二丁基羟基甲苯', label: 'BHT（争议防腐剂）', reason: '争议人工合成抗氧化剂' },
    { keyword: '乙氧基喹啉', label: '乙氧基喹啉', reason: '高争议合成抗氧化剂' },
    { keyword: '亚硝酸钠', label: '亚硝酸钠', reason: '争议护色防腐剂' },
    { keyword: '焦糖色', label: '焦糖色', reason: '纯染色，对猫没用' },
    { keyword: '人工色素', label: '人工色素', reason: '纯给人类看的颜色' },
    { keyword: '食用色素', label: '食用色素', reason: '纯染色，对猫没用' },
    { keyword: '诱食剂', label: '不明诱食剂', reason: '容易把猫吃挑食' }
  ];

  const YELLOW_ADDITIVE_RULES = [
    { keyword: '香精', label: '食用/肉类香精', reason: '人工增香剂，易让猫挑嘴并掩盖原料气味' },
    { keyword: '风味增强剂', label: '风味增强剂', reason: '未写明来源的提味剂，易挑嘴' },
    { keyword: '宠物饲料复合调味料', label: '宠物饲料复合调味料', reason: '常见增香调味项，留意猫是不是只炫这一款' },
    { keyword: '复合调味料', label: '复合调味料', reason: '未写明原料的调味料，易挑嘴' },
    { keyword: '风味', label: '风味调味成分', reason: '仅表示风味调味，不等于真实肉源' },
    { keyword: '卡拉胶', label: '卡拉胶', reason: '部分敏感肠胃猫可能不耐受' },
    { keyword: '三聚磷酸钠', label: '三聚磷酸钠', reason: '磷酸盐类添加，注意多喝水' },
    { keyword: '山梨酸钾', label: '山梨酸钾', reason: '化学防腐剂，更推荐天然维E抗氧化' }
  ];

  const EGG_KEYWORDS = ['全蛋粉', '鸡蛋粉', '蛋黄粉', '鸡蛋白粉', '蛋粉', '鸡全蛋粉'];
  const NON_MEAT_DERIVATIVE_KEYWORDS = ['胶原蛋白', '软骨素', '骨粉', '壳粉', '提取物', '抽出物'];

  const VAGUE_MEAT_KEYWORDS = [
    '肉类及其副产品',
    '肉类副产品',
    '禽类副产品',
    '动物副产品',
    '肉骨粉',
    '羽毛粉',
    '禽肉粉',
    '家禽肉粉',
    '杂鱼粉',
    '动物肉粉',
    '不明肉粉'
  ];

  const GENERIC_FISH_EXACT_OR_SUB = ['鲜鱼肉', '冻鱼肉', '鱼肉粉', '鱼粉', '鱼肉'];

  const GRAIN_STARCH_KEYWORDS = [
    '玉米',
    '小麦',
    '全小麦',
    '大米',
    '碎米',
    '糙米',
    '燕麦',
    '高粱',
    '大麦',
    '红薯',
    '甘薯',
    '木薯',
    '马铃薯',
    '土豆',
    '豌豆',
    '鹰嘴豆',
    '扁豆',
    '蚕豆',
    '淀粉',
    '麦麸',
    '米糠'
  ];

  const NAMED_LAND_ANIMALS = ['鸡', '鸭', '鹅', '火鸡', '鸽', '鹌鹑', '牛', '羊', '鹿', '兔', '猪'];

  const NAMED_SEAFOOD_SPECIES = [
    '三文鱼', '鲑鱼', '鳕鱼', '金枪鱼', '鲭鱼', '沙丁鱼', '鳀鱼', '鲱鱼', '马鲛鱼', '磷虾', '秋刀鱼', '青花鱼'
  ];

  const MEAT_MEAL_SUFFIXES = ['肉粉', '鱼粉', '肝粉', '心粉', '虾粉'];

  const SAMPLES = [
    {
      id: 'cheap_starch',
      name: '踩雷便宜粮长啥样',
      desc: '前三位塞谷物与不明肉粉',
      catProfile: 'adult',
      rawIngredients:
        '原料组成：玉米、小麦、禽肉粉、玉米蛋白粉、鸡油、豆粕、大米、肉骨粉、宠物饲料复合调味料。\n添加剂组成：牛磺酸、维生素E、焦糖色、BHA。\n粗蛋白≥30% 粗脂肪≥11% 粗纤维≤4% 粗灰分≤9% 水分≤10%'
    },
    {
      id: 'inflated_protein',
      name: '网红虚标粮长啥样',
      desc: '拿豌豆蛋白凑 42% 高蛋白',
      catProfile: 'sensitive',
      rawIngredients:
        '原料组成：鸡肉粉(26%)、豌豆蛋白(16%)、红薯粉(12%)、鲜鸡肉(10%)、马铃薯淀粉、鸡油、风味增强剂、酶解鸡肝粉。\n添加剂组成：牛磺酸、果寡糖、维生素E。\n粗蛋白≥42% 粗脂肪≥16% 粗纤维≤4.5% 粗灰分≤8.5% 水分≤10%'
    },
    {
      id: 'solid_meat',
      name: '扎实真肉粮长啥样',
      desc: '前三位鲜肉/冻肉，配料干净',
      catProfile: 'neutered',
      rawIngredients:
        '原料组成：鲜鸡肉(42%)、冻鸡胸肉(18%)、脱骨鸭肉(14%)、鸡肝(5%)、鸡心(4%)、木薯粉(6%)、鸡油、鱼油、全蛋粉、南瓜粉。\n添加剂组成：牛磺酸、维生素E、迷迭香提取物、果寡糖。\n粗蛋白≥43% 粗脂肪≥16% 粗纤维≤3.5% 粗灰分≤8.5% 水分≤10%'
    }
  ];

  const QUICK_PROFILE_META = {
    kitten: {
      label: '幼猫（1 岁内）',
      pitfall: '买到标着“幼猫粮”但真肉很少、靠豆粉凑高蛋白的款，营养结构不扎实。',
      focusRule: '盯紧前 3 位明确鲜肉/冻肉，确认包装写了“幼猫/全期全价猫粮”达标声明。'
    },
    adult: {
      label: '成年健康猫',
      pitfall: '只看包装大字“42%高蛋白”下单，没看背面其实塞了豌豆蛋白、玉米粉和不明肉粉。',
      focusRule: '前 3 位要能叫出具体动物名（比如鲜鸡肉/冻鸭肉），别选“禽肉粉/肉类副产品”。'
    },
    sensitive: {
      label: '玻璃胃 / 易软便',
      pitfall: '多肉混拼 + 豆类谷物太多 + 油脂重，换粮就容易软便、肠胃不耐受。',
      focusRule: '优先选“单一肉源（比如纯鸡或纯鸭）+ 无豆无谷 + 估算碳水偏低”的清爽配方。'
    },
    neutered: {
      label: '绝育 / 易发胖',
      pitfall: '高淀粉猫粮热量密度偏高，绝育后活动量下降更容易发胖。',
      focusRule: '避开前 5 位满是玉米、红薯、豌豆的高碳水粮，挑颗粒清爽、估算碳水 ≤ 20% 的款，并多引导喝水。'
    }
  };

  const QUICK_BUDGET_META = {
    under25: {
      label: '25 元/斤以内（平价基础档）',
      pitfall: '这个价位最容易撞见低价营销坑：十几块一斤塞满玉米小麦和肉骨粉，或者靠焦糖色、不明诱食剂撑场面。',
      advice: '平价档别贪“高鲜肉+大堆冻干”，认准大厂基础款、前排肉源写清楚、无红灯添加剂最稳。'
    },
    '25to45': {
      label: '25~45 元/斤（国产主力 / 烘焙热销档）',
      pitfall: '网红贴牌最多的一档！经常靠“豌豆蛋白/玉米蛋白粉”把粗蛋白拉到 42% 卖高价（猫粮虚标蛋白账）。',
      advice: '这档已经能买到前三位明确真肉、无豆无谷的扎实国产粮或烘焙粮，买前花 10 秒扫配料表最值。'
    },
    '45to70': {
      label: '45~70 元/斤（经典进口 / 高阶鲜肉档）',
      pitfall: '最容易买到“伪洋牌/假进口”贴牌高价粮，或者碰到进口粮批次受潮、临期串货。',
      advice: '这档除了看配料表，一定要认准官方授权防伪、进境检疫与公开批次质检，别为营销故事多掏冤枉钱。'
    },
    '70plus': {
      label: '70 元/斤以上（顶配进口 / 主食冻干档）',
      pitfall: '高价不等于零踩坑：部分高溢价粮拿一堆花哨草本水果凑卖点，或高脂高肉对玻璃胃猫反而不友好。',
      advice: '顶配预算重点看鲜肉溯源、低温工艺与你家猫的肠胃耐受度，买大袋前务必先买试吃装观察 5 天便便。'
    }
  };

  const QUICK_WORRY_META = {
    just_pick: {
      label: '懒得研究，求省心',
      action: '记住「配料四查法」一句话版：前三位真肉、没豆蛋白、碳水不过高、没 BHA/焦糖色，直接看下方同档位参考思路。'
    },
    fake_protein: {
      label: '怕买到虚标高蛋白',
      action: '拿到袋子先扫 3 个词：豌豆蛋白、玉米蛋白粉、豆粕——只要排在前 5 位，表观蛋白再高也要扣分。'
    },
    soft_stool: {
      label: '怕软便 / 黑下巴',
      action: '避开高淀粉、重喷油与多肉杂烩，买新粮先入试吃装，严格按“7 天换粮法”慢慢混着过渡。'
    },
    oem_trap: {
      label: '怕贴牌网红溢价',
      action: '别只听主播喊“配料表超干净”，直接把详情页配料表复制进本页「查手头这袋粮」10 秒验真身。'
    },
    picky_palatant: {
      label: '怕吃挑嘴 / 含诱食剂',
      action: '避开写着“诱食剂、风味增强剂、香精”或不明“复合调味料”的款，选靠鲜肉本身提香、少重口涂层的配方。'
    },
    fake_import: {
      label: '怕假进口 / 品控翻车',
      action: '买进口粮先查农业农村部进口登记证与官方防伪溯源，买国产粮优先看能否查到近期第三方批次质检报告。'
    }
  };

  const COMPARATOR_SRC = '(?:>=|<=|[≥≤><=])?';

  const NUTRITION_FIELD_PATTERNS = {
    protein: new RegExp('粗蛋白质?\\s*[:：]?\\s*' + COMPARATOR_SRC + '\\s*(\\d+(?:\\.\\d+)?)\\s*%'),
    fat: new RegExp('粗脂肪\\s*[:：]?\\s*' + COMPARATOR_SRC + '\\s*(\\d+(?:\\.\\d+)?)\\s*%'),
    fiber: new RegExp('粗纤维\\s*[:：]?\\s*' + COMPARATOR_SRC + '\\s*(\\d+(?:\\.\\d+)?)\\s*%'),
    ash: new RegExp('粗灰分\\s*[:：]?\\s*' + COMPARATOR_SRC + '\\s*(\\d+(?:\\.\\d+)?)\\s*%'),
    moisture: new RegExp('水分\\s*[:：]?\\s*' + COMPARATOR_SRC + '\\s*(\\d+(?:\\.\\d+)?)\\s*%')
  };

  const NUTRITION_TOKEN_STRIP_REGEX = new RegExp(
    '(?:粗蛋白质?|粗脂肪|粗纤维|粗灰分|水分)\\s*[:：]?\\s*' + COMPARATOR_SRC + '\\s*\\d+(?:\\.\\d+)?\\s*%',
    'g'
  );

  function hasOwn(obj, key) {
    return typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key);
  }

  function quickDiagnose(input) {
    const safe = input || {};
    const catProfile = hasOwn(QUICK_PROFILE_META, safe.catProfile) ? safe.catProfile : 'adult';
    const budgetTier = hasOwn(QUICK_BUDGET_META, safe.budgetTier) ? safe.budgetTier : '25to45';

    const rawWorries = Array.isArray(safe.worries)
      ? safe.worries
      : typeof safe.worry === 'string'
        ? [safe.worry]
        : [];
    const worries = [];
    const seenWorry = {};
    for (let i = 0; i < rawWorries.length; i++) {
      const wKey = rawWorries[i];
      if (hasOwn(QUICK_WORRY_META, wKey) && !seenWorry[wKey]) {
        seenWorry[wKey] = true;
        worries.push(wKey);
      }
    }
    if (worries.length === 0) {
      worries.push('just_pick');
    }

    const p = QUICK_PROFILE_META[catProfile];
    const b = QUICK_BUDGET_META[budgetTier];
    const rules = [p.focusRule, b.advice];
    for (let j = 0; j < worries.length; j++) {
      rules.push(QUICK_WORRY_META[worries[j]].action);
    }

    return {
      catProfile: catProfile,
      budgetTier: budgetTier,
      worry: worries[0],
      worries: worries,
      badge: p.label + ' · ' + b.label,
      headline: '给你家哈基米划好重点了：先避开这 2 个最狠的坑，再按下面 ' + rules.length + ' 条对症挑！',
      pitfalls: [p.pitfall, b.pitfall],
      rules: rules
    };
  }

  function round1(num) {
    return Math.round(num * 10) / 10;
  }

  function normalizeFullWidth(text) {
    return String(text || '')
      .replace(/[０-９]/g, function (ch) {
        return String.fromCharCode(ch.charCodeAt(0) - 0xfee0);
      })
      .replace(/％/g, '%')
      .replace(/．/g, '.');
  }

  function normalizeText(text) {
    return normalizeFullWidth(text).trim();
  }

  function extractParenContentsDepthAware(item) {
    const segments = [];
    let depth = 0;
    let buf = '';
    for (let i = 0; i < item.length; i++) {
      const ch = item[i];
      if (ch === '(' || ch === '（') {
        if (depth > 0) {
          buf += ' ';
        }
        depth += 1;
      } else if (ch === ')' || ch === '）') {
        if (depth > 0) {
          depth -= 1;
          if (depth === 0) {
            if (buf.trim()) segments.push(buf.trim());
            buf = '';
          } else {
            buf += ' ';
          }
        }
      } else if (depth > 0) {
        buf += ch;
      }
    }
    if (buf.trim()) segments.push(buf.trim());
    return segments;
  }

  function stripParenGroupsDepthAware(item) {
    let out = '';
    let depth = 0;
    for (let i = 0; i < item.length; i++) {
      const ch = item[i];
      if (ch === '(' || ch === '（') {
        depth += 1;
      } else if (ch === ')' || ch === '）') {
        if (depth > 0) depth -= 1;
      } else if (depth === 0) {
        out += ch;
      }
    }
    return out;
  }

  function stripPercentageAndParens(item) {
    return stripParenGroupsDepthAware(item)
      .replace(/\d+(\.\d+)?\s*%/g, '')
      .replace(/^[\d一二三四五六七八九十]+[.、)）\s]+/, '')
      .trim();
  }

  function extractNutritionFromText(rawText) {
    const text = normalizeText(rawText);
    if (!text) return null;

    const found = {};
    let count = 0;
    const keys = Object.keys(NUTRITION_FIELD_PATTERNS);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const match = NUTRITION_FIELD_PATTERNS[k].exec(text);
      if (match) {
        found[k] = Number(match[1]);
        count += 1;
      }
    }

    return count === 5 ? found : null;
  }

  function stripNutritionFieldsOnly(text) {
    // Strip only nutrition header labels and the 5 bounded nutrition field tokens so later sections like 添加剂组成 remain intact
    return text
      .replace(/(?:产品成分分析保证值|营养成分分析保证值|营养成分表|成分保证值)\s*[:：]?/gi, ' ')
      .replace(NUTRITION_TOKEN_STRIP_REGEX, ' ')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }

  function stripLineNumberPrefixes(block) {
    return block
      .split(/\r?\n/)
      .map(function (line) {
        return line.replace(/^\s*[\d一二三四五六七八九十]+\s*[.、)）]\s*/, '');
      })
      .join('\n');
  }

  function splitAtDepthZero(block) {
    if (!block) return [];
    const preCleaned = stripLineNumberPrefixes(block)
      .replace(/^\s*(原料组成|配料表|主要原料|成分表|配方组成|原材料)(?:\s*[:：]|\s+)?/i, '')
      .replace(/^\s*(添加剂组成|营养添加剂|添加剂)(?:\s*[:：]|\s+)?/i, '');

    const tokens = [];
    let current = '';
    let depth = 0;

    for (let i = 0; i < preCleaned.length; i++) {
      const ch = preCleaned[i];
      if (ch === '(' || ch === '（') {
        depth += 1;
        current += ch;
      } else if (ch === ')' || ch === '）') {
        if (depth > 0) depth -= 1;
        current += ch;
      } else if (depth === 0 && /[、，,;；\r\n]/.test(ch)) {
        const cleaned = current.replace(/[。\.]+$/g, '').trim();
        if (cleaned) tokens.push(cleaned);
        current = '';
      } else {
        current += ch;
      }
    }

    const tail = current.replace(/[。\.]+$/g, '').trim();
    if (tail) tokens.push(tail);

    return tokens.filter(function (s) {
      return (
        s.length > 0 &&
        !/^(原料组成|配料表|主要原料|成分表|配方组成|原材料|添加剂组成|添加剂|营养添加剂)[:：]?$/.test(s)
      );
    });
  }

  function findDepthZeroAdditiveBoundary(text) {
    let depth = 0;
    // Matches 添加剂组成：..., 添加剂组成\n..., or 添加剂组成 牛磺酸...
    const markerRegex = /^(添加剂组成|营养添加剂|添加剂)(?:\s*[:：]|\s+|$)/;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '(' || ch === '（') {
        depth += 1;
      } else if (ch === ')' || ch === '）') {
        if (depth > 0) depth -= 1;
      } else if (depth === 0) {
        const atBoundary = i === 0 || /[\r\n。；;，,、\s]/.test(text[i - 1]);
        if (atBoundary && markerRegex.test(text.slice(i))) {
          return i;
        }
      }
    }
    return -1;
  }

  function parseIngredients(rawText) {
    const cleanedText = stripNutritionFieldsOnly(normalizeText(rawText));
    if (!cleanedText) {
      return { main: [], additives: [], hasAdditiveSection: false };
    }

    const boundaryIdx = findDepthZeroAdditiveBoundary(cleanedText);
    if (boundaryIdx !== -1) {
      const mainPart = cleanedText.slice(0, boundaryIdx).trim();
      const addPart = cleanedText.slice(boundaryIdx).trim();
      return {
        main: splitAtDepthZero(mainPart),
        additives: splitAtDepthZero(addPart),
        hasAdditiveSection: true
      };
    }

    return {
      main: splitAtDepthZero(cleanedText),
      additives: [],
      hasAdditiveSection: false
    };
  }

  function hasAnyKeyword(text, keywords) {
    for (let i = 0; i < keywords.length; i++) {
      if (text.indexOf(keywords[i]) !== -1) {
        return keywords[i];
      }
    }
    return null;
  }

  function filterSubsumedKeywordRules(hits) {
    return hits.filter(function (candidate) {
      if (!candidate.keyword) return true;
      for (let i = 0; i < hits.length; i++) {
        const other = hits[i];
        if (
          other !== candidate &&
          other.keyword &&
          other.keyword.length > candidate.keyword.length &&
          other.keyword.indexOf(candidate.keyword) !== -1
        ) {
          return false;
        }
      }
      return true;
    });
  }

  function matchAllAdditiveRules(lowerText, rules) {
    const hits = [];
    const seen = {};
    for (let i = 0; i < rules.length; i++) {
      const rule = rules[i];
      const hit = rule.pattern ? rule.pattern.test(lowerText) : lowerText.indexOf(rule.keyword) !== -1;
      if (hit && !seen[rule.label]) {
        seen[rule.label] = true;
        hits.push(rule);
      }
    }
    return filterSubsumedKeywordRules(hits);
  }

  function matchAllPlantProteins(lowerText) {
    const hits = [];
    const seen = {};
    for (let i = 0; i < PLANT_PROTEIN_RULES.length; i++) {
      const rule = PLANT_PROTEIN_RULES[i];
      if (lowerText.indexOf(rule.keyword) !== -1 && !seen[rule.label]) {
        seen[rule.label] = true;
        hits.push(rule);
      }
    }
    return filterSubsumedKeywordRules(hits);
  }

  function scanSubIngredients(rawItem) {
    const subRed = [];
    const subYellow = [];
    const subPlant = [];
    const seenRed = {};
    const seenYellow = {};
    const seenPlant = {};
    const segments = extractParenContentsDepthAware(rawItem);

    for (let i = 0; i < segments.length; i++) {
      const parts = segments[i].split(/[、，,;；/\s]+/);
      for (let j = 0; j < parts.length; j++) {
        const lowerPart = parts[j].trim().toLowerCase();
        if (!lowerPart) continue;

        const redHits = matchAllAdditiveRules(lowerPart, RED_ADDITIVE_RULES);
        for (let r = 0; r < redHits.length; r++) {
          if (!seenRed[redHits[r].label]) {
            seenRed[redHits[r].label] = true;
            subRed.push(redHits[r]);
          }
        }

        const yellowHits = matchAllAdditiveRules(lowerPart, YELLOW_ADDITIVE_RULES);
        for (let y = 0; y < yellowHits.length; y++) {
          if (!seenYellow[yellowHits[y].label]) {
            seenYellow[yellowHits[y].label] = true;
            subYellow.push(yellowHits[y]);
          }
        }

        const plantHits = matchAllPlantProteins(lowerPart);
        for (let p = 0; p < plantHits.length; p++) {
          if (!seenPlant[plantHits[p].label]) {
            seenPlant[plantHits[p].label] = true;
            subPlant.push(plantHits[p]);
          }
        }
      }
    }

    return { red: subRed, yellow: subYellow, plant: subPlant };
  }

  function classifyIngredient(rawItem) {
    const base = stripPercentageAndParens(rawItem);
    const lower = base.toLowerCase();
    const sub = scanSubIngredients(rawItem);
    const redRules = matchAllAdditiveRules(lower, RED_ADDITIVE_RULES);
    const yellowRules = matchAllAdditiveRules(lower, YELLOW_ADDITIVE_RULES);
    const plantRules = matchAllPlantProteins(lower);

    if (redRules.length > 0) {
      return {
        raw: rawItem,
        name: base || rawItem,
        category: 'red_additive',
        badge: '红灯添加剂',
        rules: redRules,
        yellowRules: yellowRules,
        subAdditives: sub,
        recognized: true
      };
    }

    if (yellowRules.length > 0) {
      return {
        raw: rawItem,
        name: base || rawItem,
        category: 'yellow_additive',
        badge: '留意调味/添加',
        rules: yellowRules,
        subAdditives: sub,
        recognized: true
      };
    }

    if (hasAnyKeyword(base, EGG_KEYWORDS)) {
      return {
        raw: rawItem,
        name: base || rawItem,
        category: 'other',
        badge: '蛋类辅料',
        subAdditives: sub,
        recognized: true
      };
    }

    if (plantRules.length > 0) {
      return {
        raw: rawItem,
        name: base || rawItem,
        category: 'plant_protein',
        badge: '植物蛋白充数嫌疑',
        rules: plantRules,
        subAdditives: sub,
        recognized: true
      };
    }

    if (hasAnyKeyword(lower, VAGUE_MEAT_KEYWORDS) || base === '肉粉') {
      return {
        raw: rawItem,
        name: base || rawItem,
        category: 'vague_meat',
        badge: '不明肉源/副产品',
        subAdditives: sub,
        recognized: true
      };
    }

    if (hasAnyKeyword(lower, GRAIN_STARCH_KEYWORDS) && lower.indexOf('无谷') === -1) {
      return {
        raw: rawItem,
        name: base || rawItem,
        category: 'grain_starch',
        badge: '谷物/豆类/淀粉',
        subAdditives: sub,
        recognized: true
      };
    }

    // Exclude non-meat derivatives (e.g., 三文鱼胶原蛋白, 鸡骨粉, 迷迭香提取物) before meat credit
    if (hasAnyKeyword(base, NON_MEAT_DERIVATIVE_KEYWORDS)) {
      return {
        raw: rawItem,
        name: base || rawItem,
        category: 'other',
        badge: '功能性辅料',
        subAdditives: sub,
        recognized: true
      };
    }

    // Check explicit named seafood species BEFORE generic fish rules (so 三文鱼肉粉 is explicit_meat_meal, not vague)
    const seafoodSource = hasAnyKeyword(base, NAMED_SEAFOOD_SPECIES);
    const landSource = hasAnyKeyword(base, NAMED_LAND_ANIMALS);

    if (seafoodSource || landSource) {
      if (base.indexOf('油') !== -1) {
        return { raw: rawItem, name: base, category: 'fat_oil', badge: '动物油脂', subAdditives: sub, recognized: true };
      }
      if (base.indexOf('水解') !== -1 || base.indexOf('酶解') !== -1) {
        return { raw: rawItem, name: base, category: 'palatant_meat', badge: '水解动物成分', subAdditives: sub, recognized: true };
      }
      if (hasAnyKeyword(base, MEAT_MEAL_SUFFIXES) || (seafoodSource && base.indexOf('粉') !== -1)) {
        return { raw: rawItem, name: base, category: 'explicit_meat_meal', badge: '明确动物肉粉', subAdditives: sub, recognized: true };
      }
      if (
        seafoodSource ||
        base.indexOf('鲜') !== -1 ||
        base.indexOf('冻') !== -1 ||
        base.indexOf('肉') !== -1 ||
        base.indexOf('肝') !== -1 ||
        base.indexOf('心') !== -1 ||
        base.indexOf('胗') !== -1
      ) {
        return { raw: rawItem, name: base, category: 'explicit_meat', badge: '明确真肉/内脏', subAdditives: sub, recognized: true };
      }
    }

    if (base.indexOf('鱼油') !== -1) {
      return { raw: rawItem, name: base, category: 'fat_oil', badge: '动物油脂', subAdditives: sub, recognized: true };
    }

    if (hasAnyKeyword(base, GENERIC_FISH_EXACT_OR_SUB)) {
      return {
        raw: rawItem,
        name: base || rawItem,
        category: 'vague_meat',
        badge: '不明鱼种原料',
        subAdditives: sub,
        recognized: true
      };
    }

    return {
      raw: rawItem,
      name: base || rawItem,
      category: 'other',
      badge: '常规辅料',
      subAdditives: sub,
      recognized: sub.red.length > 0 || sub.yellow.length > 0 || sub.plant.length > 0
    };
  }

  function hasAnyNutritionInput(nutrition) {
    if (!nutrition || typeof nutrition !== 'object') return false;
    for (let i = 0; i < POLICY.NUTRITION_BOUNDS.length; i++) {
      const val = nutrition[POLICY.NUTRITION_BOUNDS[i].key];
      if (val !== '' && val !== null && typeof val !== 'undefined') {
        return true;
      }
    }
    return false;
  }

  function validateNutrition(nutrition) {
    if (!nutrition || typeof nutrition !== 'object') {
      return { valid: false, error: '请填写完整的 5 项营养成分承诺值。' };
    }

    const parsed = {};
    for (let i = 0; i < POLICY.NUTRITION_BOUNDS.length; i++) {
      const f = POLICY.NUTRITION_BOUNDS[i];
      const rawVal = nutrition[f.key];
      if (rawVal === '' || rawVal === null || typeof rawVal === 'undefined') {
        return { valid: false, error: '如果要算隐形碳水，请把「' + f.label + '」也顺手填上（或者全留空只扫配料表）。' };
      }
      const num = Number(rawVal);
      if (!isFinite(num) || num < f.min || num > f.max) {
        return {
          valid: false,
          error: '「' + f.label + '」数值看起来不太对（干粮正常在 ' + f.min + '% ~ ' + f.max + '% 之间），请核对包装。'
        };
      }
      parsed[f.key] = num;
    }

    if (parsed.protein + parsed.fat > 100) {
      return {
        valid: false,
        error: '粗蛋白与粗脂肪两项之和已超过 100%，请核对包装数字。'
      };
    }

    return { valid: true, values: parsed };
  }

  function validateOptionalPriceWeight(rawPrice, rawWeight) {
    const hasPrice = rawPrice !== '' && rawPrice !== null && typeof rawPrice !== 'undefined';
    const hasWeight = rawWeight !== '' && rawWeight !== null && typeof rawWeight !== 'undefined';

    if (!hasPrice && !hasWeight) {
      return { valid: true, pricePerJin: null };
    }

    if (hasPrice !== hasWeight) {
      return { valid: false, error: '如果要算每斤单价，请把「整袋价格」和「整袋重量」两个数都填上（都不算可全留空）。' };
    }

    const price = Number(rawPrice);
    const weight = Number(rawWeight);
    if (!isFinite(price) || price <= 0) {
      return { valid: false, error: '「整袋价格」需要填大于 0 的数字。' };
    }
    if (!isFinite(weight) || weight <= 0) {
      return { valid: false, error: '「整袋重量」需要填大于 0 的公斤数（例如 2.5）。' };
    }

    return { valid: true, pricePerJin: round1(price / (weight * 2)) };
  }

  function buildProfileTips(catProfile, metrics, plantHits, grainTop5Count, fat, rawProtein) {
    const tips = [];

    if (catProfile === 'kitten') {
      if (metrics && metrics.dryMatterProtein !== null) {
        tips.push(
          '幼猫蛋白参考：按包装最低蛋白与最高水分粗算，干物质粗蛋白粗估值约 ' +
            metrics.dryMatterProtein +
            '%（仅为承诺值参考，不等同于实测值）。请同时核对包装上的“幼猫/全期全价猫粮”达标声明。'
        );
      } else {
        tips.push('幼猫提醒：除了看配料真肉多不多，记得确认包装标明“幼猫/全期全价猫粮”营养达标声明。');
      }
    } else if (catProfile === 'neutered') {
      const highCarbs = metrics && metrics.hiddenCarbs !== null && metrics.hiddenCarbs > POLICY.NEUTERED_CARBS_WARN;
      const highFat = fat !== null && fat > POLICY.NEUTERED_FAT_WARN;
      if (highCarbs || highFat) {
        const reasons = [];
        if (highCarbs) reasons.push('估算碳水偏高（' + metrics.hiddenCarbs + '%）');
        if (highFat) reasons.push('粗脂肪偏高（' + fat + '%）');
        tips.push('绝育控重提醒：这款' + reasons.join('且') + '，控重期尽量选估算碳水 ≤ 20%、脂肪适中的清爽粮，并多引导喝水。');
      } else {
        tips.push('绝育控重提醒：平时盯紧少淀粉、少谷物，按体重定量喂并多引导喝水。');
      }
    } else if (catProfile === 'sensitive') {
      const highCarbs = metrics && metrics.hiddenCarbs !== null && metrics.hiddenCarbs > POLICY.SENSITIVE_CARBS_WARN;
      if (plantHits.length > 0 || grainTop5Count > 0 || highCarbs) {
        tips.push('玻璃胃提醒：前排含豆类/谷物/植物蛋白或估算淀粉偏高，敏感肠胃猫更容易软便，建议挑单一真肉、无豆无谷配方。');
      } else {
        tips.push('玻璃胃提醒：前排配料相对清爽，但换新粮还是建议先买小试吃装、按 7 天过渡法慢慢换。');
      }
    } else {
      tips.push('大白话口诀：前三位真肉打头、没豆蛋白充数、没红灯防腐剂，就已经避掉大部分常见猫粮坑。');
    }

    return tips;
  }

  function analyzeCatFood(input) {
    const safeInput = input || {};
    const parsedIng = parseIngredients(safeInput.rawIngredients);

    if (parsedIng.main.length === 0) {
      if (parsedIng.hasAdditiveSection && parsedIng.additives.length > 0) {
        return {
          ok: false,
          error: '看起来只贴了「添加剂组成」，请把前面的「原料组成 / 配料表」也一起复制进来。'
        };
      }
      return { ok: false, error: '把猫粮配料表复制贴进框里就行（也可以直接点下面的示例一键体验）。' };
    }

    const priceCheck = validateOptionalPriceWeight(safeInput.priceYuan, safeInput.weightKg);
    if (!priceCheck.valid) {
      return { ok: false, error: priceCheck.error };
    }
    const pricePerJin = priceCheck.pricePerJin;

    let n = null;
    let nutritionSource = 'none';
    if (hasAnyNutritionInput(safeInput.nutrition)) {
      const nutCheck = validateNutrition(safeInput.nutrition);
      if (!nutCheck.valid) {
        return { ok: false, error: nutCheck.error };
      }
      n = nutCheck.values;
      nutritionSource = 'manual';
    } else {
      const extracted = extractNutritionFromText(safeInput.rawIngredients);
      if (extracted) {
        const autoCheck = validateNutrition(extracted);
        if (autoCheck.valid) {
          n = autoCheck.values;
          nutritionSource = 'auto';
        }
      }
    }

    const mainClassified = parsedIng.main.map(classifyIngredient);
    const addClassified = parsedIng.additives.map(classifyIngredient);
    const allClassified = mainClassified.concat(addClassified);

    let metrics = null;
    if (n) {
      const exactRemainder = 100 - n.protein - n.fat - n.fiber - n.ash - n.moisture;
      const guaranteeOverlap = exactRemainder < 0;
      const hiddenCarbs = guaranteeOverlap ? null : round1(exactRemainder);
      const dryMatterRatio = 100 - n.moisture;
      const rawDmProtein = round1((n.protein / dryMatterRatio) * 100);
      const rawDmFat = round1((n.fat / dryMatterRatio) * 100);
      metrics = {
        hiddenCarbs: hiddenCarbs,
        guaranteeOverlap: guaranteeOverlap,
        dryMatterRatio: round1(dryMatterRatio),
        dryMatterProtein: rawDmProtein <= 100 ? rawDmProtein : null,
        dryMatterFat: rawDmFat <= 100 ? rawDmFat : null,
        dryMatterCarbs: guaranteeOverlap ? null : round1((hiddenCarbs / dryMatterRatio) * 100)
      };
    }

    let score = 100;
    const isShortList = mainClassified.length < 3;
    const recognizedCount = mainClassified.filter(function (x) { return x.recognized; }).length;
    const hasPositiveMeatOrIngredientEvidence = recognizedCount > 0;

    // Check 1: Top 3 meat quality
    const top3 = mainClassified.slice(0, 3);
    const top5 = mainClassified.slice(0, 5);
    const firstIsExplicitMeat = top3.length > 0 && top3[0].category === 'explicit_meat';
    const top3ExplicitMeat = top3.filter(function (x) { return x.category === 'explicit_meat'; }).length;
    const top3MeatMeal = top3.filter(function (x) { return x.category === 'explicit_meat_meal'; }).length;
    const top3Vague = top3.filter(function (x) { return x.category === 'vague_meat'; }).length;
    const top3GrainOrPlant = top3.filter(function (x) {
      return x.category === 'grain_starch' || x.category === 'plant_protein';
    }).length;
    const top5GrainCount = top5.filter(function (x) { return x.category === 'grain_starch'; }).length;

    let topMeatStatus = 'green';
    let topMeatDetail = '';
    if (!hasPositiveMeatOrIngredientEvidence) {
      score -= 25;
      topMeatStatus = 'yellow';
      topMeatDetail = '没识别出常见猫粮原料名称，请确认你复制的是包装上的中文「原料组成 / 配料表」。';
    } else if (top3Vague > 0 || top3GrainOrPlant >= 2) {
      score -= 28;
      topMeatStatus = 'red';
      topMeatDetail = '前 3 位里塞了不明肉粉/副产品，或好几样谷物豆类，真肉底子明显偏虚。';
    } else if (isShortList) {
      score -= 15;
      topMeatStatus = 'yellow';
      topMeatDetail = '只贴了 ' + mainClassified.length + ' 项原料，信息不够全，建议把完整配料表全复制进来。';
    } else if (top3GrainOrPlant === 1 || (top3ExplicitMeat === 0 && top3MeatMeal > 0)) {
      score -= 14;
      topMeatStatus = 'yellow';
      topMeatDetail =
        top3GrainOrPlant === 1
          ? '前 3 位里夹杂了谷物淀粉或植物蛋白，真肉不够扎实。'
          : '前 3 位主要是肉粉、少了鲜肉/冻肉，整体用料中规中矩。';
    } else if (top3ExplicitMeat >= 2 && firstIsExplicitMeat) {
      topMeatStatus = 'green';
      topMeatDetail = '第 1 位是明确鲜/冻肉，前 3 位占了 ' + top3ExplicitMeat + ' 样真肉，肉底很扎实。';
    } else if (top3ExplicitMeat >= 2 && !firstIsExplicitMeat) {
      score -= 10;
      topMeatStatus = 'yellow';
      topMeatDetail = '前 3 位有 ' + top3ExplicitMeat + ' 样真肉，但排第 1 位的是「' + top3[0].name + '」不是肉，建议留意含肉占比。';
    } else if (firstIsExplicitMeat && top3MeatMeal >= 1) {
      score -= 5;
      topMeatStatus = 'green';
      topMeatDetail = '第 1 位明确真肉，搭配明确动物肉粉，肉源写得挺清楚。';
    } else {
      score -= 16;
      topMeatStatus = 'yellow';
      topMeatDetail = '前 3 位明确动物真肉偏少，建议再核对包装标注的实际肉源与占比。';
    }

    // Check 2: Plant protein inflation (top-level AND compound parenthetical declarations)
    const plantHits = [];
    for (let i = 0; i < mainClassified.length; i++) {
      const item = mainClassified[i];
      if (item.category === 'plant_protein' && item.rules) {
        for (let r = 0; r < item.rules.length; r++) {
          plantHits.push({
            position: i + 1,
            display: item.rules[r].label + '（排第' + (i + 1) + '位）'
          });
        }
      }
      if (item.subAdditives && item.subAdditives.plant && item.subAdditives.plant.length > 0) {
        const subLabels = item.subAdditives.plant.map(function (p) { return p.label; }).join('、');
        plantHits.push({
          position: i + 1,
          display: item.name + '内含' + subLabels + '（排第' + (i + 1) + '位）'
        });
      }
    }

    let plantStatus = 'green';
    let plantDetail = '';
    const distinctPlantPositions = {};
    plantHits.forEach(function (h) {
      distinctPlantPositions[h.position] = true;
    });
    const plantPositionCount = Object.keys(distinctPlantPositions).length;
    const hasTop5Plant = plantHits.some(function (h) { return h.position <= 5; });
    if (hasTop5Plant || plantPositionCount >= 2) {
      score -= 24;
      plantStatus = 'red';
      plantDetail =
        '揪出植物蛋白充数：' +
        plantHits.map(function (h) { return h.display; }).join('、') +
        '。猫是纯肉食动物，用豆子/谷物蛋白凑出来的高蛋白不好吸收。';
    } else if (plantHits.length === 1) {
      score -= 10;
      plantStatus = 'yellow';
      plantDetail = '靠后位置发现植物蛋白：' + plantHits[0].display + '，会略微拉高表观蛋白。';
    } else if (!hasPositiveMeatOrIngredientEvidence) {
      plantStatus = 'neutral';
      plantDetail = '当前文本未识别出常见猫粮原料，无法确认是否含植物蛋白充数。';
    } else {
      plantStatus = 'green';
      plantDetail = '没发现豌豆蛋白、玉米蛋白粉、豆粕这类常见的充数原料。';
    }

    // Check 3: Hidden carbs (label-based rough approximation; never overclaims exact starch)
    let carbsStatus = 'neutral';
    let carbsDetail = '你只贴了配料表，还没粗算隐形碳水；想顺手看个大概可以点开「补充营养值」（包装背面都有）。';
    if (metrics && n) {
      const autoHint = nutritionSource === 'auto' ? '（已自动从文本抓出 5 项承诺值）' : '';
      if (metrics.guaranteeOverlap) {
        carbsStatus = 'neutral';
        carbsDetail =
          '包装上蛋白/脂肪是最低承诺值，纤维/灰分/水分是最高承诺值，这 5 项相加已超过 100%，无法仅靠减法估算碳水（并非零碳水）' +
          autoHint +
          '。';
      } else if (metrics.hiddenCarbs > POLICY.CARBS_YELLOW_MAX) {
        carbsStatus = 'yellow';
        carbsDetail =
          '按包装承诺值粗算，差值约 ' +
          metrics.hiddenCarbs +
          '%（高于 ' +
          POLICY.CARBS_YELLOW_MAX +
          '% 关注线），提示淀粉类原料可能偏多，建议结合配料表前 5 位和实测报告综合判断' +
          autoHint +
          '。';
      } else if (metrics.hiddenCarbs > POLICY.CARBS_GREEN_MAX) {
        carbsStatus = 'yellow';
        carbsDetail =
          '按包装承诺值粗算，差值约 ' +
          metrics.hiddenCarbs +
          '%（' +
          POLICY.CARBS_GREEN_MAX +
          '%~' +
          POLICY.CARBS_YELLOW_MAX +
          '% 参考区间），仅为承诺值近似估算，建议结合配料表谷物豆类占比判断' +
          autoHint +
          '。';
      } else {
        carbsStatus = 'neutral';
        carbsDetail =
          '按包装承诺值粗算，差值约 ' +
          metrics.hiddenCarbs +
          '%（处于较低参考区间；注：因承诺值含上下限，此数值仅为近似估算，不代表实测值）' +
          autoHint +
          '。';
      }

      if (n.protein < POLICY.MIN_PROTEIN_WARN) {
        score -= 10;
        carbsStatus = 'yellow';
        carbsDetail += ' 另外表观粗蛋白仅 ' + n.protein + '%，偏低。';
      }
    }

    // Check 4: Controversial additives (collect ALL matching rules + nested sub-additives)
    const redAdditives = [];
    const yellowAdditives = [];
    const seenRed = {};
    const seenYellow = {};

    function recordRed(rule) {
      if (!seenRed[rule.label]) {
        seenRed[rule.label] = true;
        redAdditives.push(rule);
      }
    }

    function recordYellow(rule) {
      if (!seenYellow[rule.label]) {
        seenYellow[rule.label] = true;
        yellowAdditives.push(rule);
      }
    }

    for (let k = 0; k < allClassified.length; k++) {
      const item = allClassified[k];
      if (item.category === 'red_additive' && item.rules) {
        for (let r = 0; r < item.rules.length; r++) recordRed(item.rules[r]);
        if (item.yellowRules) {
          for (let y = 0; y < item.yellowRules.length; y++) recordYellow(item.yellowRules[y]);
        }
      } else if (item.category === 'yellow_additive' && item.rules) {
        for (let y = 0; y < item.rules.length; y++) recordYellow(item.rules[y]);
      }
      if (item.subAdditives) {
        for (let r = 0; r < item.subAdditives.red.length; r++) {
          recordRed(item.subAdditives.red[r]);
        }
        for (let y = 0; y < item.subAdditives.yellow.length; y++) {
          recordYellow(item.subAdditives.yellow[y]);
        }
      }
    }

    let additiveStatus = 'green';
    let additiveDetail = '';
    if (redAdditives.length > 0) {
      score -= Math.min(26, redAdditives.length * 14);
      additiveStatus = 'red';
      additiveDetail = '扫出高争议雷区：' + redAdditives.map(function (a) { return a.label; }).join('、') + '，建议直接避开。';
    } else if (yellowAdditives.length > 0) {
      score -= Math.min(12, yellowAdditives.length * 6);
      additiveStatus = 'yellow';
      additiveDetail = '含需留意的调味/添加项：' + yellowAdditives.map(function (a) { return a.label; }).join('、') + '，容易让猫挑食。';
    } else if (!hasPositiveMeatOrIngredientEvidence) {
      additiveStatus = 'neutral';
      additiveDetail = '未识别出常见猫粮原料或添加剂，请核对粘贴内容是否为完整配料表。';
    } else if (!parsedIng.hasAdditiveSection && isShortList) {
      additiveStatus = 'yellow';
      additiveDetail = '原料条数太少且没贴添加剂，暂没看到红灯词，建议补全完整包装再看。';
    } else {
      additiveStatus = 'green';
      additiveDetail = parsedIng.hasAdditiveSection
        ? '原料和添加剂都扫完了，没见 BHA/BHT、焦糖色、不明诱食剂等常见雷区。'
        : '这段文字里没扫出 BHA/BHT、焦糖色、不明诱食剂等红灯词（如果袋子后面另有“添加剂组成”建议也贴进来）。';
    }

    if (pricePerJin !== null && pricePerJin < POLICY.LOW_PRICE_PER_JIN_CUTOFF) {
      score -= POLICY.LOW_PRICE_PENALTY;
    }

    score = Math.max(0, Math.min(100, Math.round(score)));

    const canAwardGreen = hasPositiveMeatOrIngredientEvidence && !isShortList && (top3ExplicitMeat > 0 || top3MeatMeal > 0);
    let grade = 'green';
    let label = '绿灯 · 配料看起来挺扎实';
    let headline = '没扫出明显虚标蛋白或红灯添加剂，整体比较省心。';
    if (score < POLICY.YELLOW_SCORE_MIN || redAdditives.length > 0) {
      grade = 'red';
      label = '红灯 · 暗坑明显，不太推荐买';
      headline = '配料里有明显硬伤（不明肉源、植物蛋白充数、高淀粉或红灯添加剂），建议换一款。';
    } else if (score < POLICY.GREEN_SCORE_MIN || !canAwardGreen) {
      grade = 'yellow';
      if (!hasPositiveMeatOrIngredientEvidence) {
        label = '黄灯 · 未认出有效配料表';
        headline = '粘贴的内容里没有识别出常见猫粮原料，请重新复制包装背面的「原料组成」再测。';
      } else if (isShortList) {
        label = '黄灯 · 配料贴得太少，建议补全';
        headline = '只贴了不到 3 样原料，没办法给完整绿灯，建议把完整配料表复制进来。';
      } else {
        label = '黄灯 · 有小坑，建议多对比';
        headline = '算不上大毒雷但不够扎实，可以顺手对比一下下面同预算更省心的配方。';
      }
    }

    const profileTips = buildProfileTips(
      safeInput.catProfile || 'adult',
      metrics,
      plantHits,
      top5GrainCount,
      n ? n.fat : null,
      n ? n.protein : null
    );

    if (pricePerJin !== null && pricePerJin < POLICY.LOW_PRICE_PER_JIN_CUTOFF) {
      profileTips.push(
        '价格提醒：折合每斤才 ' +
          pricePerJin +
          ' 元（低于 ' +
          POLICY.LOW_PRICE_PER_JIN_CUTOFF +
          ' 元成本线），低价粮真肉很难多，买前一定看公开质检。'
      );
    }

    return {
      ok: true,
      nutritionSource: nutritionSource,
      summary: {
        score: score,
        grade: grade,
        label: label,
        headline: headline,
        pricePerJin: pricePerJin
      },
      metrics: metrics,
      fourChecks: [
        { key: 'topMeat', title: '一查 · 前三真肉底色', status: topMeatStatus, detail: topMeatDetail },
        { key: 'plantProtein', title: '二查 · 植物蛋白充数', status: plantStatus, detail: plantDetail },
        { key: 'hiddenCarbs', title: '三查 · 隐形碳水估算', status: carbsStatus, detail: carbsDetail },
        { key: 'additives', title: '四查 · 红黄灯添加剂', status: additiveStatus, detail: additiveDetail }
      ],
      profileTips: profileTips,
      parsedMainIngredients: mainClassified,
      parsedAdditives: addClassified
    };
  }

  function detectInputKind(rawText) {
    const text = normalizeText(rawText);
    if (!text) {
      return { kind: 'empty', extractedTitle: '', url: '' };
    }

    const urlMatch = /https?:\/\/[^\s，,。；;）)】」]+/i.exec(text);
    const hasPlatformCue =
      /(?:tb\.cn|taobao\.com|tmall\.com|jd\.com|3\.cn|douyin\.com|v\.douyin\.com|xiaohongshu\.com|xhslink\.com|yangkeduo\.com|pinduoduo\.com|【淘宝】|【京东】|复制打开抖音|小红书|淘口令|￥[A-Za-z0-9]{6,}￥)/i.test(
        text
      );
    const looksLikeIngredientList =
      /(?:原料组成|配料表|主要原料|鲜鸡肉|冻鸡|鸡肉粉|鸭肉|三文鱼|玉米|豌豆蛋白|粗蛋白)/i.test(text) &&
      /[、，,;；\r\n]/.test(text);

    if ((urlMatch || hasPlatformCue) && !looksLikeIngredientList) {
      let title = '';
      const bracketMatch = /[「“"《]([^「」“"《》]{3,60})[」”"》]/.exec(text);
      if (bracketMatch) {
        title = bracketMatch[1].trim();
      } else {
        title = text
          .replace(/https?:\/\/\S+/gi, ' ')
          .replace(/【[^】]*】/g, ' ')
          .replace(/￥[A-Za-z0-9]+￥/g, ' ')
          .replace(/(?:复制打开|打开淘宝|打开抖音|打开京东|点击链接直接打开|长按复制)[^\s，,。]*/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 48);
      }
      return {
        kind: 'link',
        extractedTitle: title,
        url: urlMatch ? urlMatch[0] : ''
      };
    }

    return { kind: 'ingredients', extractedTitle: '', url: '' };
  }

  return {
    POLICY: POLICY,
    SAMPLES: SAMPLES,
    quickDiagnose: quickDiagnose,
    detectInputKind: detectInputKind,
    extractNutritionFromText: extractNutritionFromText,
    parseIngredients: parseIngredients,
    classifyIngredient: classifyIngredient,
    validateNutrition: validateNutrition,
    analyzeCatFood: analyzeCatFood
  };
});
