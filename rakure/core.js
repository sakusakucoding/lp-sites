// 計算とデータの形。画面（DOM）には触らない。金額はすべて税込・円の整数。
export const VERSION = 1;

export const emptyState = () => ({
  app: 'rakure', version: VERSION,
  products: [], // {id,type:'single',name,price,stock,cost,planQty|null,plan|null,archived} / {id,type:'set',name,price,items:[{id,qty}],planQty|null,archived}
  sales: [],    // {id,no,at,lines:[{id,name,price,qty,uses:[{id,qty}]}],total,received,change,taxRate|null,voided}
  cashMoves: [], // {id,at,kind:'in'|'out',amount,note}
  planCosts: [], // {id,name,amount}
  actualCosts: [], // {id,at,name,amount,fromTill}
  openingCash: 0,
  settings: { shop: '', receipt: false, tax: false, taxRate: 10, flip: true },
});

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const yen = (n) => (n < 0 ? '−' : '') + '¥' + Math.abs(Math.round(n)).toLocaleString('ja-JP');

/** 「１，０００円」なども読む。空欄は null、読めないものは NaN */
export function toInt(v) {
  const s = String(v ?? '').normalize('NFKC').replace(/[,\s円個¥]/g, '');
  if (s === '') return null;
  return /^\d{1,9}$/.test(s) ? Number(s) : NaN;
}

const sum = (a, f) => a.reduce((t, x) => t + f(x), 0);
export const byId = (st, id) => st.products.find((p) => p.id === id);
export const liveSales = (st) => st.sales.filter((s) => !s.voided);

/** 商品1つが在庫をどれだけ使うか。セットは中身に分解する */
export const usesOf = (p) => (p.type === 'set' ? p.items.map((i) => ({ ...i })) : [{ id: p.id, qty: 1 }]);

/** 売れて減った数（セットで出た分を含む） */
export const soldQty = (st, id) =>
  sum(liveSales(st), (s) => sum(s.lines, (l) => l.qty * sum(l.uses.filter((u) => u.id === id), (u) => u.qty)));

export const remaining = (st, p) => p.stock - soldQty(st, p.id);
export const unitCost = (st, p) =>
  p.type === 'set'
    ? sum(p.items, (i) => { const c = byId(st, i.id); return c ? unitCost(st, c) * i.qty : 0; })
    : p.stock > 0 ? p.cost / p.stock : 0;

/** カートに入っている分も差し引いて、あと何個売れるか。cart = {商品id: 個数} */
export function canAdd(st, p, cart = {}) {
  const inCart = (id) => sum(Object.entries(cart), ([pid, q]) => {
    const c = byId(st, pid);
    return c ? q * sum(usesOf(c).filter((u) => u.id === id), (u) => u.qty) : 0;
  });
  const left = usesOf(p).map((u) => {
    const c = byId(st, u.id);
    return c ? Math.floor((remaining(st, c) - inCart(u.id)) / u.qty) : 0;
  });
  return left.length ? Math.max(0, Math.min(...left)) : 0;
}

export function cartLines(st, cart) {
  return Object.entries(cart).filter(([id, q]) => q > 0 && byId(st, id)).map(([id, qty]) => {
    const p = byId(st, id);
    return { id, name: p.name, price: p.price, qty, uses: usesOf(p) };
  });
}
export const linesTotal = (lines) => sum(lines, (l) => l.price * l.qty);

export function makeSale(st, cart, received, now = new Date()) {
  const lines = cartLines(st, cart);
  const total = linesTotal(lines);
  if (!lines.length) throw new Error('商品が選ばれていません');
  if (!(received >= total)) throw new Error('受け取った金額が足りません');
  for (const l of lines) for (const u of l.uses) {
    const need = sum(lines, (x) => x.qty * sum(x.uses.filter((y) => y.id === u.id), (y) => y.qty));
    if (need > remaining(st, byId(st, u.id))) throw new Error(`「${byId(st, u.id).name}」の在庫が足りません`);
  }
  return {
    id: newId(), no: Math.max(0, ...st.sales.map((s) => s.no)) + 1, at: now.toISOString(),
    lines, total, received, change: received - total,
    taxRate: st.settings.tax ? st.settings.taxRate : null, voided: false,
  };
}

