/**
 * 收口变现配置文件（上线前把占位链接替换成你自己的高佣链接和付费表链接即可）
 * 注意：所有外链仅允许有效 https:// 地址，且上线前请逐款亲自核对最新包装配料表。
 */
window.CatFoodOffers = {
  // 可选：识图接口地址。通过 `node server/server.js` 启动时留空即可自动走同源 /api/extract；
  // 如果前后端分开部署，在这里填入你的 https:// 识图后端地址。
  extractEndpoint: '',

  affiliateDisclosure: '推广说明：若你通过下方大平台链接下单，本站可能获得平台返佣，不影响你的实际到手价。',

  // 变现口 A：高佣靠谱猫粮选品位（4 档全覆盖，当前为占位示例，上线前请替换为经你核对配料后的真实选品）
  recommendedPlans: [
    {
      id: 'budget_under25',
      tier: 'under25',
      tierLabel: '25元/斤内 · 平价稳妥参考',
      profiles: ['adult', 'neutered'],
      title: '【选品位示例】大厂基础单一肉源膨化粮',
      highlights: ['目标筛查标准：前三位明确动物肉源', '无豆无谷无 BHA/BHT', '拒绝焦糖色与不明肉粉'],
      commissionNote: '占位示例：上线前请在 web/offers.js 替换为经你核对的真实高佣选品链接',
      ctaText: '去大平台看最新活动价',
      url: ''
    },
    {
      id: 'budget_25to45',
      tier: '25to45',
      tierLabel: '25~45元/斤 · 国产主力/烘焙参考',
      profiles: ['adult', 'sensitive', 'neutered', 'kitten'],
      title: '【选品位示例】高鲜肉温和低碳水烘焙/膨化粮',
      highlights: ['目标筛查标准：鲜肉打头、无植物蛋白粉充数', '颗粒清爽少油，适合玻璃胃与绝育控重', '支持查询公开第三方质检批次'],
      commissionNote: '占位示例：上线前请在 web/offers.js 替换为经你核对的主力高佣复购链接',
      ctaText: '去大平台查券 / 看实拍',
      url: ''
    },
    {
      id: 'budget_45to70',
      tier: '45to70',
      tierLabel: '45~70元/斤 · 经典进口/高阶鲜肉参考',
      profiles: ['kitten', 'adult', 'sensitive', 'neutered'],
      title: '【选品位示例】官方授权经典进口无谷高肉粮',
      highlights: ['目标筛查标准：进口登记证与官方防伪可查', '全明确动物蛋白，无不明诱食调味料', '幼猫/全期营养标示完整'],
      commissionNote: '占位示例：上线前请在 web/offers.js 替换为经你核对的高客单高佣链接',
      ctaText: '去官方旗舰店看详情',
      url: ''
    },
    {
      id: 'budget_70plus',
      tier: '70plus',
      tierLabel: '70元/斤以上 · 顶配进口/主食冻干参考',
      profiles: ['kitten', 'adult', 'sensitive'],
      title: '【选品位示例】高端进口鲜肉粮 / 低温主食冻干',
      highlights: ['目标筛查标准：极简高肉配方、原料溯源透明', '低加工少淀粉，复水喂食友好', '建议先购小包试吃观察肠胃适应度'],
      commissionNote: '占位示例：上线前请在 web/offers.js 替换为经你核对的顶配高佣链接',
      ctaText: '去大平台看官方批次',
      url: ''
    }
  ],

  // 变现口 B：19.9 元轻量避坑资料包
  paidGuide: {
    title: '《50 款热门猫粮配料拆解 & 7 天换粮过渡实操表》',
    priceText: '19.9 元',
    contrastCopy: '少买 1 袋踩雷大袋猫粮，就能省下几百块试错成本和翻几十页详情页的时间',
    previewItems: [
      '免费甜头 1：隐形碳水粗算口诀 —— 用 100 减去包装背面的 5 个承诺值可做初步参考（因含上下限仅作近似估算，还需结合配料表里谷物/淀粉排位与实测报告一起看）。',
      '免费甜头 2：换粮 7 天过渡法 —— 第 1~2 天新粮 20%，第 3~4 天 50%，第 5~6 天 75%，第 7 天全换，如便软就退回上一档多稳两天。',
      '免费甜头 3：盯紧“肉类及其副产品 / 禽肉粉 / 豌豆蛋白”这 3 组高频模糊词，看前 5 位 10 秒就能筛掉一半坑。'
    ],
    checkoutUrl: '',
    fallbackContactText: '完整资料包整理上架中，上线前可在 web/offers.js 配置自动发货链接。'
  }
};
