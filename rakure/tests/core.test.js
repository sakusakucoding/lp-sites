import test from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../core.js';

const base = () => ({
  ...c.emptyState(), openingCash: 10000,
  products: [
    { id: 'a', type: 'single', name: '焼きそば', price: 500, stock: 50, cost: 10000, planQty: null, plan: null, archived: false },
    { id: 'b', type: 'single', name: 'ラムネ', price: 200, stock: 30, cost: 3000, planQty: null, plan: null, archived: false },
    { id: 's', type: 'set', name: 'セット', price: 600, items: [{ id: 'a', qty: 1 }, { id: 'b', qty: 2 }], planQty: 5, archived: false },
  ],
});
const sell = (st, cart, r) => ({ ...st, sales: [...st.sales, c.makeSale(st, cart, r)] });

test('数字の読み取り', () => {
  assert.equal(c.toInt('１，０００円'), 1000);
  assert.equal(c.toInt(''), null);
  assert.ok(Number.isNaN(c.toInt('-5')));
  assert.ok(Number.isNaN(c.toInt('abc')));
});
test('会計・お釣り・現金・在庫（セットは中身が減る）', () => {
  const st = sell(base(), { a: 2, s: 1 }, 2000);
  assert.equal(st.sales[0].total, 1600);
  assert.equal(st.sales[0].change, 400);
  assert.equal(c.cashBalance(st), 11600);
  assert.equal(c.remaining(st, st.products[0]), 47);
  assert.equal(c.remaining(st, st.products[1]), 28);
  st.sales[0].voided = true;
  assert.equal(c.cashBalance(st), 10000);
  assert.equal(c.remaining(st, st.products[0]), 50);
});
test('在庫はカート内の単品とセットを合わせて数える', () => {
  const st = base();
  assert.equal(c.canAdd(st, st.products[2], { b: 27 }), 1);
  assert.throws(() => c.makeSale(st, { b: 29, s: 1 }, 99999), /在庫/);
  assert.throws(() => c.makeSale(st, { a: 1 }, 499), /足りません/);
});
test('予算：セットに回す分を単品から引き、二重に数えない', () => {
  const st = { ...base(), planCosts: [{ id: 'x', name: '出店料', amount: 5000 }] };
  const r = c.planReport(st);
  assert.equal(r.sales, 45 * 500 + 20 * 200 + 5 * 600);
  assert.equal(r.cogs, 13000);
  assert.equal(r.net, r.sales - 13000 - 5000);
});
test('実績：原価・経費・売れ残り', () => {
  const st = sell(base(), { a: 10, s: 1 }, 10000);
  st.actualCosts = [{ id: 'x', at: '2099', name: '氷', amount: 800, fromTill: true }];
  const r = c.actualReport(st);
  assert.equal(r.sales, 5600);
  assert.equal(r.cogs, 11 * 200 + 2 * 100);
  assert.equal(r.net, 5600 - 2400 - 800);
  assert.equal(r.unsold, 13000 - 2400);
  assert.equal(c.cashBalance(st), 10000 + 5600 - 800);
});
test('値下げ：予算・売上・仕入れ総額は変わらず、残りだけ新単価', () => {
  const st = sell(base(), { a: 7, s: 1 }, 10000);
  const n = c.reprice(st, 'a', { name: '焼きそば（値下げ）', price: 300 });
  assert.deepEqual(
    ['sales', 'cogs', 'net'].map((k) => c.planReport(n)[k]), ['sales', 'cogs', 'net'].map((k) => c.planReport(st)[k]));
  assert.equal(c.actualReport(n).sales, c.actualReport(st).sales);
  assert.equal(c.actualReport(n).cogs, c.actualReport(st).cogs);
  assert.equal(n.products.reduce((t, p) => t + (p.cost ?? 0), 0), 13000);
  const np = n.products[0];
  assert.equal(np.stock, 42);
  assert.equal(c.canAdd(n, n.products.find((p) => p.id === 's')), 14);
  assert.equal(c.actualReport(sell(n, { [np.id]: 1 }, 300)).sales, c.actualReport(st).sales + 300);
});
test('内税・受取候補・レシート', () => {
  assert.equal(c.includedTax(1100, 10), 100);
  assert.equal(c.includedTax(500, 8), 37);
  assert.deepEqual(c.quickAmounts(650), [700, 1000, 5000, 10000]);
  const st = base(); st.settings.tax = true;
  assert.match(c.receiptText(st, c.makeSale(st, { a: 1 }, 500)), /うち消費税（10%）  ¥45/);
});
test('バックアップの往復と、違うデータの拒否', () => {
  const st = sell(base(), { a: 1 }, 500);
  assert.deepEqual(c.parseState(JSON.stringify(st)), st);
  assert.throws(() => c.parseState('{"a":1}'));
});

