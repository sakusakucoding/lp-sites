// 端末保存の失敗を画面へ返すこと（COMPASS-1）。public/index.html の store 部分を取り出して確かめる。 node tests/store.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const html = fs.readFileSync(require('path').join(__dirname, '../public/index.html'), 'utf8');
const a = html.indexOf('  const pending = {};');
const b = html.indexOf('  let settings = Object.assign('); // 控えボタンの処理（DOMContentLoaded）まで含める
assert(a > 0 && b > a, 'store block not found');

function make(failing) {
  const mem = new Map();
  const warn = { hidden: true }, msg = { textContent: '' };
  global.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem(k, v) { if (failing.on) throw new Error('quota'); mem.set(k, String(v)); },
    removeItem(k) { if (failing.on) throw new Error('denied'); mem.delete(k); },
  };
  const button = () => ({ hidden: false, addEventListener(_, fn) { this.click = fn; } });
  const els = { savewarn: warn, 'savewarn-msg': msg, 'savewarn-retry': button(), 'savewarn-export': button() };
  const files = []; // 控えボタンで実際に出力されたファイル
  let ready;
  global.document = {
    getElementById: (id) => els[id],
    addEventListener: (_, fn) => { ready = fn; },
    createElement: () => ({ click() { files.push({ name: this.download, text: this.href.parts.join('') }); } }),
  };
  const FakeBlob = function (parts) { this.parts = parts; };
  const FakeURL = { createObjectURL: (blob) => blob, revokeObjectURL() {} };
  const CPC = { DOMAINS: [{ key: 'nature' }], TRAITS: [{ key: 'entry' }] };
  const store = new Function('CPC', 'Blob', 'URL', html.slice(a, b) + '\nreturn { store, pending };')(CPC, FakeBlob, FakeURL);
  ready();
  return { ...store, mem, warn, msg, files, retryBtn: els['savewarn-retry'], exportBtn: els['savewarn-export'] };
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

// 控え：設定の保存失敗が混ざっても秘密値・未知のキーを出さず、再試行では全部保存される
const SECRET = { nickname: 'ダミー名', mode: 'direct', passcode: 'dummy-pass', apiKey: 'dummy-key', model: 'm', auto: false, speak: true };
{
  const f = { on: true }, t = make(f);
  const log = [{ role: 'user', text: 'うみ', topic: 'nature' }];
  const report = { report: { scores: { nature: { score: 80, note: 'n' } }, traits: { entry: 70 }, accel: ['a'], brake: ['b'], guides: ['g'], summary: 's' }, hash: 'h' };
  const memos = { 0: { pick: 1, memo: 'めも' }, 7: { pick: 2 } };
  const logX = [{ ...log[0], apiKey: 'nested-key' }];
  const reportX = { ...report, report: { ...report.report, passcode: 'nested-pass' } };
  const memosX = { ...memos, other: { memo: 'unknown-memo' } };
  t.store.set('settings', SECRET);
  t.store.set('log', logX);
  t.store.set('report', reportX);
  t.store.set('memos', memosX);
  t.store.set('daily', { date: '2000-01-01', count: 1 });
  t.store.set('future', { token: 'future-token' });
  assert.strictEqual(t.exportBtn.hidden, false);
  assert(/控えファイルに入るのは対話・レポート・2択カードのメモだけです（設定・/.test(t.msg.textContent));
  t.exportBtn.click();
  assert.strictEqual(t.files.length, 1);
  assert.strictEqual(t.files[0].name, 'compass-控え.json');
  assert.deepStrictEqual(JSON.parse(t.files[0].text), { log, report, memos });
  assert(!/passcode|apiKey|settings|dummy|ダミー名|nested|unknown|future|daily/.test(t.files[0].text));
  // 控えを出しても再試行用のデータは元のまま。再試行で設定も欠けずに保存される
  assert.deepStrictEqual(t.pending.settings.v, SECRET);
  f.on = false;
  t.retryBtn.click();
  assert.strictEqual(t.warn.hidden, true);
  assert.deepStrictEqual(t.store.get('settings'), SECRET);
  assert.deepStrictEqual(t.store.get('log'), logX);
  assert.deepStrictEqual(t.store.get('report'), reportX);
  assert.deepStrictEqual(t.store.get('memos'), memosX);
}
console.log('backup mixed: OK');
// 控え：削除待ちは入れず、削除の再試行は残る
{
  const f = { on: false }, t = make(f);
  t.store.set('report', { hash: 'old' });
  f.on = true;
  t.store.del('report');
  t.store.set('log', [{ role: 'ai', text: 'q' }]);
  t.exportBtn.click();
  assert.deepStrictEqual(JSON.parse(t.files[0].text), { log: [{ role: 'ai', text: 'q' }] });
  assert(/（レポートは入りません）/.test(t.msg.textContent));
  assert.strictEqual(t.pending.report.del, true);
  f.on = false;
  t.retryBtn.click();
  assert(!t.mem.has('cpc_report') && t.mem.has('cpc_log'));
}
console.log('backup delete: OK');
// 控えの対象がないとき：ボタンを隠して理由を出し、押されても空のファイルを作らない
[(s) => s.set('settings', SECRET), (s) => s.del('report'), (s) => s.set('log', [])].forEach((fail) => {
  const f = { on: true }, t = make(f);
  assert.strictEqual(fail(t.store), false);
  assert.strictEqual(t.warn.hidden, false);
  assert.strictEqual(t.exportBtn.hidden, true);
  assert(/控えファイルに残せる内容がありません/.test(t.msg.textContent));
  t.exportBtn.click();
  assert.strictEqual(t.files.length, 0);
  // あとから対象ができればボタンは戻る
  t.store.set('memos', { 0: { pick: 1 } });
  assert.strictEqual(t.exportBtn.hidden, false);
  f.on = false;
  t.retryBtn.click();
  assert.strictEqual(t.warn.hidden, true);
});
console.log('backup empty: OK');
// 外部CSSがなくても、.hidden で非選択のタブを隠せる（COMPASS-2）
assert(/<style>[\s\S]*\.hidden\s*\{\s*display:\s*none/.test(html), '.hidden のローカル定義がない');
console.log('hidden rule: OK');
