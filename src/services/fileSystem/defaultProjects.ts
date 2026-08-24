import { FileItem } from '../../types/ide';

export const DEFAULT_WEB_PROJECT: FileItem[] = [
  {
    id: 'f-index-html',
    name: 'index.html',
    path: 'index.html',
    isFolder: false,
    language: 'html',
    content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Signal Lock — ZeyAD IDE</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Instrument+Serif:ital@0;1&family=Inter+Tight:wght@400;500;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <canvas id="field" aria-hidden="true"></canvas>

  <main class="lock">
    <header class="lock__mast">
      <p class="lock__eyebrow">Observatory · channel open</p>
      <h1 class="lock__title">Signal lock acquired</h1>
      <p class="lock__lede">Your canvas is calibrated. Edit these files and the preview will follow in real time.</p>
    </header>

    <section class="lock__readout" aria-label="Workspace status">
      <dl class="readout">
        <div class="readout__row">
          <dt>Right ascension</dt>
          <dd><span id="ra">04h 37m 12s</span></dd>
        </div>
        <div class="readout__row">
          <dt>Declination</dt>
          <dd><span id="dec">+16° 09′ 24″</span></dd>
        </div>
        <div class="readout__row">
          <dt>Modules loaded</dt>
          <dd>3</dd>
        </div>
        <div class="readout__row">
          <dt>Preview</dt>
          <dd><span class="readout__live" id="status">live</span></dd>
        </div>
      </dl>
    </section>

    <footer class="lock__actions">
      <button type="button" class="lock__btn" id="ping">Ping the void</button>
      <p class="lock__hint" id="hint" role="status">Waiting for input.</p>
    </footer>
  </main>

  <script src="script.js"></script>
</body>
</html>`
  },
  {
    id: 'f-styles-css',
    name: 'styles.css',
    path: 'styles.css',
    isFolder: false,
    language: 'css',
    content: `:root {
  --void:     #07090F;
  --deepwell: #0B0E18;
  --line:     #1E2640;
  --ink:      #E8ECF7;
  --moon:     #94A0BC;
  --faint:    #505A72;
  --flare:    #F0B454;
  --spectrum: #A48FFF;
  --ion:      #6FCBE8;

  --font-display: "Instrument Serif", Georgia, serif;
  --font-body:    "Inter Tight", system-ui, sans-serif;
  --font-mono:    "IBM Plex Mono", ui-monospace, monospace;
}

*, *::before, *::after {
  box-sizing: border-box;
  margin: 0;
}

html {
  color-scheme: dark;
}

body {
  min-height: 100vh;
  font-family: var(--font-body);
  font-size: 15px;
  line-height: 1.55;
  color: var(--ink);
  background: var(--void);
  overflow-x: hidden;
}

#field {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 0;
}

.lock {
  position: relative;
  z-index: 1;
  min-height: 100vh;
  display: grid;
  align-content: center;
  gap: 2.5rem;
  max-width: 34rem;
  margin: 0 auto;
  padding: clamp(2rem, 6vw, 4rem) clamp(1.25rem, 5vw, 2rem);
}

.lock__eyebrow {
  font-family: var(--font-mono);
  font-size: 0.68rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--ion);
  margin-bottom: 0.85rem;
}

.lock__title {
  font-family: var(--font-display);
  font-size: clamp(2.4rem, 7vw, 3.4rem);
  font-weight: 400;
  line-height: 1.05;
  letter-spacing: -0.02em;
  margin-bottom: 0.75rem;
}

.lock__lede {
  color: var(--moon);
  max-width: 28ch;
}

.lock__readout {
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
  padding: 1.25rem 0;
}

.readout {
  display: grid;
  gap: 0.65rem;
}

.readout__row {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 1rem;
  align-items: baseline;
}

.readout__row dt {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--faint);
}

.readout__row dd {
  font-family: var(--font-mono);
  font-size: 0.82rem;
  color: var(--ink);
  text-align: right;
}

.readout__live {
  color: var(--flare);
  text-transform: lowercase;
}

.readout__live::before {
  content: "";
  display: inline-block;
  width: 6px;
  height: 6px;
  margin-right: 0.45rem;
  border-radius: 50%;
  background: var(--flare);
  box-shadow: 0 0 10px rgba(240, 180, 84, 0.65);
  vertical-align: middle;
  animation: pulse-dot 2.4s ease-in-out infinite;
}

