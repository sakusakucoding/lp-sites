import * as c from './core.js';
const { yen, toInt, byId } = c;

const KEY = 'rakure', CART = 'rakure-cart';
const FLIP_DELAY = 1500; // 金額を出してから相手に向くまで（ミリ秒）
const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (m) => `&#${m.charCodeAt(0)};`);
const dlg = $('#dlg'), payEl = $('#pay');
const toastEl = $('#toast'); // ダイアログの innerHTML 書き換えで外れても使えるよう、参照を持っておく

let st = c.emptyState(), cart = {};
let view = 'register', tab = 'actual';
let pay = null; // {stage:'show'|'tender'|'done', input, sale}
let locked = false; // 保存データが読めないとき、上書きして消さないための鍵
let unsure = false; // 復元・全消去に失敗し、元に戻ったか確認できないときの鍵。復元・全消去の成功でだけ外す
const UNSURE = '保存状態を確認できません。会計を続けずデータを確認してください';
/** 出し続ける案内。消す操作より先に、残っているデータの保全をすすめる */
const unsureGuide = () => `${UNSURE}。記録とカートの変更は止めています。` + (locked
  ? '元のデータを読み込めていないため、バックアップを保存しても元の売上が含まれるとは限りません。ページの読み込み直しやタブを閉じる前に、「設定」→「バックアップを保存」を試して内容を確かめてください。以前に保存したバックアップがあれば、「設定」から読み込み、保存に成功すると再開します。'
  : 'ページの読み込み直しやタブを閉じる前に、まず「設定」→「バックアップを保存」で、画面に残っている売上などのデータを保存してください。カートの中身はバックアップに含まれません。ファイルを保存できたことを確かめてから、「設定」でそのバックアップを読み込み、保存に成功すると再開します。');

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    st = raw ? c.parseState(raw) : c.emptyState();
    cart = JSON.parse(localStorage.getItem(CART) || '{}');
    locked = false;
  } catch (e) {
    console.error(e);
    locked = true;
  }
}
/** 保存できたときだけ画面の状態を差し替える */
function commit(next) {
  if (unsure) { toast(UNSURE); return false; }
  if (locked) { toast('保存データが読めないため、記録できません（設定を確認）'); return false; }
  try { localStorage.setItem(KEY, JSON.stringify(next)); }
  catch (e) { console.error(e); toast('保存できませんでした。端末の空き容量を確認してください'); return false; }
  st = next;
  return true;
}
function setCart(next) {
  if (unsure) { toast(UNSURE); return; }
  cart = next;
  try { localStorage.setItem(CART, JSON.stringify(cart)); } catch (e) { console.error(e); }
}
/** 復元・全消去：主データとカートの保存が両方成功したときだけ、保護を解除して画面の状態を切り替える */
function replaceAll(next) {
  let done = false;
  try { done = c.replaceStored(localStorage, KEY, CART, next); }
  catch (e) { console.error(e); } // localStorage 自体を使えない場合。何も書き込んでいない
  if (done) {
    st = next; cart = {}; locked = false; unsure = false;
    return true;
  }
  if (done === null) unsure = true;
  // 一度確認できなくなったら、再試行が「変更なし」で終わっても元のデータが無事とは言えない
  if (unsure) {
    render(); // ダイアログを閉じた後の画面にも案内を残す
    const guide = $('[data-unsure]', dlg);
    guide.textContent = unsureGuide();
    guide.hidden = false;
    toast(UNSURE);
  } else toast('保存できませんでした。元のデータはそのままです。空き容量を確認して、もう一度お試しください');
  return false;
}
let toastTimer;
function toast(msg) {
  const t = toastEl;
  // モーダルの上にも見えるよう、開いているダイアログの中へ移す
  (dlg.open ? dlg : payEl.open ? payEl : document.body).append(t);
  t.textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.textContent = ''; }, 3500);
}

