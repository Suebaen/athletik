// Pure stick-figure animation engine (no DOM, unit tested).
//
// Coordinates are SVG user units in a VIEW.w × VIEW.h viewBox. y grows
// downwards and the ground is at y = GROUND. Figures are drawn in side view,
// facing right.
//
// Angles are absolute and in degrees, measured from "pointing down":
//   0 = down, 90 = forward (+x), 180 = up, -90 = backward.
// A segment of length L at angle a goes from p to p + L·(sin a, cos a).
//
// ---------------------------------------------------------------------------
// Definition format (see js/exercise-anims.js for many examples)
//
// {
//   dur?: ms,                      loop length (default: last keyframe time)
//   view?: 'side' | 'top',         'top' hides the ground line
//   fade?: boolean,                force/suppress the fade at the loop end
//   figures: [{ pale?, kf: [keyframe, …] } | { free: {lines, circles}, kf }],
//   props: [prop, …],
//   hints: [hint, …],
//   captions: [[ms, 'Text'], …],
// }
//
// Keyframe (values that are left out are inherited from the previous one):
//   t     time in ms (ascending, first = 0)
//   e     easing of the segment that ends here: 'cos' (default), 'in', 'out', 'lin'
//   ex    separate easing for the horizontal hip motion (e.g. 'lin' in flight)
//   op    opacity 0…1
//   like  index of an earlier keyframe to inherit from instead of the previous one
//   hip   [x, y]                   or
//   pin   ['ankleN', x, y]         a body point fixed at (x, y); the hip follows
//   tr    torso angle (hip → shoulder), 180 = upright
//   hd    head tilt relative to the torso (+ = chin up when leaning forward)
//   lN/lF near/far leg: [thigh, shin, foot] or { ik: target, bend, foot }
//   aN/aF near/far arm: [upper, forearm]   or { ik: target, bend }
//         null inside an array keeps that angle from the previous keyframe.
//   IK target: [x, y] | ['nape', dx, dy] (relative to a body point)
//              | ['polar', cx, cy, r, angle] (point on a circle, interpolated along the arc)
//   bend: 'fwd' | 'back' | 'up' | 'down' (side the middle joint points to) or ±1
//
// Body points: hip shoulder head nape kneeN ankleN toeN elbowN handN (and …F).

export const VIEW = Object.freeze({ w: 360, h: 240 });
export const GROUND = 222;
export const SEG = Object.freeze({
  torso: 40, neck: 17, headR: 9, thigh: 34, shin: 33, foot: 11, upper: 24, fore: 22,
});
export const FADE_MS = 350;
const HINT_FADE_MS = 180;
const RAD = Math.PI / 180;

export const EASE = Object.freeze({
  lin: (u) => u,
  cos: (u) => (1 - Math.cos(Math.PI * u)) / 2,
  in: (u) => u * u,
  out: (u) => 1 - (1 - u) * (1 - u),
});

export const LIMBS = Object.freeze(['lN', 'lF', 'aN', 'aF']);
const isLeg = (k) => k[0] === 'l';
const BEND = { fwd: [1, 0], back: [-1, 0], up: [0, -1], down: [0, 1] };

// ---------------------------------------------------------------------------
// Geometry

export const dir = (deg) => [Math.sin(deg * RAD), Math.cos(deg * RAD)];
export const angleOf = (dx, dy) => Math.atan2(dx, dy) / RAD;
export function along(p, deg, len) {
  const d = dir(deg);
  return [p[0] + d[0] * len, p[1] + d[1] * len];
}
const lerp = (a, b, u) => a + (b - a) * u;
const lerpP = (a, b, u, ux = u) => [lerp(a[0], b[0], ux), lerp(a[1], b[1], u)];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/** Adds a multiple of 360° to `a` so it is within 180° of `ref`. */
const near = (a, ref) => a + 360 * Math.round((ref - a) / 360);
const r1 = (n) => Math.round(n * 10) / 10;
const r2 = (n) => Math.round(n * 100) / 100;
const samePoint = (a, b) => a[0] === b[0] && a[1] === b[1];

