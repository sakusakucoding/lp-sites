/* eslint-disable */
// やることカレンダー用に、onStart と allowRetry の2つのオプションを足し、関数の中の 'use strict'（引数の既定値と一緒だとビルドが通らない）を外してある（ES モジュールは最初から strict）（それ以外は受け取ったそのまま）
/**
 * ボーナスゲーム：流れ星ジャンプ30秒（他アプリ組み込み用 自己完結モジュール）
 *
 * 使い方（例）:
 * const game = createBonusMeteorGame({
 *   allowRetry: true,      // false で「もう一度遊ぶ」を隠す（既定true）
 *   onStart: () => {},     // ゲーム開始時に呼ばれる
 *   duration: 30,          // 制限時間（秒・既定30）
 *   pointInterval: 3,      // 何秒ごとに1ポイント加算するか（既定3）
 *   maxPoints: 10,         // 最大ポイント（既定10）
 *   soundEnabled: true,    // 初期サウンドON/OFF（既定true）
 *   onPointChange: (pts) => {},
 *   onFinish: (result) => {
 *     // result: { cleared: boolean, points: number, survivedSeconds: number }
 *   }
 * });
 * const controller = game.mount(document.getElementById('game-host'));
 * // 不要になったら controller.destroy() でイベント・ループ・DOMをクリーンアップ
 */