/* ---------- 画面 ---------- */
function render() {
  const f = document.activeElement?.dataset, y = scrollY;
  $('#till').textContent = yen(c.cashBalance(st));
  document.querySelectorAll('.tabs button').forEach((b) =>
    b.dataset.id === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('#view').innerHTML = (unsure ? `<section><p class="err" role="alert">${unsureGuide()}</p></section>` : '')
    + (locked && !unsure ? '<section><p class="err">保存データを読み込めませんでした。上書きを防ぐため記録を止めています。「設定」からバックアップを読み込むか、すべて消してください。</p></section>' : '')
    + { register, products, report, settings }[view]();
  const total = c.linesTotal(c.cartLines(st, cart)), any = c.cartLines(st, cart).length > 0;
  $('#bar').innerHTML = view === 'register' && any
    ? `<div><div class="sub">合計${st.settings.tax ? '（税込）' : ''}</div><div class="sum">${yen(total)}</div></div>
       <div class="row"><button class="btn small" data-act="clear">クリア</button><button class="btn main" data-act="show">会計へ</button></div>` : '';
  if (f?.act) [...document.querySelectorAll(`[data-act="${f.act}"]`)].find((e) => e.dataset.id === f.id)?.focus({ preventScroll: true });
  scrollTo(0, y);
}
const btn = (act, label, id = '', cls = '') => `<button class="btn ${cls}" data-act="${act}" data-id="${esc(id)}">${label}</button>`;

function register() {
  const list = st.products.filter((p) => !p.archived);
  if (!list.length) return `<section class="empty"><h2>まず商品を登録しましょう</h2><p class="sub">商品名・在庫数・仕入れ総額・販売単価を入れると、ここに並びます。</p>${btn('add-single', '商品を登録', '', 'main')}</section>`;
  return `<div class="grid">${list.map((p) => {
    const q = cart[p.id] || 0, more = c.canAdd(st, p, cart);
    return `<div class="item ${q ? 'on' : ''}"><h3>${esc(p.name)}</h3>
      <span class="price">${yen(p.price)}</span><span class="sub ${more ? '' : 'neg'}">${more ? `あと${more}` : q ? 'これで最後' : '売り切れ'}</span>
      <div class="step"><button data-act="dec" data-id="${esc(p.id)}" aria-label="${esc(p.name)}を減らす" ${q ? '' : 'disabled'}>−</button>
      <input data-act="qty" data-id="${esc(p.id)}" inputmode="numeric" aria-label="${esc(p.name)}の個数" value="${q}">
      <button data-act="inc" data-id="${esc(p.id)}" aria-label="${esc(p.name)}を増やす" ${more ? '' : 'disabled'}>＋</button></div></div>`;
  }).join('')}</div>`;
}

function products() {
  const row = (p) => {
    const set = p.type === 'set', uc = c.unitCost(st, p);
    const info = set
      ? `中身：${p.items.map((i) => `${esc(byId(st, i.id)?.name)}×${i.qty}`).join('、')}`
      : `在庫 ${c.remaining(st, p)} / ${p.stock}個・仕入れ総額 ${yen(p.cost)}`;
    return `<li class="${p.archived ? 'off' : ''}"><div class="row spread"><b>${esc(p.name)}</b><b>${yen(p.price)}</b></div>
      <p class="sub">${info}<br>仕入れ単価 ${money1(uc)}・1個の利益 <span class="${p.price < uc ? 'neg' : ''}">${money1(p.price - uc)}</span></p>
      <div class="row" style="margin-top:6px">${btn(set ? 'edit-set' : 'edit-single', '編集', p.id, 'small')}
      ${!set && !p.archived && c.remaining(st, p) > 0 ? btn('reprice', '値下げ', p.id, 'small') : ''}
      ${btn('archive', p.archived ? '販売を再開' : '販売終了', p.id, 'small')}</div></li>`;
  };
  const on = st.products.filter((p) => !p.archived), off = st.products.filter((p) => p.archived);
  return `<div class="row">${btn('add-single', '商品を追加', '', 'main')}${btn('add-set', 'セットを追加')}</div>
    <section><h2>販売中</h2>${on.length ? `<ul class="list">${on.map(row).join('')}</ul>` : '<p class="sub">まだ商品がありません。</p>'}</section>
    ${off.length ? `<section><h2>販売終了</h2><ul class="list">${off.map(row).join('')}</ul></section>` : ''}`;
}
/** 仕入れ単価は割り切れないことがあるので小数1桁まで */
const money1 = (n) => (n < 0 ? '−' : '') + '¥' + Math.abs(n).toLocaleString('ja-JP', { maximumFractionDigits: 1 });
const signed = (n) => `<span class="${n < 0 ? 'neg' : ''}">${yen(n)}</span>`;

function report() {
  const seg = `<div class="seg">${[['plan', '予算'], ['actual', '実績'], ['cash', '現金']].map(([k, l]) =>
    `<button data-act="tab" data-id="${k}" aria-pressed="${tab === k}">${l}</button>`).join('')}</div>`;
  return seg + { plan: planTab, actual: actualTab, cash: cashTab }[tab]();
}
const rowsTable = (rows, label, empty) => rows.length
  ? `<div class="scroll"><table><thead><tr><th>商品</th><th>${label}</th><th>売上</th><th>原価</th><th>粗利</th></tr></thead><tbody>${rows.map((r) =>
    `<tr><td>${esc(r.name)}</td><td>${r.qty}</td><td>${yen(r.sales)}</td><td>${yen(r.cogs)}</td><td>${signed(r.sales - r.cogs)}</td></tr>`).join('')}</tbody></table></div>`
  : `<p class="sub">${empty}</p>`;
const costList = (list, kind) => `<section><div class="row spread"><h2>経費（販管費）</h2>${btn(`cost-${kind}`, '経費を追加', '', 'small')}</div>
  ${list.length ? `<ul class="list">${list.map((x) => `<li class="row spread"><span><b>${esc(x.name)}</b>${x.fromTill ? '<br><span class="sub">レジの現金から支払い</span>' : ''}</span>
  <span class="row"><b>${yen(x.amount)}</b>${btn(`cost-${kind}`, '編集', x.id, 'small')}</span></li>`).join('')}</ul>` : '<p class="sub">出店料、容器代、ガス代など、仕入れ以外の費用を入れます。</p>'}</section>`;
const PL = [['売上', 'sales'], ['売上原価', 'cogs'], ['粗利', 'gross', 'strong'], ['経費', 'sga'], ['利益', 'net', 'strong net']];

function planTab() {
  const r = c.planReport(st);
  return `<section class="hero"><p class="sub">全部売れたときの利益</p><div class="fig">${signed(r.net)}</div></section>
    <section><h2>見込みの内訳</h2><table><tbody>${PL.map(([l, k, cls]) =>
    `<tr class="${cls || ''}"><td>${l}</td><td>${signed(r[k])}</td></tr>`).join('')}</tbody></table></section>
    ${costList(st.planCosts, 'plan')}
    <section><h2>商品別</h2>${rowsTable(r.rows, '予定数', '商品を登録すると、在庫数×販売単価で見込みを計算します。')}</section>`;
}
function actualTab() {
  const p = c.planReport(st), a = c.actualReport(st);
  const time = (s) => new Date(s.at).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const rate = p.sales ? Math.round((a.sales / p.sales) * 100) : null;
  return `<section class="hero"><p class="sub">いまの売上</p><div class="fig">${yen(a.sales)}</div>
    ${rate === null ? '' : `<div class="meter"><i style="width:${Math.min(100, rate)}%"></i></div><p class="sub">予算 ${yen(p.sales)} の ${rate}%</p>`}
    <dl><div><dt>利益</dt><dd>${signed(a.net)}</dd></div><div><dt>会計</dt><dd>${a.count}件</dd></div></dl></section>
    <section><h2>予算と実績</h2><div class="scroll"><table class="pl"><thead><tr><th></th><th>予算</th><th>実績</th><th>差</th></tr></thead><tbody>${PL.map(([l, k, cls]) =>
    `<tr class="${cls || ''}"><td>${l}</td><td>${signed(p[k])}</td><td>${signed(a[k])}</td><td>${yen(a[k] - p[k])}</td></tr>`).join('')}</tbody></table></div>
    <p class="sub" style="margin-top:8px">売れ残りの仕入れ額は ${yen(a.unsold)}。このまま全部残ると、利益は ${signed(a.net - a.unsold)} になります。</p></section>
    <section><h2>商品別</h2>${rowsTable(a.rows, '個数', '会計をすると、売れた数×単価がここに出ます。')}</section>
    ${costList(st.actualCosts, 'actual')}
    <section><h2>会計の履歴</h2>${st.sales.length ? `<ul class="list">${[...st.sales].reverse().map((s) => `<li class="${s.voided ? 'off' : ''}">
    <div class="row spread"><span><b>No.${s.no}</b> <span class="sub">${time(s)}</span></span><b>${s.voided ? '取消済み ' : ''}${yen(s.total)}</b></div>
    <p class="sub">${s.lines.map((l) => `${esc(l.name)}×${l.qty}`).join('、')}</p>
    ${s.voided ? '' : `<div class="row" style="margin-top:6px">${st.settings.receipt ? btn('receipt', 'レシート', s.id, 'small') : ''}${btn('void', '取り消す', s.id, 'small')}</div>`}</li>`).join('')}</ul>` : '<p class="sub">まだ会計がありません。</p>'}</section>`;
}
function cashTab() {
  const led = c.cashLedger(st);
  return `<section class="hero"><p class="sub">今の現金残高</p><div class="fig">${yen(c.cashBalance(st))}</div>
    <div class="row spread" style="margin-top:8px"><span class="sub">はじめのお釣り準備金 <b>${yen(st.openingCash)}</b></span>${btn('opening', '変更', '', 'small')}</div>
    <div class="row" style="margin-top:12px">${btn('cash', '入金する', 'in')}${btn('cash', '出金する', 'out')}</div></section>
    <section><h2>入出金の記録</h2>${led.length ? `<ul class="list">${led.reverse().map((r) => `<li><div class="row spread"><b>${esc(r.label)}</b><b class="${r.amount < 0 ? 'neg' : 'pos'}">${r.amount < 0 ? '' : '+'}${yen(r.amount)}</b></div>
    <div class="row spread sub"><span>${esc(r.sub || '')}</span><span>残高 ${yen(r.balance)}</span></div>${r.id ? btn('cash-del', '削除', r.id, 'small') : ''}</li>`).join('')}</ul>` : '<p class="sub">会計や入出金をすると、ここに並びます。</p>'}</section>`;
}
function settings() {
  const s = st.settings;
  const ck = (k, l) => `<label class="check"><input type="checkbox" data-act="set" data-id="${k}" ${s[k] ? 'checked' : ''}>${l}</label>`;
  return `<section style="margin-top:0"><h2>会計</h2>${ck('flip', '金額を自動で相手に向ける')}
    ${ck('tax', '消費税（内税）を表示する')}
    ${s.tax ? `<label class="f">税率<select data-act="set" data-id="taxRate"><option value="10" ${s.taxRate === 10 ? 'selected' : ''}>10%</option><option value="8" ${s.taxRate === 8 ? 'selected' : ''}>8%（軽減税率）</option></select><small>販売単価は税込みとして扱い、含まれる税額を表示します。</small></label>` : ''}
    ${ck('receipt', 'メールでレシートを送れるようにする')}
    ${s.receipt ? `<label class="f">お店の名前（レシートに表示）<input data-act="set" data-id="shop" value="${esc(s.shop)}" maxlength="40"></label>` : ''}</section>
    <section><h2>データ</h2><p class="sub">データはこの端末のブラウザの中だけに保存されます。別の端末とは同期しません。営業の後はバックアップを保存してください。</p>
    <div class="row" style="margin-top:12px">${btn('export', 'バックアップを保存')}<label class="btn" style="cursor:pointer">バックアップを読み込む<input type="file" id="file" accept=".json,application/json" hidden></label>${btn('csv', '売上をCSVで保存')}</div></section>
    <section><h2>次の出店に使う</h2><p class="sub">商品と予算は残し、会計・入出金・実績の経費を消します。</p><div class="row" style="margin-top:12px">${btn('reset-sales', '売上の記録を消す', '', 'red')}${btn('reset-all', 'すべて消す', '', 'red')}</div></section>`;
}

/* ---------- ダイアログ ---------- */
let onSubmit = null;
function form(title, body, submit, { ok = '保存', extra = '', cls = 'main' } = {}) {
  dlg.innerHTML = `<form novalidate><h2>${title}</h2>${body}<p class="err" role="alert"></p><p class="err" role="alert" data-unsure ${unsure ? '' : 'hidden'}>${unsure ? unsureGuide() : ''}</p><div class="end">${extra}<button type="button" class="btn" data-act="close">やめる</button><button class="btn ${cls}">${ok}</button></div></form>`;
  onSubmit = submit;
  if (!dlg.open) dlg.showModal();
}
const field = (name, label, value = '', { hint = '', num = true, attr = '' } = {}) =>
  `<label class="f">${label}${hint ? `<small>${hint}</small>` : ''}<input name="${name}" value="${esc(value ?? '')}" ${num ? 'inputmode="numeric"' : 'maxlength="40"'} autocomplete="off" ${attr}></label>`;
const confirmBox = (title, text, ok, fn) => form(title, `<p style="margin-top:12px">${text}</p>`, fn, { ok, cls: 'red' });
dlg.addEventListener('submit', (e) => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));
  try { if (onSubmit(d) !== false) { dlg.close(); render(); } } catch (err) { $('.err', dlg).textContent = err.message; }
});
const need = (v, label, min = 0) => {
  const n = toInt(v);
  if (n === null) throw new Error(`${label}を入れてください`);
  if (Number.isNaN(n) || n < min) throw new Error(`${label}は${min}以上の整数で入れてください`);
  return n;
};
const optional = (v, label) => (toInt(v) === null ? null : need(v, label));
const needName = (v, label = '商品名') => { const s = v.trim(); if (!s) throw new Error(`${label}を入れてください`); return s; };
const upsert = (list, x) => (list.some((y) => y.id === x.id) ? list.map((y) => (y.id === x.id ? x : y)) : [...list, x]);
const without = (id) => { const n = { ...cart }; delete n[id]; return n; };