/** All joints of a pose. */
export function bodyPoints(pose) {
  const { hip, tr, hd = 0 } = pose;
  const shoulder = along(hip, tr, SEG.torso);
  const head = along(shoulder, tr + hd, SEG.neck);
  // Where a barbell sits: a bit below the base of the neck, behind the spine.
  const nape = along(along(shoulder, tr + 180, 5), tr + 90, 6);
  const pts = { hip, shoulder, head, nape };
  for (const s of ['N', 'F']) {
    const [th, sh, ft] = pose[`l${s}`];
    const knee = along(hip, th, SEG.thigh);
    const ankle = along(knee, sh, SEG.shin);
    pts[`knee${s}`] = knee;
    pts[`ankle${s}`] = ankle;
    pts[`toe${s}`] = along(ankle, ft, SEG.foot);
    const [up, fo] = pose[`a${s}`];
    const elbow = along(shoulder, up, SEG.upper);
    pts[`elbow${s}`] = elbow;
    pts[`hand${s}`] = along(elbow, fo, SEG.fore);
  }
  return pts;
}

/** 'kneeN' → 'lN', 'handF' → 'aF', 'hip' → null. */
export function limbOfPoint(name) {
  const m = /^(knee|ankle|toe|elbow|hand)([NF])$/.exec(name);
  if (!m) return null;
  return (m[1] === 'elbow' || m[1] === 'hand' ? 'a' : 'l') + m[2];
}

/**
 * Two-bone IK: places a chain root → joint → end (lengths l1, l2) so the end
 * is as close to `target` as possible. `bend` picks which of the two
 * solutions is used. Returns absolute angles a1 (root → joint), a2
 * (joint → end), the joint and end points and whether the target was reached.
 */
export function solveIK(root, target, l1, l2, bend = 'fwd') {
  const dx = target[0] - root[0];
  const dy = target[1] - root[1];
  const d = Math.hypot(dx, dy);
  const lo = Math.abs(l1 - l2) + 1e-6;
  const hi = l1 + l2 - 1e-6;
  const dc = clamp(d, lo, hi);
  const base = d > 1e-9 ? angleOf(dx, dy) : 0;
  const alpha = Math.acos(clamp((l1 * l1 + dc * dc - l2 * l2) / (2 * l1 * dc), -1, 1)) / RAD;
  const end = along(root, base, dc);
  const make = (a1) => {
    const joint = along(root, a1, l1);
    return { a1, a2: angleOf(end[0] - joint[0], end[1] - joint[1]), joint, end };
  };
  let sol;
  if (typeof bend === 'number') {
    sol = make(base + Math.sign(bend) * alpha);
  } else {
    const h = BEND[bend];
    if (!h) throw new Error(`Unbekannte Beugerichtung: ${bend}`);
    const p = make(base + alpha);
    const m = make(base - alpha);
    const score = (s) => (s.joint[0] - root[0]) * h[0] + (s.joint[1] - root[1]) * h[1];
    sol = score(m) > score(p) + 1e-9 ? m : p;
  }
  return { ...sol, reached: d <= l1 + l2 + 1e-6 && d >= Math.abs(l1 - l2) - 1e-6 };
}

// ---------------------------------------------------------------------------
// IK targets

function normTarget(t) {
  if (!Array.isArray(t)) throw new Error(`IK-Ziel muss ein Array sein: ${JSON.stringify(t)}`);
  if (typeof t[0] === 'number') return { kind: 'abs', p: [t[0], t[1]] };
  if (t[0] === 'polar') return { kind: 'polar', c: [t[1], t[2]], r: t[3], a: t[4] };
  return { kind: 'rel', ref: t[0], d: [t[1] ?? 0, t[2] ?? 0] };
}

function targetAbs(tg, pts) {
  if (tg.kind === 'abs') return tg.p;
  if (tg.kind === 'polar') return along(tg.c, tg.a, tg.r);
  const p = pts[tg.ref];
  if (!p) throw new Error(`Unbekannter Bezugspunkt: ${tg.ref}`);
  return [p[0] + tg.d[0], p[1] + tg.d[1]];
}

function lerpTarget(A, B, absA, absB, u) {
  if (A.kind === B.kind) {
    if (A.kind === 'abs') return { kind: 'abs', p: lerpP(A.p, B.p, u) };
    if (A.kind === 'rel' && A.ref === B.ref) return { kind: 'rel', ref: A.ref, d: lerpP(A.d, B.d, u) };
    if (A.kind === 'polar' && samePoint(A.c, B.c)) {
      return { kind: 'polar', c: A.c, r: lerp(A.r, B.r, u), a: lerp(A.a, B.a, u) };
    }
  }
  return { kind: 'abs', p: lerpP(absA, absB, u) };
}