export function createBonusMeteorGame(userOptions = {}) {
  const config = {
    duration: Number.isFinite(userOptions.duration) && userOptions.duration > 0 ? userOptions.duration : 30.0,
    pointInterval: Number.isFinite(userOptions.pointInterval) && userOptions.pointInterval > 0 ? userOptions.pointInterval : 3.0,
    maxPoints: Number.isFinite(userOptions.maxPoints) && userOptions.maxPoints > 0 ? Math.floor(userOptions.maxPoints) : 10,
    soundEnabled: typeof userOptions.soundEnabled === 'boolean' ? userOptions.soundEnabled : true,
    allowRetry: userOptions.allowRetry !== false, // false にすると「もう一度遊ぶ」を出さない（1回きりのボーナス用）
    onStart: typeof userOptions.onStart === 'function' ? userOptions.onStart : null,
    onPointChange: typeof userOptions.onPointChange === 'function' ? userOptions.onPointChange : null,
    onFinish: typeof userOptions.onFinish === 'function' ? userOptions.onFinish : null
  };

  // 物理・ジャンプ定数（ぽよ〜んとした滞空と空中ジャンプ回数無制限）
  const GRAVITY = 1360;
  const JUMP_VELOCITY = -490;
  const AIR_JUMP_VELOCITY = -445;

  /**
   * 外部音声ファイル不要の Web Audio API サウンドエンジン
   */
  function createSoundEngine(initialEnabled) {
    let enabled = initialEnabled;
    let audioCtx = null;

    function ensureContext() {
      if (!enabled) return null;
      try {
        if (!audioCtx) {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) {
            audioCtx = new AudioCtx();
          }
        }
        if (audioCtx && audioCtx.state === 'suspended') {
          audioCtx.resume().catch(() => {});
        }
        return audioCtx;
      } catch (_err) {
        return null;
      }
    }

    function playTone({ type = 'sine', startFreq, endFreq, duration = 0.15, gainPeak = 0.12, delay = 0 }) {
      const ac = ensureContext();
      if (!ac) return;
      try {
        const now = ac.currentTime + delay;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(startFreq, now);
        if (typeof endFreq === 'number') {
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
        }
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.02, duration * 0.25));
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
      } catch (_err) {
        // 音声再生不可環境でもゲーム進行を止めない
      }
    }

    return {
      isEnabled: () => enabled,
      setEnabled(val) {
        enabled = Boolean(val);
        if (enabled) ensureContext();
        return enabled;
      },
      toggle() {
        return this.setEnabled(!enabled);
      },
      unlock: ensureContext,
      playJump(isAir) {
        const base = isAir ? 360 : 280;
        playTone({ type: 'sine', startFreq: base, endFreq: base * 1.95, duration: 0.15, gainPeak: 0.14 });
      },
      playThrow() {
        playTone({ type: 'triangle', startFreq: 240, endFreq: 115, duration: 0.11, gainPeak: 0.065 });
      },
      playPoint() {
        playTone({ type: 'triangle', startFreq: 587.33, endFreq: 587.33, duration: 0.12, gainPeak: 0.11, delay: 0 });
        playTone({ type: 'triangle', startFreq: 880, endFreq: 880, duration: 0.14, gainPeak: 0.11, delay: 0.065 });
      },
      playHit() {
        playTone({ type: 'sawtooth', startFreq: 190, endFreq: 58, duration: 0.34, gainPeak: 0.15 });
      },
      playClear() {
        const chord = [523.25, 659.25, 783.99, 1046.5];
        chord.forEach((freq, idx) => {
          playTone({ type: 'triangle', startFreq: freq, endFreq: freq, duration: 0.34, gainPeak: 0.13, delay: idx * 0.08 });
        });
      },
      dispose() {
        if (audioCtx && typeof audioCtx.close === 'function') {
          audioCtx.close().catch(() => {});
          audioCtx = null;
        }
      }
    };
  }

  /**
   * 対象コンテナ要素にゲームUIとCanvasを描画・起動する
   * @param {HTMLElement} container
   */
  function mount(container) {
    if (!container || !(container instanceof HTMLElement)) {
      throw new Error('mount() には有効な HTMLElement を渡してください。');
    }

    const sound = createSoundEngine(config.soundEnabled);

    // 組み込み先コンテナ内に自己完結スタイルとDOMを構築
    container.innerHTML = '';
    const styleEl = document.createElement('style');
    styleEl.textContent = `
      .bmg-root {
        position: relative;
        width: 100%;
        height: 100%;
        min-height: 360px;
        overflow: hidden;
        background: #090d16;
        color: #f8fafc;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif;
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;
        -webkit-tap-highlight-color: transparent;
        touch-action: manipulation;
        box-sizing: border-box;
      }
      .bmg-root *, .bmg-root *::before, .bmg-root *::after {
        box-sizing: border-box;
      }
      .bmg-canvas {
        display: block;
        width: 100%;
        height: 100%;
        touch-action: none;
      }
      .bmg-hud {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        z-index: 10;
        padding: 12px;
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 8px;
        pointer-events: none;
      }
      .bmg-hud-left {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .bmg-card {
        background: rgba(15, 23, 42, 0.82);
        backdrop-filter: blur(8px);
        border: 1px solid rgba(129, 140, 248, 0.32);
        border-radius: 16px;
        padding: 8px 14px;
        box-shadow: 0 10px 24px rgba(0, 0, 0, 0.35);
      }
      .bmg-card--points {
        border-color: rgba(251, 191, 36, 0.38);
      }
      .bmg-label-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 11px;
        font-weight: 700;
        color: #c7d2fe;
      }
      .bmg-label-points {
        font-size: 11px;
        font-weight: 700;
        color: #fde68a;
      }
      .bmg-value-row {
        display: flex;
        align-items: baseline;
        gap: 4px;
        margin-top: 2px;
      }
      .bmg-time-num {
        font-size: 24px;
        font-weight: 900;
        font-variant-numeric: tabular-nums;
        line-height: 1.1;
        color: #ffffff;
      }
      .bmg-pts-num {
        font-size: 24px;
        font-weight: 900;
        font-variant-numeric: tabular-nums;
        line-height: 1.1;
        color: #fcd34d;
      }
      .bmg-unit {
        font-size: 12px;
        font-weight: 800;
        color: #cbd5e1;
      }
      .bmg-bar-track {
        width: 112px;
        height: 6px;
        background: #1e293b;
        border-radius: 999px;
        overflow: hidden;
        margin-top: 6px;
      }
      .bmg-bar-fill {
        height: 100%;
        width: 100%;
        background: linear-gradient(90deg, #fbbf24, #f97316, #ec4899);
        border-radius: 999px;
        transition: width 0.08s linear;
      }
      .bmg-sound-btn {
        pointer-events: auto;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        background: rgba(15, 23, 42, 0.88);
        border: 1px solid rgba(100, 116, 139, 0.55);
        border-radius: 16px;
        padding: 10px 14px;
        color: #f8fafc;
        font-size: 13px;
        font-weight: 800;
        cursor: pointer;
        box-shadow: 0 10px 24px rgba(0, 0, 0, 0.35);
        transition: transform 0.12s ease, background-color 0.15s ease;
      }
      .bmg-sound-btn:active {
        transform: scale(0.95);
      }
      .bmg-hint {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 12px;
        z-index: 8;
        display: flex;
        justify-content: center;
        padding: 0 12px;
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.25s ease;
      }
      .bmg-hint--visible {
        opacity: 1;
      }
      .bmg-hint-pill {
        background: rgba(15, 23, 42, 0.78);
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 999px;
        padding: 6px 14px;
        font-size: 12px;
        font-weight: 700;
        color: #e2e8f0;
      }
      .bmg-overlay {
        position: absolute;
        inset: 0;
        z-index: 20;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        background: rgba(2, 6, 23, 0.62);
        backdrop-filter: blur(3px);
      }
      .bmg-overlay--hidden {
        display: none;
      }
      .bmg-modal {
        width: 100%;
        max-width: 380px;
        background: rgba(15, 23, 42, 0.95);
        border: 1px solid rgba(129, 140, 248, 0.35);
        border-radius: 24px;
        padding: 24px 20px;
        text-align: center;
        box-shadow: 0 24px 48px rgba(0, 0, 0, 0.55);
      }
      .bmg-badge {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 4px 12px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 800;
        margin-bottom: 10px;
        background: rgba(251, 191, 36, 0.18);
        color: #fde68a;
        border: 1px solid rgba(251, 191, 36, 0.35);
      }
      .bmg-badge--clear {
        background: rgba(16, 185, 129, 0.2);
        color: #6ee7b7;
        border-color: rgba(52, 211, 153, 0.35);
      }
      .bmg-badge--over {
        background: rgba(244, 63, 94, 0.2);
        color: #fda4af;
        border-color: rgba(251, 113, 133, 0.35);
      }
      .bmg-title {
        margin: 0;
        font-size: 26px;
        font-weight: 900;
        color: #ffffff;
      }
      .bmg-subtitle {
        margin: 10px 0 0;
        font-size: 15px;
        font-weight: 800;
        color: #fde68a;
      }
      .bmg-desc {
        margin: 8px 0 0;
        font-size: 13px;
        line-height: 1.5;
        color: #cbd5e1;
      }
      .bmg-score-box {
        margin-top: 18px;
        background: rgba(2, 6, 23, 0.75);
        border: 1px solid rgba(251, 191, 36, 0.28);
        border-radius: 16px;
        padding: 14px;
      }
      .bmg-score-label {
        font-size: 12px;
        font-weight: 700;
        color: #fde68a;
      }
      .bmg-score-main {
        margin-top: 4px;
        display: flex;
        align-items: baseline;
        justify-content: center;
        gap: 6px;
      }
      .bmg-score-num {
        font-size: 42px;
        font-weight: 900;
        font-variant-numeric: tabular-nums;
        color: #fcd34d;
        line-height: 1.1;
      }
      .bmg-score-sub {
        margin-top: 4px;
        font-size: 12px;
        color: #94a3b8;
      }
      .bmg-btn-primary {
        margin-top: 20px;
        width: 100%;
        padding: 13px 20px;
        border: none;
        border-radius: 16px;
        background: linear-gradient(90deg, #fbbf24, #fb923c, #ec4899);
        color: #0f172a;
        font-size: 16px;
        font-weight: 900;
        cursor: pointer;
        box-shadow: 0 12px 24px rgba(249, 115, 22, 0.28);
        transition: transform 0.12s ease, filter 0.15s ease;
      }
      .bmg-btn-primary--retry {
        background: linear-gradient(90deg, #818cf8, #38bdf8, #34d399);
        box-shadow: 0 12px 24px rgba(56, 189, 248, 0.25);
      }
      .bmg-btn-primary:hover {
        filter: brightness(1.06);
      }
      .bmg-btn-primary:active {
        transform: scale(0.98);
      }
      .bmg-toast {
        position: absolute;
        top: 76px;
        left: 0;
        right: 0;
        z-index: 30;
        display: flex;
        justify-content: center;
        padding: 0 12px;
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.2s ease;
      }
      .bmg-toast--visible {
        opacity: 1;
      }
      .bmg-toast-text {
        background: rgba(30, 41, 59, 0.95);
        border: 1px solid rgba(148, 163, 184, 0.45);
        border-radius: 999px;
        padding: 7px 14px;
        font-size: 12px;
        font-weight: 700;
        color: #f8fafc;
        box-shadow: 0 10px 20px rgba(0, 0, 0, 0.35);
      }
    `;

    const root = document.createElement('div');
    root.className = 'bmg-root';
    root.innerHTML = `
      <canvas class="bmg-canvas"></canvas>
      <header class="bmg-hud">
        <div class="bmg-hud-left">
          <div class="bmg-card">
            <div class="bmg-label-row">
              <span>残り時間</span>
              <span class="bmg-gauge-pct" style="color:#fcd34d;">100%</span>
            </div>
            <div class="bmg-value-row">
              <span class="bmg-time-num">${config.duration.toFixed(1)}</span>
              <span class="bmg-unit">秒</span>
            </div>
            <div class="bmg-bar-track">
              <div class="bmg-bar-fill"></div>
            </div>
          </div>
          <div class="bmg-card bmg-card--points">
            <div class="bmg-label-points">${config.pointInterval}秒ごと+1PT</div>
            <div class="bmg-value-row">
              <span class="bmg-pts-num">0</span>
              <span class="bmg-unit">/${config.maxPoints} PT</span>
            </div>
          </div>
        </div>
        <button type="button" class="bmg-sound-btn" aria-label="サウンド切替">
          <span class="bmg-sound-icon">${sound.isEnabled() ? '🔊' : '🔇'}</span>
          <span class="bmg-sound-label">${sound.isEnabled() ? 'ON' : 'OFF'}</span>
        </button>
      </header>

      <div class="bmg-hint">
        <div class="bmg-hint-pill">タップ / クリック / Space で空中ジャンプ何回でもぽよ〜ん！</div>
      </div>

      <div class="bmg-overlay bmg-title-overlay">
        <div class="bmg-modal">
          <div class="bmg-badge"><span>✨</span><span>${config.duration}秒 / 最大${config.maxPoints}PT</span></div>
          <h2 class="bmg-title">ボーナスゲーム</h2>
          <p class="bmg-subtitle">タップして流れ星をよけろ！</p>
          <button type="button" class="bmg-btn-primary bmg-start-btn">スタート</button>
        </div>
      </div>

      <div class="bmg-overlay bmg-overlay--hidden bmg-result-overlay">
        <div class="bmg-modal">
          <div class="bmg-badge bmg-badge--clear bmg-result-badge"><span>✨</span><span>CLEAR!</span></div>
          <h2 class="bmg-title bmg-result-title">30秒避けきりクリア！</h2>
          <p class="bmg-desc bmg-result-desc"></p>
          <div class="bmg-score-box">
            <div class="bmg-score-label">獲得ポイント</div>
            <div class="bmg-score-main">
              <span class="bmg-score-num bmg-final-pts">0</span>
              <span class="bmg-unit">/ ${config.maxPoints} PT</span>
            </div>
            <div class="bmg-score-sub bmg-survived-text">生存時間: 0.0 秒</div>
          </div>
          <button type="button" class="bmg-btn-primary bmg-btn-primary--retry bmg-retry-btn">もう一度遊ぶ（リトライ）</button>
        </div>
      </div>

      <div class="bmg-toast">
        <div class="bmg-toast-text"></div>
      </div>
    `;

    container.appendChild(styleEl);
    container.appendChild(root);

    // 内部DOM参照
    const canvas = root.querySelector('.bmg-canvas');
    const ctx = canvas.getContext('2d');
    const gaugePctEl = root.querySelector('.bmg-gauge-pct');
    const timeNumEl = root.querySelector('.bmg-time-num');
    const barFillEl = root.querySelector('.bmg-bar-fill');
    const ptsNumEl = root.querySelector('.bmg-pts-num');
    const soundBtn = root.querySelector('.bmg-sound-btn');
    const soundIconEl = root.querySelector('.bmg-sound-icon');
    const soundLabelEl = root.querySelector('.bmg-sound-label');
    const hintEl = root.querySelector('.bmg-hint');
    const titleOverlayEl = root.querySelector('.bmg-title-overlay');
    const startBtnEl = root.querySelector('.bmg-start-btn');
    const resultOverlayEl = root.querySelector('.bmg-result-overlay');
    const resultBadgeEl = root.querySelector('.bmg-result-badge');
    const resultTitleEl = root.querySelector('.bmg-result-title');
    const resultDescEl = root.querySelector('.bmg-result-desc');
    const finalPtsEl = root.querySelector('.bmg-final-pts');
    const survivedTextEl = root.querySelector('.bmg-survived-text');
    const retryBtnEl = root.querySelector('.bmg-retry-btn');
    const toastEl = root.querySelector('.bmg-toast');
    const toastTextEl = root.querySelector('.bmg-toast-text');
    if (!config.allowRetry) retryBtnEl.style.display = 'none';

    // ゲーム状態
    const state = {
      mode: 'title', // 'title' | 'playing' | 'clearing_anim' | 'cleared' | 'gameover'
      width: 640,
      height: 420,
      dpr: 1,
      groundY: 340,
      elapsed: 0,
      timeLeft: config.duration,
      points: 0,
      lastPointMilestone: 0,
      spawnTimer: 0,
      clearAnimTimer: 0,
      screenShake: 0,
      flashAlpha: 0
    };

    // 耳付き可愛いキャラ（16971.jpgモチーフ）
    const player = {
      x: 110,
      y: 0,
      vy: 0,
      radius: 26,
      onGround: true,
      airJumps: 0,
      squashX: 1,
      squashY: 1,
      runPhase: 0,
      earTwitch: 0,
      wingFlap: 0
    };

    const meteors = [];
    const particles = [];
    const floatingTexts = [];
    const bgStars = Array.from({ length: 55 }, () => ({
      rx: Math.random(),
      ry: Math.random() * 0.78,
      size: 1 + Math.random() * 2,
      twinklePhase: Math.random() * Math.PI * 2,
      speed: 1.5 + Math.random() * 2.4
    }));

    let toastTimer = null;
    function showToast(msg) {
      toastTextEl.textContent = msg;
      toastEl.classList.add('bmg-toast--visible');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toastEl.classList.remove('bmg-toast--visible');
      }, 1700);
    }

    function setPoints(nextPoints) {
      const clamped = Math.max(0, Math.min(config.maxPoints, nextPoints));
      if (clamped !== state.points) {
        state.points = clamped;
        ptsNumEl.textContent = String(state.points);
        if (config.onPointChange) {
          try {
            config.onPointChange(state.points);
          } catch (_err) {}
        }
      } else {
        ptsNumEl.textContent = String(state.points);
      }
    }

    function clampPlayerBounds() {
      const sideMargin = player.radius + 14;
      if (player.x < sideMargin) player.x = sideMargin;
      if (player.x > state.width - sideMargin) player.x = state.width - sideMargin;

      const topLimit = Math.max(102, player.radius * 2 + 50);
      if (player.y < topLimit) {
        player.y = topLimit;
        if (player.vy < 0) player.vy = 0;
      }

      if (player.y > state.groundY) {
        player.y = state.groundY;
        if (player.vy > 0) player.vy = 0;
        player.onGround = true;
        player.airJumps = 0;
      }
    }

    function clampMeteorVertical(m) {
      const topLimit = Math.max(82, m.radius + 72);
      const bottomLimit = Math.max(topLimit + 20, state.groundY - m.radius - 6);
      if (m.y < topLimit) {
        m.y = topLimit;
        if (m.vy < 0) m.vy *= -0.35;
      } else if (m.y > bottomLimit) {
        m.y = bottomLimit;
        if (m.vy > 0) m.vy *= -0.35;
      }
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      state.width = Math.max(280, rect.width || container.clientWidth || 640);
      state.height = Math.max(320, rect.height || container.clientHeight || 420);
      state.dpr = Math.min(2, window.devicePixelRatio || 1);

      canvas.width = Math.round(state.width * state.dpr);
      canvas.height = Math.round(state.height * state.dpr);

      const bottomMargin = Math.max(62, Math.min(105, state.height * 0.14));
      state.groundY = state.height - bottomMargin;

      player.x = Math.max(
        player.radius + 20,
        Math.min(state.width - player.radius - 20, Math.min(140, state.width * 0.16))
      );

      if (player.onGround || state.mode === 'title') {
        player.y = state.groundY;
      } else {
        clampPlayerBounds();
      }

      for (const m of meteors) {
        clampMeteorVertical(m);
      }
    }

    function getDifficulty(elapsed) {
      const progress = Math.max(0, Math.min(1, elapsed / config.duration));
      const curve = Math.pow(progress, 1.15);
      return {
        progress,
        baseSpeed: 165 + curve * 255,
        spawnInterval: Math.max(0.42, 1.38 - curve * 0.92),
        burstChance: curve * 0.52,
        waveAmp: 14 + curve * 36,
        diveChance: progress < 0.18 ? 0 : curve * 0.35
      };
    }

    function spawnSingleMeteor(diff, forcedLane = null) {
      const topMargin = 82;
      const bottomMargin = Math.max(topMargin + 40, state.groundY - 26);
      const playableHeight = bottomMargin - topMargin;
      const laneCount = 4;
      const lane = forcedLane !== null ? forcedLane % laneCount : Math.floor(Math.random() * laneCount);
      const laneCenter = topMargin + ((lane + 0.5) / laneCount) * playableHeight;
      const jitter = (Math.random() - 0.5) * (playableHeight / laneCount) * 0.65;

      const radius = 15 + Math.random() * 8;
      const startY = Math.max(
        topMargin + radius * 0.4,
        Math.min(bottomMargin - radius * 0.4, laneCenter + jitter)
      );

      let pattern = 'straight';
      const r = Math.random();
      if (r < diff.diveChance) {
        pattern = 'dive';
      } else if (r < diff.diveChance + 0.48) {
        pattern = 'wave';
      }

      const speedScale = 0.86 + Math.random() * 0.34;
      const meteor = {
        x: state.width + radius + 12,
        y: startY,
        baseY: startY,
        vx: -(diff.baseSpeed * speedScale),
        vy: 0,
        radius,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (-2.2 - Math.random() * 2.8) * (Math.random() < 0.5 ? 1 : -1),
        pattern,
        wavePhase: Math.random() * Math.PI * 2,
        waveFreq: 3.4 + Math.random() * 2.2,
        waveAmp: diff.waveAmp * (0.7 + Math.random() * 0.5),
        diveTriggered: false,
        poyoPhase: Math.random() * Math.PI * 2,
        tail: []
      };

      clampMeteorVertical(meteor);
      meteors.push(meteor);
    }

    function spawnMeteorVolley() {
      if (state.mode !== 'playing' || state.timeLeft <= 0.35) return;
      const diff = getDifficulty(state.elapsed);
      const firstLane = Math.floor(Math.random() * 4);
      spawnSingleMeteor(diff, firstLane);

      if (Math.random() < diff.burstChance) {
        const secondLane = (firstLane + 1 + Math.floor(Math.random() * 3)) % 4;
        spawnSingleMeteor(diff, secondLane);
      }
      sound.playThrow();
    }

    function spawnJumpParticles(x, y, isAir) {
      const count = isAir ? 10 : 7;
      for (let i = 0; i < count; i++) {
        const angle = Math.PI + (Math.random() - 0.5) * Math.PI * 1.1;
        const speed = 55 + Math.random() * 115;
        particles.push({
          x: x + (Math.random() - 0.5) * 18,
          y: y - 4,
          vx: Math.cos(angle) * speed * 0.65,
          vy: Math.sin(angle) * speed * 0.5 - (isAir ? 35 : 15),
          radius: 3 + Math.random() * 4,
          alpha: 0.95,
          life: 0.35 + Math.random() * 0.2,
          maxLife: 0.55,
          color: isAir ? '#fde68a' : '#fbcfe8'
        });
      }
    }

    function spawnHitParticles(x, y) {
      for (let i = 0; i < 22; i++) {
        const angle = (Math.PI * 2 * i) / 22 + Math.random() * 0.25;
        const speed = 80 + Math.random() * 210;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 3.5 + Math.random() * 5,
          alpha: 1,
          life: 0.45 + Math.random() * 0.25,
          maxLife: 0.7,
          color: i % 2 === 0 ? '#fb923c' : '#f472b6'
        });
      }
    }

    function addFloatingText(x, y, text, color = '#fde047') {
      floatingTexts.push({
        x,
        y,
        vy: -52,
        text,
        color,
        alpha: 1,
        life: 0.95,
        maxLife: 0.95
      });
    }

    function updateHUD() {
      const left = Math.max(0, state.timeLeft);
      timeNumEl.textContent = left.toFixed(1);
      const ratio = Math.max(0, Math.min(1, left / config.duration));
      gaugePctEl.textContent = `${Math.round(ratio * 100)}%`;
      barFillEl.style.width = `${ratio * 100}%`;
      ptsNumEl.textContent = String(state.points);
    }

    function resetEntities() {
      state.elapsed = 0;
      state.timeLeft = config.duration;
      state.points = 0;
      state.lastPointMilestone = 0;
      state.spawnTimer = 0;
      state.clearAnimTimer = 0;
      state.screenShake = 0;
      state.flashAlpha = 0;

      player.y = state.groundY;
      player.vy = 0;
      player.onGround = true;
      player.airJumps = 0;
      player.squashX = 1;
      player.squashY = 1;
      player.earTwitch = 0;

      meteors.length = 0;
      particles.length = 0;
      floatingTexts.length = 0;
    }

    function startGame() {
      sound.unlock();
      resetEntities();
      setPoints(0);
      state.mode = 'playing';

      titleOverlayEl.classList.add('bmg-overlay--hidden');
      resultOverlayEl.classList.add('bmg-overlay--hidden');
      hintEl.classList.add('bmg-hint--visible');

      updateHUD();
      spawnMeteorVolley();
      if (meteors.length > 0) {
        meteors[0].x = Math.min(meteors[0].x, state.width * 0.86);
      }
      state.spawnTimer = 0.85;

      if (config.onStart) {
        try {
          config.onStart();
        } catch (_err) {}
      }
    }

    function triggerJump() {
      sound.unlock();
      if (state.mode === 'title') {
        startGame();
        return;
      }
      if (state.mode !== 'playing') return;

      if (player.onGround) {
        player.vy = JUMP_VELOCITY;
        player.onGround = false;
        player.squashX = 0.72;
        player.squashY = 1.34;
        player.earTwitch = 1.0;
        spawnJumpParticles(player.x, state.groundY, false);
        sound.playJump(false);
      } else {
        player.airJumps += 1;
        player.vy = AIR_JUMP_VELOCITY;
        player.squashX = 0.76;
        player.squashY = 1.28;
        player.earTwitch = 1.0;
        spawnJumpParticles(player.x, player.y - player.radius * 0.5, true);
        sound.playJump(true);
      }
    }

    function finishGame(isCleared) {
      state.mode = isCleared ? 'cleared' : 'gameover';
      hintEl.classList.remove('bmg-hint--visible');

      const survivedSeconds = Number(Math.min(config.duration, state.elapsed).toFixed(1));
      finalPtsEl.textContent = String(state.points);
      survivedTextEl.textContent = `生存時間: ${survivedSeconds.toFixed(1)} 秒`;

      if (isCleared) {
        resultBadgeEl.className = 'bmg-badge bmg-badge--clear bmg-result-badge';
        resultBadgeEl.innerHTML = '<span>✨</span><span>CLEAR!</span>';
        resultTitleEl.textContent = `${config.duration}秒避けきりクリア！`;
        resultDescEl.textContent = `流れ星をすべてかわしきったね！${state.points}ポイント獲得おめでとう！`;
      } else {
        resultBadgeEl.className = 'bmg-badge bmg-badge--over bmg-result-badge';
        resultBadgeEl.innerHTML = '<span>💫</span><span>GAME OVER</span>';
        resultTitleEl.textContent = '流れ星にヒット！';
        resultDescEl.textContent = `${config.pointInterval}秒ごとに1ポイント貯まるよ。あと ${Math.max(0, config.duration - survivedSeconds).toFixed(1)} 秒でクリアだったね！`;
      }

      resultOverlayEl.classList.remove('bmg-overlay--hidden');

      if (config.onFinish) {
        try {
          config.onFinish({
            cleared: isCleared,
            points: state.points,
            survivedSeconds
          });
        } catch (_err) {}
      }
    }

    function beginClearSequence() {
      if (state.mode !== 'playing') return;
      state.mode = 'clearing_anim';
      state.timeLeft = 0;
      setPoints(config.maxPoints);
      state.clearAnimTimer = 1.15;
      hintEl.classList.remove('bmg-hint--visible');
      updateHUD();
      sound.playClear();
      addFloatingText(player.x + 12, player.y - 65, `${config.duration}秒クリア！+${config.maxPoints} PT`, '#6ee7b7');
    }

    function triggerGameOver(hitX, hitY) {
      if (state.mode !== 'playing') return;
      state.mode = 'gameover';
      state.screenShake = 14;
      state.flashAlpha = 0.45;
      player.squashX = 1.38;
      player.squashY = 0.65;
      spawnHitParticles(hitX, hitY);
      sound.playHit();
      finishGame(false);
    }

    function updateParticlesAndTexts(dt) {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 260 * dt;
        p.alpha = Math.max(0, p.life / p.maxLife);
      }

      for (let i = floatingTexts.length - 1; i >= 0; i--) {
        const ft = floatingTexts[i];
        ft.life -= dt;
        if (ft.life <= 0) {
          floatingTexts.splice(i, 1);
          continue;
        }
        ft.y += ft.vy * dt;
        ft.alpha = Math.max(0, ft.life / ft.maxLife);
      }
    }

    function update(dt) {
      if (state.screenShake > 0) {
        state.screenShake = Math.max(0, state.screenShake - dt * 42);
      }
      if (state.flashAlpha > 0) {
        state.flashAlpha = Math.max(0, state.flashAlpha - dt * 1.4);
      }
      if (player.earTwitch > 0) {
        player.earTwitch = Math.max(0, player.earTwitch - dt * 4.5);
      }

      if (state.mode === 'title') {
        player.y = state.groundY;
        player.runPhase += dt * 5;
        player.wingFlap += dt * 6.5;
        const poyo = 1 + Math.sin(performance.now() * 0.006) * 0.055;
        player.squashX += (poyo - player.squashX) * Math.min(1, dt * 12);
        player.squashY += (1 / poyo - player.squashY) * Math.min(1, dt * 12);
        updateParticlesAndTexts(dt);
        return;
      }

      if (state.mode === 'clearing_anim') {
        state.clearAnimTimer -= dt;
        player.wingFlap += dt * 14;
        if (player.y < state.groundY) {
          player.vy += GRAVITY * dt;
          player.y += player.vy * dt;
          if (player.y >= state.groundY) {
            player.y = state.groundY;
            player.vy = 0;
            player.onGround = true;
            player.airJumps = 0;
            player.squashX = 1.34;
            player.squashY = 0.7;
          }
        }
        player.squashX += (1 - player.squashX) * Math.min(1, dt * 10);
        player.squashY += (1 - player.squashY) * Math.min(1, dt * 10);
        updateParticlesAndTexts(dt);
        if (state.clearAnimTimer <= 0) {
          finishGame(true);
        }
        return;
      }

      if (state.mode !== 'playing') {
        updateParticlesAndTexts(dt);
        return;
      }

      state.elapsed += dt;
      state.timeLeft = Math.max(0, config.duration - state.elapsed);

      const milestone = Math.min(config.maxPoints, Math.floor(state.elapsed / config.pointInterval));
      if (milestone > state.lastPointMilestone) {
        state.lastPointMilestone = milestone;
        setPoints(milestone);
        sound.playPoint();
        addFloatingText(player.x, player.y - player.radius * 2.2, '+1 PT!', '#fde047');
      }

      updateHUD();

      if (state.elapsed >= config.duration) {
        beginClearSequence();
        return;
      }

      const wasOnGround = player.onGround;
      player.vy += GRAVITY * dt;
      player.y += player.vy * dt;
      clampPlayerBounds();

      if (player.y >= state.groundY) {
        player.y = state.groundY;
        if (!wasOnGround && player.vy > 110) {
          player.squashX = 1.36;
          player.squashY = 0.7;
          player.earTwitch = 0.8;
          spawnJumpParticles(player.x, state.groundY, false);
        }
        player.vy = 0;
        player.onGround = true;
        player.airJumps = 0;
        player.runPhase += dt * 9.5;
        player.wingFlap += dt * 6.5;
      } else {
        player.onGround = false;
        player.runPhase += dt * 4;
        player.wingFlap += dt * 18;
      }

      player.squashX += (1 - player.squashX) * Math.min(1, dt * 10.5);
      player.squashY += (1 - player.squashY) * Math.min(1, dt * 10.5);

      const diff = getDifficulty(state.elapsed);
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        spawnMeteorVolley();
        state.spawnTimer = diff.spawnInterval * (0.85 + Math.random() * 0.3);
      }

      const pHitX = player.x;
      const pHitY = player.y - player.radius * 0.88;
      const pHitR = player.radius * 0.76;

      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i];
        m.tail.push({ x: m.x, y: m.y, radius: m.radius });
        if (m.tail.length > 7) m.tail.shift();

        m.x += m.vx * dt;
        m.rotation += m.rotSpeed * dt;
        m.poyoPhase += dt * 9;

        if (m.pattern === 'wave') {
          m.wavePhase += m.waveFreq * dt;
          m.y = m.baseY + Math.sin(m.wavePhase) * m.waveAmp;
        } else if (m.pattern === 'dive') {
          if (!m.diveTriggered && m.x < state.width * 0.54) {
            m.diveTriggered = true;
            m.vy = 145 + diff.progress * 95;
          }
          if (m.diveTriggered) {
            m.y += m.vy * dt;
          }
        }

        clampMeteorVertical(m);

        if (m.x < -m.radius * 3) {
          meteors.splice(i, 1);
          continue;
        }

        const dx = m.x - pHitX;
        const dy = m.y - pHitY;
        const hitDist = m.radius * 0.82 + pHitR;
        if (dx * dx + dy * dy <= hitDist * hitDist) {
          triggerGameOver(m.x, m.y);
          return;
        }
      }

      updateParticlesAndTexts(dt);
    }

    function drawBackground(nowSec) {
      const skyGrad = ctx.createLinearGradient(0, 0, 0, state.groundY);
      if (state.mode === 'cleared' || state.mode === 'clearing_anim') {
        skyGrad.addColorStop(0, '#0f172a');
        skyGrad.addColorStop(0.55, '#1e1b4b');
        skyGrad.addColorStop(1, '#312e81');
      } else {
        skyGrad.addColorStop(0, '#070b14');
        skyGrad.addColorStop(0.58, '#131936');
        skyGrad.addColorStop(1, '#251c47');
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, state.width, state.groundY);

      for (const st of bgStars) {
        const sx = st.rx * state.width;
        const sy = st.ry * state.groundY;
        const twinkle = 0.45 + 0.55 * Math.sin(nowSec * st.speed + st.twinklePhase);
        ctx.fillStyle = `rgba(255, 255, 255, ${twinkle.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, st.size, 0, Math.PI * 2);
        ctx.fill();
      }

      const planetX = state.width * 0.78;
      const planetY = Math.max(96, state.groundY * 0.24);
      const planetR = Math.min(34, state.width * 0.055);
      const planetGrad = ctx.createRadialGradient(
        planetX - planetR * 0.3,
        planetY - planetR * 0.3,
        planetR * 0.15,
        planetX,
        planetY,
        planetR
      );
      planetGrad.addColorStop(0, '#c4b5fd');
      planetGrad.addColorStop(1, '#4c1d95');
      ctx.fillStyle = planetGrad;
      ctx.beginPath();
      ctx.arc(planetX, planetY, planetR, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(planetX, planetY);
      ctx.rotate(-0.28);
      ctx.strokeStyle = 'rgba(216, 180, 254, 0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, planetR * 1.65, planetR * 0.36, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const groundHeight = state.height - state.groundY;
      const groundGrad = ctx.createLinearGradient(0, state.groundY, 0, state.height);
      groundGrad.addColorStop(0, '#312e81');
      groundGrad.addColorStop(0.25, '#1e1b4b');
      groundGrad.addColorStop(1, '#090d16');
      ctx.fillStyle = groundGrad;
      ctx.fillRect(0, state.groundY, state.width, groundHeight);

      ctx.strokeStyle = (state.mode === 'cleared' || state.mode === 'clearing_anim') ? '#6ee7b7' : '#a78bfa';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, state.groundY);
      ctx.lineTo(state.width, state.groundY);
      ctx.stroke();
    }

    function drawMeteors() {
      for (const m of meteors) {
        for (let t = 0; t < m.tail.length; t++) {
          const node = m.tail[t];
          const ratio = (t + 1) / (m.tail.length + 1);
          ctx.fillStyle = `rgba(253, 224, 71, ${(ratio * 0.25).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(node.x, node.y, node.radius * ratio * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }

        const poyo = 1 + Math.sin(m.poyoPhase) * 0.08;
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(m.rotation);
        ctx.scale(poyo, 1 / poyo);

        const flameGrad = ctx.createLinearGradient(0, 0, m.radius * 2.6, 0);
        flameGrad.addColorStop(0, 'rgba(254, 240, 138, 0.9)');
        flameGrad.addColorStop(0.5, 'rgba(251, 146, 60, 0.45)');
        flameGrad.addColorStop(1, 'rgba(244, 114, 182, 0)');
        ctx.fillStyle = flameGrad;
        ctx.beginPath();
        ctx.moveTo(0, -m.radius * 0.72);
        ctx.quadraticCurveTo(m.radius * 1.5, -m.radius * 0.95, m.radius * 2.6, 0);
        ctx.quadraticCurveTo(m.radius * 1.5, m.radius * 0.95, 0, m.radius * 0.72);
        ctx.closePath();
        ctx.fill();

        const rockGrad = ctx.createRadialGradient(
          -m.radius * 0.25,
          -m.radius * 0.25,
          m.radius * 0.15,
          0,
          0,
          m.radius
        );
        rockGrad.addColorStop(0, '#fef08a');
        rockGrad.addColorStop(0.5, '#f59e0b');
        rockGrad.addColorStop(1, '#78350f');

        ctx.fillStyle = rockGrad;
        ctx.strokeStyle = '#fef9c3';
        ctx.lineWidth = 2;

        ctx.beginPath();
        const spikes = 8;
        for (let i = 0; i < spikes; i++) {
          const ang = (Math.PI * 2 * i) / spikes;
          const rad = m.radius * (i % 2 === 0 ? 1.02 : 0.82);
          const px = Math.cos(ang) * rad;
          const py = Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.beginPath();
        ctx.arc(-m.radius * 0.22, -m.radius * 0.18, m.radius * 0.18, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
    }

    function drawPlayer() {
      const isDead = state.mode === 'gameover';
      const isHappy = state.mode === 'cleared' || state.mode === 'clearing_anim';
      const hopBob = player.onGround && state.mode === 'playing'
        ? Math.abs(Math.sin(player.runPhase)) * 4
        : 0;

      const centerX = player.x;
      const centerY = player.y - player.radius * 0.88 - hopBob;
      const r = player.radius * 0.96;

      const heightAboveGround = Math.max(0, state.groundY - player.y);
      const shadowScale = Math.max(0.3, 1 - heightAboveGround / 280);
      ctx.save();
      ctx.fillStyle = 'rgba(9, 13, 22, 0.42)';
      ctx.beginPath();
      ctx.ellipse(player.x, state.groundY + 3, r * 0.92 * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const drawWingEar = (side) => {
        const flapAngle = Math.sin(player.wingFlap) * (player.onGround ? 0.08 : 0.28);
        const twitchAngle = player.earTwitch * 0.22 * side;

        ctx.save();
        ctx.translate(side * r * 0.62, -r * 0.42);
        ctx.rotate(side * (-0.52 + flapAngle) + twitchAngle);

        const earGrad = ctx.createLinearGradient(0, 0, side * r * 1.45, -r * 1.25);
        earGrad.addColorStop(0, '#fff7ed');
        earGrad.addColorStop(0.55, '#fde6c4');
        earGrad.addColorStop(1, '#f8cfa0');

        ctx.fillStyle = earGrad;
        ctx.strokeStyle = '#7c4a32';
        ctx.lineWidth = 2.4;

        ctx.beginPath();
        ctx.moveTo(0, r * 0.22);
        ctx.quadraticCurveTo(side * r * 0.35, -r * 0.15, side * r * 0.28, -r * 0.48);
        ctx.quadraticCurveTo(side * r * 0.95, -r * 1.45, side * r * 1.55, -r * 1.12);
        ctx.quadraticCurveTo(side * r * 1.32, -r * 0.55, side * r * 1.42, -r * 0.32);
        ctx.quadraticCurveTo(side * r * 1.05, -r * 0.18, side * r * 1.18, r * 0.04);
        ctx.quadraticCurveTo(side * r * 0.65, r * 0.14, 0, r * 0.22);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fbcfe8';
        ctx.beginPath();
        ctx.moveTo(side * r * 0.24, -r * 0.06);
        ctx.quadraticCurveTo(side * r * 0.85, -r * 0.88, side * r * 1.26, -r * 0.78);
        ctx.quadraticCurveTo(side * r * 0.92, -r * 0.32, side * r * 0.24, -r * 0.06);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      };

      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.scale(player.squashX, player.squashY);

      drawWingEar(-1);
      drawWingEar(1);

      const bodyGrad = ctx.createRadialGradient(-r * 0.28, -r * 0.3, r * 0.12, 0, 0, r * 1.1);
      bodyGrad.addColorStop(0, '#fffdf7');
      bodyGrad.addColorStop(0.65, '#fef0d5');
      bodyGrad.addColorStop(1, '#f3d2a4');

      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = '#7c4a32';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.26, -r * 0.54, r * 0.22, r * 0.1, -0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(251, 113, 133, 0.45)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.56, r * 0.24, r * 0.17, r * 0.1, 0, 0, Math.PI * 2);
      ctx.ellipse(r * 0.56, r * 0.24, r * 0.17, r * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#e11d48';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-r * 0.62, r * 0.18);
      ctx.lineTo(-r * 0.54, r * 0.28);
      ctx.moveTo(r * 0.54, r * 0.28);
      ctx.lineTo(r * 0.62, r * 0.18);
      ctx.stroke();

      if (isDead) {
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.45, -r * 0.14);
        ctx.lineTo(-r * 0.23, r * 0.08);
        ctx.moveTo(-r * 0.23, -r * 0.14);
        ctx.lineTo(-r * 0.45, r * 0.08);
        ctx.moveTo(r * 0.23, -r * 0.14);
        ctx.lineTo(r * 0.45, r * 0.08);
        ctx.moveTo(r * 0.45, -r * 0.14);
        ctx.lineTo(r * 0.23, r * 0.08);
        ctx.stroke();
      } else if (isHappy) {
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(-r * 0.34, 0, r * 0.13, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r * 0.34, 0, r * 0.13, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      } else {
        for (const ex of [-r * 0.34, r * 0.34]) {
          ctx.fillStyle = '#451a03';
          ctx.beginPath();
          ctx.ellipse(ex, -r * 0.03, r * 0.13, r * 0.16, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ex - r * 0.04, -r * 0.08, r * 0.055, 0, Math.PI * 2);
          ctx.fill();

          ctx.beginPath();
          ctx.arc(ex + r * 0.05, r * 0.03, r * 0.025, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.fillStyle = '#7c4a32';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.12, r * 0.075, r * 0.05, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#7c4a32';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      if (isHappy || !player.onGround) {
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.arc(0, r * 0.24, r * 0.13, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(-r * 0.08, r * 0.22, r * 0.08, 0.1, Math.PI * 0.85);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r * 0.08, r * 0.22, r * 0.08, Math.PI * 0.15, Math.PI - 0.1);
        ctx.stroke();
      }

      ctx.restore();
    }

    function drawParticlesAndTexts() {
      for (const p of particles) {
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (const ft of floatingTexts) {
        ctx.save();
        ctx.globalAlpha = ft.alpha;
        ctx.font = '900 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(9, 13, 22, 0.85)';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }
    }

    function render(nowSec) {
      ctx.save();
      ctx.scale(state.dpr, state.dpr);

      if (state.screenShake > 0) {
        const sx = (Math.random() - 0.5) * state.screenShake;
        const sy = (Math.random() - 0.5) * state.screenShake;
        ctx.translate(sx, sy);
      }

      drawBackground(nowSec);
      drawMeteors();
      drawPlayer();
      drawParticlesAndTexts();

      if (state.flashAlpha > 0) {
        ctx.fillStyle = `rgba(244, 63, 94, ${state.flashAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, state.width, state.height);
      }

      ctx.restore();
    }

    // イベントハンドラ登録（destroy時にすべて解除）
    const onCanvasPointerDown = (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      triggerJump();
    };

    const onKeyDown = (e) => {
      if (e.code === 'Space' || e.key === ' ') {
        if (e.repeat) return;
        e.preventDefault();
        triggerJump();
      }
    };

    const onStartClick = (e) => {
      e.stopPropagation();
      startGame();
    };

    const onRetryClick = (e) => {
      e.stopPropagation();
      startGame();
    };

    const onSoundClick = (e) => {
      e.stopPropagation();
      const nowEnabled = sound.toggle();
      soundIconEl.textContent = nowEnabled ? '🔊' : '🔇';
      soundLabelEl.textContent = nowEnabled ? 'ON' : 'OFF';
      showToast(nowEnabled ? 'サウンドをONにしました' : 'サウンドをOFFにしました');
    };

    const onResize = () => resize();
    const onOrientationChange = () => setTimeout(resize, 80);

    canvas.addEventListener('pointerdown', onCanvasPointerDown, { passive: false });
    window.addEventListener('keydown', onKeyDown, { passive: false });
    startBtnEl.addEventListener('click', onStartClick);
    retryBtnEl.addEventListener('click', onRetryClick);
    soundBtn.addEventListener('click', onSoundClick);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onOrientationChange);

    resize();
    resetEntities();
    updateHUD();

    let rafId = null;
    let lastTimestamp = null;
    let destroyed = false;

    function loop(timestamp) {
      if (destroyed) return;
      if (lastTimestamp === null) lastTimestamp = timestamp;
      const rawDt = (timestamp - lastTimestamp) / 1000;
      lastTimestamp = timestamp;
      const dt = Math.min(0.05, Math.max(0, rawDt));

      update(dt);
      render(timestamp / 1000);
      rafId = requestAnimationFrame(loop);
    }

    rafId = requestAnimationFrame(loop);

    return {
      start: startGame,
      jump: triggerJump,
      setSoundEnabled(enabled) {
        const val = sound.setEnabled(enabled);
        soundIconEl.textContent = val ? '🔊' : '🔇';
        soundLabelEl.textContent = val ? 'ON' : 'OFF';
      },
      getState() {
        return {
          mode: state.mode,
          points: state.points,
          timeLeft: Number(state.timeLeft.toFixed(1)),
          elapsed: Number(state.elapsed.toFixed(1))
        };
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        if (rafId !== null) cancelAnimationFrame(rafId);
        if (toastTimer) clearTimeout(toastTimer);

        canvas.removeEventListener('pointerdown', onCanvasPointerDown);
        window.removeEventListener('keydown', onKeyDown);
        startBtnEl.removeEventListener('click', onStartClick);
        retryBtnEl.removeEventListener('click', onRetryClick);
        soundBtn.removeEventListener('click', onSoundClick);
        window.removeEventListener('resize', onResize);
        window.removeEventListener('orientationchange', onOrientationChange);

        sound.dispose();
        container.innerHTML = '';
      }
    };
  }

  return { mount };
}