function singleForm(id) {
  const p = byId(st, id), sold = p ? c.soldQty(st, id) : 0;
  form(p ? '商品を編集' : '商品を登録', `
    ${field('name', '商品名', p?.name, { num: false })}
    ${field('stock', '在庫数（仕入れた数）', p?.stock, { hint: sold ? `すでに${sold}個売れています。売れた分も含めた数です。` : '' })}
    ${field('cost', '仕入れ総額（円）', p?.cost)}
    ${field('price', '販売単価（円・税込）', p?.price, { hint: sold && !p.archived ? '途中で値下げするときは、商品一覧の「値下げ」を使うと当初の予算が残ります。' : '' })}
    ${p?.plan ? '<p class="sub" style="margin-top:14px">値下げに伴う商品なので、予算は当初の登録内容のままです。</p>' : field('planQty', '予算の個数（任意）', p?.planQty, { hint: '売れる見込みの数。空欄なら在庫数で計算します。' })}
    <div class="calc" data-calc="single"></div>`, (d) => {
    const next = {
      ...(p ?? { id: c.newId(), type: 'single', plan: null, archived: false }), name: needName(d.name),
      stock: need(d.stock, '在庫数', 1 * !p?.archived), cost: need(d.cost, '仕入れ総額'), price: need(d.price, '販売単価'),
      planQty: p?.plan ? p.planQty : optional(d.planQty, '予算の個数'),
    };
    if (next.stock < sold) throw new Error(`在庫数は、すでに売れた${sold}個以上にしてください`);
    return commit({ ...st, products: upsert(st.products, next) }) && (setCart(p ? without(p.id) : cart), true);
  }, { extra: p ? '<button type="button" class="btn red" data-act="del-product" data-id="' + esc(id) + '">削除</button>' : '' });
  calc();
}
function setForm(id) {
  const p = byId(st, id), used = new Map(p?.items.map((i) => [i.id, i.qty]));
  const singles = st.products.filter((x) => x.type === 'single' && (!x.archived || used.has(x.id)));
  if (!singles.length) return toast('先に、セットの中身になる商品を登録してください');
  form(p ? 'セットを編集' : 'セットを登録', `
    ${field('name', 'セット名', p?.name, { num: false })}
    <p style="margin-top:14px;font-weight:700;font-size:15px">中身の個数</p>
    ${singles.map((x) => `<label class="setitem"><span>${esc(x.name)} <span class="sub">${yen(x.price)}</span></span><input class="in" name="q_${esc(x.id)}" inputmode="numeric" placeholder="0" value="${used.get(x.id) ?? ''}"></label>`).join('')}
    ${field('price', 'セットの販売単価（円・税込）', p?.price)}
    ${field('planQty', '予算の個数（任意）', p?.planQty, { hint: 'セットで売る見込みの数。中身の商品の予算からは、その分を引いて計算します。' })}
    <div class="calc" data-calc="set"></div>`, (d) => {
    const items = singles.map((x) => ({ id: x.id, qty: optional(d[`q_${x.id}`], `${x.name}の個数`) ?? 0 })).filter((i) => i.qty > 0);
    if (!items.length) throw new Error('中身の個数を入れてください');
    const next = {
      ...(p ?? { id: c.newId(), type: 'set', archived: false }), name: needName(d.name, 'セット名'), items,
      price: need(d.price, 'セットの販売単価'), planQty: optional(d.planQty, '予算の個数'),
    };
    return commit({ ...st, products: upsert(st.products, next) }) && (setCart(p ? without(p.id) : cart), true);
  }, { extra: p ? '<button type="button" class="btn red" data-act="del-product" data-id="' + esc(id) + '">削除</button>' : '' });
  calc();
}
function repriceForm(id) {
  const p = byId(st, id), rest = c.remaining(st, p);
  form('値下げして登録し直す', `<p style="margin-top:12px">「${esc(p.name)}」の残り${rest}個を、新しい販売単価の商品に移します。元の商品は販売終了になり、これまでの売上と当初の予算はそのまま残ります。</p>
    ${field('name', '商品名', `${p.name}（値下げ）`.slice(0, 40), { num: false })}
    ${field('price', '新しい販売単価（円・税込）', '', { hint: `今は${yen(p.price)}` })}
    <div class="calc" data-calc="single" data-stock="${rest}" data-cost="${c.restCost(st, p)}"></div>`, (d) => {
    const ok = commit(c.reprice(st, id, { name: needName(d.name), price: need(d.price, '新しい販売単価') }));
    if (ok) setCart(without(id));
    return ok;
  }, { ok: '登録し直す' });
  calc();
}
/** 入力中に単価と利益を計算して見せる */
function calc() {
  const box = $('[data-calc]', dlg);
  if (!box) return;
  const d = Object.fromEntries(new FormData($('form', dlg)));
  const price = toInt(d.price);
  let uc = NaN, stock = 0;
  if (box.dataset.calc === 'single') {
    stock = box.dataset.stock ? +box.dataset.stock : toInt(d.stock);
    const cost = box.dataset.cost ? +box.dataset.cost : toInt(d.cost);
    if (stock > 0 && cost !== null) uc = cost / stock;
  } else {
    uc = 0;
    for (const p of st.products) uc += (toInt(d[`q_${p.id}`]) || 0) * (p.type === 'single' ? c.unitCost(st, p) : 0);
  }
  const has = Number.isFinite(uc), hasP = has && price !== null && !Number.isNaN(price);
  box.innerHTML = `仕入れ単価 <b>${has ? money1(uc) : '—'}</b>（自動計算）<br>1個の利益 <b class="${hasP && price < uc ? 'neg' : ''}">${hasP ? money1(price - uc) : '—'}</b>${hasP && stock ? `　${stock}個全部で <b>${yen((price - uc) * stock)}</b>` : ''}`;
}
dlg.addEventListener('input', calc);