// ---------------------------------------------------------------------------
// Keyframes

function mergeSpec(base, basePose, raw) {
  const spec = {
    t: raw.t,
    e: raw.e ?? 'cos',
    ex: raw.ex ?? null,
    op: raw.op ?? base?.op ?? 1,
    tr: raw.tr ?? base?.tr ?? 180,
    hd: raw.hd ?? base?.hd ?? 0,
    hip: null,
    pin: null,
    limbs: {},
  };
  if (!EASE[spec.e] || (spec.ex && !EASE[spec.ex])) throw new Error(`Unbekannte Easing-Funktion bei t=${raw.t}`);
  if (raw.hip) spec.hip = [raw.hip[0], raw.hip[1]];
  else if (raw.pin) spec.pin = { pt: raw.pin[0], at: [raw.pin[1], raw.pin[2]] };
  else if (base) { spec.hip = base.hip; spec.pin = base.pin; }
  else throw new Error('Der erste Keyframe braucht hip oder pin');

  for (const k of LIMBS) {
    const v = raw[k];
    const prev = base?.limbs[k];
    const prevAng = basePose?.[k];
    if (v == null) {
      spec.limbs[k] = prev ?? { ang: isLeg(k) ? [0, 0, 90] : [0, 10] };
    } else if (Array.isArray(v)) {
      const n = isLeg(k) ? 3 : 2;
      const ang = [];
      for (let j = 0; j < n; j++) {
        const a = v[j] ?? prevAng?.[j];
        if (a == null) throw new Error(`${k}[${j}] fehlt bei t=${raw.t}`);
        ang.push(a);
      }
      spec.limbs[k] = { ang };
    } else if (typeof v === 'object') {
      if (!v.ik && !prev?.ik) throw new Error(`${k} bei t=${raw.t}: ik fehlt`);
      spec.limbs[k] = {
        ik: v.ik ? normTarget(v.ik) : prev.ik,
        bend: v.bend ?? prev?.bend ?? (isLeg(k) ? 'fwd' : 'down'),
        foot: v.foot ?? prev?.foot ?? prevAng?.[2] ?? 90,
      };
    } else {
      throw new Error(`${k} bei t=${raw.t}: ungültiger Wert`);
    }
  }
  return spec;
}

/** Turns a (keyframe or interpolated) spec into concrete angles + hip. */
function resolve(spec) {
  const pose = { hip: [0, 0], tr: spec.tr, hd: spec.hd };
  for (const k of LIMBS) {
    const L = spec.limbs[k];
    pose[k] = L.ang ? L.ang.slice() : (isLeg(k) ? [0, 0, L.foot] : [0, 0]);
  }
  if (spec.pin) {
    const off = bodyPoints(pose)[spec.pin.pt];
    pose.hip = [spec.pin.at[0] - off[0], spec.pin.at[1] - off[1]];
  } else {
    pose.hip = spec.hip.slice();
  }
  const pts = bodyPoints(pose);
  const tgt = {};
  for (const k of LIMBS) {
    const L = spec.limbs[k];
    if (!L.ik) continue;
    const T = targetAbs(L.ik, pts);
    const leg = isLeg(k);
    const s = solveIK(leg ? pose.hip : pts.shoulder, T, leg ? SEG.thigh : SEG.upper, leg ? SEG.shin : SEG.fore, L.bend);
    pose[k] = leg ? [s.a1, s.a2, L.foot] : [s.a1, s.a2];
    tgt[k] = T;
  }
  return { pose, tgt };
}

function validateSpec(spec, i, prevT) {
  if (typeof spec.t !== 'number' || !Number.isFinite(spec.t)) throw new Error(`Keyframe ${i}: t fehlt`);
  if (i === 0 && spec.t !== 0) throw new Error('Der erste Keyframe muss bei t=0 liegen');
  if (i > 0 && !(spec.t > prevT)) throw new Error(`Keyframe ${i}: Zeiten müssen aufsteigen (${prevT} → ${spec.t})`);
  if (spec.pin) {
    const limb = limbOfPoint(spec.pin.pt);
    if (!['hip', 'shoulder', 'head', 'nape'].includes(spec.pin.pt) && !limb) throw new Error(`Unbekannter Pin-Punkt ${spec.pin.pt}`);
    if (limb && spec.limbs[limb].ik) throw new Error(`Keyframe ${i}: ${spec.pin.pt} ist gepinnt, ${limb} darf kein IK nutzen`);
  }
  for (const k of LIMBS) {
    const ik = spec.limbs[k].ik;
    if (ik?.kind === 'rel') {
      const limb = limbOfPoint(ik.ref);
      if (limb && spec.limbs[limb].ik) throw new Error(`Keyframe ${i}: IK-Ziel von ${k} hängt an ${ik.ref} (selbst IK)`);
    }
  }
}