/** 税込金額に含まれる消費税（端数切り捨て） */
export const includedTax = (total, rate) => Math.floor((total * rate) / (100 + rate));

/** 受取金額の候補。切りのよいお札・硬貨の金額 */
export const quickAmounts = (total) =>
  [...new Set([100, 500, 1000, 5000, 10000].map((u) => Math.ceil(total / u) * u))].filter((a) => a > total);

/** 予算の個数。空欄なら在庫数（セットに回す予定の分は引く） */
export function planQty(st, p) {
  if (p.plan) return p.plan.qty;
  if (p.planQty != null) return p.planQty;
  if (p.type === 'set') return 0;
  const inSets = sum(st.products.filter((s) => s.type === 'set'), (s) =>
    (s.planQty ?? 0) * sum(s.items.filter((i) => i.id === p.id), (i) => i.qty));
  return Math.max(0, p.stock - inSets);
}
const profit = (rows, costs) => {
  const sales = sum(rows, (r) => r.sales), cogs = sum(rows, (r) => r.cogs), sga = sum(costs, (c) => c.amount);
  return { rows, sales, cogs, gross: sales - cogs, sga, net: sales - cogs - sga };
};
export function planReport(st) {
  const rows = st.products.map((p) => {
    const qty = planQty(st, p);
    return {
      id: p.id, name: p.name, qty,
      sales: qty * (p.plan ? p.plan.price : p.price),
      cogs: Math.round(qty * (p.plan ? p.plan.unitCost : unitCost(st, p))),
    };
  }).filter((r) => r.qty > 0);
  return profit(rows, st.planCosts);
}
export function actualReport(st) {
  const map = new Map();
  for (const s of liveSales(st)) for (const l of s.lines) {
    const r = map.get(l.id) ?? { id: l.id, name: byId(st, l.id)?.name ?? l.name, qty: 0, sales: 0, cogs: 0 };
    r.qty += l.qty;
    r.sales += l.qty * l.price;
    r.cogs += l.qty * sum(l.uses, (u) => { const c = byId(st, u.id); return c ? unitCost(st, c) * u.qty : 0; });
    map.set(l.id, r);
  }
  const rows = [...map.values()].map((r) => ({ ...r, cogs: Math.round(r.cogs) }));
  const rep = profit(rows, st.actualCosts);
  const unsold = Math.round(sum(st.products.filter((p) => p.type === 'single'), (p) => unitCost(st, p) * Math.max(0, remaining(st, p))));
  return { ...rep, unsold, count: liveSales(st).length };
}

/** 現金の出入り（古い順、残高つき） */
export function cashLedger(st) {
  const rows = [
    ...liveSales(st).map((s) => ({ at: s.at, label: `会計 No.${s.no}`, amount: s.total, sub: `受取 ${yen(s.received)}・お釣り ${yen(s.change)}` })),
    ...st.cashMoves.map((m) => ({ at: m.at, id: m.id, label: m.note || (m.kind === 'in' ? '入金' : '出金'), amount: m.kind === 'in' ? m.amount : -m.amount })),
    ...st.actualCosts.filter((c) => c.fromTill).map((c) => ({ at: c.at, label: `経費：${c.name}`, amount: -c.amount })),
  ].sort((a, b) => a.at.localeCompare(b.at));
  let bal = st.openingCash;
  return rows.map((r) => ({ ...r, balance: (bal += r.amount) }));
}
export const cashBalance = (st) => cashLedger(st).at(-1)?.balance ?? st.openingCash;

/**
 * 値下げ：残っている在庫を、原価ごと新しい商品へ移す。
 * 元の商品は売れた分だけになり販売終了。予算は当初の内容で固定する。
 */
