'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Analyzer = require('./analyzer.js');
const App = require('./app.js');

function createMockElement(tag, attrs) {
  const listeners = {};
  const classSet = new Set();
  const attrMap = Object.assign({}, attrs || {});
  const el = {
    tagName: tag.toUpperCase(),
    children: [],
    textContent: '',
    value: '',
    hidden: false,
    title: '',
    href: '',
    target: '',
    rel: '',
    focused: false,
    scrolled: false,
    classList: {
      add: (c) => classSet.add(c),
      remove: (c) => classSet.delete(c),
      contains: (c) => classSet.has(c),
      toggle: (c, force) => {
        if (typeof force === 'boolean') {
          if (force) classSet.add(c);
          else classSet.delete(c);
        } else if (classSet.has(c)) {
          classSet.delete(c);
        } else {
          classSet.add(c);
        }
      }
    },
    get className() {
      return Array.from(classSet).join(' ');
    },
    set className(val) {
      classSet.clear();
      String(val || '')
        .split(/\s+/)
        .filter(Boolean)
        .forEach((c) => classSet.add(c));
    },
    get firstChild() {
      return this.children[0] || null;
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx !== -1) this.children.splice(idx, 1);
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attrMap, name) ? attrMap[name] : null;
    },
    setAttribute(name, val) {
      attrMap[name] = String(val);
    },
    removeAttribute(name) {
      delete attrMap[name];
      if (name === 'target') this.target = '';
    },
    addEventListener(type, fn) {
      if (!listeners[type]) listeners[type] = [];
      listeners[type].push(fn);
    },
    dispatchEvent(type, evt) {
      const list = listeners[type] || [];
      list.forEach((fn) => fn(evt || { preventDefault() {}, target: el }));
    },
    querySelectorAll(selector) {
      if (selector === '.tab-btn') {
        return this.children.filter((c) => c.classList.contains('tab-btn'));
      }
      if (selector === 'button') {
        return this.children.filter((c) => c.tagName === 'BUTTON');
      }
      return [];
    },
    closest(selector) {
      if (selector === 'button[data-value]' && this.tagName === 'BUTTON' && this.getAttribute('data-value')) {
        return this;
      }
      return null;
    },
    scrollIntoView() {
      this.scrolled = true;
    },
    focus() {
      this.focused = true;
    },
    reset() {}
  };
  if (attrMap.class) el.className = attrMap.class;
  return el;
}

function createMockDoc() {
  const byId = {};
  const ids = [
    'mascotBtn', 'mascotBubble',
    'tabQuick', 'tabScan', 'quickPanel', 'scanPanel',
    'quickProfileGroup', 'quickBudgetGroup', 'quickWorryGroup', 'quickSubmitBtn',
    'quickResult', 'quickResultHeading', 'quickBadge', 'quickHeadline', 'quickPitfalls', 'quickRules', 'jumpToScanBtn',
    'analyzerForm', 'uploadZone', 'imageInput', 'uploadEmpty', 'uploadPreview', 'previewImg',
    'uploadFileName', 'pickImageBtn', 'removeImageBtn', 'scanSubmitBtn', 'sampleBar', 'resetBtn',
    'errorBox', 'infoBox', 'resultSection', 'resultHeading',
    'rawIngredients', 'protein', 'fat', 'fiber', 'ash', 'moisture', 'catProfile',
    'priceYuan', 'weightKg', 'verdictBanner', 'scoreNum', 'verdictLabel', 'verdictHeadline',
    'verdictMeta', 'metricsStrip', 'checksGrid', 'ingredientCloud', 'profileTipsList',
    'tierTabs', 'plansGrid', 'affiliateNote', 'guideTitle', 'guideContrast', 'guidePrice', 'guidePreviewList',
    'guideBuyBtn', 'guideFallbackNote'
  ];
  ids.forEach((id) => {
    byId[id] = createMockElement('div');
  });

  byId.catProfile.value = 'adult';
  byId.scanPanel.hidden = true;
  byId.quickResult.hidden = true;
  byId.resultSection.hidden = true;
  byId.errorBox.hidden = true;
  byId.infoBox.hidden = true;
  byId.uploadPreview.hidden = true;
  byId.metricsStrip.hidden = true;
  byId.affiliateNote.hidden = true;

  byId.analyzerForm.reset = () => {
    byId.rawIngredients.value = '';
    byId.protein.value = '';
    byId.fat.value = '';
    byId.fiber.value = '';
    byId.ash.value = '';
    byId.moisture.value = '';
    byId.priceYuan.value = '';
    byId.weightKg.value = '';
    byId.catProfile.value = 'adult';
  };

  ['kitten', 'adult', 'sensitive', 'neutered'].forEach((val) => {
    byId.quickProfileGroup.appendChild(
      createMockElement('button', {
        class: val === 'adult' ? 'choice-card active' : 'choice-card',
        'data-value': val,
        'aria-pressed': val === 'adult' ? 'true' : 'false'
      })
    );
  });

  ['under25', '25to45', '45to70', '70plus'].forEach((val) => {
    byId.quickBudgetGroup.appendChild(
      createMockElement('button', {
        class: val === '25to45' ? 'choice-card active' : 'choice-card',
        'data-value': val,
        'aria-pressed': val === '25to45' ? 'true' : 'false'
      })
    );
  });

  ['just_pick', 'fake_protein', 'soft_stool', 'oem_trap', 'picky_palatant', 'fake_import'].forEach((val) => {
    byId.quickWorryGroup.appendChild(
      createMockElement('button', {
        class: val === 'just_pick' ? 'chip-btn active' : 'chip-btn',
        'data-value': val,
        'aria-pressed': val === 'just_pick' ? 'true' : 'false'
      })
    );
  });

  ['all', 'under25', '25to45', '45to70', '70plus'].forEach((tier) => {
    byId.tierTabs.appendChild(
      createMockElement('button', {
        class: tier === 'all' ? 'tab-btn active' : 'tab-btn',
        'data-tier': tier,
        'aria-pressed': tier === 'all' ? 'true' : 'false'
      })
    );
  });

  return {
    byId,
    getElementById: (id) => byId[id] || null,
    createElement: (tag) => createMockElement(tag)
  };
}