function costForm(kind, id) {
  const key = kind === 'plan' ? 'planCosts' : 'actualCosts', x = st[key].find((y) => y.id === id);
  form(`経費を${x ? '編集' : '追加'}（${kind === 'plan' ? '予算' : '実績'}）`, `
    ${field('name', '内容', x?.name, { num: false, attr: 'list="costnames" placeholder="例：出店料"' })}
    <datalist id="costnames">${[...new Set([...st.planCosts, ...st.actualCosts].map((y) => y.name))].map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
    ${field('amount', '金額（円）', x?.amount)}
    ${kind === 'actual' ? `<label class="check" style="margin-top:10px"><input type="checkbox" name="till" ${x?.fromTill ? 'checked' : ''}>レジの現金から支払った</label>` : ''}`, (d) =>
    commit({ ...st, [key]: upsert(st[key], { id: x?.id ?? c.newId(), at: x?.at ?? new Date().toISOString(), name: needName(d.name, '内容'), amount: need(d.amount, '金額', 1), fromTill: !!d.till }) }),
  { extra: x ? `<button type="button" class="btn red" data-act="cost-del" data-id="${esc(id)}">削除</button>` : '' });
}
function receiptForm(sale) {
  form('レシート', receiptBody(sale), () => { sendReceipt(sale); return false; }, { ok: 'メールを作る' });
}
const receiptBody = (sale) => `<pre>${esc(c.receiptText(st, sale))}</pre>
  <label class="f">送り先のメールアドレス<small>この端末のメールアプリが開きます。アドレスは保存しません。</small><input id="mail" type="email" autocomplete="off" inputmode="email"></label>`;
