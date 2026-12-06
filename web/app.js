(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root && root.document && root.CatFoodAnalyzer && root.CatFoodOffers) {
    api.initCatFoodApp({
      doc: root.document,
      Analyzer: root.CatFoodAnalyzer,
      Offers: root.CatFoodOffers,
      alertFn: typeof root.alert === 'function' ? root.alert.bind(root) : function () {}
    });
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MASCOT_PET_LINES = [
    '喵呜～摸摸头！买粮先看前 3 位是不是真肉哦！',
    '哈基米叮嘱：看到豌豆蛋白排前面，直接亮黄牌！',
    '干饭积极，挑粮仔细！10 秒扫完不花冤枉钱～',
    '别被“42%高蛋白”大字忽悠，翻背面看配料才稳！'
  ];

  const PROFILE_MASCOT_LINES = {
    kitten: '小奶猫长身体呢，优先挑明确鲜肉 + 幼猫全价标～',
    adult: '干饭哈基米报到！稳稳避开不明肉粉和豆蛋白！',
    sensitive: '玻璃胃要哄着吃～单一肉源 + 无豆无谷更省心！',
    neutered: '胖猪猪控重计划启动！少淀粉多喝水喵～'
  };

  function parseSafeHttpsUrl(rawUrl) {
    if (typeof rawUrl !== 'string') return null;
    const trimmed = rawUrl.trim();
    if (!trimmed) return null;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' || !parsed.hostname) {
        return null;
      }
      return parsed.href;
    } catch (_err) {
      return null;
    }
  }

  function clearNode(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function statusText(status) {
    if (status === 'green') return '绿灯过关';
    if (status === 'yellow') return '黄灯留意';
    if (status === 'neutral') return '参考项';
    return '红灯避雷';
  }

  function pillClassForItem(item) {
    const hasSubRed = item.subAdditives && item.subAdditives.red && item.subAdditives.red.length > 0;
    const hasSubPlant = item.subAdditives && item.subAdditives.plant && item.subAdditives.plant.length > 0;
    if (
      item.category === 'red_additive' ||
      item.category === 'plant_protein' ||
      item.category === 'vague_meat' ||
      hasSubRed ||
      hasSubPlant
    ) {
      return 'pill pill-bad';
    }
    if (item.category === 'explicit_meat') return 'pill pill-good';
    if (item.category === 'explicit_meat_meal') return 'pill pill-meal';
    if (
      item.category === 'grain_starch' ||
      item.category === 'yellow_additive' ||
      (item.subAdditives && item.subAdditives.yellow && item.subAdditives.yellow.length > 0)
    ) {
      return 'pill pill-warn';
    }
    return 'pill pill-neutral';
  }

  function initCatFoodApp(env) {
    const doc = env.doc;
    const Analyzer = env.Analyzer;
    const Offers = env.Offers;
    const alertFn = env.alertFn || function () {};

    const mascotBtn = doc.getElementById('mascotBtn');
    const mascotBubble = doc.getElementById('mascotBubble');

    const tabQuick = doc.getElementById('tabQuick');
    const tabScan = doc.getElementById('tabScan');
    const quickPanel = doc.getElementById('quickPanel');
    const scanPanel = doc.getElementById('scanPanel');

    const quickProfileGroup = doc.getElementById('quickProfileGroup');
    const quickBudgetGroup = doc.getElementById('quickBudgetGroup');
    const quickWorryGroup = doc.getElementById('quickWorryGroup');
    const quickSubmitBtn = doc.getElementById('quickSubmitBtn');
    const quickResult = doc.getElementById('quickResult');
    const quickResultHeading = doc.getElementById('quickResultHeading');
    const quickBadge = doc.getElementById('quickBadge');
    const quickHeadline = doc.getElementById('quickHeadline');
    const quickPitfalls = doc.getElementById('quickPitfalls');
    const quickRules = doc.getElementById('quickRules');
    const jumpToScanBtn = doc.getElementById('jumpToScanBtn');

    const form = doc.getElementById('analyzerForm');
    const uploadZone = doc.getElementById('uploadZone');
    const imageInput = doc.getElementById('imageInput');
    const uploadEmpty = doc.getElementById('uploadEmpty');
    const uploadPreview = doc.getElementById('uploadPreview');
    const previewImg = doc.getElementById('previewImg');
    const uploadFileName = doc.getElementById('uploadFileName');
    const pickImageBtn = doc.getElementById('pickImageBtn');
    const removeImageBtn = doc.getElementById('removeImageBtn');
    const scanSubmitBtn = doc.getElementById('scanSubmitBtn');
    const sampleBar = doc.getElementById('sampleBar');
    const resetBtn = doc.getElementById('resetBtn');
    const errorBox = doc.getElementById('errorBox');
    const infoBox = doc.getElementById('infoBox');
    const resultSection = doc.getElementById('resultSection');
    const resultHeading = doc.getElementById('resultHeading');

    const rawIngredientsEl = doc.getElementById('rawIngredients');
    const proteinEl = doc.getElementById('protein');
    const fatEl = doc.getElementById('fat');
    const fiberEl = doc.getElementById('fiber');
    const ashEl = doc.getElementById('ash');
    const moistureEl = doc.getElementById('moisture');
    const catProfileEl = doc.getElementById('catProfile');
    const priceYuanEl = doc.getElementById('priceYuan');
    const weightKgEl = doc.getElementById('weightKg');

    const verdictBanner = doc.getElementById('verdictBanner');
    const scoreNum = doc.getElementById('scoreNum');
    const verdictLabel = doc.getElementById('verdictLabel');
    const verdictHeadline = doc.getElementById('verdictHeadline');
    const verdictMeta = doc.getElementById('verdictMeta');
    const metricsStrip = doc.getElementById('metricsStrip');
    const checksGrid = doc.getElementById('checksGrid');
    const ingredientCloud = doc.getElementById('ingredientCloud');
    const profileTipsList = doc.getElementById('profileTipsList');

    const tierTabs = doc.getElementById('tierTabs');
    const plansGrid = doc.getElementById('plansGrid');
    const affiliateNote = doc.getElementById('affiliateNote');

    const state = {
      mode: 'quick',
      catProfile: 'adult',
      budgetTier: '25to45',
      worries: ['just_pick'],
      offerTier: 'all',
      petCount: 0,
      lastScanMood: null,
      lastScanMessage: '',
      uploadedImageDataUrl: '',
      uploadedImageName: '',
      isExtracting: false
    };

    const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
    const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
    const fetchFn = env.fetchFn || (typeof globalThis !== 'undefined' && typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);
    const locationProto = env.locationProtocol || (typeof globalThis !== 'undefined' && globalThis.location ? globalThis.location.protocol : 'file:');

    function resolveExtractEndpoint() {
      const configured = Offers && typeof Offers.extractEndpoint === 'string' ? Offers.extractEndpoint.trim() : '';
      if (configured) {
        const safe = parseSafeHttpsUrl(configured);
        if (safe) return safe;
        if (/^\/[a-zA-Z0-9/_-]+$/.test(configured) && (locationProto === 'http:' || locationProto === 'https:')) {
          return configured;
        }
      }
      if (locationProto === 'http:' || locationProto === 'https:') {
        return '/api/extract';
      }
      return null;
    }

    function safeScrollIntoView(el) {
      if (!el || typeof el.scrollIntoView !== 'function') return;
      const reduced =
        typeof globalThis !== 'undefined' &&
        typeof globalThis.matchMedia === 'function' &&
        globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
    }

    function setMascotMood(mood, message) {
      if (!mascotBtn || !mascotBubble) return;
      const safeMood = mood === 'hiss' || mood === 'curious' ? mood : 'happy';
      mascotBtn.classList.remove('mood-happy');
      mascotBtn.classList.remove('mood-curious');
      mascotBtn.classList.remove('mood-hiss');
      mascotBtn.classList.add('mood-' + safeMood);
      mascotBubble.classList.toggle('is-hiss', safeMood === 'hiss');
      if (message) {
        mascotBubble.textContent = message;
      }
    }

    function triggerMascotBoing() {
      if (!mascotBtn) return;
      mascotBtn.classList.remove('is-boing');
      if (typeof mascotBtn.offsetWidth === 'number') {
        void mascotBtn.offsetWidth;
      }
      mascotBtn.classList.add('is-boing');
    }

    function switchMode(mode) {
      const isQuick = mode !== 'scan';
      state.mode = isQuick ? 'quick' : 'scan';
      tabQuick.classList.toggle('active', isQuick);
      tabQuick.setAttribute('aria-pressed', isQuick ? 'true' : 'false');
      tabScan.classList.toggle('active', !isQuick);
      tabScan.setAttribute('aria-pressed', !isQuick ? 'true' : 'false');
      quickPanel.hidden = !isQuick;
      scanPanel.hidden = isQuick;
      if (isQuick) {
        setMascotMood('happy', PROFILE_MASCOT_LINES[state.catProfile] || MASCOT_PET_LINES[0]);
      } else if (resultSection.hidden) {
        setMascotMood('curious', '把配料表贴进来，本喵帮你 10 秒扫雷！');
      } else if (state.lastScanMood) {
        setMascotMood(state.lastScanMood, state.lastScanMessage);
      }
    }

    function syncGroupButtons(container, selectedValue) {
      const btns = container.querySelectorAll('button');
      btns.forEach(function (b) {
        const isSelected = b.getAttribute('data-value') === selectedValue;
        b.classList.toggle('active', isSelected);
        b.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      });
    }

    function syncMultiGroupButtons(container, selectedValues) {
      const btns = container.querySelectorAll('button');
      btns.forEach(function (b) {
        const val = b.getAttribute('data-value');
        const isSelected = selectedValues.indexOf(val) !== -1;
        b.classList.toggle('active', isSelected);
        b.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      });
    }

    function syncTierButtons(tierValue) {
      state.offerTier = tierValue;
      const buttons = tierTabs.querySelectorAll('.tab-btn');
      buttons.forEach(function (b) {
        const isSelected = b.getAttribute('data-tier') === tierValue;
        b.classList.toggle('active', isSelected);
        b.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      });
    }

    function showError(msg) {
      errorBox.textContent = msg;
      errorBox.hidden = false;
      if (infoBox) {
        infoBox.textContent = '';
        infoBox.hidden = true;
      }
    }

    function hideError() {
      errorBox.textContent = '';
      errorBox.hidden = true;
    }

    function showInfo(msg) {
      if (!infoBox) return;
      infoBox.textContent = msg;
      infoBox.hidden = false;
      hideError();
    }

    function hideInfo() {
      if (!infoBox) return;
      infoBox.textContent = '';
      infoBox.hidden = true;
    }

    function clearUploadedImage() {
      state.uploadedImageDataUrl = '';
      state.uploadedImageName = '';
      if (imageInput) imageInput.value = '';
      if (previewImg) previewImg.src = '';
      if (uploadFileName) uploadFileName.textContent = '';
      if (uploadPreview) uploadPreview.hidden = true;
      if (uploadEmpty) uploadEmpty.hidden = false;
    }

    function setUploadedImage(dataUrl, fileName) {
      state.uploadedImageDataUrl = dataUrl;
      state.uploadedImageName = fileName || '商品截图.png';
      if (previewImg) previewImg.src = dataUrl;
      if (uploadFileName) uploadFileName.textContent = state.uploadedImageName;
      if (uploadEmpty) uploadEmpty.hidden = true;
      if (uploadPreview) uploadPreview.hidden = false;
      hideError();
      hideInfo();
      setMascotMood('happy', '收到截图啦！点下面大按钮，哈基米马上看图扫雷～');
    }

    function handleImageFile(file) {
      if (!file) return;
      if (ALLOWED_IMAGE_TYPES.indexOf(file.type) === -1) {
        showError('只支持 JPG / PNG / WebP 格式的商品截图或照片哦。');
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        showError('这张图超过 6MB 啦，麻烦截小一点再传～');
        return;
      }
      const ReaderCtor = env.FileReaderCtor || (typeof FileReader !== 'undefined' ? FileReader : null);
      if (!ReaderCtor) {
        showError('当前环境不支持读取图片文件。');
        return;
      }
      const reader = new ReaderCtor();
      reader.onload = function () {
        if (typeof reader.result === 'string' && reader.result.indexOf('data:image/') === 0) {
          setUploadedImage(reader.result, file.name);
        } else {
          showError('图片读取失败，请换一张截图重试。');
        }
      };
      reader.onerror = function () {
        showError('图片读取出错，请重试。');
      };
      reader.readAsDataURL(file);
    }

    function renderQuickResult(shouldFocus, syncOfferBudget) {
      const diag = Analyzer.quickDiagnose({
        catProfile: state.catProfile,
        budgetTier: state.budgetTier,
        worries: state.worries
      });

      quickBadge.textContent = diag.badge;
      quickHeadline.textContent = diag.headline;

      clearNode(quickPitfalls);
      diag.pitfalls.forEach(function (item) {
        const li = doc.createElement('li');
        li.textContent = item;
        quickPitfalls.appendChild(li);
      });

      clearNode(quickRules);
      diag.rules.forEach(function (item) {
        const li = doc.createElement('li');
        li.textContent = item;
        quickRules.appendChild(li);
      });

      quickResult.hidden = false;
      if (syncOfferBudget) {
        syncTierButtons(diag.budgetTier);
      }
      renderPlans(state.offerTier, state.catProfile);
      setMascotMood('happy', '避坑卡出炉啦！照着下面这几条挑准没错喵～');
      triggerMascotBoing();

      if (shouldFocus) {
        safeScrollIntoView(quickResult);
        if (quickResultHeading && typeof quickResultHeading.focus === 'function') {
          quickResultHeading.focus({ preventScroll: true });
        }
      }
    }

    function renderMetrics(metrics, pricePerJin) {
      clearNode(metricsStrip);
      if (!metrics && pricePerJin === null) {
        metricsStrip.hidden = true;
        return;
      }

      const items = [];
      if (metrics) {
        const carbText = metrics.hiddenCarbs === null ? '无法粗算' : metrics.hiddenCarbs + '%';
        const dmProteinText = metrics.dryMatterProtein === null ? '无法换算' : metrics.dryMatterProtein + '%';
        const dmFatText = metrics.dryMatterFat === null ? '无法换算' : metrics.dryMatterFat + '%';
        items.push({ key: '承诺值碳水粗估', val: carbText });
        items.push({ key: '干物质蛋白粗估', val: dmProteinText });
        items.push({ key: '干物质脂肪粗估', val: dmFatText });
      }
      if (pricePerJin !== null) {
        items.push({ key: '折合每斤单价', val: pricePerJin + ' 元/斤' });
      }

      items.forEach(function (item) {
        const box = doc.createElement('div');
        box.className = 'metric-item';
        const v = doc.createElement('div');
        v.className = 'metric-val';
        v.textContent = item.val;
        const k = doc.createElement('div');
        k.className = 'metric-key';
        k.textContent = item.key;
        box.appendChild(v);
        box.appendChild(k);
        metricsStrip.appendChild(box);
      });
      metricsStrip.hidden = false;
    }

    function renderFourChecks(checks) {
      clearNode(checksGrid);
      checks.forEach(function (c) {
        const card = doc.createElement('div');
        card.className = 'check-card status-' + c.status;

        const titleRow = doc.createElement('div');
        titleRow.className = 'check-title';

        const titleSpan = doc.createElement('span');
        titleSpan.textContent = c.title;

        const badge = doc.createElement('span');
        badge.className = 'status-dot';
        badge.textContent = statusText(c.status);

        titleRow.appendChild(titleSpan);
        titleRow.appendChild(badge);

        const detail = doc.createElement('p');
        detail.className = 'check-detail';
        detail.textContent = c.detail;

        card.appendChild(titleRow);
        card.appendChild(detail);
        checksGrid.appendChild(card);
      });
    }

    function renderIngredientCloud(mainList, addList) {
      clearNode(ingredientCloud);

      mainList.forEach(function (item, idx) {
        const span = doc.createElement('span');
        span.className = pillClassForItem(item);
        span.textContent = idx + 1 + '. ' + item.raw;
        span.title = item.badge;
        ingredientCloud.appendChild(span);
      });

      addList.forEach(function (item) {
        const span = doc.createElement('span');
        span.className = pillClassForItem(item);
        span.textContent = '[添加] ' + item.raw;
        span.title = item.badge;
        ingredientCloud.appendChild(span);
      });
    }

    function renderScanResult(report) {
      verdictBanner.className = 'verdict-banner grade-' + report.summary.grade;
      scoreNum.textContent = String(report.summary.score);
      verdictLabel.textContent = report.summary.label;
      verdictHeadline.textContent = report.summary.headline;
      verdictMeta.textContent =
        '已扫出主要原料 ' +
        report.parsedMainIngredients.length +
        ' 样' +
        (report.parsedAdditives.length > 0 ? ' + 添加剂 ' + report.parsedAdditives.length + ' 样' : '') +
        (report.nutritionSource === 'auto' ? ' · 已自动识别营养值' : '');

      renderMetrics(report.metrics, report.summary.pricePerJin);
      renderFourChecks(report.fourChecks);
      renderIngredientCloud(report.parsedMainIngredients, report.parsedAdditives);

      clearNode(profileTipsList);
      report.profileTips.forEach(function (tip) {
        const li = doc.createElement('li');
        li.textContent = tip;
        profileTipsList.appendChild(li);
      });

      resultSection.hidden = false;

      if (report.summary.grade === 'red') {
        state.lastScanMood = 'hiss';
        state.lastScanMessage = '哈——！！这袋暗坑有点多，哈基米发出哈气预警！';
      } else if (report.summary.grade === 'yellow') {
        state.lastScanMood = 'curious';
        state.lastScanMessage = '嗯？歪头观察中…这袋有小坑，建议多对比下喵～';
      } else {
        state.lastScanMood = 'happy';
        state.lastScanMessage = '喵呜～配料扎实又干净，哈基米点赞过关！';
      }
      setMascotMood(state.lastScanMood, state.lastScanMessage);
      triggerMascotBoing();
    }

    function checkNumericBadInputs() {
      const numericFields = [
        { el: proteinEl, label: '粗蛋白' },
        { el: fatEl, label: '粗脂肪' },
        { el: fiberEl, label: '粗纤维' },
        { el: ashEl, label: '粗灰分' },
        { el: moistureEl, label: '水分' },
        { el: priceYuanEl, label: '整袋价格' },
        { el: weightKgEl, label: '整袋重量' }
      ];
      for (let i = 0; i < numericFields.length; i++) {
        const f = numericFields[i];
        if (f.el && f.el.validity && f.el.validity.badInput) {
          return '「' + f.label + '」输入的不是有效数字，请改回纯数字或留空。';
        }
      }
      return null;
    }

    function runAnalysis(shouldScroll) {
      hideError();
      hideInfo();
      const badInputError = checkNumericBadInputs();
      if (badInputError) {
        showError(badInputError);
        resultSection.hidden = true;
        setMascotMood('curious', '数字好像打错了，改一下再让本喵算哦～');
        return;
      }

      const rawText = rawIngredientsEl.value;
      const inputKind = Analyzer.detectInputKind(rawText);

      // Case 1: Image uploaded -> call vision extract backend to read ingredients automatically
      if (state.uploadedImageDataUrl) {
        runImageExtraction(shouldScroll);
        return;
      }

      // Case 2: User pasted an e-commerce product link / share text without ingredient list
      if (inputKind.kind === 'link') {
        const nameHint = inputKind.extractedTitle ? '「' + inputKind.extractedTitle + '」' : '这个商品';
        resultSection.hidden = true;
        showInfo(
          '已收到 ' +
            nameHint +
            ' 的链接啦！淘宝/抖音/小红书详情页自带防抓取保护，而且配料表都在图片里——请直接截一张商品配料图拖进上面（或按 Ctrl+V 贴图），哈基米 5 秒就能帮你看懂～'
        );
        setMascotMood('curious', '收到商品链接啦！顺手截一张配料图丢上来，本喵秒扫～');
        return;
      }

      const report = Analyzer.analyzeCatFood({
        rawIngredients: rawText,
        nutrition: {
          protein: proteinEl.value,
          fat: fatEl.value,
          fiber: fiberEl.value,
          ash: ashEl.value,
          moisture: moistureEl.value
        },
        catProfile: state.catProfile,
        priceYuan: priceYuanEl.value,
        weightKg: weightKgEl.value
      });

      if (!report.ok) {
        showError(report.error);
        resultSection.hidden = true;
        setMascotMood('curious', '诶？传张商品截图，或者贴段配料表再试试喵～');
        return;
      }

      renderScanResult(report);
      renderPlans(state.offerTier, state.catProfile);

      if (shouldScroll) {
        safeScrollIntoView(resultSection);
        if (resultHeading && typeof resultHeading.focus === 'function') {
          resultHeading.focus({ preventScroll: true });
        }
      }
    }

    function setExtractingUi(loading) {
      state.isExtracting = loading;
      if (scanSubmitBtn) {
        scanSubmitBtn.disabled = loading;
        scanSubmitBtn.textContent = loading ? '🐱 哈基米正在瞪大眼睛识图…' : '🐾 10 秒一键扫雷';
      }
    }

    function runImageExtraction(shouldScroll) {
      if (state.isExtracting) return;
      const endpoint = resolveExtractEndpoint();
      if (!endpoint || !fetchFn) {
        showInfo(
          '你现在是直接双击打开的本地离线网页，还没连上识图服务。在项目目录填好 .env 里的视觉模型 Key 并运行 node server/server.js，就能直接传图自动扫雷！（现在也可以先点上面的示例按钮体验报告效果）'
        );
        setMascotMood('curious', '离线预览模式暂不能联网识图，启动本地识图服务即可全自动看图喵～');
        return;
      }

      setExtractingUi(true);
      setMascotMood('curious', '哈基米正在仔细看这张截图里的配料表，稍等几秒喵…');

      Promise.resolve(
        fetchFn(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageDataUrl: state.uploadedImageDataUrl,
            extraText: rawIngredientsEl.value.trim()
          })
        })
      )
        .then(function (resp) {
          return resp.json().then(function (data) {
            if (!resp.ok || !data || !data.ok) {
              throw new Error((data && data.error) || '识图服务暂时不可用，请稍后重试。');
            }
            return data;
          });
        })
        .then(function (data) {
          setExtractingUi(false);
          if (!data.ingredientsText) {
            showError('这张图里没看清配料表文字，麻烦放大截清「原料组成」那一块再传一次～');
            setMascotMood('curious', '图里字有点看不清，再截清楚一点给本喵看喵～');
            return;
          }
          rawIngredientsEl.value = data.ingredientsText;
          if (data.nutrition && typeof data.nutrition === 'object') {
            if (data.nutrition.protein != null) proteinEl.value = String(data.nutrition.protein);
            if (data.nutrition.fat != null) fatEl.value = String(data.nutrition.fat);
            if (data.nutrition.fiber != null) fiberEl.value = String(data.nutrition.fiber);
            if (data.nutrition.ash != null) ashEl.value = String(data.nutrition.ash);
            if (data.nutrition.moisture != null) moistureEl.value = String(data.nutrition.moisture);
          }
          clearUploadedImage();
          runAnalysis(shouldScroll);
        })
        .catch(function (err) {
          setExtractingUi(false);
          showError(err && err.message ? err.message : '识图失败，请确认识图服务已启动或换张清晰截图重试。');
          setMascotMood('curious', '识图出了点小状况，检查一下服务或换张图试试喵～');
        });
    }

    function setCatProfile(newProfile, options) {
      const opts = options || {};
      state.catProfile = newProfile || 'adult';
      catProfileEl.value = state.catProfile;
      syncGroupButtons(quickProfileGroup, state.catProfile);
      renderPlans(state.offerTier, state.catProfile);

      if (!quickResult.hidden) {
        renderQuickResult(false, false);
      }
      if (!opts.skipScanRefresh && !resultSection.hidden && rawIngredientsEl.value.trim()) {
        runAnalysis(false);
      } else if (state.mode === 'quick') {
        setMascotMood('happy', PROFILE_MASCOT_LINES[state.catProfile] || MASCOT_PET_LINES[0]);
      }
    }

    function renderPlans(tierFilter, profileFilter) {
      clearNode(plansGrid);
      const currentProfile = profileFilter || state.catProfile || 'adult';
      const list = Offers.recommendedPlans.filter(function (plan) {
        const tierOk = tierFilter === 'all' || plan.tier === tierFilter;
        const profileOk =
          !Array.isArray(plan.profiles) ||
          plan.profiles.length === 0 ||
          plan.profiles.indexOf(currentProfile) !== -1;
        return tierOk && profileOk;
      });

      const hasAnyLiveLink = list.some(function (plan) {
        return Boolean(parseSafeHttpsUrl(plan.url));
      });
      if (affiliateNote) {
        if (hasAnyLiveLink && Offers.affiliateDisclosure) {
          affiliateNote.textContent = Offers.affiliateDisclosure;
          affiliateNote.hidden = false;
        } else {
          affiliateNote.textContent = '';
          affiliateNote.hidden = true;
        }
      }

      if (list.length === 0) {
        const empty = doc.createElement('div');
        empty.className = 'plans-empty';
        empty.textContent = '这个预算档暂时没有专门匹配该体质的选品，点上面的「全部预算」就能看到其他合适价位哦。';
        plansGrid.appendChild(empty);
        return;
      }

      list.forEach(function (plan) {
        const card = doc.createElement('div');
        card.className = 'plan-card';

        const top = doc.createElement('div');
        const tier = doc.createElement('div');
        tier.className = 'plan-tier';
        tier.textContent = plan.tierLabel;

        const title = doc.createElement('h3');
        title.className = 'plan-title';
        title.textContent = plan.title;

        const ul = doc.createElement('ul');
        ul.className = 'plan-list';
        plan.highlights.forEach(function (h) {
          const li = doc.createElement('li');
          li.textContent = h;
          ul.appendChild(li);
        });

        top.appendChild(tier);
        top.appendChild(title);
        top.appendChild(ul);

        const safeHref = parseSafeHttpsUrl(plan.url);
        const btn = doc.createElement('a');
        btn.className = safeHref ? 'plan-btn' : 'plan-btn is-placeholder';
        btn.textContent = safeHref ? plan.ctaText : '选品链接配置中';
        if (safeHref) {
          btn.href = safeHref;
          btn.target = '_blank';
          btn.rel = 'noopener noreferrer';
        } else {
          btn.href = '#offersSection';
          btn.title = plan.commissionNote;
          btn.addEventListener('click', function (e) {
            e.preventDefault();
            alertFn(plan.commissionNote);
          });
        }

        card.appendChild(top);
        card.appendChild(btn);
        plansGrid.appendChild(card);
      });
    }

    function renderPaidGuide() {
      const guide = Offers.paidGuide;
      doc.getElementById('guideTitle').textContent = guide.title;
      doc.getElementById('guideContrast').textContent = guide.contrastCopy;
      doc.getElementById('guidePrice').textContent = guide.priceText;

      const previewList = doc.getElementById('guidePreviewList');
      clearNode(previewList);
      guide.previewItems.forEach(function (text) {
        const li = doc.createElement('li');
        li.textContent = text;
        previewList.appendChild(li);
      });

      const buyBtn = doc.getElementById('guideBuyBtn');
      const fallbackNote = doc.getElementById('guideFallbackNote');
      const safeCheckout = parseSafeHttpsUrl(guide.checkoutUrl);
      if (safeCheckout) {
        buyBtn.href = safeCheckout;
        buyBtn.target = '_blank';
        buyBtn.rel = 'noopener noreferrer';
        fallbackNote.hidden = true;
      } else {
        buyBtn.removeAttribute('target');
        buyBtn.href = '#guideBox';
        fallbackNote.textContent = guide.fallbackContactText;
        fallbackNote.hidden = false;
        buyBtn.addEventListener('click', function (e) {
          e.preventDefault();
          alertFn(guide.fallbackContactText);
        });
      }
    }

    function renderSamples() {
      clearNode(sampleBar);
      Analyzer.SAMPLES.forEach(function (sample) {
        const btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = 'sample-btn';
        btn.textContent = sample.name;
        btn.title = sample.desc;
        btn.addEventListener('click', function () {
          rawIngredientsEl.value = sample.rawIngredients;
          proteinEl.value = '';
          fatEl.value = '';
          fiberEl.value = '';
          ashEl.value = '';
          moistureEl.value = '';
          priceYuanEl.value = '';
          weightKgEl.value = '';
          setCatProfile(sample.catProfile, { skipScanRefresh: true });
          runAnalysis(true);
        });
        sampleBar.appendChild(btn);
      });
    }

    if (mascotBtn) {
      mascotBtn.addEventListener('click', function () {
        const line = MASCOT_PET_LINES[state.petCount % MASCOT_PET_LINES.length];
        state.petCount += 1;
        setMascotMood('happy', line);
        triggerMascotBoing();
      });
    }

    tabQuick.addEventListener('click', function () {
      switchMode('quick');
    });
    tabScan.addEventListener('click', function () {
      switchMode('scan');
    });
    jumpToScanBtn.addEventListener('click', function () {
      switchMode('scan');
      if (typeof rawIngredientsEl.focus === 'function') {
        rawIngredientsEl.focus();
      }
    });

    quickProfileGroup.addEventListener('click', function (e) {
      const btn = e.target && e.target.closest ? e.target.closest('button[data-value]') : e.target;
      if (!btn || !btn.getAttribute('data-value')) return;
      setCatProfile(btn.getAttribute('data-value'));
    });

    quickBudgetGroup.addEventListener('click', function (e) {
      const btn = e.target && e.target.closest ? e.target.closest('button[data-value]') : e.target;
      if (!btn || !btn.getAttribute('data-value')) return;
      state.budgetTier = btn.getAttribute('data-value');
      syncGroupButtons(quickBudgetGroup, state.budgetTier);
      if (!quickResult.hidden) renderQuickResult(false, true);
    });

    quickWorryGroup.addEventListener('click', function (e) {
      const btn = e.target && e.target.closest ? e.target.closest('button[data-value]') : e.target;
      if (!btn || !btn.getAttribute('data-value')) return;
      const val = btn.getAttribute('data-value');
      const idx = state.worries.indexOf(val);
      if (idx !== -1) {
        if (state.worries.length > 1) {
          state.worries.splice(idx, 1);
        }
      } else {
        if (val === 'just_pick') {
          state.worries = ['just_pick'];
        } else {
          state.worries = state.worries.filter(function (w) { return w !== 'just_pick'; });
          state.worries.push(val);
        }
      }
      syncMultiGroupButtons(quickWorryGroup, state.worries);
      if (!quickResult.hidden) renderQuickResult(false, false);
    });

    quickSubmitBtn.addEventListener('click', function () {
      renderQuickResult(true, true);
    });

    // Upload & paste image events
    if (pickImageBtn && imageInput) {
      pickImageBtn.addEventListener('click', function () {
        imageInput.click();
      });
    }
    if (imageInput) {
      imageInput.addEventListener('change', function () {
        const file = imageInput.files && imageInput.files[0];
        if (file) handleImageFile(file);
      });
    }
    if (removeImageBtn) {
      removeImageBtn.addEventListener('click', function () {
        clearUploadedImage();
        hideError();
        hideInfo();
      });
    }
    if (uploadZone) {
      uploadZone.addEventListener('dragover', function (e) {
        e.preventDefault();
        uploadZone.classList.add('is-dragover');
      });
      uploadZone.addEventListener('dragleave', function () {
        uploadZone.classList.remove('is-dragover');
      });
      uploadZone.addEventListener('drop', function (e) {
        e.preventDefault();
        uploadZone.classList.remove('is-dragover');
        const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (file) handleImageFile(file);
      });
    }
    if (typeof doc.addEventListener === 'function') {
      doc.addEventListener('paste', function (e) {
        if (state.mode !== 'scan') return;
        const items = e.clipboardData && e.clipboardData.items;
        if (!items) return;
        for (let i = 0; i < items.length; i++) {
          if (items[i].type && items[i].type.indexOf('image/') === 0) {
            const file = items[i].getAsFile();
            if (file) {
              handleImageFile(file);
              break;
            }
          }
        }
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      runAnalysis(true);
    });

    catProfileEl.addEventListener('change', function () {
      setCatProfile(catProfileEl.value || 'adult');
    });

    resetBtn.addEventListener('click', function () {
      if (typeof form.reset === 'function') {
        form.reset();
      }
      clearUploadedImage();
      hideError();
      hideInfo();
      resultSection.hidden = true;
      state.lastScanMood = null;
      state.lastScanMessage = '';
      setCatProfile('adult', { skipScanRefresh: true });
      setMascotMood('curious', '清空啦！再传张截图或贴新粮给本喵看看～');
    });

    tierTabs.addEventListener('click', function (e) {
      const target = e.target;
      if (!target || !target.classList || !target.classList.contains('tab-btn')) return;
      const tier = target.getAttribute('data-tier') || 'all';
      syncTierButtons(tier);
      renderPlans(state.offerTier, state.catProfile);
    });

    renderSamples();
    renderPlans(state.offerTier, state.catProfile);
    renderPaidGuide();

    return {
      switchMode: switchMode,
      renderQuickResult: renderQuickResult,
      runAnalysis: runAnalysis,
      renderPlans: renderPlans,
      setMascotMood: setMascotMood,
      setUploadedImage: setUploadedImage,
      parseSafeHttpsUrl: parseSafeHttpsUrl
    };
  }

  return {
    parseSafeHttpsUrl: parseSafeHttpsUrl,
    initCatFoodApp: initCatFoodApp
  };
});