export function reprice(st, id, { name, price, cost }) {
  const p = byId(st, id);
  const sold = soldQty(st, id), rest = p.stock - sold;
  if (rest <= 0) throw new Error('残っている在庫がありません');
  const plan = p.plan ?? { qty: planQty(st, p), price: p.price, unitCost: unitCost(st, p) };
  const movedCost = restCost(st, p);
  const next = {
    id: newId(), type: 'single', name, price, stock: rest, cost: cost ?? movedCost,
    planQty: null, plan: { qty: 0, price: 0, unitCost: 0 }, archived: false,
  };
  const products = st.products.flatMap((x) => {
    if (x.id === id) return [next, { ...x, stock: sold, cost: x.cost - movedCost, plan, archived: true }];
    if (x.type === 'set') return [{ ...x, items: x.items.map((i) => (i.id === id ? { ...i, id: next.id } : i)) }];
    return [x];
  });
  return { ...st, products };
}
/** 残っている在庫の仕入れ額 */
export const restCost = (st, p) => p.cost - Math.round(unitCost(st, p) * soldQty(st, p.id));

export function receiptText(st, s) {
  const d = new Date(s.at);
  const out = [
    st.settings.shop || '領収のお知らせ', d.toLocaleString('ja-JP', { dateStyle: 'medium', timeStyle: 'short' }), `No.${s.no}`, '',
    ...s.lines.map((l) => `${l.name}  ${yen(l.price)} × ${l.qty}  ${yen(l.price * l.qty)}`), '',
    `合計  ${yen(s.total)}（税込）`,
  ];
  if (s.taxRate != null) out.push(`　うち消費税（${s.taxRate}%）  ${yen(includedTax(s.total, s.taxRate))}`);
  out.push(`お預かり  ${yen(s.received)}`, `お釣り  ${yen(s.change)}`, '', 'ありがとうございました。');
  return out.join('\n');
}

export function salesCsv(st) {
  const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = [['会計No', '日時', '商品', '単価', '個数', '金額', '状態']];
  for (const s of st.sales) for (const l of s.lines)
    rows.push([s.no, new Date(s.at).toLocaleString('ja-JP'), l.name, l.price, l.qty, l.price * l.qty, s.voided ? '取消' : '']);
  return '\ufeff' + rows.map((r) => r.map(q).join(',')).join('\r\n');
}

/** 保存データ・バックアップの読み込み。形が違えば例外 */
export function parseState(json) {
  const d = JSON.parse(json);
  const base = emptyState();
  if (d?.app !== 'rakure' || d.version > VERSION) throw new Error('ラクレのデータではありません');
  for (const k of ['products', 'sales', 'cashMoves', 'planCosts', 'actualCosts'])
    if (!Array.isArray(d[k])) throw new Error('データが壊れています');
  const n = (v) => { if (!Number.isFinite(v)) throw new Error('データが壊れています'); };
  d.products.forEach((p) => { n(p.price); if (p.type === 'set') p.items.forEach((i) => n(i.qty)); else { n(p.stock); n(p.cost); } });
  d.sales.forEach((s) => { n(s.no); n(s.total); n(s.received); n(s.change); s.lines.forEach((l) => { n(l.price); n(l.qty); l.uses.forEach((u) => n(u.qty)); }); });
  [...d.cashMoves, ...d.planCosts, ...d.actualCosts].forEach((c) => n(c.amount));
  n(d.openingCash);
  return { ...base, ...d, settings: { ...base.settings, ...d.settings } };
}

/**
 * 復元・全消去用：主データとカートを「両方成功したときだけ」置き換える。
 * 戻り値：true=両方成功 / false=失敗したが、保存内容は呼び出し前のまま（読み直して確認済み、または何も書いていない）
 *         null=失敗し、元に戻ったことを確認できない
 */
export function replaceStored(storage, key, cartKey, next) {
  let prevMain, prevCart;
  try { prevMain = storage.getItem(key); prevCart = storage.getItem(cartKey); }
  catch { return false; } // 元の値を読めないなら、戻せなくなるので書き込まない
  const put = (k, v) => (v === null ? storage.removeItem(k) : storage.setItem(k, v));
  try {
    storage.setItem(key, JSON.stringify(next));
    storage.setItem(cartKey, '{}');
    return true;
  } catch (e) {
    for (const [k, v] of [[key, prevMain], [cartKey, prevCart]]) { try { put(k, v); } catch { /* 戻ったかどうかは、下で読み直して判定する */ } }
    try { return storage.getItem(key) === prevMain && storage.getItem(cartKey) === prevCart ? false : null; }
    catch { return null; }
  }
}
