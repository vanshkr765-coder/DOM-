;(function () {
  'use strict';

  /* ═══════════════════════════════════════════════════════
     SLICE GAME — Press G to slice any website!
     Self-contained, zero-dependency, injectable game engine
  ═══════════════════════════════════════════════════════ */

  if (window.__SLICE_GAME__) return;
  window.__SLICE_GAME__ = true;

  /* ─── Configuration ─── */
  const CFG = {
    GAME_TIME:      60,
    MIN_EL_SIZE:    35,
    MAX_EL_RATIO:   0.85,
    TRAIL_LEN:      28,
    PARTICLES:      16,
    RESPAWN_MS:     3500,
    COMBO_WINDOW:   1400,
    BASE_SCORE:     100,
    COMBO_BONUS:    50,
    GRAVITY:        650,
    BLADE_PRIMARY:  '#00f0ff',
    BLADE_SECONDARY:'#c026d3',
    GOLD:           '#fbbf24',
    SELECTORS:      'img,button,a,h1,h2,h3,h4,h5,h6,p,span,li,td,th,figure,blockquote,pre,code,label,input,select,textarea,video,svg,nav,article,section,header,footer',
  };

  /* ─── Game State ─── */
  const S = {
    on: false,
    score: 0,
    combo: 0,
    maxCombo: 0,
    totalSliced: 0,
    time: CFG.GAME_TIME,
    targets: [],
    particles: [],
    trail: [],
    halves: [],
    slashes: [],
    mouseDown: false,
    mx: 0, my: 0, pmx: 0, pmy: 0,
    lastSliceTime: 0,
    timerHandle: null,
    raf: null,
    lastFrame: 0,
    audioCtx: null,
    dom: {},
    savedOverflow: '',
    savedOverflowHTML: '',
    origVis: new Map(),
  };

  /* ──────────────────────────────────────────────
     CSS — Injected as <style> for zero-conflict
  ────────────────────────────────────────────── */
  const CSS = `
/* ---- Canvas & Overlay ---- */
.sg-canvas{position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:999995;pointer-events:none;}
.sg-event-layer{position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:999996;cursor:crosshair;background:transparent;}
.sg-dim{position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:999989;background:rgba(0,0,0,0.15);pointer-events:none;opacity:0;transition:opacity .4s ease;}
.sg-dim.sg-show{opacity:1;}

/* ---- Target Glow ---- */
.sg-target{
  outline:2px solid rgba(0,240,255,0.35)!important;
  outline-offset:2px!important;
  box-shadow:0 0 18px rgba(0,240,255,0.12),inset 0 0 12px rgba(0,240,255,0.04)!important;
  transition:outline-color .25s,box-shadow .25s!important;
}

/* ---- Slice Halves ---- */
.sg-half{position:fixed!important;z-index:999991!important;pointer-events:none!important;overflow:hidden!important;margin:0!important;padding:0!important;border:none!important;outline:none!important;box-shadow:none!important;will-change:transform,opacity;}

/* ---- HUD ---- */
.sg-hud{
  position:fixed;top:0;left:0;right:0;z-index:999998;
  transform:translateY(-100%);transition:transform .45s cubic-bezier(.22,1,.36,1);
  font-family:'Segoe UI',system-ui,-apple-system,sans-serif;
  -webkit-font-smoothing:antialiased;
}
.sg-hud.sg-show{transform:translateY(0);}
.sg-hud-bar{
  display:flex;align-items:center;justify-content:center;gap:1.5rem;
  padding:.65rem 2rem;
  background:rgba(8,8,28,0.82);
  backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);
  border-bottom:1px solid rgba(0,240,255,0.18);
  box-shadow:0 4px 40px rgba(0,0,0,0.35),0 0 60px rgba(0,240,255,0.08);
}
.sg-section{display:flex;align-items:center;gap:.45rem;padding:0 1rem;position:relative;}
.sg-section:not(:last-child)::after{content:'';position:absolute;right:0;top:15%;height:70%;width:1px;background:rgba(255,255,255,0.08);}
.sg-lbl{font-size:.65rem;text-transform:uppercase;letter-spacing:.12em;color:rgba(255,255,255,0.4);font-weight:600;}
.sg-val{font-size:1.3rem;font-weight:800;color:#fff;font-variant-numeric:tabular-nums;min-width:2.5ch;text-align:center;}
.sg-title-section .sg-val{
  background:linear-gradient(135deg,${CFG.BLADE_PRIMARY},${CFG.BLADE_SECONDARY});
  -webkit-background-clip:text;-webkit-text-fill-color:transparent;
  font-size:1rem;letter-spacing:.08em;text-transform:uppercase;
}
.sg-title-icon{font-size:1.2rem;margin-right:.25rem;filter:drop-shadow(0 0 6px rgba(0,240,255,0.6));}
.sg-combo-val{color:${CFG.GOLD};}
.sg-combo-pulse{animation:sg-cpulse .3s ease-out;}
@keyframes sg-cpulse{0%{transform:scale(1.6);}100%{transform:scale(1);}}
.sg-timer-warn{color:#ef4444;animation:sg-blink 1s infinite;}
@keyframes sg-blink{0%,100%{opacity:1;}50%{opacity:.4;}}

/* ---- Hint ---- */
.sg-hint{
  text-align:center;padding:.3rem;
  font-size:.65rem;color:rgba(255,255,255,0.3);letter-spacing:.06em;
  background:rgba(0,0,0,0.25);
}

/* ---- Score Popup ---- */
.sg-popup{
  position:fixed;z-index:999997;pointer-events:none;
  font-family:'Segoe UI',system-ui,sans-serif;font-weight:900;font-size:1.4rem;
  color:${CFG.GOLD};text-shadow:0 0 12px rgba(251,191,36,0.5),0 2px 4px rgba(0,0,0,0.4);
  animation:sg-pop .9s ease-out forwards;white-space:nowrap;
}
.sg-popup-combo{font-size:1.7rem;color:${CFG.BLADE_PRIMARY};text-shadow:0 0 16px rgba(0,240,255,0.6),0 2px 4px rgba(0,0,0,0.5);}
@keyframes sg-pop{
  0%{transform:translateY(0) scale(.7);opacity:0;}
  15%{transform:translateY(-10px) scale(1.15);opacity:1;}
  100%{transform:translateY(-70px) scale(.6);opacity:0;}
}

/* ---- Game Over ---- */
.sg-gameover{
  position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:999999;
  display:flex;align-items:center;justify-content:center;
  background:rgba(5,5,20,0.85);backdrop-filter:blur(14px);
  opacity:0;pointer-events:none;transition:opacity .5s ease;
  font-family:'Segoe UI',system-ui,-apple-system,sans-serif;
}
.sg-gameover.sg-show{opacity:1;pointer-events:auto;}
.sg-go-card{
  background:rgba(15,15,40,0.9);border:1px solid rgba(0,240,255,0.15);
  border-radius:1.2rem;padding:2.5rem 3rem;text-align:center;
  box-shadow:0 0 80px rgba(0,240,255,0.08),0 20px 60px rgba(0,0,0,0.5);
  transform:scale(.85);transition:transform .5s cubic-bezier(.22,1,.36,1);
  max-width:420px;width:90%;
}
.sg-gameover.sg-show .sg-go-card{transform:scale(1);}
.sg-go-title{
  font-size:2rem;font-weight:900;margin-bottom:1.5rem;letter-spacing:.05em;
  background:linear-gradient(135deg,${CFG.BLADE_PRIMARY},${CFG.BLADE_SECONDARY});
  -webkit-background-clip:text;-webkit-text-fill-color:transparent;
}
.sg-go-stats{display:flex;gap:1.5rem;justify-content:center;margin-bottom:2rem;flex-wrap:wrap;}
.sg-go-stat{display:flex;flex-direction:column;align-items:center;min-width:80px;}
.sg-go-stat-val{font-size:2rem;font-weight:900;color:#fff;font-variant-numeric:tabular-nums;}
.sg-go-stat-lbl{font-size:.7rem;color:rgba(255,255,255,0.4);text-transform:uppercase;letter-spacing:.1em;margin-top:.2rem;}
.sg-go-btns{display:flex;gap:.75rem;justify-content:center;flex-wrap:wrap;}
.sg-btn{
  padding:.65rem 1.6rem;border-radius:.6rem;border:none;cursor:pointer;
  font-size:.85rem;font-weight:700;letter-spacing:.04em;
  transition:transform .2s,box-shadow .2s;
}
.sg-btn:hover{transform:translateY(-2px);}
.sg-btn:active{transform:translateY(0);}
.sg-btn-primary{
  background:linear-gradient(135deg,${CFG.BLADE_PRIMARY},${CFG.BLADE_SECONDARY});
  color:#fff;box-shadow:0 4px 20px rgba(0,240,255,0.3);
}
.sg-btn-primary:hover{box-shadow:0 6px 30px rgba(0,240,255,0.45);}
.sg-btn-secondary{
  background:rgba(255,255,255,0.06);color:rgba(255,255,255,0.7);
  border:1px solid rgba(255,255,255,0.1);
}
.sg-btn-secondary:hover{background:rgba(255,255,255,0.1);color:#fff;}

/* ---- Init Toast ---- */
.sg-toast{
  position:fixed;bottom:2rem;left:50%;transform:translateX(-50%) translateY(30px);
  z-index:999999;padding:.7rem 1.4rem;border-radius:.7rem;
  background:rgba(10,10,30,0.88);backdrop-filter:blur(16px);
  border:1px solid rgba(0,240,255,0.2);
  box-shadow:0 8px 30px rgba(0,0,0,0.4),0 0 40px rgba(0,240,255,0.08);
  color:#fff;font-family:'Segoe UI',system-ui,sans-serif;font-size:.85rem;font-weight:600;
  opacity:0;transition:opacity .4s,transform .4s cubic-bezier(.22,1,.36,1);
  pointer-events:none;display:flex;align-items:center;gap:.5rem;
}
.sg-toast.sg-show{opacity:1;transform:translateX(-50%) translateY(0);}
.sg-toast-key{
  display:inline-flex;align-items:center;justify-content:center;
  width:1.5rem;height:1.5rem;border-radius:.35rem;
  background:linear-gradient(135deg,${CFG.BLADE_PRIMARY},${CFG.BLADE_SECONDARY});
  font-weight:900;font-size:.75rem;color:#fff;
}

/* ---- Intro Flash ---- */
.sg-flash{
  position:fixed;top:0;left:0;width:100vw;height:100vh;z-index:999994;
  background:radial-gradient(circle at var(--fx,50%) var(--fy,50%),rgba(0,240,255,0.25),transparent 70%);
  pointer-events:none;opacity:0;animation:sg-flashin .6s ease-out forwards;
}
@keyframes sg-flashin{0%{opacity:1;}100%{opacity:0;}}

/* ---- Responsive ---- */
@media(max-width:640px){
  .sg-hud-bar{gap:.75rem;padding:.5rem .75rem;flex-wrap:wrap;}
  .sg-val{font-size:1rem;}
  .sg-section{padding:0 .5rem;}
  .sg-go-card{padding:1.5rem 1.2rem;}
  .sg-go-title{font-size:1.4rem;}
  .sg-go-stat-val{font-size:1.4rem;}
}
`;

  /* ──────────────────────────────────────────────
     DOM CREATION
  ────────────────────────────────────────────── */
  function injectStyles() {
    const el = document.createElement('style');
    el.id = 'sg-styles';
    el.textContent = CSS;
    document.head.appendChild(el);
    S.dom.style = el;
  }

  function createCanvas() {
    const c = document.createElement('canvas');
    c.className = 'sg-canvas';
    c.setAttribute('data-sg', '1');
    document.body.appendChild(c);
    S.dom.canvas = c;
    S.dom.ctx = c.getContext('2d');
    resizeCanvas();
  }

  function resizeCanvas() {
    const c = S.dom.canvas;
    if (!c) return;
    c.width = window.innerWidth * devicePixelRatio;
    c.height = window.innerHeight * devicePixelRatio;
    c.style.width = window.innerWidth + 'px';
    c.style.height = window.innerHeight + 'px';
    S.dom.ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  }

  function createEventLayer() {
    const el = document.createElement('div');
    el.className = 'sg-event-layer';
    el.setAttribute('data-sg', '1');
    document.body.appendChild(el);
    S.dom.eventLayer = el;
  }

  function createDim() {
    const el = document.createElement('div');
    el.className = 'sg-dim';
    el.setAttribute('data-sg', '1');
    document.body.appendChild(el);
    S.dom.dim = el;
  }

  function createHUD() {
    const el = document.createElement('div');
    el.className = 'sg-hud';
    el.setAttribute('data-sg', '1');
    el.innerHTML = `
      <div class="sg-hud-bar">
        <div class="sg-section sg-title-section">
          <span class="sg-title-icon">⚔️</span>
          <span class="sg-val">SLICE MODE</span>
        </div>
        <div class="sg-section">
          <span class="sg-lbl">Score</span>
          <span class="sg-val" id="sg-score">0</span>
        </div>
        <div class="sg-section">
          <span class="sg-lbl">Combo</span>
          <span class="sg-val sg-combo-val" id="sg-combo">×0</span>
        </div>
      </div>
      <div class="sg-hint">Hold & drag to slice elements · Press <b>G</b> or <b>ESC</b> to exit</div>
    `;
    document.body.appendChild(el);
    S.dom.hud = el;
  }

  function createGameOver() {
    const el = document.createElement('div');
    el.className = 'sg-gameover';
    el.setAttribute('data-sg', '1');
    el.innerHTML = `
      <div class="sg-go-card">
        <div class="sg-go-title">⚔️ Game Over</div>
        <div class="sg-go-stats">
          <div class="sg-go-stat">
            <span class="sg-go-stat-val" id="sg-f-score">0</span>
            <span class="sg-go-stat-lbl">Score</span>
          </div>
          <div class="sg-go-stat">
            <span class="sg-go-stat-val" id="sg-f-sliced">0</span>
            <span class="sg-go-stat-lbl">Sliced</span>
          </div>
          <div class="sg-go-stat">
            <span class="sg-go-stat-val" id="sg-f-combo">0</span>
            <span class="sg-go-stat-lbl">Best Combo</span>
          </div>
        </div>
        <div class="sg-go-btns">
          <button class="sg-btn sg-btn-primary" id="sg-replay">⟳ Play Again</button>
          <button class="sg-btn sg-btn-secondary" id="sg-exit">✕ Exit</button>
        </div>
      </div>
    `;
    document.body.appendChild(el);
    S.dom.gameover = el;

    el.querySelector('#sg-replay').addEventListener('click', (e) => { e.stopPropagation(); restartGame(); });
    el.querySelector('#sg-exit').addEventListener('click', (e) => { e.stopPropagation(); deactivateGame(); });
  }

  /* ──────────────────────────────────────────────
     AUDIO ENGINE (procedural Web Audio)
  ────────────────────────────────────────────── */
  function initAudio() {
    if (S.audioCtx) return;
    try { S.audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) {}
  }

  function playSlice() {
    if (!S.audioCtx) return;
    const ctx = S.audioCtx;
    const t = ctx.currentTime;

    // High-pitched slash
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1200, t);
    osc.frequency.exponentialRampToValueAtTime(300, t + 0.15);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.2);

    // Noise burst
    const bufferSize = ctx.sampleRate * 0.08;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * 0.15;
    const noise = ctx.createBufferSource();
    const nGain = ctx.createGain();
    noise.buffer = buffer;
    nGain.gain.setValueAtTime(0.2, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    noise.connect(nGain).connect(ctx.destination);
    noise.start(t);
  }

  function playCombo() {
    if (!S.audioCtx) return;
    const ctx = S.audioCtx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800 + S.combo * 80, t);
    osc.frequency.exponentialRampToValueAtTime(1600 + S.combo * 80, t + 0.08);
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  function playGameOver() {
    if (!S.audioCtx) return;
    const ctx = S.audioCtx;
    const t = ctx.currentTime;
    [400, 350, 300].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.1, t + i * 0.2);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.2 + 0.4);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t + i * 0.2);
      osc.stop(t + i * 0.2 + 0.5);
    });
  }

  function playStart() {
    if (!S.audioCtx) return;
    const ctx = S.audioCtx;
    const t = ctx.currentTime;
    [500, 700, 900].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.08, t + i * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.1 + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t + i * 0.1);
      osc.stop(t + i * 0.1 + 0.3);
    });
  }

  /* ──────────────────────────────────────────────
     MATH UTILITIES
  ────────────────────────────────────────────── */
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(lo, hi) { return lo + Math.random() * (hi - lo); }
  function randInt(lo, hi) { return Math.floor(rand(lo, hi + 1)); }

  function pointInRect(px, py, r) {
    return px >= r.left && px <= r.right && py >= r.top && py <= r.bottom;
  }

  /* ──────────────────────────────────────────────
     CLIP-PATH POLYGON COMPUTATION
     Splits an element along a line through center at angle θ
  ────────────────────────────────────────────── */
  function computeClipPolygons(w, h, angle) {
    const cx = w / 2, cy = h / 2;
    const cos = Math.cos(angle), sin = Math.sin(angle);

    // Find where the line through center intersects the rectangle edges
    const hits = [];

    // Edge order: top(0), right(1), bottom(2), left(3)
    // Top y=0
    if (Math.abs(sin) > 1e-9) {
      const t = -cy / sin;
      const x = cx + t * cos;
      if (x >= -0.5 && x <= w + 0.5) hits.push({ x: clamp(x, 0, w), y: 0, edge: 0, param: clamp(x / w, 0, 1) });
    }
    // Right x=w
    if (Math.abs(cos) > 1e-9) {
      const t = (w - cx) / cos;
      const y = cy + t * sin;
      if (y >= -0.5 && y <= h + 0.5) hits.push({ x: w, y: clamp(y, 0, h), edge: 1, param: clamp(y / h, 0, 1) });
    }
    // Bottom y=h
    if (Math.abs(sin) > 1e-9) {
      const t = (h - cy) / sin;
      const x = cx + t * cos;
      if (x >= -0.5 && x <= w + 0.5) hits.push({ x: clamp(x, 0, w), y: h, edge: 2, param: clamp(1 - x / w, 0, 1) });
    }
    // Left x=0
    if (Math.abs(cos) > 1e-9) {
      const t = -cx / cos;
      const y = cy + t * sin;
      if (y >= -0.5 && y <= h + 0.5) hits.push({ x: 0, y: clamp(y, 0, h), edge: 3, param: clamp(1 - y / h, 0, 1) });
    }

    // Deduplicate hits that land exactly on a corner
    const unique = [];
    for (const hit of hits) {
      if (!unique.some(u => Math.abs(u.x - hit.x) < 1 && Math.abs(u.y - hit.y) < 1)) {
        unique.push(hit);
      }
    }

    if (unique.length < 2) {
      // Fallback: horizontal split
      const half = h / 2;
      return {
        p1: `polygon(0 0,100% 0,100% 50%,0 50%)`,
        p2: `polygon(0 50%,100% 50%,100% 100%,0 100%)`,
      };
    }

    // Sort by perimeter position (clockwise from TL)
    const perimPos = (hit) => {
      switch (hit.edge) {
        case 0: return hit.x;             // top: 0→w
        case 1: return w + hit.y;         // right: w→w+h
        case 2: return w + h + (w - hit.x); // bottom: w+h→2w+h
        case 3: return 2 * w + h + (h - hit.y); // left: 2w+h→2w+2h
      }
    };
    unique.sort((a, b) => perimPos(a) - perimPos(b));

    const i0 = unique[0], i1 = unique[1];
    const corners = [
      { x: 0, y: 0, edge: -1 },  // TL
      { x: w, y: 0, edge: -1 },  // TR
      { x: w, y: h, edge: -1 },  // BR
      { x: 0, y: h, edge: -1 },  // BL
    ];

    // Build perimeter path with intersections inserted
    const perimPoints = [];
    const cornerEdges = [0, 1, 2, 3]; // each corner sits at start of this edge
    const allPoints = [...corners.map((c, idx) => ({ ...c, isCorner: true, perim: perimPos({ ...c, edge: idx }) })),
                       { ...i0, isCorner: false, perim: perimPos(i0), isHit: true },
                       { ...i1, isCorner: false, perim: perimPos(i1), isHit: true }];
    allPoints.sort((a, b) => a.perim - b.perim);

    // Walk the perimeter; split into two polygons at hit points
    const poly1 = [], poly2 = [];
    let current = poly1;
    for (const pt of allPoints) {
      current.push(pt);
      if (pt.isHit) {
        current = current === poly1 ? poly2 : poly1;
        current.push(pt); // add hit point to other poly too
      }
    }

    const toPct = (pts) => pts.map(p => `${(p.x / w * 100).toFixed(1)}% ${(p.y / h * 100).toFixed(1)}%`).join(',');

    return {
      p1: `polygon(${toPct(poly1)})`,
      p2: `polygon(${toPct(poly2)})`,
    };
  }

  /* ──────────────────────────────────────────────
     ELEMENT SCANNER — find sliceable targets
  ────────────────────────────────────────────── */
  function scanElements() {
    S.targets = [];
    const vw = window.innerWidth, vh = window.innerHeight;
    const maxArea = vw * vh * CFG.MAX_EL_RATIO;
    const seen = new Set();

    const candidates = document.querySelectorAll(CFG.SELECTORS);
    const items = [];

    candidates.forEach(el => {
      // Skip game elements
      if (el.hasAttribute('data-sg') || el.closest('[data-sg]')) return;
      if (seen.has(el)) return;
      seen.add(el);

      const rect = el.getBoundingClientRect();
      if (rect.width < CFG.MIN_EL_SIZE || rect.height < CFG.MIN_EL_SIZE) return;
      if (rect.width * rect.height > maxArea) return;
      if (rect.bottom < 0 || rect.top > vh || rect.right < 0 || rect.left > vw) return;

      // Visibility check
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) < 0.1) return;

      const area = rect.width * rect.height;
      let score = 1;
      const tag = el.tagName.toLowerCase();
      if (tag === 'img' || tag === 'video' || tag === 'svg') score += 10;
      else if (tag === 'button' || tag === 'input' || tag === 'select') score += 6;
      else if (/^h[1-6]$/.test(tag)) score += 5;
      else if (tag === 'a') score += 4;
      else if (tag === 'p' || tag === 'li' || tag === 'span' || tag === 'label') score += 3;
      if (cs.backgroundImage && cs.backgroundImage !== 'none') score += 4;
      if (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent') score += 2;

      items.push({ el, rect, area, score });
    });

    // Sort by score desc, then area asc (prefer interesting small elements)
    items.sort((a, b) => b.score - a.score || a.area - b.area);

    // Take top targets, avoiding heavy overlaps
    const MAX_TARGETS = 80;
    const selected = [];
    for (const item of items) {
      if (selected.length >= MAX_TARGETS) break;
      // Check overlap with already selected
      const dominated = selected.some(s => {
        const olap = overlapArea(item.rect, s.rect);
        return olap > item.area * 0.7;
      });
      if (!dominated) {
        selected.push(item);
      }
    }

    S.targets = selected.map(it => ({
      el: it.el,
      rect: it.el.getBoundingClientRect(),
      sliced: false,
      cooldown: false,
    }));

    // Add glow class
    S.targets.forEach(t => t.el.classList.add('sg-target'));
  }

  function overlapArea(a, b) {
    const x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
    const y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    return x * y;
  }

  function refreshRects() {
    S.targets.forEach(t => { t.rect = t.el.getBoundingClientRect(); });
  }

  /* ──────────────────────────────────────────────
     SLICE EXECUTION
  ────────────────────────────────────────────── */
  function sliceElement(target, angle) {
    if (target.sliced || target.cooldown) return;
    target.sliced = true;
    target.cooldown = true;

    const el = target.el;
    const rect = el.getBoundingClientRect();
    const w = rect.width, h = rect.height;

    // Compute clip polygons based on slice angle
    const { p1, p2 } = computeClipPolygons(w, h, angle);

    // Create two halves
    const perp = angle + Math.PI / 2;
    const speed = rand(120, 220);

    for (let side = 0; side < 2; side++) {
      const half = el.cloneNode(true);
      half.removeAttribute('id');
      half.classList.remove('sg-target');
      half.classList.add('sg-half');
      half.setAttribute('data-sg', '1');

      // Copy critical computed styles for accurate rendering
      const cs = getComputedStyle(el);
      half.style.cssText = `
        position: fixed !important;
        left: ${rect.left}px !important;
        top: ${rect.top}px !important;
        width: ${w}px !important;
        height: ${h}px !important;
        margin: 0 !important;
        z-index: 999991 !important;
        pointer-events: none !important;
        overflow: hidden !important;
        box-shadow: none !important;
        outline: none !important;
        clip-path: ${side === 0 ? p1 : p2};
        -webkit-clip-path: ${side === 0 ? p1 : p2};
        background-color: ${cs.backgroundColor};
        color: ${cs.color};
        font-size: ${cs.fontSize};
        font-family: ${cs.fontFamily};
        font-weight: ${cs.fontWeight};
        line-height: ${cs.lineHeight};
        text-align: ${cs.textAlign};
        border-radius: ${cs.borderRadius};
        padding: ${cs.padding} !important;
        display: ${cs.display === 'none' ? 'block' : cs.display} !important;
      `;

      // If it's an image, ensure src is set
      if (el.tagName === 'IMG' && half.tagName === 'IMG') {
        half.src = el.src;
      }

      document.body.appendChild(half);

      const dir = side === 0 ? 1 : -1;
      S.halves.push({
        dom: half,
        x: 0,
        y: 0,
        vx: Math.cos(perp) * speed * dir + rand(-30, 30),
        vy: Math.sin(perp) * speed * dir - rand(50, 120),
        rot: 0,
        rotSpeed: rand(-360, 360),
        opacity: 1,
        birth: performance.now(),
        life: 1800,
      });
    }

    // Hide original
    S.origVis.set(el, el.style.visibility);
    el.style.visibility = 'hidden';
    el.classList.remove('sg-target');

    // Spawn particles
    const cx = rect.left + w / 2, cy = rect.top + h / 2;
    spawnParticles(cx, cy, angle);

    // Spawn slash line effect
    S.slashes.push({
      x1: cx - Math.cos(angle) * Math.max(w, h) * 0.6,
      y1: cy - Math.sin(angle) * Math.max(w, h) * 0.6,
      x2: cx + Math.cos(angle) * Math.max(w, h) * 0.6,
      y2: cy + Math.sin(angle) * Math.max(w, h) * 0.6,
      opacity: 1,
      birth: performance.now(),
    });

    // Update score
    const now = performance.now();
    if (now - S.lastSliceTime < CFG.COMBO_WINDOW) {
      S.combo++;
      if (S.combo > S.maxCombo) S.maxCombo = S.combo;
      playCombo();
    } else {
      S.combo = 1;
    }
    S.lastSliceTime = now;

    const points = CFG.BASE_SCORE + (S.combo - 1) * CFG.COMBO_BONUS;
    S.score += points;
    S.totalSliced++;

    showScorePopup(cx, cy, points, S.combo);
    playSlice();
    updateHUD();
  }

  /* ──────────────────────────────────────────────
     PARTICLE SYSTEM
  ────────────────────────────────────────────── */
  function spawnParticles(cx, cy, angle) {
    const count = CFG.PARTICLES;
    const colors = [CFG.BLADE_PRIMARY, CFG.BLADE_SECONDARY, CFG.GOLD, '#fff', '#a855f7', '#22d3ee'];
    for (let i = 0; i < count; i++) {
      const a = angle + rand(-1.2, 1.2);
      const spd = rand(80, 350);
      S.particles.push({
        x: cx + rand(-10, 10),
        y: cy + rand(-10, 10),
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - rand(40, 100),
        size: rand(2, 6),
        color: colors[randInt(0, colors.length - 1)],
        opacity: 1,
        life: rand(0.4, 1.0),
        birth: performance.now(),
        shape: Math.random() > 0.5 ? 'circle' : 'square',
      });
    }
  }

  /* ──────────────────────────────────────────────
     SCORE POPUP
  ────────────────────────────────────────────── */
  function showScorePopup(x, y, points, combo) {
    const el = document.createElement('div');
    el.className = 'sg-popup' + (combo > 1 ? ' sg-popup-combo' : '');
    el.setAttribute('data-sg', '1');
    el.textContent = combo > 1 ? `+${points} ×${combo}` : `+${points}`;
    el.style.left = x + 'px';
    el.style.top = (y - 10) + 'px';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 950);
  }

  /* ──────────────────────────────────────────────
     HUD UPDATE
  ────────────────────────────────────────────── */
  function updateHUD() {
    const scoreEl = document.getElementById('sg-score');
    const comboEl = document.getElementById('sg-combo');
    const timerEl = document.getElementById('sg-timer');
    if (scoreEl) scoreEl.textContent = S.score.toLocaleString();
    if (comboEl) {
      comboEl.textContent = `×${S.combo}`;
      comboEl.classList.remove('sg-combo-pulse');
      void comboEl.offsetWidth; // reflow
      if (S.combo > 1) comboEl.classList.add('sg-combo-pulse');
    }
    if (timerEl) {
      const m = Math.floor(S.time / 60);
      const s = S.time % 60;
      timerEl.textContent = `${m}:${s.toString().padStart(2, '0')}`;
      timerEl.classList.toggle('sg-timer-warn', S.time <= 10);
    }
  }

  /* ──────────────────────────────────────────────
     GAME LOOP (requestAnimationFrame)
  ────────────────────────────────────────────── */
  function gameLoop(ts) {
    if (!S.on) return;

    const dt = Math.min((ts - S.lastFrame) / 1000, 0.05); // cap delta
    S.lastFrame = ts;

    const ctx = S.dom.ctx;
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

    // ── Update & render trail ──
    if (S.trail.length >= 2) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Outer glow
      ctx.shadowColor = CFG.BLADE_PRIMARY;
      ctx.shadowBlur = 22;
      ctx.strokeStyle = CFG.BLADE_PRIMARY;
      ctx.lineWidth = 10;
      ctx.globalAlpha = 0.2;
      drawTrailPath(ctx);

      // Mid glow
      ctx.shadowBlur = 12;
      ctx.lineWidth = 5;
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = CFG.BLADE_SECONDARY;
      drawTrailPath(ctx);

      // Core
      ctx.shadowBlur = 6;
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = '#fff';
      drawTrailPath(ctx);

      ctx.restore();
    }

    // Fade old trail points
    const now = ts;
    S.trail = S.trail.filter(p => now - p.t < 120);

    // ── Update & render particles ──
    for (let i = S.particles.length - 1; i >= 0; i--) {
      const p = S.particles[i];
      const age = (now - p.birth) / 1000;
      if (age > p.life) { S.particles.splice(i, 1); continue; }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += CFG.GRAVITY * dt;
      p.opacity = 1 - age / p.life;

      ctx.save();
      ctx.globalAlpha = p.opacity;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.opacity, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const s = p.size * p.opacity;
        ctx.fillRect(p.x - s, p.y - s, s * 2, s * 2);
      }
      ctx.restore();
    }

    // ── Update & render slash lines ──
    for (let i = S.slashes.length - 1; i >= 0; i--) {
      const sl = S.slashes[i];
      const age = (now - sl.birth) / 1000;
      if (age > 0.3) { S.slashes.splice(i, 1); continue; }
      sl.opacity = 1 - age / 0.3;

      ctx.save();
      ctx.globalAlpha = sl.opacity * 0.8;
      ctx.strokeStyle = '#fff';
      ctx.shadowColor = CFG.BLADE_PRIMARY;
      ctx.shadowBlur = 18;
      ctx.lineWidth = 3 * sl.opacity;
      ctx.beginPath();
      ctx.moveTo(sl.x1, sl.y1);
      ctx.lineTo(sl.x2, sl.y2);
      ctx.stroke();
      ctx.restore();
    }

    // ── Update slice halves ──
    for (let i = S.halves.length - 1; i >= 0; i--) {
      const half = S.halves[i];
      const age = (now - half.birth) / 1000;
      if (age > half.life / 1000) {
        half.dom.remove();
        S.halves.splice(i, 1);
        continue;
      }

      half.vx *= 0.98;
      half.vy += CFG.GRAVITY * dt;
      half.x += half.vx * dt;
      half.y += half.vy * dt;
      half.rot += half.rotSpeed * dt;
      half.opacity = Math.max(0, 1 - (age / (half.life / 1000)));

      half.dom.style.transform = `translate(${half.x}px, ${half.y}px) rotate(${half.rot}deg)`;
      half.dom.style.opacity = half.opacity;
    }

    // ── Combo decay ──
    if (S.combo > 0 && now - S.lastSliceTime > CFG.COMBO_WINDOW) {
      S.combo = 0;
      updateHUD();
    }

    S.raf = requestAnimationFrame(gameLoop);
  }

  function drawTrailPath(ctx) {
    if (S.trail.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(S.trail[0].x, S.trail[0].y);
    for (let i = 1; i < S.trail.length; i++) {
      const p0 = S.trail[i - 1], p1 = S.trail[i];
      const mx = (p0.x + p1.x) / 2, my = (p0.y + p1.y) / 2;
      ctx.quadraticCurveTo(p0.x, p0.y, mx, my);
    }
    const last = S.trail[S.trail.length - 1];
    ctx.lineTo(last.x, last.y);
    ctx.stroke();
  }

  /* ──────────────────────────────────────────────
     SLICE DETECTION
  ────────────────────────────────────────────── */
  function checkSliceAlongPath(x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 2) return;

    const angle = Math.atan2(dy, dx);
    const steps = Math.max(1, Math.ceil(dist / 8));

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = x1 + dx * t;
      const py = y1 + dy * t;

      // Check smallest target first (sorted by area ascending)
      for (const target of S.targets) {
        if (target.sliced || target.cooldown) continue;
        if (pointInRect(px, py, target.rect)) {
          sliceElement(target, angle);
          break; // one slice per step
        }
      }
    }
  }

  /* ──────────────────────────────────────────────
     INPUT HANDLERS
  ────────────────────────────────────────────── */
  function onPointerDown(e) {
    e.preventDefault();
    e.stopPropagation();
    S.mouseDown = true;
    S.mx = S.pmx = e.clientX;
    S.my = S.pmy = e.clientY;
    S.trail = [{ x: S.mx, y: S.my, t: performance.now() }];
    initAudio();
  }

  function onPointerMove(e) {
    if (!S.mouseDown) return;
    e.preventDefault();
    e.stopPropagation();
    S.pmx = S.mx;
    S.pmy = S.my;
    S.mx = e.clientX;
    S.my = e.clientY;

    S.trail.push({ x: S.mx, y: S.my, t: performance.now() });
    if (S.trail.length > CFG.TRAIL_LEN) S.trail.shift();

    checkSliceAlongPath(S.pmx, S.pmy, S.mx, S.my);
  }

  function onPointerUp(e) {
    e.preventDefault();
    S.mouseDown = false;
  }

  function bindInput() {
    const layer = S.dom.eventLayer;
    layer.addEventListener('pointerdown', onPointerDown, { passive: false });
    layer.addEventListener('pointermove', onPointerMove, { passive: false });
    layer.addEventListener('pointerup', onPointerUp, { passive: false });
    layer.addEventListener('pointerleave', onPointerUp, { passive: false });
    // Prevent context menu
    layer.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  function unbindInput() {
    const layer = S.dom.eventLayer;
    if (!layer) return;
    layer.removeEventListener('pointerdown', onPointerDown);
    layer.removeEventListener('pointermove', onPointerMove);
    layer.removeEventListener('pointerup', onPointerUp);
    layer.removeEventListener('pointerleave', onPointerUp);
  }

  /* ──────────────────────────────────────────────
     GAME LIFECYCLE
  ────────────────────────────────────────────── */
  function activateGame() {
    if (S.on) return;
    S.on = true;

    // Reset state
    S.score = 0;
    S.combo = 0;
    S.maxCombo = 0;
    S.totalSliced = 0;
    S.time = CFG.GAME_TIME;
    S.particles = [];
    S.trail = [];
    S.halves = [];
    S.slashes = [];
    S.mouseDown = false;
    S.lastSliceTime = 0;

    // Create DOM if first run
    if (!S.dom.canvas) {
      injectStyles();
      createDim();
      createCanvas();
      createEventLayer();
      createHUD();
      createGameOver();
    }

    // Disable page scrolling
    S.savedOverflow = document.body.style.overflow;
    S.savedOverflowHTML = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    resizeCanvas();

    // Scan elements
    scanElements();
    // Sort targets by area ascending for priority slicing
    S.targets.sort((a, b) => {
      const aA = a.rect.width * a.rect.height;
      const bA = b.rect.width * b.rect.height;
      return aA - bA;
    });

    // Show UI
    S.dom.dim.classList.add('sg-show');
    S.dom.hud.classList.add('sg-show');
    S.dom.gameover.classList.remove('sg-show');
    S.dom.canvas.style.display = '';
    S.dom.eventLayer.style.display = '';
    updateHUD();

    // Intro flash
    const flash = document.createElement('div');
    flash.className = 'sg-flash';
    flash.setAttribute('data-sg', '1');
    flash.style.setProperty('--fx', (S.mx || window.innerWidth / 2) + 'px');
    flash.style.setProperty('--fy', (S.my || window.innerHeight / 2) + 'px');
    document.body.appendChild(flash);
    setTimeout(() => flash.remove(), 700);

    // Remove toast if present
    const toast = document.querySelector('.sg-toast');
    if (toast) toast.remove();

    // Bind input
    bindInput();
    window.addEventListener('resize', resizeCanvas);

    // Start game loop
    S.lastFrame = performance.now();
    S.raf = requestAnimationFrame(gameLoop);

    initAudio();
    playStart();
  }

  function endGame() {
    if (!S.on) return;
    S.on = false;

    clearInterval(S.timerHandle);
    cancelAnimationFrame(S.raf);
    unbindInput();

    playGameOver();

    // Show game over
    const fScore = document.getElementById('sg-f-score');
    const fSliced = document.getElementById('sg-f-sliced');
    const fCombo = document.getElementById('sg-f-combo');
    if (fScore) fScore.textContent = S.score.toLocaleString();
    if (fSliced) fSliced.textContent = S.totalSliced;
    if (fCombo) fCombo.textContent = `×${S.maxCombo}`;
    S.dom.gameover.classList.add('sg-show');
  }

  function restartGame() {
    cleanupVisuals();
    S.dom.gameover.classList.remove('sg-show');
    setTimeout(() => activateGame(), 100);
  }

  function deactivateGame() {
    S.on = false;
    clearInterval(S.timerHandle);
    cancelAnimationFrame(S.raf);
    unbindInput();
    window.removeEventListener('resize', resizeCanvas);

    cleanupVisuals();

    // Hide UI
    if (S.dom.hud) S.dom.hud.classList.remove('sg-show');
    if (S.dom.dim) S.dom.dim.classList.remove('sg-show');
    if (S.dom.gameover) S.dom.gameover.classList.remove('sg-show');
    if (S.dom.canvas) { S.dom.canvas.style.display = 'none'; S.dom.ctx.clearRect(0, 0, 9999, 9999); }
    if (S.dom.eventLayer) S.dom.eventLayer.style.display = 'none';

    // Restore scrolling
    document.body.style.overflow = S.savedOverflow;
    document.documentElement.style.overflow = S.savedOverflowHTML;
  }

  function cleanupVisuals() {
    // Remove halves
    S.halves.forEach(h => h.dom.remove());
    S.halves = [];

    // Remove popups
    document.querySelectorAll('.sg-popup').forEach(el => el.remove());

    // Remove flash
    document.querySelectorAll('.sg-flash').forEach(el => el.remove());

    // Restore hidden originals
    S.origVis.forEach((vis, el) => {
      el.style.visibility = vis || '';
    });
    S.origVis.clear();

    // Remove target glow
    S.targets.forEach(t => t.el.classList.remove('sg-target'));
    S.targets = [];

    S.particles = [];
    S.slashes = [];
    S.trail = [];
  }

  /* ──────────────────────────────────────────────
     KEYBOARD LISTENER
  ────────────────────────────────────────────── */
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' || e.target.isContentEditable) return;

    if (e.key === 'g' || e.key === 'G') {
      e.preventDefault();
      if (S.on) {
        deactivateGame();
      } else {
        activateGame();
      }
    }
    if ((e.key === 'Escape') && S.on) {
      e.preventDefault();
      deactivateGame();
    }
  });

  /* ──────────────────────────────────────────────
     INIT TOAST — show a brief hint on load
  ────────────────────────────────────────────── */
  function showInitToast() {
    const t = document.createElement('div');
    t.className = 'sg-toast';
    t.setAttribute('data-sg', '1');
    t.innerHTML = `Press <span class="sg-toast-key">G</span> to activate <b>Slice Mode</b> ⚔️`;
    document.body.appendChild(t);
    requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('sg-show')));
    setTimeout(() => {
      t.classList.remove('sg-show');
      setTimeout(() => t.remove(), 500);
    }, 4000);
  }

  // Show toast when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', showInitToast);
  } else {
    setTimeout(showInitToast, 500);
  }

})();