test('parseSafeHttpsUrl rejects malformed ports and non-https URLs', () => {
  assert.equal(App.parseSafeHttpsUrl('https://example.com/item?id=1'), 'https://example.com/item?id=1');
  assert.equal(App.parseSafeHttpsUrl('https://example.com:99999'), null);
  assert.equal(App.parseSafeHttpsUrl('javascript:alert(1)'), null);
  assert.equal(App.parseSafeHttpsUrl('http://example.com'), null);
});

test('UI keeps quick & scan results synced across profile changes, preserves manual offer tier on worry change, and shows affiliate disclosure', () => {
  const doc = createMockDoc();
  const offers = {
    affiliateDisclosure: '推广说明：通过链接下单可能获得返佣。',
    recommendedPlans: [
      {
        id: 'p1',
        tier: 'under25',
        tierLabel: '25元内',
        profiles: ['adult'],
        title: '成猫平价粮',
        highlights: ['清晰肉源'],
        commissionNote: 'placeholder',
        ctaText: '查看',
        url: 'https://shop.example.com/adult'
      },
      {
        id: 'p2',
        tier: '70plus',
        tierLabel: '70元以上',
        profiles: ['kitten'],
        title: '幼猫顶配粮',
        highlights: ['高蛋白'],
        commissionNote: 'placeholder-kitten',
        ctaText: '查看幼猫粮',
        url: ''
      }
    ],
    paidGuide: {
      title: '避坑包',
      priceText: '19.9元',
      contrastCopy: '省试错成本',
      previewItems: ['甜头1'],
      checkoutUrl: 'https://pay.example.com/guide',
      fallbackContactText: 'fallback'
    }
  };

  App.initCatFoodApp({ doc, Analyzer, Offers: offers });

  // Live link triggers affiliate disclosure
  assert.equal(doc.byId.affiliateNote.hidden, false);

  // Pick kitten + 70plus + multi-select 2 worries + submit quick quiz
  doc.byId.quickProfileGroup.dispatchEvent('click', { target: doc.byId.quickProfileGroup.children[0] });
  doc.byId.quickBudgetGroup.dispatchEvent('click', { target: doc.byId.quickBudgetGroup.children[3] });
  doc.byId.quickWorryGroup.dispatchEvent('click', { target: doc.byId.quickWorryGroup.children[1] });
  doc.byId.quickWorryGroup.dispatchEvent('click', { target: doc.byId.quickWorryGroup.children[4] });
  assert.equal(doc.byId.quickWorryGroup.children[0].getAttribute('aria-pressed'), 'false');
  assert.equal(doc.byId.quickWorryGroup.children[1].getAttribute('aria-pressed'), 'true');
  assert.equal(doc.byId.quickWorryGroup.children[4].getAttribute('aria-pressed'), 'true');
  doc.byId.quickSubmitBtn.dispatchEvent('click');

  assert.equal(doc.byId.quickResult.hidden, false);
  assert.match(doc.byId.quickBadge.textContent, /幼猫/);
  assert.equal(doc.byId.quickRules.children.length, 4); // profile + budget + 2 selected worries
  // Kitten plan has no live URL -> affiliate disclosure hidden
  assert.equal(doc.byId.affiliateNote.hidden, true);

  // User manually clicks "all" budget tab, then adds another worry -> offer tier MUST stay "all"
  const allTab = doc.byId.tierTabs.children[0];
  doc.byId.tierTabs.dispatchEvent('click', { target: allTab });
  doc.byId.quickWorryGroup.dispatchEvent('click', { target: doc.byId.quickWorryGroup.children[5] });
  assert.equal(allTab.getAttribute('aria-pressed'), 'true');
  assert.equal(doc.byId.quickRules.children.length, 5);

  // Switch to scan mode, change profile to adult -> quick result badge updates too (no stale kitten advice!)
  doc.byId.jumpToScanBtn.dispatchEvent('click');
  doc.byId.catProfile.value = 'adult';
  doc.byId.catProfile.dispatchEvent('change');
  assert.match(doc.byId.quickBadge.textContent, /成年健康猫/);

  // Paste-only scan (zero numbers) -> green happy mood
  doc.byId.rawIngredients.value = '鲜鸡肉(45%)、冻鸭肉(20%)、脱骨鸡胸肉(15%)、鸡油';
  doc.byId.analyzerForm.dispatchEvent('submit', { preventDefault() {} });
  assert.equal(doc.byId.resultSection.hidden, false);
  assert.equal(doc.byId.metricsStrip.hidden, true);
  assert.equal(doc.byId.mascotBtn.classList.contains('mood-happy'), true);

  // Red sample triggers hiss mood & red bubble
  doc.byId.sampleBar.children[0].dispatchEvent('click');
  assert.equal(doc.byId.mascotBtn.classList.contains('mood-hiss'), true);
  assert.equal(doc.byId.mascotBubble.classList.contains('is-hiss'), true);

  // Switching to Quick sets happy, switching back to visible red Scan report restores hiss mood
  doc.byId.tabQuick.dispatchEvent('click');
  assert.equal(doc.byId.mascotBtn.classList.contains('mood-happy'), true);
  doc.byId.tabScan.dispatchEvent('click');
  assert.equal(doc.byId.mascotBtn.classList.contains('mood-hiss'), true);

  // badInput on numeric input blocks submit with field-specific error instead of silently ignoring
  doc.byId.protein.validity = { badInput: true };
  doc.byId.analyzerForm.dispatchEvent('submit', { preventDefault() {} });
  assert.equal(doc.byId.errorBox.hidden, false);
  assert.match(doc.byId.errorBox.textContent, /粗蛋白/);
  doc.byId.protein.validity = { badInput: false };

  // Petting mascot restores happy mood with playful line
  doc.byId.mascotBtn.dispatchEvent('click');
  assert.equal(doc.byId.mascotBtn.classList.contains('mood-happy'), true);
  assert.match(doc.byId.mascotBubble.textContent, /喵|哈基米|配料|高蛋白/);
});

