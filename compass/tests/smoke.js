// Geminiを呼ばずに、API・回数制限・整形ロジックを確かめる。 node tests/smoke.js
'use strict';
const assert = require('assert');

process.env.GEMINI_API_KEY = 'test-key';
delete process.env.SUPABASE_URL;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;
process.env.APP_PASSCODE = 'secret';

const CPC = require('../public/prompts.js');
const handler = require('../api/chat.js');

let geminiMode = 'ok'; // ok | 429
let lastBody = null;
global.fetch = async (url, init) => {
  lastBody = JSON.parse(init.body);
  if (geminiMode === '429') return { ok: false, status: 429, json: async () => ({}) };
  const payload = lastBody.systemInstruction.parts[0].text.includes('出力はJSONのみ:\n{"scores"')
    ? { scores: { nature: { score: 130, note: 'x' } }, traits: { autonomy: 90 }, accel: ['a'], brake: ['b'], guides: ['c'], summary: 's' }
    : { question: 'どんな遊びが好き？', topic: 'nature' };
  return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }] }) };
};

function call(body, headers, ip) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 200, headers: {},
      status(c) { this.statusCode = c; return this; },
      setHeader(k, v) { this.headers[k] = v; return this; },
      json(b) { resolve({ status: this.statusCode, body: b }); },
    };
    handler({ method: 'POST', body, headers: Object.assign({ 'x-forwarded-for': ip || '1.1.1.1', 'x-app-passcode': 'secret' }, headers || {}) }, res);
  });
}

(async () => {
  // 整形
  assert.strictEqual(CPC.starsOf(90), 5); assert.strictEqual(CPC.starsOf(85), 4);
  assert.strictEqual(CPC.starsOf(65), 3); assert.strictEqual(CPC.starsOf(50), 3); assert.strictEqual(CPC.starsOf(40), 2);
  const n = CPC.normalizeReport({ scores: { nature: { score: 130 } }, traits: { autonomy: -5 } });
  assert.strictEqual(n.scores.nature.score, 100); assert.strictEqual(n.traits.autonomy, 0);
  assert.strictEqual(CPC.DOMAINS.length, 6);

  // 合言葉
  let r = await call({ mode: 'interview', history: [] }, { 'x-app-passcode': 'wrong' }, '2.2.2.2');
  assert.strictEqual(r.status, 401);

  // 質問：1回目OK、すぐの2回目は10秒制限
  r = await call({ mode: 'interview', history: [] }, null, '3.3.3.3');
  assert.strictEqual(r.status, 200); assert.strictEqual(r.body.topic, 'nature');
  r = await call({ mode: 'interview', history: [] }, null, '3.3.3.3');
  assert.strictEqual(r.status, 429); assert.strictEqual(r.body.kind, 'gap');
  // 別の人は影響を受けない
  r = await call({ mode: 'interview', history: [] }, null, '4.4.4.4');
  assert.strictEqual(r.status, 200);

  // 会話履歴は直近6往復（12件）だけ送る
  const long = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? 'ai' : 'user', text: 't' + i }));
  r = await call({ mode: 'interview', history: long }, null, '5.5.5.5');
  assert.ok(lastBody.contents.length <= 13);

  // レポートは1日3回。10秒間隔は時計を進めて越える
  const realNow = Date.now; let t = realNow();
  Date.now = () => t;
  for (let i = 1; i <= 4; i++) {
    t += 11000;
    r = await call({ mode: 'report', history: [{ role: 'user', text: 'abc' }] }, null, '6.6.6.6');
    if (i <= 3) { assert.strictEqual(r.status, 200, 'report ' + i); assert.strictEqual(r.body.report.scores.nature.score, 100); }
    else { assert.strictEqual(r.status, 429); assert.strictEqual(r.body.kind, 'daily'); }
  }

  // Geminiが429のときは丁寧な文言で、レポートの回数は戻る
  geminiMode = '429';
  t += 11000;
  r = await call({ mode: 'interview', history: [] }, null, '7.7.7.7');
  assert.strictEqual(r.status, 503); assert.strictEqual(r.body.error, 'busy'); assert.strictEqual(r.body.message, CPC.BUSY_MESSAGE);
  for (let i = 0; i < 3; i++) {
    t += 11000;
    r = await call({ mode: 'report', history: [{ role: 'user', text: 'abc' }] }, null, '8.8.8.8');
    assert.strictEqual(r.status, 503);
  }
  geminiMode = 'ok';
  t += 11000;
  r = await call({ mode: 'report', history: [{ role: 'user', text: 'abc' }] }, null, '8.8.8.8');
  assert.strictEqual(r.status, 200, '失敗した分は1回に数えない');

  // 不正な入力
  t += 11000;
  r = await call({ mode: 'hack' }, null, '9.9.9.9');
  assert.strictEqual(r.status, 400);

  Date.now = realNow;
  console.log('smoke OK');
})().catch((e) => { console.error(e); process.exit(1); });