function sendReceipt(sale) {
  const el = $('#mail'), to = el.value.trim();
  if (!to || !el.checkValidity()) return toast('メールアドレスを確認してください');
  const subject = `${st.settings.shop ? st.settings.shop + ' ' : ''}レシート No.${sale.no}`;
  location.href = `mailto:${encodeURIComponent(to).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(c.receiptText(st, sale).replace(/\n/g, '\r\n'))}`;
}

/* ---------- 会計 ---------- */
let flipTimer, stageAt = 0;
function stage(name) {
  clearTimeout(flipTimer);
  pay.stage = name;
  stageAt = performance.now();
  drawPay();
  if (!payEl.open) payEl.showModal();
  if (name === 'show' && st.settings.flip) flipTimer = setTimeout(() => $('.turn', payEl)?.classList.add('flip'), FLIP_DELAY);
}
function drawPay() {
  const lines = pay.sale?.lines ?? c.cartLines(st, cart), total = c.linesTotal(lines);
  const tax = st.settings.tax ? `<p>税込（うち消費税 ${yen(c.includedTax(total, st.settings.taxRate))}）</p>` : '';
  if (pay.stage === 'show') {
    payEl.innerHTML = `<div class="stage"><div class="face"><div class="turn"><p>お会計</p><div class="big ${total >= 100000 ? 'long' : ''}">${yen(total)}</div>${tax}
      <ul>${lines.map((l) => `<li>${esc(l.name)} × ${l.qty}</li>`).join('')}</ul></div></div>
      <div class="hand"><div class="row spread" style="margin-bottom:10px"><b>合計 ${yen(total)}</b><span class="sub">${lines.reduce((t, l) => t + l.qty, 0)}点</span></div>
      <div class="two">${btn('back', '商品に戻る')}${btn('turn', '向きを変える')}</div>${btn('tender', '受け取る', '', 'main go')}</div></div>`;
  } else if (pay.stage === 'tender') {
    const got = Number(pay.input || 0), diff = got - total;
    payEl.innerHTML = `<div class="stage"><div class="tender"><div class="pair"><span>合計</span><b>${yen(total)}</b></div>
      <div class="pair"><span>受け取った金額</span><b>${yen(got)}</b></div>
      <div class="pair change ${diff < 0 ? 'short' : ''}" aria-live="polite"><span>${diff < 0 ? 'あと' : 'お釣り'}</span><b class="${diff < 0 ? 'neg' : ''}">${yen(Math.abs(diff))}</b></div>
      <div class="quick">${btn('amount', 'ちょうど', total)}${c.quickAmounts(total).map((a) => btn('amount', yen(a), a)).join('')}</div>
      <div class="keys">${['7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '00', '消す'].map((k) => `<button data-act="key" data-id="${k}">${k}</button>`).join('')}</div></div>
      <div class="hand">${btn('to-show', '金額をもう一度見せる')}<button class="btn main go" data-act="finish" ${diff < 0 ? 'disabled' : ''}>${diff > 0 ? `${yen(diff)} 渡して完了` : '会計を完了'}</button></div></div>`;
  } else {
    const s = pay.sale;
    payEl.innerHTML = `<div class="stage"><div class="donebody"><div><p class="sub">会計を記録しました</p><p style="margin-top:16px;font-weight:700">お釣り</p><div class="big">${yen(s.change)}</div>
      <p class="sub">合計 ${yen(s.total)}・受取 ${yen(s.received)}</p></div>
      ${st.settings.receipt ? `<section>${receiptBody(s)}<div style="margin-top:12px">${btn('send', 'レシートのメールを作る')}</div></section>` : ''}</div>
      <div class="hand">${btn('next', '次のお客さまへ', '', 'tag go')}</div></div>`;
  }
}
function key(k) {
  if (k === '消す') pay.input = pay.input.slice(0, -1);
  else if ((pay.input + k).length <= 7) pay.input = (pay.input + k).replace(/^0+/, '');
  drawPay();
}
payEl.addEventListener('cancel', (e) => { e.preventDefault(); if (pay?.stage !== 'done') closePay(); });
function closePay() { clearTimeout(flipTimer); pay = null; payEl.close(); render(); }

