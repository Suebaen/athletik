import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  compile, frame, figurePoints, bodyAt, bodyPoints, solveIK, captionAt, SEG, VIEW, GROUND,
} from '../js/anim.js';
import { EXERCISE_ANIMS, hasAnim } from '../js/exercise-anims.js';

const plan = JSON.parse(readFileSync(new URL('../TrainingPlan.json', import.meta.url), 'utf8'));

function planExerciseIds(node, out = new Set()) {
  if (Array.isArray(node)) node.forEach((n) => planExerciseIds(n, out));
  else if (node && typeof node === 'object') {
    if (typeof node.id === 'string' && typeof node.category === 'string') out.add(node.id);
    Object.values(node).forEach((v) => planExerciseIds(v, out));
  }
  return out;
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const close = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b} ${msg ?? ''}`);
/** Angle difference normalised to (-180°, 180°]. */
const rel = (a) => { const n = ((a % 360) + 360) % 360; return n > 180 ? n - 360 : n; };

const compiled = Object.fromEntries(Object.entries(EXERCISE_ANIMS).map(([id, def]) => [id, compile(def)]));
const STEP = 20; // ms between sampled frames

/** Calls fn(t) for every sampled time in the loop of c. */
function eachTime(c, fn) {
  for (let t = 0; t <= c.dur; t += STEP) fn(t);
}

test('every exercise in TrainingPlan.json has an animation', () => {
  const ids = planExerciseIds(plan.phases);
  assert.equal(ids.size, 30);
  const missing = [...ids].filter((id) => !hasAnim(id));
  assert.deepEqual(missing, []);
  assert.equal(hasAnim('gibt-es-nicht'), false);
  assert.equal(hasAnim('constructor'), false);
});

test('keyframe times start at 0 and ascend', () => {
  for (const [id, def] of Object.entries(EXERCISE_ANIMS)) {
    for (const fig of def.figures) {
      assert.equal(fig.kf[0].t, 0, id);
      fig.kf.forEach((k, i) => { if (i > 0) assert.ok(k.t > fig.kf[i - 1].t, `${id}: keyframe ${i} at ${k.t}`); });
    }
    for (const p of def.props ?? []) {
      if (p.type !== 'disc') continue;
      p.path.forEach((s, i) => { if (i > 0) assert.ok(s[0] > p.path[i - 1][0], `${id}: disc path`); });
    }
  }
});

test('compile rejects broken definitions', () => {
  const kf = (t) => ({ t, hip: [100, 150], lN: [0, 0, 90], lF: [0, 0, 90], aN: [0, 0], aF: [0, 0] });
  assert.throws(() => compile({ figures: [{ kf: [kf(0), kf(500), kf(400)] }] }), /aufsteigen/);
  assert.throws(() => compile({ figures: [{ kf: [kf(100)] }] }), /t=0/);
  assert.throws(() => compile({ figures: [{ kf: [{ t: 0 }] }] }), /hip oder pin/);
  assert.throws(() => compile({ figures: [{ kf: [{ ...kf(0), e: 'wobble' }] }] }), /Easing/);
  assert.throws(() => compile({ figures: [{ kf: [{ ...kf(0), pin: ['ankleN', 0, 0], hip: undefined, lN: { ik: [0, 0] } }] }] }), /IK/);
  assert.throws(() => compile({ figures: [] }), /Figur/);
});

test('every caption list is German text and starts at 0', () => {
  for (const [id, def] of Object.entries(EXERCISE_ANIMS)) {
    assert.ok(def.captions.length >= 2, id);
    assert.equal(def.captions[0][0], 0, id);
    for (const [, text] of def.captions) assert.ok(typeof text === 'string' && text.length > 3, id);
  }
});

test('limb lengths stay the same in every frame', () => {
  const pairs = [
    ['hip', 'shoulder', SEG.torso], ['shoulder', 'head', SEG.neck],
    ['hip', 'kneeN', SEG.thigh], ['kneeN', 'ankleN', SEG.shin], ['ankleN', 'toeN', SEG.foot],
    ['hip', 'kneeF', SEG.thigh], ['kneeF', 'ankleF', SEG.shin], ['ankleF', 'toeF', SEG.foot],
    ['shoulder', 'elbowN', SEG.upper], ['elbowN', 'handN', SEG.fore],
    ['shoulder', 'elbowF', SEG.upper], ['elbowF', 'handF', SEG.fore],
  ];
  for (const [id, c] of Object.entries(compiled)) {
    c.figures.forEach((fig, i) => {
      if (fig.kind !== 'body') return;
      eachTime(c, (t) => {
        const p = figurePoints(c, i, t);
        for (const [a, b, len] of pairs) close(dist(p[a], p[b]), len, 1e-6, `${id} ${a}-${b} @${t}`);
      });
    });
  }
});

test('all coordinates are finite and inside the viewBox', () => {
  const inside = (x, y) => x >= -6 && x <= VIEW.w + 6 && y >= -6 && y <= VIEW.h + 4;
  for (const [id, c] of Object.entries(compiled)) {
    eachTime(c, (t) => {
      c.figures.forEach((fig, i) => {
        const op = fig.kind === 'body' ? bodyAt(fig, t).op : 1;
        if (op < 0.05) return;
        for (const [k, [x, y]] of Object.entries(figurePoints(c, i, t))) {
          assert.ok(Number.isFinite(x) && Number.isFinite(y), `${id} ${k} @${t}`);
          assert.ok(inside(x, y), `${id} f${i} ${k} (${x.toFixed(1)}, ${y.toFixed(1)}) @${t}`);
        }
      });
      for (const s of frame(c, t).shapes) {
        for (const [k, v] of Object.entries(s.attrs)) {
          if (k === 'd') {
            assert.ok(!/NaN|Infinity/.test(v), `${id} ${s.key} d @${t}`);
          } else if (['cx', 'cy', 'x', 'y', 'opacity'].includes(k)) {
            assert.ok(Number.isFinite(Number(v)), `${id} ${s.key}.${k}=${v} @${t}`);
          }
        }
        if (s.tag === 'ellipse' && Number(s.attrs.opacity) > 0.05) {
          assert.ok(Number(s.attrs.cx) <= VIEW.w + 40 && Number(s.attrs.cx) >= -40, `${id} disc @${t}`);
        }
      }
    });
  }
});

test('labels fit inside the viewBox (estimated text width)', () => {
  const charW = 13 * 0.56; // .a-label is 13px bold; average glyph ≈ 0.56 em
  for (const [id, c] of Object.entries(compiled)) {
    eachTime(c, (t) => {
      for (const s of frame(c, t).shapes) {
        if (s.tag !== 'text' || Number(s.attrs.opacity ?? 1) < 0.05) continue;
        const w = s.text.length * charW;
        const x = Number(s.attrs.x);
        const anchor = s.attrs['text-anchor'];
        const x0 = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x;
        assert.ok(x0 >= 0 && x0 + w <= VIEW.w, `${id} „${s.text}“ spans ${x0.toFixed(0)}…${(x0 + w).toFixed(0)} @${t}`);
        assert.ok(Number(s.attrs.y) >= 12 && Number(s.attrs.y) <= VIEW.h, `${id} „${s.text}“ y @${t}`);
      }
    });
  }
});

test('frames have stable shape keys (renderer builds them once)', () => {
  for (const [id, c] of Object.entries(compiled)) {
    const keys = frame(c, 0).shapes.map((s) => s.key);
    assert.equal(new Set(keys).size, keys.length, `${id}: duplicate keys`);
    for (const t of [c.total * 0.25, c.total * 0.5, c.total * 0.9, c.total + 10, -50]) {
      const f = frame(c, t);
      assert.deepEqual(f.shapes.map((s) => s.key), keys, `${id} @${t}`);
      assert.equal(typeof f.caption, 'string');
    }
  }
});

test('anatomy: knees and elbows never bend the wrong way, nothing sinks into the floor', () => {
  for (const [id, c] of Object.entries(compiled)) {
    const def = EXERCISE_ANIMS[id];
    c.figures.forEach((fig, i) => {
      if (fig.kind !== 'body') return;
      eachTime(c, (t) => {
        const { pose, op } = bodyAt(fig, t);
        for (const s of ['N', 'F']) {
          const [th, sh, ft] = pose[`l${s}`];
          const knee = rel(sh - th); // 0 = straight, negative = flexed
          assert.ok(knee <= 5 && knee >= -165, `${id} knee${s} ${knee.toFixed(0)}° @${t}`);
          const ankle = rel(ft - sh); // 90 = neutral
          assert.ok(ankle >= 15 && ankle <= 140, `${id} ankle${s} ${ankle.toFixed(0)}° @${t}`);
          const hip = ((pose.tr - th) % 360 + 360) % 360; // 180 = straight
          assert.ok(hip >= 25 && hip <= 220, `${id} hip${s} ${hip.toFixed(0)}° @${t}`);
          if (!def.frontalArms) {
            const [up, fo] = pose[`a${s}`];
            const elbow = rel(fo - up); // 0 = straight, positive = flexed
            assert.ok(elbow >= -5 && elbow <= 165, `${id} elbow${s} ${elbow.toFixed(0)}° @${t}`);
          }
        }
        if (op < 0.05) return;
        for (const [k, p] of Object.entries(bodyPoints(pose))) {
          assert.ok(p[1] <= GROUND + 0.5, `${id} f${i} ${k} below the floor (${p[1].toFixed(1)}) @${t}`);
        }
      });
    });
  }
});

test('limbs never swing implausibly fast', () => {
  for (const [id, c] of Object.entries(compiled)) {
    c.figures.forEach((fig) => {
      if (fig.kind !== 'body') return;
      let prev = null;
      for (let t = 0; t <= c.dur; t += 16) {
        const { pose } = bodyAt(fig, t);
        if (prev) {
          for (const k of ['lN', 'lF', 'aN', 'aF']) {
            for (const j of [0, 1]) {
              const d = Math.abs(rel(pose[k][j] - prev[k][j]));
              assert.ok(d <= 32, `${id} ${k}[${j}] turns ${d.toFixed(0)}° in one frame @${t}`);
            }
          }
        }
        prev = pose;
      }
    });
  }
});

test('planted feet do not slide', () => {
  const still = (id, name, t0, t1) => {
    const c = compiled[id];
    const at = (t) => figurePoints(c, 0, t)[name];
    const ref = at(t0);
    for (let t = t0; t <= t1; t += STEP) assert.ok(dist(at(t), ref) < 0.6, `${id} ${name} moved @${t}`);
  };
  still('back-squat', 'ankleN', 0, 4100);
  still('back-squat', 'toeF', 0, 4100);
  still('calf-raise', 'toeN', 0, 4700); // pinned: heel rises around the ball of the foot
  still('nordic-curl', 'kneeN', 0, 6300); // pinned knee
  still('drop-stick', 'ankleN', 2150, 5500); // landing hold
  still('bulgarian-split-squat', 'ankleF', 0, 3700); // rear foot on the bench
  still('tibialis-raise', 'ankleN', 0, 3400); // heels stay down
  still('pull-up', 'handN', 0, 4500); // hands on the bar
});

test('solveIK reaches reachable targets and picks the requested side', () => {
  const root = [0, 0];
  for (const target of [[30, 40], [-20, 30], [10, -45], [44, 5], [3, 3]]) {
    const s = solveIK(root, target, 34, 33, 'fwd');
    assert.ok(s.reached);
    close(dist(s.end, target), 0, 1e-6, `end ${target}`);
    close(dist(root, s.joint), 34, 1e-9);
    close(dist(s.joint, s.end), 33, 1e-9);
  }
  // Knee forward for a leg pointing down.
  assert.ok(solveIK([0, 0], [0, 50], 34, 33, 'fwd').joint[0] > 0);
  assert.ok(solveIK([0, 0], [0, 50], 34, 33, 'back').joint[0] < 0);
  assert.ok(solveIK([0, 0], [40, 0], 24, 22, 'down').joint[1] > 0);
  // ±1 chooses the side explicitly.
  const a = solveIK([0, 0], [0, 40], 24, 22, 1);
  const b = solveIK([0, 0], [0, 40], 24, 22, -1);
  assert.ok(a.joint[0] * b.joint[0] < 0);
});

test('every IK target in the definitions is reachable at its keyframe', () => {
  for (const [id, c] of Object.entries(compiled)) {
    c.figures.forEach((fig, i) => {
      if (fig.kind !== 'body') return;
      for (const k of fig.kfs) {
        const p = bodyPoints(k.pose);
        for (const [limb, target] of Object.entries(k.tgt)) {
          const end = p[limb[0] === 'l' ? `ankle${limb[1]}` : `hand${limb[1]}`];
          assert.ok(dist(end, target) < 0.05, `${id} f${i} ${limb} @${k.t} misses by ${dist(end, target).toFixed(2)}`);
        }
      }
    });
  }
});

test('solveIK stretches towards unreachable targets', () => {
  const s = solveIK([0, 0], [0, 100], 34, 33, 'fwd');
  assert.equal(s.reached, false);
  close(s.end[0], 0, 1e-6);
  close(s.end[1], 67, 1e-4);
  const n = solveIK([0, 0], [0, 0.5], 34, 33, 'fwd'); // closer than |l1 - l2|
  assert.equal(n.reached, false);
  assert.ok(Number.isFinite(n.a1) && Number.isFinite(n.a2));
});

test('IK legs keep the feet on their targets while the hip moves', () => {
  const c = compile({
    figures: [{
      kf: [
        { t: 0, hip: [100, 153], lN: { ik: [104, 218] }, lF: { ik: [99, 218] }, aN: [0, 0], aF: [0, 0] },
        { t: 1000, hip: [85, 190], tr: 140 },
      ],
    }],
  });
  for (let t = 0; t <= 1000; t += 50) {
    const p = figurePoints(c, 0, t);
    close(dist(p.ankleN, [104, 218]), 0, 1e-6, `@${t}`);
    assert.ok(p.kneeN[0] > 100, 'knee forward');
  }
});

test('angles interpolate linearly, not along the shortest way', () => {
  const c = compile({
    figures: [{
      kf: [
        { t: 0, hip: [100, 100], lN: [0, 0, 90], lF: [0, 0, 90], aN: [180, 180], aF: [0, 0] },
        { t: 1000, aN: [242, 242] },
      ],
    }],
  });
  // Halfway: 211°, i.e. up and backwards – not swinging forward through 90°.
  close(bodyAt(c.figures[0], 500).pose.aN[0], 211, 1e-6);
  const hand = figurePoints(c, 0, 500).handN;
  assert.ok(hand[0] < 100 && hand[1] < 60);
});

test('loops that end elsewhere fade out and back in', () => {
  const c = compiled['drop-stick'];
  assert.equal(c.fade, true);
  assert.equal(c.total, c.dur + 700);
  const op = (t) => Number(frame(c, t).shapes.find((s) => s.key === 'f0b').attrs.opacity);
  assert.equal(op(1000), 1);
  close(op(c.dur + 175), 0.5, 0.02);
  close(op(c.dur + 350 + 175), 0.5, 0.02);
  assert.equal(frame(c, c.dur + 500).caption, captionAt(c, 0));
  assert.equal(compiled['back-squat'].fade, false); // ends where it starts
});

test('captions follow the time', () => {
  const c = compiled['drop-stick'];
  assert.equal(captionAt(c, 0), '1 · Aufrecht auf die Box stellen');
  assert.equal(captionAt(c, 950), '2 · Runtersteigen, nicht abspringen');
  assert.equal(captionAt(c, 4000), '5 · Landung halten … 2');
});

test('hints are only visible inside their time window', () => {
  const c = compiled['drop-stick'];
  const hint = (t) => Number(frame(c, t).shapes.find((s) => s.key === 'h1').attrs.opacity);
  assert.equal(hint(1000), 0);
  assert.equal(hint(4000), 1);
  assert.equal(frame(c, 4000).shapes.find((s) => s.key === 'h1').text, 'Knie über den Zehen');
});

test('the frisbee sticks to the catching hand', () => {
  for (const id of ['timing-drill', 'highpoint-catch', 'two-vs-disc']) {
    const c = compiled[id];
    const disc = c.props.find((p) => p.type === 'disc');
    const t = disc.stick.t + 200;
    const hand = figurePoints(c, disc.stick.fig, t)[disc.stick.pt];
    const e = frame(c, t).shapes.find((s) => s.tag === 'ellipse');
    close(Number(e.attrs.cx), hand[0] + disc.stick.d[0], 0.11, id);
    close(Number(e.attrs.cy), hand[1] + disc.stick.d[1], 0.11, id);
  }
});
