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