function compileBody(fd) {
  const kfs = [];
  for (const [i, raw] of fd.kf.entries()) {
    const baseIdx = raw.like ?? i - 1;
    if (raw.like != null && !(raw.like >= 0 && raw.like < i)) throw new Error(`Keyframe ${i}: like=${raw.like} ungültig`);
    const base = kfs[baseIdx];
    const spec = mergeSpec(base?.spec, base?.pose, raw);
    validateSpec(spec, i, kfs[i - 1]?.t);
    const { pose, tgt } = resolve(spec);
    kfs.push({ t: spec.t, e: spec.e, ex: spec.ex, op: spec.op, spec, pose, tgt });
  }
  // IK gives angles in (-180°, 180°]. Keep them within 180° of the
  // neighbouring keyframe, so the linear interpolation takes the short way.
  for (let i = 0; i < kfs.length; i++) {
    const ref = i === 0 ? kfs[1] : kfs[i - 1];
    if (!ref) continue;
    for (const k of LIMBS) {
      if (!kfs[i].spec.limbs[k].ik) continue;
      if (i === 0 && ref.spec.limbs[k].ik) continue;
      kfs[i].pose[k] = kfs[i].pose[k].map((a, j) => (j < 2 ? near(a, ref.pose[k][j]) : a));
    }
  }
  return { kind: 'body', pale: Boolean(fd.pale), kfs };
}

function compileFree(fd) {
  const kfs = [];
  for (const [i, raw] of fd.kf.entries()) {
    const prev = kfs[i - 1];
    if (i === 0 && raw.t !== 0) throw new Error('Der erste Keyframe muss bei t=0 liegen');
    if (prev && !(raw.t > prev.t)) throw new Error(`Keyframe ${i}: Zeiten müssen aufsteigen`);
    const e = raw.e ?? 'cos';
    if (!EASE[e]) throw new Error(`Unbekannte Easing-Funktion ${e}`);
    kfs.push({ t: raw.t, e, op: raw.op ?? prev?.op ?? 1, pts: { ...(prev?.pts ?? {}), ...raw.pts } });
  }
  const lines = (fd.free.lines ?? []).map((l) => (Array.isArray(l) ? { p: l } : l));
  return { kind: 'free', pale: Boolean(fd.pale), lines, circles: fd.free.circles ?? [], kfs };
}

function segment(kfs, t) {
  if (t <= kfs[0].t) return [kfs[0], kfs[0], 0, 0];
  for (let i = 1; i < kfs.length; i++) {
    if (t < kfs[i].t) {
      const A = kfs[i - 1];
      const B = kfs[i];
      const u = (t - A.t) / (B.t - A.t);
      return [A, B, EASE[B.e](u), EASE[B.ex ?? B.e](u)];
    }
  }
  const last = kfs[kfs.length - 1];
  return [last, last, 0, 0];
}

/** Pose and opacity of a body figure at time t (ms, within the loop). */
export function bodyAt(fig, t) {
  const [A, B, u, ux] = segment(fig.kfs, t);
  if (A === B) return { pose: A.pose, op: A.op };
  const state = { tr: lerp(A.pose.tr, B.pose.tr, u), hd: lerp(A.pose.hd, B.pose.hd, u), hip: null, pin: null, limbs: {} };
  const pa = A.spec.pin;
  const pb = B.spec.pin;
  if (pa && pb && pa.pt === pb.pt && samePoint(pa.at, pb.at)) state.pin = pa;
  else state.hip = lerpP(A.pose.hip, B.pose.hip, u, ux);
  for (const k of LIMBS) {
    const la = A.spec.limbs[k];
    const lb = B.spec.limbs[k];
    if (la.ik && lb.ik) {
      state.limbs[k] = {
        ik: lerpTarget(la.ik, lb.ik, A.tgt[k], B.tgt[k], u),
        bend: lb.bend,
        foot: isLeg(k) ? lerp(A.pose[k][2], B.pose[k][2], u) : 0,
      };
    } else {
      state.limbs[k] = { ang: A.pose[k].map((a, j) => lerp(a, B.pose[k][j], u)) };
    }
  }
  return { pose: resolve(state).pose, op: lerp(A.op, B.op, u) };
}

