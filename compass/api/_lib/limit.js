// 回数制限。Supabase の cpc_hit / cpc_refund（supabase/cpc_rate_limit.sql）を service_role で呼ぶ。
// SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY が無いとき（手元の確認用）は、サーバーのメモリで代用する。
// メモリ版は関数が再起動すると戻るので、本番では必ず Supabase 版を使う。
'use strict';

const { LIMITS } = require('../../public/prompts.js');

const memory = new Map(); // `${key}|${bucket}` -> { count, start(ms) }

function hasSupabase() {
  return !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

async function rpc(name, body) {
  const base = process.env.SUPABASE_URL.replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const headers = { 'Content-Type': 'application/json', apikey: key };
  // 旧形式の service_role（JWT）は Authorization にも付ける。新形式の sb_secret_… は apikey だけ
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
  const res = await fetch(`${base}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`supabase rpc ${name} ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

function memoryHit(key, bucket, max, windowSec) {
  const id = `${key}|${bucket}`;
  const now = Date.now();
  let r = memory.get(id);
  if (!r || now - r.start >= windowSec * 1000) r = { count: 0, start: now };
  if (r.count >= max) {
    memory.set(id, r);
    return { allowed: false, remaining: 0, retry_after: Math.max(1, Math.ceil((r.start + windowSec * 1000 - now) / 1000)) };
  }
  r.count += 1;
  memory.set(id, r);
  return { allowed: true, remaining: max - r.count, retry_after: 0 };
}

async function hit(key, bucket, max, windowSec) {
  if (!hasSupabase()) return memoryHit(key, bucket, max, windowSec);
  try {
    const rows = await rpc('cpc_hit', { p_key: key, p_bucket: bucket, p_max: max, p_window_sec: windowSec });
    const row = Array.isArray(rows) ? rows[0] : rows;
    return { allowed: !!row.allowed, remaining: row.remaining, retry_after: row.retry_after };
  } catch (e) {
    // Supabase（無料プランの一時停止など）につながらないときも、メモリ版で最低限の制限をかける
    console.warn('rate limit store unavailable, using memory:', e.message);
    return memoryHit(key, bucket, max, windowSec);
  }
}

async function refund(key, bucket) {
  const r = memory.get(`${key}|${bucket}`);
  if (r && r.count > 0) r.count -= 1;
  if (!hasSupabase()) return;
  try {
    await rpc('cpc_refund', { p_key: key, p_bucket: bucket });
  } catch (e) {
    console.warn('refund failed:', e.message);
  }
}

// 日本時間の日付（日次の区切り）
function jstDate() {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

// AI呼び出しの前に呼ぶ。許可なら { ok:true, refundKey }、超過なら { ok:false, kind, retryAfter }
async function check(key, mode) {
  const gap = await hit(key, 'gap', 1, LIMITS.GAP_SEC);
  if (!gap.allowed) return { ok: false, kind: 'gap', retryAfter: gap.retry_after };
  if (mode !== 'report') return { ok: true };
  const bucket = `report:${jstDate()}`;
  const day = await hit(key, bucket, LIMITS.REPORT_PER_DAY, 86400);
  if (!day.allowed) return { ok: false, kind: 'daily', retryAfter: day.retry_after };
  return { ok: true, refund: () => refund(key, bucket), remaining: day.remaining };
}

module.exports = { check, hasSupabase };
