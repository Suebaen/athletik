// DOM side of the exercise animations: builds the SVG once from the first
// frame of js/anim.js and afterwards only updates attributes.
// Runs only while visible (IntersectionObserver + page visibility) and
// starts paused when the user prefers reduced motion.

import { compile, frame, VIEW } from './anim.js';
import { el, svg } from './ui.js';

const SLOW = 0.35;
const compiledCache = new WeakMap();

function compiledOf(def) {
  let c = compiledCache.get(def);
  if (!c) { c = compile(def); compiledCache.set(def, c); }
  return c;
}

const prefersReducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/**
 * Creates the animation panel. Returns { el, destroy, play, pause, seek }.
 * `category` sets the hint colour (cat-jump, cat-strength, …).
 */
export function createAnimView(def, { category = '', label = 'Übung' } = {}) {
  const c = compiledOf(def);
  const root = svg('svg', {
    viewBox: `0 0 ${VIEW.w} ${VIEW.h}`, class: 'anim-svg', role: 'img', 'aria-label': `Animation: ${label}`,
  });
  const nodes = new Map();
  for (const s of frame(c, 0).shapes) {
    const node = svg(s.tag, { class: s.cls });
    root.append(node);
    nodes.set(s.key, { node, attrs: {}, text: null });
  }
  const caption = el('p', { class: 'anim-caption' });

  let t = 0;
  let speed = 1;
  let playing = !prefersReducedMotion();
  let visible = false;
  let destroyed = false;
  let raf = 0;
  let last = null;

  function draw() {
    const f = frame(c, t);
    for (const s of f.shapes) {
      const rec = nodes.get(s.key);
      if (!rec) continue;
      for (const [k, v] of Object.entries(s.attrs)) {
        const sv = String(v);
        if (rec.attrs[k] !== sv) { rec.node.setAttribute(k, sv); rec.attrs[k] = sv; }
      }
      if (s.text != null && rec.text !== s.text) { rec.node.textContent = s.text; rec.text = s.text; }
    }
    if (caption.textContent !== f.caption) caption.textContent = f.caption;
  }

  function tick(now) {
    raf = 0;
    if (!wrap.isConnected) { destroy(); return; }
    // Cap the step so a dropped frame or a stall doesn't jump half a loop.
    if (last != null) t += Math.min(now - last, 100) * speed;
    last = now;
    draw();
    raf = requestAnimationFrame(tick);
  }

  function update() {
    const run = playing && visible && !document.hidden && !destroyed;
    if (run && !raf) { last = null; raf = requestAnimationFrame(tick); }
    if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
    playBtn.textContent = playing ? 'Pause' : 'Abspielen';
    playBtn.setAttribute('aria-pressed', String(!playing));
  }

  const playBtn = el('button', {
    type: 'button', class: 'anim-btn',
    onclick: () => { playing = !playing; update(); },
  });
  const slowBtn = el('button', {
    type: 'button', class: 'anim-btn', 'aria-pressed': 'false', text: 'Zeitlupe',
    onclick: () => {
      speed = speed === 1 ? SLOW : 1;
      slowBtn.setAttribute('aria-pressed', String(speed !== 1));
    },
  });
  root.addEventListener('click', () => { playing = !playing; update(); });

  const wrap = el('div', { class: `anim ${category}` },
    root, caption,
    el('div', { class: 'anim-controls' }, playBtn, slowBtn));

  const io = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver((entries) => {
      for (const e of entries) visible = e.isIntersecting;
      if (!wrap.isConnected && !visible) { destroy(); return; }
      update();
    })
    : null;
  if (io) io.observe(root); else visible = true;
  const onVisibility = () => update();
  document.addEventListener('visibilitychange', onVisibility);

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    io?.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
  }

  draw();
  update();

  return {
    el: wrap,
    destroy,
    play() { playing = true; update(); },
    pause() { playing = false; update(); },
    /** Jumps to a time in ms (used by the dev preview). */
    seek(ms) { t = ms; draw(); },
    get duration() { return c.total; },
    get time() { return ((t % c.total) + c.total) % c.total; },
  };
}
