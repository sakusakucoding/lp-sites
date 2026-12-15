/*
 * こどもの好き・特性コンパス：プロンプトと共通ロジック
 * ブラウザ（<script src="prompts.js">）と Vercel 関数（require）の両方で使う。
 * ここにAPIキーや子どもの名前は入れない。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CPC = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 対話のトピック。style は行動特性を見る場面で、レポートの6領域には含まれない
  const TOPICS = [
    { key: 'nature', label: '自然・生き物', hint: '生き物・海・自然への没頭と観察' },
    { key: 'body', label: '身体・運動', hint: '冒険的な運動、体力、体の使い方' },
    { key: 'create', label: '創作・表現', hint: '工作・立体・道具で形にすること' },
    { key: 'music', label: '音・リズム', hint: '歌う・楽器に触れる表現' },
    { key: 'words', label: '言葉・ごっこ', hint: '意思表示、言葉の記憶、体験と結びついた表現' },
    { key: 'logic', label: '仕組み・知育', hint: 'パズル・ブロック・空間認識' },
    { key: 'style', label: '行動特性', hint: '失敗したとき、集団かひとりか、教わるか試すか' },
  ];
  const DOMAINS = TOPICS.filter((t) => t.key !== 'style');

  // 行動特性3軸。値は「右側」の%（左は 100 - 右）。
  // 「完璧主義・慎重」をやわらげる場合は caution.right の文言だけ変える
  const TRAITS = [
    { key: 'autonomy', title: '自律・マイペース度', left: '集団協調', right: '自由探求' },
    { key: 'entry', title: '学びの入り口', left: 'コツコツ練習', right: '実体験・没頭' },
    { key: 'caution', title: '失敗への慎重さ', left: '試行錯誤', right: 'じっくり慎重' },
  ];

  const LIMITS = {
    MSG_MAX: 600, // 1発言の最大文字数
    INTERVIEW_TURNS: 6, // 質問時に送る直近のやり取り数（往復）
    REPORT_MSGS: 40, // レポート時に送る最大発言数
    GAP_SEC: 10, // AI呼び出しの最小間隔
    REPORT_PER_DAY: 3, // レポート生成の1日の上限
  };

  const BUSY_MESSAGE = '現在アクセスが集中しています。少し時間をおいて再度お試しください';

  // 5段階は点数から決める（スライダーで動かしても連動する）
  function starsOf(score) {
    if (score >= 90) return 5;
    if (score >= 70) return 4;
    if (score >= 50) return 3;
    if (score >= 30) return 2;
    return 1;
  }

  function cleanHistory(history, maxMsgs) {
    const out = [];
    (Array.isArray(history) ? history : []).forEach((m) => {
      if (!m || (m.role !== 'ai' && m.role !== 'user')) return;
      const text = typeof m.text === 'string' ? m.text.trim().slice(0, LIMITS.MSG_MAX) : '';
      if (text) out.push({ role: m.role, text });
    });
    return out.slice(-maxMsgs);
  }

  function toContents(msgs) {
    const contents = msgs.map((m) => ({
      role: m.role === 'ai' ? 'model' : 'user',
      parts: [{ text: m.text }],
    }));
    // Geminiの会話は user から始める
    if (!contents.length || contents[0].role !== 'user') {
      contents.unshift({ role: 'user', parts: [{ text: '（はじめてください）' }] });
    }
    return contents;
  }

  const TOPIC_LIST = TOPICS.map((t) => `${t.key}=${t.label}（${t.hint}）`).join(' / ');

  function interviewRequest(opts) {
    const history = cleanHistory(opts && opts.history, LIMITS.INTERVIEW_TURNS * 2);
    const progress = (opts && opts.progress) || {};
    const counts = TOPICS.map((t) => `${t.key}=${Number(progress[t.key]) || 0}`).join(', ');
    const system =
      'あなたは、親から子どもの様子を聞き取る、やさしいインタビュアーです。\n' +
      '- 1回に質問は1つだけ。話し言葉で120〜190文字。\n' +
      '- 親の直前の答えを1文で受け止めてから、具体的な場面（いつ・どこで・どんな様子か）を聞く。\n' +
      '- 診断や評価、決めつけはしない。子どもの名前は使わず「この子」と呼ぶ。\n' +
      '- 住所や園・学校の名前は聞かない。\n' +
      `- トピック: ${TOPIC_LIST}\n` +
      `- これまでの回答数: ${counts}。回答が少ないトピックを優先する。ただし直前の話が盛り上がっていれば1〜2回は深掘りする。\n` +
      '- 最初の質問は、最近この子が夢中になっていたことを聞く。\n' +
      '出力はJSONのみ: {"question":"質問文","topic":"トピックのキー"}';
    return {
      systemInstruction: { parts: [{ text: system }] },
      contents: toContents(history),
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.8,
        maxOutputTokens: 600,
        thinkingConfig: { thinkingBudget: 0 },
      },
    };
  }

  function reportRequest(opts) {
    const history = cleanHistory(opts && opts.history, LIMITS.REPORT_MSGS);
    const log = history.map((m) => (m.role === 'ai' ? 'AI: ' : '親: ') + m.text).join('\n');
    const keys = DOMAINS.map((d) => `${d.key}=${d.label}`).join(', ');
    const system =
      '親と対話した内容から、子どもの興味6領域と行動特性3軸の「今の傾向」を見立てます。\n' +
      '書き方のルール:\n' +
      '- 「〜な傾向があります」「〜に見えます」と書き、言い切らない。\n' +
      '- 発達・病気・IQ・診断名・障害などに見える言葉は使わない。\n' +
      '- ブレーキは責めず、「慎重になりやすい場面と工夫」として書く。\n' +
      '- 話に出ていない領域は低く決めつけず50前後にし、noteに「まだ話が少ない」と書く。\n' +
      '- 子どもの名前は使わず「この子」と書く。\n' +
      `領域キー: ${keys}\n` +
      '行動特性は「右側」の%を0〜100で答える（autonomy=自由探求、entry=実体験・没頭、caution=じっくり慎重。左側は100から引いた値）。\n' +
      '出力はJSONのみ:\n' +
      '{"scores":{"nature":{"score":0-100,"note":"20〜40字の根拠"},"body":{...},"create":{...},"music":{...},"words":{...},"logic":{...}},' +
      '"traits":{"autonomy":0-100,"entry":0-100,"caution":0-100},' +
      '"accel":["心を動かすもの3つ前後"],"brake":["慎重になりやすい場面と工夫 3つ前後"],"guides":["環境選びと関わり方の指針 3つ"],"summary":"全体の見立て 100字程度"}';
    return {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: '対話ログ:\n' + log }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.4,
        maxOutputTokens: 8192,
      },
    };
  }

  function parseJsonText(text) {
    const t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    return JSON.parse(t);
  }

  function clamp(n, lo, hi) {
    n = Math.round(Number(n));
    if (!isFinite(n)) n = 50;
    return Math.min(hi, Math.max(lo, n));
  }
  function strList(v, max) {
    return (Array.isArray(v) ? v : [])
      .map((s) => String(s || '').trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, max);
  }

  // AIの返答を、画面で使う形に整える
  function normalizeReport(raw) {
    const src = raw || {};
    const scores = {};
    DOMAINS.forEach((d) => {
      const s = (src.scores && src.scores[d.key]) || {};
      scores[d.key] = { score: clamp(s.score, 0, 100), note: String(s.note || '').slice(0, 80) };
    });
    const traits = {};
    TRAITS.forEach((t) => {
      traits[t.key] = clamp(src.traits && src.traits[t.key], 0, 100); // 右側の%
    });
    return {
      scores,
      traits,
      accel: strList(src.accel, 4),
      brake: strList(src.brake, 4),
      guides: strList(src.guides, 3),
      summary: String(src.summary || '').slice(0, 300),
    };
  }

  function interviewResult(raw) {
    const q = String((raw && raw.question) || '').trim().slice(0, 400);
    if (!q) throw new Error('empty question');
    const topic = TOPICS.some((t) => t.key === (raw && raw.topic)) ? raw.topic : 'style';
    return { question: q, topic };
  }

  return {
    TOPICS, DOMAINS, TRAITS, LIMITS, BUSY_MESSAGE,
    starsOf, cleanHistory, interviewRequest, reportRequest,
    parseJsonText, normalizeReport, interviewResult,
  };
});
