// 端末保存の失敗を画面へ返すこと（COMPASS-1）。public/index.html の store 部分を取り出して確かめる。 node tests/store.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const html = fs.readFileSync(require('path').join(__dirname, '../public/index.html'), 'utf8');
const a = html.indexOf('  const pending = {};');
const b = html.indexOf('  document.addEventListener(\'DOMContentLoaded\'');
assert(a > 0 && b > a, 'store block not found');

function make(failing) {
  const mem = new Map();
  const warn = { hidden: true }, msg = { textContent: '' };
  global.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem(k, v) { if (failing.on) throw new Error('quota'); mem.set(k, String(v)); },
    removeItem(k) { if (failing.on) throw new Error('denied'); mem.delete(k); },
  };
  global.document = { getElementById: (id) => (id === 'savewarn' ? warn : msg) };
  const store = new Function(html.slice(a, b) + '\nreturn { store, pending, warn: () => document.getElementById("savewarn") };')();
  return { ...store, mem, warn, msg };
}

// 保存の失敗：false が返り、未保存の警告が出て、入力（値）は pending に残る
{
  const f = { on: true }, t = make(f);
  assert.strictEqual(t.store.set('log', [{ role: 'user', text: 'うみ' }]), false);
  assert.strictEqual(t.warn.hidden, false);
  assert(/対話/.test(t.msg.textContent));
  assert.strictEqual(t.pending.log.v[0].text, 'うみ');
  assert.strictEqual(t.store.set('memos', { 0: { pick: 1 } }), false);
  assert(/対話・2択カードのメモ/.test(t.msg.textContent));
  // 再試行：まだ失敗なら警告は続く／成功すれば保存されて警告が消え、重複しない
  assert.strictEqual(t.store.retry(), false);
  assert.strictEqual(t.warn.hidden, false);
  f.on = false;
  assert.strictEqual(t.store.retry(), true);
  assert.strictEqual(t.warn.hidden, true);
  assert.deepStrictEqual(JSON.parse(t.mem.get('cpc_log')), [{ role: 'user', text: 'うみ' }]);
  assert.strictEqual(t.mem.size, 2);
}
// 削除の失敗：成功扱いにならず、警告が出る。成功すれば消える
{
  const f = { on: false }, t = make(f);
  t.store.set('report', { hash: 'x' });
  f.on = true;
  assert.strictEqual(t.store.del('report'), false);
  assert.strictEqual(t.warn.hidden, false);
  assert(t.mem.has('cpc_report'));
  f.on = false;
  assert.strictEqual(t.store.retry(), true);
  assert(!t.mem.has('cpc_report'));
}
// 正常時：警告は出ない
{
  const t = make({ on: false });
  assert.strictEqual(t.store.set('settings', { a: 1 }), true);
  assert.strictEqual(t.warn.hidden, true);
}
console.log('store: OK');
// 外部CSSがなくても、.hidden で非選択のタブを隠せる（COMPASS-2）
assert(/<style>[\s\S]*\.hidden\s*\{\s*display:\s*none/.test(html), '.hidden のローカル定義がない');
console.log('hidden rule: OK');