test('product link paste shows friendly screenshot guidance and uploaded image runs vision extraction', async () => {
  const doc = createMockDoc();
  const offers = {
    extractEndpoint: '',
    recommendedPlans: [],
    paidGuide: {
      title: '避坑包',
      priceText: '19.9元',
      contrastCopy: '省试错成本',
      previewItems: ['甜头1'],
      checkoutUrl: '',
      fallbackContactText: 'fallback'
    }
  };

  let calledEndpoint = '';
  const mockFetch = async (url) => {
    calledEndpoint = url;
    return {
      ok: true,
      json: async () => ({
        ok: true,
        ingredientsText: '原料组成：鲜鸡肉(45%)、冻鸭肉(20%)、脱骨鸡肉(15%)、鸡油',
        nutrition: { protein: 42, fat: 16, fiber: 3.5, ash: 8.5, moisture: 10 }
      })
    };
  };

  const app = App.initCatFoodApp({
    doc,
    Analyzer,
    Offers: offers,
    fetchFn: mockFetch,
    locationProtocol: 'http:'
  });

  // Pasting a Taobao share link shows friendly screenshot guidance in infoBox
  doc.byId.rawIngredients.value = '【淘宝】https://e.tb.cn/h.demo 「某鲜肉猫粮2kg」';
  doc.byId.analyzerForm.dispatchEvent('submit', { preventDefault() {} });
  assert.equal(doc.byId.infoBox.hidden, false);
  assert.match(doc.byId.infoBox.textContent, /某鲜肉猫粮2kg/);

  // Uploading an image calls /api/extract and renders full report automatically
  app.setUploadedImage('data:image/png;base64,iVBORw0KGgo=', 'bag.png');
  doc.byId.analyzerForm.dispatchEvent('submit', { preventDefault() {} });
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(calledEndpoint, '/api/extract');
  assert.equal(doc.byId.resultSection.hidden, false);
  assert.equal(doc.byId.mascotBtn.classList.contains('mood-happy'), true);
});
