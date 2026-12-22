// Vercel 関数：Gemini API の呼び出し口。APIキーはここ（環境変数）だけに置く。
// POST /api/chat  { mode: 'interview' | 'report', history: [{role:'ai'|'user', text}], progress? }
// 子どもの名前は画面側で「この子」に置き換えてから届く（この関数は名前を受け取らない前提）。
'use strict';

const crypto = require('crypto');
const CPC = require('../public/prompts.js');
const limit = require('./_lib/limit.js');

const MAX_BODY_CHARS = 60000;

function sha256(s) {
  return crypto.createHash('sha256').update(s).digest('hex');
}

function passcodeOk(req) {
  const expected = process.env.APP_PASSCODE;
  if (!expected) return true;
  const given = String(req.headers['x-app-passcode'] || '');
  return crypto.timingSafeEqual(Buffer.from(sha256(given)), Buffer.from(sha256(expected)));
}

function clientKey(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || 'unknown').split(',')[0].trim();
  return sha256(ip + '|' + String(req.headers['x-app-passcode'] || '')).slice(0, 32);
}

function send(res, status, body) {
  res.status(status).setHeader('Cache-Control', 'no-store').json(body);
}

async function callGemini(payload) {
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = new Error('gemini ' + res.status);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  const parts = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
  const text = (parts || []).map((p) => p.text || '').join('');
  if (!text) throw new Error('gemini empty response');
  return text;
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'method' });
  if (!process.env.GEMINI_API_KEY) return send(res, 500, { error: 'config', message: 'GEMINI_API_KEY が未設定です' });
  if (!passcodeOk(req)) return send(res, 401, { error: 'passcode' });

  const body = typeof req.body === 'string' ? safeParse(req.body) : req.body;
  if (!body || JSON.stringify(body).length > MAX_BODY_CHARS) return send(res, 400, { error: 'bad_request' });
  const mode = body.mode;
  if (mode !== 'interview' && mode !== 'report') return send(res, 400, { error: 'bad_request' });

  // 回数制限（10秒に1回／レポートは1日3回）
  const gate = await limit.check(clientKey(req), mode);
  if (!gate.ok) return send(res, 429, { error: 'rate', kind: gate.kind, retryAfter: gate.retryAfter });

  try {
    const payload = mode === 'interview'
      ? CPC.interviewRequest({ history: body.history, progress: body.progress })
      : CPC.reportRequest({ history: body.history });
    const raw = CPC.parseJsonText(await callGemini(payload));
    if (mode === 'interview') return send(res, 200, CPC.interviewResult(raw));
    return send(res, 200, { report: CPC.normalizeReport(raw), remaining: gate.remaining });
  } catch (e) {
    if (gate.refund) await gate.refund(); // 作れなかったレポートは1回に数えない
    console.error('chat error:', e.message);
    // 無料枠の上限(429)や混雑(5xx)は、システムエラーではなく丁寧な案内にする
    const busy = !e.status || e.status === 429 || e.status >= 500;
    if (busy) return send(res, 503, { error: 'busy', message: CPC.BUSY_MESSAGE });
    return send(res, 502, { error: 'upstream', message: 'AIとの接続設定を確認してください（APIキーやモデル名）' });
  }
};

function safeParse(s) {
  try {
    return JSON.parse(s);
  } catch (_) {
    return null;
  }
}