function freeAt(fig, t) {
  const [A, B, u] = segment(fig.kfs, t);
  if (A === B) return { pts: A.pts, op: A.op };
  const pts = {};
  for (const [name, p] of Object.entries(B.pts)) pts[name] = lerpP(A.pts[name] ?? p, p, u);
  return { pts, op: lerp(A.op, B.op, u) };
}

function figureAt(fig, t) {
  if (fig.kind === 'free') return freeAt(fig, t);
  const { pose, op } = bodyAt(fig, t);
  return { pose, op, pts: bodyPoints(pose) };
}

/** Named points of figure i at time t (ms within the loop). */
export function figurePoints(c, i, t) {
  return figureAt(c.figures[i], t).pts;
}

// ---------------------------------------------------------------------------
// Compile

/** Validates and precomputes a definition. Throws on authoring errors. */
export function compile(def) {
  const figures = (def.figures ?? []).map((fd) => (fd.free ? compileFree(fd) : compileBody(fd)));
  if (figures.length === 0) throw new Error('Mindestens eine Figur nötig');
  const lastTimes = figures.map((f) => f.kfs[f.kfs.length - 1].t);
  const dur = def.dur ?? Math.max(...lastTimes, 1);
  const captions = (def.captions ?? []).map(([t, text]) => ({ t, text })).sort((a, b) => a.t - b.t);
  const props = (def.props ?? []).map((p) => (p.type === 'disc' ? compileDisc(p) : p));
  const c = { view: def.view ?? 'side', dur, figures, props, hints: def.hints ?? [], captions };
  c.fade = def.fade ?? !loopsCleanly(c);
  c.total = dur + (c.fade ? 2 * FADE_MS : 0);
  return c;
}

function compileDisc(p) {
  const path = p.path.map(([t, x, y, e = 'cos']) => ({ t, p: [x, y], e }));
  if (path.some((s, i) => i > 0 && !(s.t > path[i - 1].t))) throw new Error('Scheibe: Zeiten müssen aufsteigen');
  const stick = p.stick ? { t: p.stick[0], pt: p.stick[1], d: [p.stick[2] ?? 0, p.stick[3] ?? 0], fig: p.fig ?? 0 } : null;
  return { ...p, path, stick };
}

function loopsCleanly(c) {
  for (const [i] of c.figures.entries()) {
    const a = figurePoints(c, i, 0);
    const b = figurePoints(c, i, c.dur);
    for (const [k, p] of Object.entries(a)) {
      if (!b[k] || Math.hypot(p[0] - b[k][0], p[1] - b[k][1]) > 0.5) return false;
    }
    if (Math.abs(figureAt(c.figures[i], 0).op - figureAt(c.figures[i], c.dur).op) > 0.01) return false;
  }
  const figsAt = (t) => c.figures.map((f) => figureAt(f, t));
  for (const p of c.props) {
    if (p.type !== 'disc') continue;
    const a = discPos(p, 0, figsAt(0));
    const b = discPos(p, c.dur, figsAt(c.dur));
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.5) return false;
  }
  return true;
}

function discPos(p, t, figs) {
  const { path, stick } = p;
  const handAt = () => {
    const h = figs[stick.fig].pts[stick.pt];
    return [h[0] + stick.d[0], h[1] + stick.d[1]];
  };
  if (stick && t >= stick.t) return handAt();
  if (t <= path[0].t) return path[0].p;
  for (let i = 1; i < path.length; i++) {
    if (t < path[i].t) {
      const u = EASE[path[i].e]((t - path[i - 1].t) / (path[i].t - path[i - 1].t));
      return lerpP(path[i - 1].p, path[i].p, u);
    }
  }
  const last = path[path.length - 1];
  if (stick && stick.t > last.t) {
    // Glide from the end of the path into the (moving) hand.
    return lerpP(last.p, handAt(), EASE.cos((t - last.t) / (stick.t - last.t)));
  }
  return last.p;
}

// ---------------------------------------------------------------------------
// Frame → shapes