/* ---------- 操作 ---------- */
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
const stamp = () => new Date().toLocaleDateString('sv-SE');
const setQty = (id, q) => {
  const rest = without(id), max = c.canAdd(st, byId(st, id), rest);
  if (q > max) toast(`在庫はあと${max}個です`);
  const n = Math.min(q, max);
  setCart(n > 0 ? { ...cart, [id]: n } : rest);
  render();
};
const acts = {
  nav: (id) => { view = id; render(); scrollTo(0, 0); },
  tab: (id) => { tab = id; render(); },
  'go-cash': () => { view = 'report'; tab = 'cash'; render(); scrollTo(0, 0); },
  inc: (id) => setQty(id, (cart[id] || 0) + 1),
  dec: (id) => setQty(id, (cart[id] || 0) - 1),
  clear: () => { setCart({}); render(); },
  show: () => { if (unsure) return toast(UNSURE); pay = { input: '' }; stage('show'); },
  back: closePay,
  turn: () => { clearTimeout(flipTimer); $('.turn', payEl).classList.toggle('flip'); },
  tender: () => stage('tender'),
  'to-show': () => stage('show'),
  amount: (id) => { pay.input = String(Number(id) || ''); drawPay(); },
  key,
  finish: () => {
    try {
      const sale = c.makeSale(st, cart, Number(pay.input || 0));
      if (!commit({ ...st, sales: [...st.sales, sale] })) return;
      pay.sale = sale;
      setCart({});
      stage('done');
    } catch (e) { toast(e.message); }
  },
  send: () => sendReceipt(pay.sale),
  next: closePay,
  close: () => dlg.close(),
  'add-single': () => singleForm(), 'edit-single': singleForm,
  'add-set': () => setForm(), 'edit-set': setForm,
  reprice: repriceForm,
  archive: (id) => {
    if (commit({ ...st, products: st.products.map((p) => (p.id === id ? { ...p, archived: !p.archived } : p)) })) setCart(without(id));
    render();
  },
  'del-product': (id) => {
    const p = byId(st, id);
    if (st.sales.some((s) => s.lines.some((l) => l.id === id || l.uses.some((u) => u.id === id)))) return toast('会計の記録がある商品は削除できません。「販売終了」を使ってください');
    const inSet = st.products.find((s) => s.type === 'set' && s.items.some((i) => i.id === id));
    if (inSet) return toast(`「${inSet.name}」の中身なので削除できません`);
    confirmBox('商品を削除', `「${esc(p.name)}」を削除します。元に戻せません。`, '削除する', () => commit({ ...st, products: st.products.filter((x) => x.id !== id) }) && (setCart(without(id)), true));
  },
  'cost-plan': (id) => costForm('plan', id), 'cost-actual': (id) => costForm('actual', id),
  'cost-del': (id) => {
    if (commit({ ...st, planCosts: st.planCosts.filter((x) => x.id !== id), actualCosts: st.actualCosts.filter((x) => x.id !== id) })) dlg.close();
    render();
  },
  void: (id) => {
    const s = st.sales.find((x) => x.id === id);
    confirmBox('会計を取り消す', `No.${s.no}（${yen(s.total)}）を取り消します。在庫が戻り、現金残高も${yen(s.total)}減ります。お客さまへの返金を済ませてください。`, '取り消す',
      () => commit({ ...st, sales: st.sales.map((x) => (x.id === id ? { ...x, voided: true } : x)) }));
  },
  receipt: (id) => receiptForm(st.sales.find((x) => x.id === id)),
  opening: () => form('お釣り準備金', field('amount', '営業前にレジに入れた現金（円）', st.openingCash), (d) => commit({ ...st, openingCash: need(d.amount, '金額') })),
  cash: (kind) => form(kind === 'in' ? 'レジに入金' : 'レジから出金', field('amount', '金額（円）') + field('note', 'メモ（任意）', '', { num: false, attr: `placeholder="例：${kind === 'in' ? 'お釣りの補充' : '売上金の引き上げ'}"` })
    + (kind === 'out' ? '<p class="sub" style="margin-top:10px">経費の支払いは、「実績」の経費に登録すると利益の計算にも入ります。</p>' : ''),
  (d) => commit({ ...st, cashMoves: [...st.cashMoves, { id: c.newId(), at: new Date().toISOString(), kind, amount: need(d.amount, '金額', 1), note: d.note.trim() }] }), { ok: '記録する' }),
  'cash-del': (id) => confirmBox('入出金を削除', 'この記録を削除します。元に戻せません。', '削除する', () => commit({ ...st, cashMoves: st.cashMoves.filter((m) => m.id !== id) })),
  // 保存状態が不明なときは、保存側が置き換え後の内容かもしれないので、画面に残っている元のデータを書き出す
  export: () => download(`ラクレ_バックアップ_${stamp()}.json`, (unsure && !locked ? null : localStorage.getItem(KEY)) ??JSON.stringify(st), 'application/json'),
  csv: () => download(`ラクレ_売上_${stamp()}.csv`, c.salesCsv(st), 'text/csv'),
  'reset-sales': () => confirmBox('売上の記録を消す', '会計・入出金・実績の経費をすべて消します。元に戻せません。先にバックアップの保存をおすすめします。', '消す',
    () => commit({ ...st, sales: [], cashMoves: [], actualCosts: [] })),
  'reset-all': () => confirmBox('すべて消す', '商品・予算・売上・設定をすべて消します。元に戻せません。先にバックアップの保存をおすすめします。', 'すべて消す',
    () => replaceAll(c.emptyState())),
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  // 画面が切り替わった直後の連打で、次の画面のボタンまで押してしまうのを防ぐ
  if (payEl.contains(b) && performance.now() - stageAt < 450) return;
  acts[b.dataset.act]?.(b.dataset.id);
});
document.addEventListener('focusin', (e) => { if (e.target.dataset?.act === 'qty') e.target.select(); });
document.addEventListener('change', async (e) => {
  const { act, id } = e.target.dataset;
  if (act === 'qty') {
    const n = toInt(e.target.value) ?? 0;
    if (Number.isNaN(n)) { toast('個数は数字で入れてください'); render(); } else setQty(id, n);
  } else if (act === 'set') {
    const v = e.target.type === 'checkbox' ? e.target.checked : id === 'taxRate' ? Number(e.target.value) : e.target.value.trim();
    commit({ ...st, settings: { ...st.settings, [id]: v } });
    render();
  } else if (e.target.id === 'file' && e.target.files[0]) {
    const text = await e.target.files[0].text();
    e.target.value = '';
    try {
      const next = c.parseState(text);
      confirmBox('バックアップを読み込む', `商品${next.products.length}件、会計${next.sales.length}件のデータに置き換えます。今のデータは消えます。`, '置き換える', () => replaceAll(next));
    } catch (err) { console.error(err); toast('ラクレのバックアップとして読み込めませんでした'); }
  }
});
document.addEventListener('keydown', (e) => {
  if (pay?.stage !== 'tender') return;
  if (/^\d$/.test(e.key)) key(e.key);
  else if (e.key === 'Backspace') key('消す');
});
// 別のタブで変更されたら読み直す（古い内容で上書きしないため）
// 保存状態が不明な間は、画面に残した元のデータとカートを守るため読み直さない
addEventListener('storage', (e) => { if (unsure) return; if (e.key === KEY || e.key === CART || e.key === null) { load(); render(); } });

load();
render();
navigator.storage?.persist?.();
navigator.serviceWorker?.register('sw.js').catch((e) => console.error(e));
// 初回に読んだフォントは Service Worker を通らないので、ここで保存しておく（以後は sw.js が保存する）
addEventListener('load', async () => {
  try {
    await document.fonts.ready;
    const box = await caches.open('rakure-fonts');
    for (const { name } of performance.getEntriesByType('resource'))
      if (/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(name) && !(await box.match(name))) await box.add(name);
  } catch (e) { console.warn('フォントを保存できませんでした', e); }
});