.lock__actions {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.lock__btn {
  align-self: flex-start;
  font-family: var(--font-body);
  font-size: 0.875rem;
  font-weight: 500;
  letter-spacing: 0.01em;
  color: var(--void);
  background: var(--flare);
  border: none;
  padding: 0.65rem 1.35rem;
  cursor: pointer;
  transition: background 160ms ease, box-shadow 160ms ease;
}

.lock__btn:hover {
  background: #ffc46b;
  box-shadow: 0 0 0 1px rgba(240, 180, 84, 0.25), 0 0 18px rgba(240, 180, 84, 0.18);
}

.lock__btn:focus-visible {
  outline: 1.5px solid rgba(240, 180, 84, 0.65);
  outline-offset: 3px;
}

.lock__btn:active {
  transform: translateY(1px);
}

.lock__hint {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  color: var(--faint);
  min-height: 1.2em;
}

.lock__hint--ack {
  color: var(--spectrum);
}

@keyframes pulse-dot {
  0%, 100% { opacity: 1; }
  50%      { opacity: 0.45; }
}

@media (prefers-reduced-motion: reduce) {
  .readout__live::before {
    animation: none;
  }

  .lock__btn {
    transition: none;
  }
}`
  },
  {
    id: 'f-script-js',
    name: 'script.js',
    path: 'script.js',
    isFolder: false,
    language: 'javascript',
    content: `const canvas = document.getElementById('field');
const ctx = canvas.getContext('2d');
const pingBtn = document.getElementById('ping');
const hint = document.getElementById('hint');
const ra = document.getElementById('ra');
const dec = document.getElementById('dec');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let stars = [];
let nova = { x: 0, y: 0, phase: 0 };
let rafId = null;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;
  canvas.style.width = window.innerWidth + 'px';
  canvas.style.height = window.innerHeight + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  stars = Array.from({ length: reducedMotion ? 40 : 90 }, () => ({
    x: Math.random() * window.innerWidth,
    y: Math.random() * window.innerHeight,
    r: Math.random() * 1.2 + 0.3,
    a: Math.random() * 0.45 + 0.15
  }));

  nova.x = window.innerWidth * 0.72;
  nova.y = window.innerHeight * 0.28;
}

function drawField() {
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

  for (const star of stars) {
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(232, 236, 247, ' + star.a + ')';
    ctx.fill();
  }

  nova.phase += reducedMotion ? 0 : 0.018;
  const glow = 0.55 + Math.sin(nova.phase) * 0.25;
  const gradient = ctx.createRadialGradient(nova.x, nova.y, 0, nova.x, nova.y, 48);
  gradient.addColorStop(0, 'rgba(240, 180, 84, ' + (glow * 0.9) + ')');
  gradient.addColorStop(0.35, 'rgba(164, 143, 255, ' + (glow * 0.25) + ')');
  gradient.addColorStop(1, 'rgba(7, 9, 15, 0)');

  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(nova.x, nova.y, 48, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(nova.x, nova.y, 2.2, 0, Math.PI * 2);
  ctx.fillStyle = '#FFC46B';
  ctx.fill();

  if (!reducedMotion) {
    rafId = requestAnimationFrame(drawField);
  }
}

function formatCoord(value, isRa) {
  if (isRa) {
    const h = Math.floor(value / 3600);
    const m = Math.floor((value % 3600) / 60);
    const s = Math.floor(value % 60);
    return String(h).padStart(2, '0') + 'h ' + String(m).padStart(2, '0') + 'm ' + String(s).padStart(2, '0') + 's';
  }
  const sign = value >= 0 ? '+' : '−';
  const abs = Math.abs(value);
  const d = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = Math.floor(abs % 60);
  return sign + d + '° ' + String(m).padStart(2, '0') + '′ ' + String(s).padStart(2, '0') + '″';
}

function jitterCoords() {
  const raBase = 4 * 3600 + 37 * 60 + 12;
  const decBase = 16 * 3600 + 9 * 60 + 24;
  ra.textContent = formatCoord(raBase + Math.floor(Math.random() * 40 - 20), true);
  dec.textContent = formatCoord(decBase + Math.floor(Math.random() * 30 - 15), false);
}

resize();
drawField();
window.addEventListener('resize', () => {
  resize();
  if (reducedMotion) drawField();
});

pingBtn?.addEventListener('click', () => {
  jitterCoords();
  hint.textContent = 'Echo returned · ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  hint.classList.add('lock__hint--ack');
});

window.addEventListener('beforeunload', () => {
  if (rafId) cancelAnimationFrame(rafId);
});`
  }
];