const shape = (key, tag, attrs, cls, text) => ({ key, tag, attrs, cls, text });
const path = (...pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${r1(p[0])} ${r1(p[1])}`).join(' ');

/** Resolves a point spec: 'kneeN' | ['kneeN', dx, dy] | [x, y] | {x, y, dx, dy}. */
function point(spec, pts) {
  const get = (name) => {
    const p = pts[name];
    if (!p) throw new Error(`Unbekannter Punkt: ${name}`);
    return p;
  };
  if (typeof spec === 'string') return get(spec);
  if (Array.isArray(spec)) {
    if (typeof spec[0] === 'number') return spec;
    const p = get(spec[0]);
    return [p[0] + (spec[1] ?? 0), p[1] + (spec[2] ?? 0)];
  }
  const x = typeof spec.x === 'number' ? spec.x : get(spec.x)[0];
  const y = typeof spec.y === 'number' ? spec.y : get(spec.y)[1];
  return [x + (spec.dx ?? 0), y + (spec.dy ?? 0)];
}

function staticProp(p, key) {
  const G = p.y ?? GROUND;
  switch (p.type) {
    case 'box':
    case 'step':
      return [shape(key, 'rect', { x: p.x, y: G - p.h, width: p.w, height: p.h, rx: 2 }, 'a-prop')];
    case 'mat':
      return [shape(key, 'rect', { x: p.x, y: G - (p.h ?? 4), width: p.w, height: p.h ?? 4, rx: 2 }, 'a-prop')];
    case 'bench': {
      const top = G - p.h;
      return [
        shape(`${key}l`, 'path', { d: `M${p.x + 7} ${top + 5}V${G}M${p.x + p.w - 7} ${top + 5}V${G}` }, 'a-prop-line'),
        shape(key, 'rect', { x: p.x, y: top, width: p.w, height: 7, rx: 2.5 }, 'a-prop'),
      ];
    }
    case 'incline': {
      // Seat from x to x + w at height h, backrest rising backwards from the
      // rear end of the seat at `angle` degrees above the horizontal.
      const top = G - p.h;
      const rear = [p.x, top];
      const back = along(rear, 270 - p.angle, p.len);
      const n = dir(-p.angle); // normal to the backrest, pointing down and back
      const th = 7;
      const poly = [rear, back, [back[0] + n[0] * th, back[1] + n[1] * th], [rear[0] + n[0] * th, rear[1] + n[1] * th]];
      return [
        shape(`${key}l`, 'path', { d: `M${p.x + p.w - 6} ${top + 5}V${G}M${p.x + 6} ${top + 5}V${G}M${p.x + 6} ${top + 8}L${r1(back[0] + 4)} ${r1(back[1] + 12)}` }, 'a-prop-line'),
        shape(`${key}b`, 'path', { d: `${path(...poly)}Z` }, 'a-prop'),
        shape(key, 'rect', { x: p.x, y: top, width: p.w, height: th, rx: 2.5 }, 'a-prop'),
      ];
    }
    case 'pullbar':
      return [
        shape(`${key}l`, 'path', { d: `M${p.x} ${p.y}L${p.x - 14} 0` }, 'a-prop-line'),
        shape(key, 'circle', { cx: p.x, cy: p.y, r: 4 }, 'a-bar'),
      ];
    case 'wall':
      return [shape(key, 'rect', { x: p.x, y: 0, width: p.w ?? 10, height: G, rx: 0 }, 'a-prop')];
    case 'disk': // a post seen from above (top view)
      return [shape(key, 'circle', { cx: p.x, cy: p.y, r: p.r ?? 7 }, 'a-prop')];
    case 'post':
      return [shape(key, 'rect', { x: p.x - (p.w ?? 8) / 2, y: G - p.h, width: p.w ?? 8, height: p.h, rx: 2 }, 'a-prop')];
    case 'hurdles':
      return [shape(key, 'path', {
        d: p.xs.map((x) => `M${x - 7} ${G}L${x - 4} ${G - p.h}H${x + 4}L${x + 7} ${G}`).join(''),
      }, 'a-prop-line')];
    case 'target':
      return [shape(key, 'path', {
        d: `M${p.x - 8} ${p.y}a8 8 0 1 0 16 0a8 8 0 1 0 -16 0M${p.x - 3} ${p.y}a3 3 0 1 0 6 0a3 3 0 1 0 -6 0`,
      }, 'a-target')];
    case 'label':
      return [shape(key, 'text', { x: p.x, y: p.y, 'text-anchor': p.anchor ?? 'start' }, 'a-label a-label-static', p.text)];
    default:
      throw new Error(`Unbekanntes Requisit: ${p.type}`);
  }
}

const ATTACHED = new Set(['plate', 'dumbbell', 'landmine', 'band', 'disc']);
function layerOf(p) {
  if (p.layer) return p.layer;
  if (p.type === 'plate') return 'back';
  if (p.type === 'dumbbell') return p.at.endsWith('F') ? 'back' : 'front';
  return 'front';
}

function attachedProp(p, key, figs, t, g) {
  if (p.type === 'disc') {
    const [x, y] = discPos(p, t, figs);
    return [shape(key, 'ellipse', { cx: r1(x), cy: r1(y), rx: 10, ry: 3.4, opacity: r2(g) }, 'a-disc')];
  }
  const f = figs[p.fig ?? 0];
  const op = r2(f.op * g);
  const pts = f.pts;
  const at = point(p.at, pts);
  switch (p.type) {
    case 'plate':
      return [
        shape(key, 'circle', { cx: r1(at[0]), cy: r1(at[1]), r: p.r ?? 18, opacity: op }, 'a-plate'),
        shape(`${key}h`, 'circle', { cx: r1(at[0]), cy: r1(at[1]), r: 3, opacity: op }, 'a-bar'),
      ];
    case 'dumbbell': {
      if (p.end) return [shape(key, 'circle', { cx: r1(at[0]), cy: r1(at[1]), r: 6, opacity: op }, 'a-plate')];
      // Handle perpendicular to the forearm (neutral grip, seen from the side).
      const side = p.at.slice(-1);
      const elbow = pts[`elbow${side}`];
      const fa = angleOf(at[0] - elbow[0], at[1] - elbow[1]) + 90;
      const a = along(at, fa, 9);
      const b = along(at, fa, -9);
      const a2 = along(at, fa, 5.5);
      const b2 = along(at, fa, -5.5);
      return [
        shape(`${key}h`, 'path', { d: path(a, b), opacity: op }, 'a-db-bar'),
        shape(key, 'path', { d: path(a, a2) + path(b2, b), opacity: op }, 'a-db-end'),
      ];
    }
    case 'landmine': {
      const anchor = p.anchor;
      const ang = angleOf(at[0] - anchor[0], at[1] - anchor[1]);
      const dist = Math.hypot(at[0] - anchor[0], at[1] - anchor[1]);
      const end = along(anchor, ang, dist + (p.over ?? 5));
      const pc = along(anchor, ang, dist - 11);
      return [
        shape(key, 'path', { d: path(anchor, end), opacity: op }, 'a-lm-bar'),
        shape(`${key}p`, 'path', { d: path(along(pc, ang + 90, 13), along(pc, ang - 90, 13)), opacity: op }, 'a-lm-plate'),
        shape(`${key}a`, 'circle', { cx: anchor[0], cy: anchor[1], r: 4 }, 'a-bar'),
      ];
    }
    case 'band':
      return [shape(key, 'path', { d: path(p.from, at), opacity: op }, 'a-band')];
    default:
      throw new Error(`Unbekanntes Requisit: ${p.type}`);
  }
}

function figureShapes(fig, f, i, g) {
  const op = r2(f.op * g);
  const base = fig.pale ? 'a-fig a-pale' : 'a-fig';
  const key = `f${i}`;
  if (fig.kind === 'free') {
    return [
      ...fig.lines.map((l, j) => shape(`${key}l${j}`, 'path', { d: path(...l.p.map((n) => f.pts[n])), opacity: op }, l.far ? `${base} a-far` : base)),
      ...fig.circles.map(([n, r], j) => shape(`${key}c${j}`, 'circle', { cx: r1(f.pts[n][0]), cy: r1(f.pts[n][1]), r, opacity: op }, `${base} a-head`)),
    ];
  }
  const p = f.pts;
  return [
    shape(`${key}aF`, 'path', { d: path(p.shoulder, p.elbowF, p.handF), opacity: op }, `${base} a-far`),
    shape(`${key}lF`, 'path', { d: path(p.hip, p.kneeF, p.ankleF, p.toeF), opacity: op }, `${base} a-far`),
    shape(`${key}b`, 'path', { d: path(p.hip, p.shoulder, p.head), opacity: op }, base),
    shape(`${key}h`, 'circle', { cx: r1(p.head[0]), cy: r1(p.head[1]), r: SEG.headR, opacity: op }, `${base} a-head`),
    shape(`${key}lN`, 'path', { d: path(p.hip, p.kneeN, p.ankleN, p.toeN), opacity: op }, base),
    shape(`${key}aN`, 'path', { d: path(p.shoulder, p.elbowN, p.handN), opacity: op }, base),
  ];
}

function hintAlpha(h, t, dur) {
  const [t0, t1] = h.at ?? [0, dur];
  if (t < t0 || t > t1) return 0;
  const fin = t0 <= 0 ? 1 : Math.min(1, (t - t0) / HINT_FADE_MS);
  const fout = t1 >= dur ? 1 : Math.min(1, (t1 - t) / HINT_FADE_MS);
  return Math.min(fin, fout);
}

function hintShapes(h, key, figs, t, c, g) {
  const op = r2(hintAlpha(h, t, c.dur) * (h.static ? 1 : g));
  const pts = figs[h.fig ?? 0].pts;
  switch (h.type) {
    case 'line':
      return [shape(key, 'path', { d: path(point(h.from, pts), point(h.to, pts)), opacity: op }, 'a-hint')];
    case 'arrow': {
      const a = point(h.from, pts);
      const b = point(h.to, pts);
      const ang = angleOf(b[0] - a[0], b[1] - a[1]);
      const head = `${path(along(b, ang + 150, 7), b)}L${r1(along(b, ang - 150, 7)[0])} ${r1(along(b, ang - 150, 7)[1])}`;
      return [shape(key, 'path', { d: `${path(a, b)}${head}`, opacity: op }, 'a-arrow')];
    }
    case 'label': {
      const [x, y] = point(h.p, pts);
      return [shape(key, 'text', { x: r1(x), y: r1(y), 'text-anchor': h.anchor ?? 'start', opacity: op }, 'a-label', h.text)];
    }
    case 'muscle': {
      const a = point(h.a, pts);
      const b = point(h.b, pts);
      const [f0, f1] = h.range ?? [0.15, 0.75];
      return [shape(key, 'path', { d: path(lerpP(a, b, f0), lerpP(a, b, f1)), opacity: op }, 'a-muscle')];
    }
    default:
      throw new Error(`Unbekannter Hinweis: ${h.type}`);
  }
}

export function captionAt(c, t) {
  let text = c.captions[0]?.text ?? '';
  for (const cap of c.captions) if (cap.t <= t) text = cap.text;
  return text;
}

/**
 * Everything to draw at `time` (ms, any value; the loop wraps). Every shape
 * appears in every frame with a stable key (hidden ones have opacity 0), so
 * a renderer can build the elements once and only update attributes.
 * Returns { shapes: [{key, tag, attrs, cls, text}], caption, t }.
 */
export function frame(c, time) {
  let t = ((time % c.total) + c.total) % c.total;
  let g = 1;
  if (c.fade && t > c.dur) {
    const x = t - c.dur;
    if (x < FADE_MS) { g = 1 - x / FADE_MS; t = c.dur; } else { g = (x - FADE_MS) / FADE_MS; t = 0; }
  }
  const figs = c.figures.map((f) => figureAt(f, t));
  const shapes = [];
  if (c.view !== 'top') shapes.push(shape('ground', 'path', { d: `M0 ${GROUND}H${VIEW.w}` }, 'a-ground'));

  const attached = { back: [], front: [] };
  c.props.forEach((p, i) => {
    if (ATTACHED.has(p.type)) attached[layerOf(p)].push([p, `p${i}`]);
    else shapes.push(...staticProp(p, `p${i}`));
  });
  for (const [p, key] of attached.back) shapes.push(...attachedProp(p, key, figs, t, g));
  // Pale figures (partner, opponent) behind the main one.
  const order = c.figures.map((f, i) => i).sort((a, b) => Number(c.figures[b].pale) - Number(c.figures[a].pale));
  for (const i of order) shapes.push(...figureShapes(c.figures[i], figs[i], i, g));
  for (const [p, key] of attached.front) shapes.push(...attachedProp(p, key, figs, t, g));
  c.hints.forEach((h, i) => shapes.push(...hintShapes(h, `h${i}`, figs, t, c, g)));

  return { shapes, caption: captionAt(c, t), t };
}