/* ---- 復元・全消去の保存（replaceStored） ---- */
const fakeStorage = (init = {}, failKey = null) => {
  const m = new Map(Object.entries(init));
  return {
    m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem(k, v) { if (k === failKey) throw new Error('quota'); m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
};

test('復元：両方の保存に成功したときだけ置き換わる', () => {
  const s = fakeStorage({ rakure: 'OLD', 'rakure-cart': '{"a":2}' });
  assert.equal(c.replaceStored(s, 'rakure', 'rakure-cart', base()), true);
  assert.deepEqual(JSON.parse(s.getItem('rakure')), base());
  assert.equal(s.getItem('rakure-cart'), '{}');
});

test('復元：主データの書き込み失敗で元のデータとカートが残る', () => {
  const s = fakeStorage({ rakure: 'OLD', 'rakure-cart': '{"a":2}' }, 'rakure');
  assert.equal(c.replaceStored(s, 'rakure', 'rakure-cart', base()), false);
  assert.equal(s.getItem('rakure'), 'OLD');
  assert.equal(s.getItem('rakure-cart'), '{"a":2}');
});

test('復元：カートの書き込み失敗でも主データを元に戻す', () => {
  const s = fakeStorage({ rakure: 'OLD', 'rakure-cart': '{"a":2}' }, 'rakure-cart');
  assert.equal(c.replaceStored(s, 'rakure', 'rakure-cart', base()), false);
  assert.equal(s.getItem('rakure'), 'OLD');
  assert.equal(s.getItem('rakure-cart'), '{"a":2}');
});

test('復元：元々キーがない場合の失敗でも、キーを作らない', () => {
  const s = fakeStorage({}, 'rakure-cart');
  assert.equal(c.replaceStored(s, 'rakure', 'rakure-cart', base()), false);
  assert.equal(s.getItem('rakure'), null);
});

/** 主データの1回目の保存だけ成功し、カートの保存と主データの書き戻し（削除を含む）が失敗する */
const breakRollback = (s) => {
  const { setItem, removeItem } = s;
  let wrote = false;
  s.setItem = (k, v) => {
    if (k !== 'rakure' || wrote) throw new Error('quota');
    wrote = true;
    setItem.call(s, k, v);
  };
  s.removeItem = () => { throw new Error('denied'); };
  return () => { s.setItem = setItem; s.removeItem = removeItem; };
};

test('復元：書き戻しも失敗したら、通常の失敗と区別して null を返す。再試行の成功で true', () => {
  const s = fakeStorage({ rakure: 'OLD', 'rakure-cart': '{"a":2}' });
  const heal = breakRollback(s);
  assert.equal(c.replaceStored(s, 'rakure', 'rakure-cart', base()), null);
  assert.notEqual(s.getItem('rakure'), 'OLD');
  assert.equal(s.getItem('rakure-cart'), '{"a":2}');
  heal();
  assert.equal(c.replaceStored(s, 'rakure', 'rakure-cart', base()), true);
  assert.equal(s.getItem('rakure-cart'), '{}');
});

test('復元：元のキーがなく、書いたキーを消せない場合も null', () => {
  const s = fakeStorage();
  breakRollback(s);
  assert.equal(c.replaceStored(s, 'rakure', 'rakure-cart', base()), null);
});

test('復元：最初の読み出しが拒否されたら、何も書かずに false', () => {
  const s = fakeStorage({ rakure: 'OLD' });
  s.getItem = () => { throw new Error('denied'); };
  assert.equal(c.replaceStored(s, 'rakure', 'rakure-cart', base()), false);
  assert.deepEqual([...s.m], [['rakure', 'OLD']]);
});

test('復元：書き戻した後の確認の読み出しが拒否されたら null', () => {
  const s = fakeStorage({ rakure: 'OLD', 'rakure-cart': '{}' }, 'rakure-cart');
  const { getItem } = s;
  let reads = 0;
  s.getItem = (k) => { if (++reads > 2) throw new Error('denied'); return getItem(k); };
  assert.equal(c.replaceStored(s, 'rakure', 'rakure-cart', base()), null);
});

/* ---- 画面（app.js）：最小限の疑似DOMで、保護と案内を確かめる ---- */
test('画面：保存状態が不明な間は記録とカートを止め、案内を出し続け、全消去の成功で解除する', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const handlers = {}, els = {};
  const on = (name) => (type, fn) => { handlers[`${name}:${type}`] = fn; };
  let toastParent = 'body';
  const element = (name) => {
    let html = '', kids = {};
    return {
      open: false, textContent: '', dataset: {},
      get innerHTML() { return html; },
      set innerHTML(v) { html = v; kids = {}; if (toastParent === name) toastParent = null; }, // 中の toast は消える
      querySelector: (s) => (kids[s] ??= { hidden: true, textContent: '' }),
      append: () => { toastParent = name; },
      addEventListener: on(name),
      showModal() { this.open = true; }, close() { this.open = false; },
      contains: () => false,
    };
  };
  for (const id of ['#dlg', '#pay', '#toast', '#till', '#view', '#bar']) els[id] = element(id);
  const original = sell(base(), { a: 3 }, 2000);
  const s = fakeStorage({ rakure: JSON.stringify(original), 'rakure-cart': '{"a":2}' });
  // 書き出しは中身（Blob）を受け取るだけにして、ダウンロードもファイル出力もしない
  const blobs = [], clicked = [];
  t.mock.method(URL, 'createObjectURL', (b) => { blobs.push(b); return 'blob:dummy'; });
  t.mock.method(URL, 'revokeObjectURL', () => {});
  const stubs = {
    localStorage: s, scrollY: 0, scrollTo() {}, addEventListener: on('window'), navigator: {},
    FormData: class { *[Symbol.iterator]() {} },
    document: {
      body: element('body'), activeElement: null, addEventListener: on('document'), querySelectorAll: () => [],
      createElement: () => ({ click() { clicked.push(this.download); } }),
      querySelector: (q) => (q === '#toast' && !toastParent ? null : els[q]),
    },
  };
  const saved = Object.keys(stubs).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  for (const [k, value] of Object.entries(stubs)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  t.after(() => saved.forEach(([k, d]) => (d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k])));

  await import('../app.js');
  const click = (act, id = '') => handlers['document:click']({ target: { closest: () => ({ dataset: { act, id } }) } });
  const submit = () => handlers['#dlg:submit']({ preventDefault() {}, target: {} });
  const dlg = els['#dlg'], view = els['#view'], toast = els['#toast'];
  const GUIDE = /保存状態を確認できません。会計を続けずデータを確認してください/;
  const cartShown = () => /data-act="qty" data-id="a"[^>]*value="2"/.test(view.innerHTML);
  assert.ok(cartShown());
  assert.doesNotMatch(view.innerHTML, GUIDE);

  // 確実に元へ戻せた失敗では、保護に入らない
  const { setItem } = s;
  s.setItem = (k, v) => { if (k === 'rakure-cart') throw new Error('quota'); setItem.call(s, k, v); };
  click('reset-all'); submit();
  assert.match(toast.textContent, /元のデータはそのままです/);
  assert.doesNotMatch(view.innerHTML, GUIDE);
  s.setItem = setItem;
  click('close');

  // 書き戻しも失敗：断言をやめ、ダイアログと画面の両方に案内を残す
  const heal = breakRollback(s);
  click('reset-all'); submit();
  assert.equal(dlg.open, true);
  assert.equal(dlg.querySelector('[data-unsure]').hidden, false);
  assert.match(toast.textContent, GUIDE);
  assert.match(view.innerHTML, GUIDE);
  assert.ok(cartShown());

  // 案内は、消す操作ではなくデータの保全を先にすすめる
  for (const text of [view.innerHTML, dlg.querySelector('[data-unsure]').textContent]) {
    assert.match(text, /読み込み直しやタブを閉じる前に、まず「設定」→「バックアップを保存」/);
    assert.match(text, /カートの中身はバックアップに含まれません/);
    assert.doesNotMatch(text, /すべて消/);
  }

  // 保存側は置き換え後（空）でも、バックアップには画面に残った元の売上が入る
  assert.deepEqual(JSON.parse(s.getItem('rakure')), c.emptyState());
  click('export');
  assert.equal(clicked.length, 1);
  assert.match(clicked[0], /^ラクレ_バックアップ_.*\.json$/);
  assert.equal(blobs.length, 1);
  const backup = c.parseState(await blobs[0].text());
  assert.deepEqual(backup, original);
  assert.equal(backup.sales[0].total, 1500);

  // 再試行が「変更なし」の失敗でも、元のデータが無事とは言わない
  submit();
  assert.match(toast.textContent, GUIDE);
  heal();

  // 書き込めるようになっても、通常の操作では保存もカートも変わらない
  const before = JSON.stringify([...s.m]);
  click('close');
  click('inc', 'a'); click('clear'); click('archive', 'a'); click('show');
  handlers['window:storage']({ key: 'rakure' });
  assert.equal(JSON.stringify([...s.m]), before);
  assert.equal(els['#pay'].open, false);
  assert.ok(cartShown());

  // ダイアログを開き直して toast が消えても、案内は出る
  for (let i = 0; i < 3; i++) {
    click('reset-sales');
    assert.match(dlg.innerHTML, /data-unsure\s*>保存状態を確認できません/);
    submit();
    assert.equal(toastParent, '#dlg');
    assert.match(toast.textContent, GUIDE);
  }
  t.mock.timers.tick(4000);
  assert.equal(toast.textContent, '');
  assert.match(view.innerHTML, GUIDE);
  assert.equal(JSON.stringify([...s.m]), before);

  // 全消去が両方成功したら解除
  click('reset-all'); submit();
  assert.equal(dlg.open, false);
  assert.doesNotMatch(view.innerHTML, GUIDE);
  assert.deepEqual(JSON.parse(s.getItem('rakure')), c.emptyState());
  assert.equal(s.getItem('rakure-cart'), '{}');
  click('reset-sales');
  assert.match(dlg.innerHTML, /data-unsure hidden>/);
  submit();
  assert.equal(dlg.open, false);

  // 元から読めないデータで同じ失敗をしたときは、元のデータを保全できるとは断言しない（別インスタンスで起動）
  t.mock.method(console, 'error', () => {});
  s.setItem('rakure', 'BROKEN');
  await import('../app.js?locked');
  assert.match(view.innerHTML, /保存データを読み込めませんでした/);
  breakRollback(s);
  click('reset-all'); submit();
  for (const text of [view.innerHTML, dlg.querySelector('[data-unsure]').textContent]) {
    assert.match(text, GUIDE);
    assert.match(text, /元の売上が含まれるとは限りません/);
    assert.doesNotMatch(text, /画面に残っている売上|すべて消/);
  }
});
