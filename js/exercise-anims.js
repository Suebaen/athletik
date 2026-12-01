// Stick-figure animations for the exercises in TrainingPlan.json, keyed by
// exercise id. The format is documented at the top of js/anim.js.
// Side view, figure faces right; 1 unit ≈ 1.3 cm (box 30–40 cm ≈ 28 units).
//
// `frontalArms: true` marks animations whose arm pose is not in the side
// plane (bar grip on the back, forearm support in the side plank). The unit
// test then skips the elbow range check for them.

import { GROUND as G, SEG, along, bodyPoints, solveIK } from './anim.js';

const FOOT = 75; // foot angle when flat on the floor
const TOE = along([0, G - 4], FOOT, SEG.foot); // toe of a flat foot whose ankle is at x = 0
const STAND = 69.5; // hip height above the surface when standing

/**
 * Ankle position for a foot standing on a surface at height `base`: the toe
 * stays where a flat foot at ankle x `ax` has it, so lowering `f` (heel up)
 * rotates the foot around the ball of the foot instead of sliding it.
 */
function planted(ax, f = FOOT, base = G) {
  return along([ax + TOE[0], TOE[1] - (G - base)], f, -SEG.foot);
}
/** Leg spec: foot planted at ankle x `ax` (IK, knee forward). */
const pl = (ax, f = FOOT, base = G) => ({ ik: planted(ax, f, base), bend: 'fwd', foot: f });
/** Both feet planted, far foot slightly behind so it stays visible. */
const feet = (xN, xF = xN - 4, f = FOOT, base = G) => ({ lN: pl(xN, f, base), lF: pl(xF, f, base) });

const ARMS_DOWN = { aN: [6, 14], aF: [-4, 4] };
const ARMS_BACK = { aN: [-65, -50], aF: [-55, -40] };
const ARMS_UP = { aN: [168, 176], aF: [158, 168] };
const ARMS_FWD = { aN: [80, 92], aF: [72, 85] };

/** Hand position of a pose (used to place targets and discs exactly). */
function handOf(pose) {
  return bodyPoints({ hd: 0, lN: [0, 0, 90], lF: [0, 0, 90], aF: [0, 0], ...pose }).handN;
}

// ---------------------------------------------------------------------------
// Running strides (bounds, approaches)

const RUN = {
  dt: [90, 180, 320, 460], // midstance, toe-off, apex, next touchdown (ms after touchdown)
  y: [154, 158, 152, 148], // hip height at touchdown, midstance, toe-off, apex
  tdX: -14, toX: 24, tr: 172,
  swingTD: [-25, -80, -10], swingMS: [20, -95, -35], swingTO: [85, 0, 70],
  stanceAir: [-30, -60, 0], swingAir: [60, 20, 90],
  armFwd: [50, 130], armBack: [-40, -10],
};

/**
 * Keyframes for one stride: touchdown on leg S at ankle x `xs`, midstance,
 * toe-off and the flight apex towards the next touchdown at `xNext`.
 * The arm opposite to the swing leg swings forward.
 */
function stride(S, xs, xNext, t, o = RUN) {
  const W = S === 'N' ? 'F' : 'N';
  const [d1, d2, d3] = o.dt;
  const [yTD, yMS, yTO, yAp] = o.y;
  const hipTO = xs + o.toX;
  const hipNext = xNext + o.tdX;
  return [
    {
      t, e: 'in', ex: 'lin', hip: [xs + o.tdX, yTD], tr: o.tr,
      [`l${S}`]: pl(xs, 70), [`l${W}`]: o.swingTD,
      [`a${W}`]: o.armFwd, [`a${S}`]: o.armBack,
    },
    { t: t + d1, e: 'out', hip: [xs + 2, yMS], [`l${W}`]: o.swingMS, [`a${W}`]: [10, 60], [`a${S}`]: [10, 60] },
    { t: t + d2, e: 'in', hip: [hipTO, yTO], [`l${S}`]: pl(xs, 30), [`l${W}`]: o.swingTO, [`a${S}`]: o.armFwd, [`a${W}`]: o.armBack },
    { t: t + d3, e: 'out', ex: 'lin', hip: [(hipTO + hipNext) / 2, yAp], [`l${S}`]: o.stanceAir, [`l${W}`]: o.swingAir },
  ];
}

// ---------------------------------------------------------------------------
// Jumps

function dropStick() {
  const box = { type: 'box', x: 30, w: 74, h: 28 };
  const top = G - box.h;
  const land = 140; // near ankle after landing
  return {
    props: [box],
    figures: [{
      kf: [
        { t: 0, hip: [77, top - STAND], tr: 180, hd: 0, ...feet(80, 75, FOOT, top), ...ARMS_DOWN },
        { t: 900 },
        // Step: near foot forward over the edge, standing knee gives a little.
        { t: 1500, hip: [83, top - 66], tr: 176, lN: { ik: [106, top - 16], foot: 70 }, aN: [25, 40], aF: [15, 30] },
        // Weight forward, the far heel comes up (the toe stays on the box).
        { t: 1850, hip: [97, top - 60], lN: { ik: [118, top - 8] }, lF: pl(75, 35, top) },
        // Fall, both feet together.
        { t: 2150, e: 'in', hip: [126, G - 69], tr: 172, ...feet(land, land - 4), aN: [50, 70], aF: [40, 60] },
        // Absorb: hips back, chest forward, arms forward.
        { t: 2500, e: 'out', hip: [120, 176], tr: 140, hd: 25, ...ARMS_FWD },
        { t: 5500 },
        { t: 6300, hip: [136, G - STAND], tr: 180, hd: 0, ...ARMS_DOWN },
        { t: 7000 },
      ],
    }],
    hints: [
      { type: 'line', from: { x: 'toeN', y: G }, to: { x: 'toeN', y: 'kneeN', dy: -20 }, at: [2550, 5450] },
      { type: 'label', p: { x: 'toeN', y: 'kneeN', dx: 6, dy: -12 }, text: 'Knie über den Zehen', at: [2550, 5450] },
      { type: 'arrow', from: ['hip', -6, 0], to: ['hip', -30, 0], at: [2550, 5450] },
      { type: 'label', p: ['hip', 6, -18], anchor: 'end', text: 'Hüfte nach hinten', at: [2550, 5450] },
    ],
    captions: [
      [0, '1 · Aufrecht auf die Box stellen'],
      [900, '2 · Runtersteigen, nicht abspringen'],
      [1800, '3 · Fallen lassen'],
      [2100, '4 · Beidbeinig und leise landen'],
      [2500, '5 · Landung halten … 1'],
      [3500, '5 · Landung halten … 2'],
      [4500, '5 · Landung halten … 3'],
      [5500, '6 · Aufrichten'],
    ],
  };
}

function boxJump() {
  const box = { type: 'box', x: 200, w: 80, h: 46 };
  const top = G - box.h;
  return {
    props: [box],
    figures: [{
      kf: [
        { t: 0, hip: [150, G - STAND], tr: 180, hd: 0, ...feet(152, 148), ...ARMS_DOWN },
        { t: 500 },
        // Load: arms back, hips back and down.
        { t: 1100, hip: [140, 180], tr: 135, hd: 25, ...ARMS_BACK },
        // Explosive extension onto the toes, arms swing up.
        { t: 1400, e: 'in', hip: [160, 147], tr: 172, hd: 5, ...feet(152, 148, 30), aN: [150, 165], aF: [140, 158] },
        // In the air: knees pulled up over the box edge.
        { t: 1650, e: 'out', ex: 'lin', hip: [195, 106], tr: 160, lN: [100, -10, 60], lF: [95, -15, 55], aN: [120, 140], aF: [110, 130] },
        // Land deep and quietly on the box.
        { t: 1900, e: 'in', ex: 'lin', hip: [220, 122], tr: 160, ...feet(232, 228, FOOT, top), aN: [70, 85], aF: [60, 78] },
        { t: 2200, e: 'out', hip: [214, 140], tr: 140, hd: 25, ...ARMS_FWD },
        { t: 2600 },
        { t: 3300, hip: [231, top - STAND], tr: 180, hd: 0, ...ARMS_DOWN },
        { t: 3700 },
        // Step down backwards: near foot to the floor, far knee bends on the box.
        { t: 4300, hip: [214, 128], tr: 170, lN: { ik: [186, 186], foot: 60 }, aN: [30, 45], aF: [20, 35] },
        { t: 4900, hip: [204, 158], tr: 165, lN: pl(184) },
        // Far foot lifts off the box and comes down in front of it.
        { t: 5200, hip: [200, 156], lF: { ik: [224, 166], foot: 60 } },
        { t: 5550, hip: [190, 155], lF: { ik: [186, 186], foot: 50 } },
        { t: 5900, hip: [182, G - STAND], tr: 180, lF: pl(180), ...ARMS_DOWN },
        { t: 6300 },
      ],
    }],
    captions: [
      [0, 'Vor die Box stellen'],
      [500, 'Ausholen: Arme zurück, Hüfte runter'],
      [1150, 'Explosiv abspringen'],
      [1450, 'Knie hochziehen'],
      [1850, 'Leise und tief auf der Box landen'],
      [2600, 'Aufrichten'],
      [3700, 'Runtersteigen – nicht runterspringen'],
    ],
  };
}

function pogoHop() {
  const x = 180;
  const onToes = { hip: [x, 146], ...feet(x + 1, x - 3, 30) };
  const kf = [
    { t: 0, hip: [x, G - STAND], tr: 180, hd: 0, ...feet(x + 1, x - 3), aN: [12, 70], aF: [4, 62] },
    { t: 400 },
    { t: 700, ...onToes },
  ];
  // Three hops: short ground contact, ankles stiff, knees almost straight.
  const lift = 15;
  const up = (ax) => {
    const a = planted(ax, 22);
    return { ik: [a[0], a[1] - lift], bend: 'fwd', foot: 22 };
  };
  for (let i = 0, T = 700; i < 3; i++, T += 380) {
    kf.push(
      { t: T + 130, e: 'out', hip: [x, 146 - lift], lN: up(x + 1), lF: up(x - 3), aN: [2, 55], aF: [-6, 48] },
      { t: T + 260, e: 'in', ...onToes, aN: [12, 70], aF: [4, 62] },
      { t: T + 310, e: 'out', hip: [x, 149], ...feet(x + 1, x - 3, 36) },
      { t: T + 380, e: 'in', ...onToes },
    );
  }
  kf.push(
    { t: 2300, hip: [x, G - STAND], ...feet(x + 1, x - 3) },
    { t: 2800 },
  );
  return {
    figures: [{ kf }],
    hints: [{ type: 'label', p: ['ankleN', 14, -4], text: 'Fußgelenk steif', at: [700, 1900] }],
    captions: [
      [0, 'Locker hinstellen'],
      [400, 'Auf die Fußballen'],
      [700, 'Knie fast gestreckt, Fußgelenk steif'],
      [1300, 'Kurze Bodenkontakte – wie ein Flummi'],
      [1950, 'Nach 3 Hüpfern neu ansetzen'],
    ],
  };
}

function broadJump() {
  const land = 250;
  return {
    figures: [{
      kf: [
        { t: 0, hip: [70, G - STAND], tr: 180, hd: 0, ...feet(71, 67), ...ARMS_DOWN },
        { t: 500 },
        { t: 1000, hip: [60, 180], tr: 132, hd: 30, ...ARMS_BACK },
        // Take off forward and up, arms drive forward.
        { t: 1300, e: 'in', hip: [113, 160], tr: 130, hd: 15, ...feet(71, 67, 35), aN: [140, 150], aF: [130, 140] },
        { t: 1600, e: 'out', ex: 'lin', hip: [165, 122], tr: 150, lN: [70, -20, 60], lF: [65, -25, 55], aN: [120, 130], aF: [110, 120] },
        // Legs forward for the landing.
        { t: 1900, e: 'in', ex: 'lin', hip: [210, 150], tr: 140, lN: [55, 30, 100], lF: [50, 25, 95], aN: [75, 90], aF: [65, 80] },
        { t: 2050, e: 'in', ex: 'lin', hip: [224, 172], ...feet(land, land - 4) },
        { t: 2350, e: 'out', hip: [228, 182], tr: 135, hd: 25, ...ARMS_FWD },
        { t: 3600 },
        { t: 4300, hip: [249, G - STAND], tr: 180, hd: 0, ...ARMS_DOWN },
        { t: 4700 },
      ],
    }],
    captions: [
      [0, 'Hüftbreit hinstellen'],
      [500, 'Ausholen: Arme zurück, Hüfte runter'],
      [1050, 'Nach vorn-oben abspringen, Arme nach vorn'],
      [1600, 'Beine nach vorn bringen'],
      [2000, 'Landen und halten'],
      [3600, 'Aufrichten'],
    ],
  };
}

function singleLegBoxJump() {
  const box = { type: 'box', x: 205, w: 70, h: 24 };
  const top = G - box.h;
  const free = [25, -60, 10]; // far leg off the ground, knee bent
  return {
    props: [box],
    figures: [{
      kf: [
        { t: 0, hip: [150, G - STAND], tr: 180, hd: 0, lN: pl(151), lF: free, ...ARMS_DOWN },
        { t: 500 },
        { t: 1100, hip: [140, 174], tr: 140, hd: 25, lF: { ik: [120, 196], bend: 'fwd', foot: 20 }, ...ARMS_BACK },
        { t: 1400, e: 'in', hip: [160, 148], tr: 172, hd: 5, lN: pl(151, 30), lF: { ik: [190, 175], foot: 50 }, aN: [150, 165], aF: [140, 158] },
        { t: 1620, e: 'out', ex: 'lin', hip: [198, 126], tr: 165, lN: [60, -20, 55], lF: [70, -5, 50], aN: [120, 140], aF: [110, 130] },
        // Land on the same leg.
        { t: 1850, e: 'in', ex: 'lin', hip: [224, 140], tr: 160, lN: pl(232, FOOT, top), lF: [60, -80, 0], aN: [70, 85], aF: [60, 78] },
        { t: 2150, e: 'out', hip: [219, 152], tr: 145, hd: 25, ...ARMS_FWD },
        { t: 2900 },
        { t: 3500, hip: [231, top - STAND], tr: 180, hd: 0, lF: free, ...ARMS_DOWN },
        { t: 4000 },
      ],
    }],
    captions: [
      [0, 'Auf einem Bein vor die niedrige Box'],
      [500, 'Ausholen'],
      [1150, 'Einbeinig abspringen'],
      [1800, 'Auf demselben Bein landen'],
      [2150, 'Landung sauber halten'],
      [2900, 'Aufrichten, dann runtersteigen'],
    ],
  };
}

function hurdleHop() {
  const contacts = [55, 140, 212, 284];
  const hurdles = [100, 176, 248];
  const kf = [
    { t: 0, hip: [54, G - STAND], tr: 180, hd: 0, ...feet(55, 51), ...ARMS_DOWN },
    { t: 400 },
    { t: 800, hip: [46, 175], tr: 140, hd: 25, aN: [-50, -40], aF: [-42, -32] },
  ];
  let T = 1050;
  for (let i = 0; i < 3; i++) {
    const x = contacts[i];
    const next = contacts[i + 1];
    kf.push(
      { t: T, e: 'in', hip: [x + 8, 152], tr: 165, hd: 0, ...feet(x, x - 4, 35), aN: [120, 140], aF: [110, 132] },
      { t: T + 200, e: 'out', ex: 'lin', hip: [hurdles[i] - 3, 124], tr: 165, lN: [85, -10, 50], lF: [80, -15, 45], aN: [90, 120], aF: [80, 110] },
      { t: T + 400, e: 'in', ex: 'lin', hip: [next - 10, 160], tr: 160, ...feet(next, next - 4, 65), aN: [40, 70], aF: [30, 60] },
    );
    if (i === 2) {
      kf.push(
        { t: T + 700, e: 'out', hip: [next - 14, 178], tr: 138, hd: 25, ...feet(next, next - 4), ...ARMS_FWD },
        { t: T + 1900 },
        { t: T + 2500, hip: [next - 1, G - STAND], tr: 180, hd: 0, ...ARMS_DOWN },
        { t: T + 2900 },
      );
    } else {
      // Short ground contact, then straight into the next hop.
      kf.push({ t: T + 460, e: 'out', hip: [next - 12, 166], tr: 155, ...feet(next, next - 4, 60) });
      T += 550;
    }
  }
  return {
    props: [{ type: 'hurdles', xs: hurdles, h: 20 }],
    figures: [{ kf }],
    captions: [
      [0, 'Beidbeinig vor die erste Hürde'],
      [800, 'Ausholen'],
      [1050, 'Knie hochziehen'],
      [1450, 'Kurzer Bodenkontakt – sofort weiter'],
      [2550, 'Letzte Landung halten'],
      [3950, 'Aufrichten'],
    ],
  };
}

function bounds() {
  const o = {
    ...RUN,
    dt: [100, 200, 380, 560],
    y: [154, 160, 150, 132],
    tdX: -15, toX: 28, tr: 170,
    swingTO: [95, 5, 70], stanceAir: [-35, -70, 0], swingAir: [65, 25, 95],
    armFwd: [70, 150], armBack: [-50, -10],
  };
  const steps = [['N', 70], ['F', 148], ['N', 226], ['F', 304]];
  const kf = [];
  for (let i = 0; i < 3; i++) kf.push(...stride(steps[i][0], steps[i][1], steps[i + 1][1], i * o.dt[3], o));
  const T = 3 * o.dt[3];
  kf.push(
    // Final touchdown on the far leg, absorb, near foot comes down beside it.
    { t: T, e: 'in', ex: 'lin', hip: [289, 154], tr: 170, lF: pl(304, 70), lN: o.swingTD, aN: o.armFwd, aF: o.armBack },
    { t: T + 200, e: 'out', hip: [302, 168], tr: 160, lN: [50, -70, 20], aN: [40, 70], aF: [20, 50] },
    { t: T + 500, hip: [304, 165], lN: pl(308), lF: pl(304) },
    { t: T + 1000, hip: [306, G - STAND], tr: 180, ...ARMS_DOWN },
    { t: T + 1300 },
  );
  return {
    figures: [{ kf }],
    captions: [
      [0, 'Weite, kraftvolle Sprünge'],
      [500, 'Knie hoch nach vorn'],
      [1000, 'Arme gegengleich zu den Beinen'],
      [1500, 'Abdruckbein ganz strecken'],
      [1700, 'Landen und neu ansetzen'],
    ],
  };
}

function approachJump() {
  const apex = { hip: [170, 108], tr: 182, hd: 15, aN: [178, 180], aF: [155, 165] };
  const hand = handOf(apex);
  const kf = [
    ...stride('N', 62, 111, 0),
    ...stride('F', 111, 160, 460),
    // Penultimate step: long and low, arms swing back.
    { t: 920, e: 'in', ex: 'lin', hip: [143, 160], tr: 168, lN: pl(160, 70), lF: [-25, -70, -5], aN: [-30, -10], aF: [-20, 0] },
    { t: 1080, e: 'out', hip: [152, 172], tr: 150, hd: 10, lF: { ik: [148, 198], foot: 20 }, ...ARMS_BACK },
    // Far foot closes, both feet plant.
    { t: 1220, hip: [150, 182], tr: 140, hd: 20, lN: pl(160), lF: pl(165) },
    { t: 1470, e: 'in', hip: [166, 146], tr: 176, hd: 10, lN: pl(160, 30), lF: pl(165, 30), aN: [120, 145], aF: [112, 140] },
    { t: 1800, e: 'out', ...apex, lN: [4, -4, 30], lF: [0, -6, 28] },
    { t: 1900, e: 'lin', hip: [170.5, 108.5] },
    { t: 2250, e: 'in', hip: [168, 150], tr: 176, hd: 0, ...feet(172, 168, 60), aN: [60, 80], aF: [50, 70] },
    { t: 2550, e: 'out', hip: [160, 175], tr: 145, hd: 20, ...feet(172, 168) },
    { t: 3100, hip: [171, G - STAND], tr: 180, hd: 0, ...ARMS_DOWN },
    { t: 3500 },
  ];
  return {
    props: [{ type: 'target', x: hand[0] + 1, y: hand[1] - 4 }],
    figures: [{ kf }],
    hints: [{ type: 'label', p: [hand[0] + 14, hand[1]], text: 'Ziel berühren', at: [1700, 2100] }],
    captions: [
      [0, '3 Schritte Anlauf'],
      [900, 'Letzter Schritt lang und tief, Arme zurück'],
      [1250, 'Beidbeinig abspringen, Arme hochschwingen'],
      [1650, 'Oben das Ziel berühren'],
      [2200, 'Weich landen'],
    ],
  };
}

function depthJump() {
  const box = { type: 'box', x: 30, w: 74, h: 28 };
  const top = G - box.h;
  return {
    props: [box],
    figures: [{
      kf: [
        { t: 0, hip: [77, top - STAND], tr: 180, hd: 0, ...feet(80, 75, FOOT, top), ...ARMS_DOWN },
        { t: 700 },
        { t: 1200, hip: [83, top - 66], tr: 176, lN: { ik: [106, top - 16], foot: 70 }, aN: [-10, 0], aF: [-15, -5] },
        { t: 1500, hip: [97, top - 60], lN: { ik: [118, top - 8] }, lF: pl(75, 35, top), aN: [-30, -20], aF: [-35, -25] },
        // Contact with almost straight legs …
        { t: 1780, e: 'in', hip: [132, 155], tr: 172, ...feet(138, 134, 65), aN: [-45, -35], aF: [-50, -40] },
        // … only a slight bend …
        { t: 1860, e: 'out', hip: [128, 164], tr: 160, ...feet(138, 134), aN: [10, 30], aF: [0, 20] },
        // … and straight back up.
        { t: 1960, e: 'in', hip: [138, 147], tr: 176, ...feet(138, 134, 30), aN: [100, 125], aF: [92, 118] },
        { t: 2300, e: 'out', hip: [142, 92], tr: 180, hd: 8, lN: [3, -3, 30], lF: [0, -5, 28], aN: [176, 180], aF: [166, 172] },
        { t: 2640, e: 'in', hip: [142, 154], hd: 0, ...feet(146, 142, 60), aN: [60, 80], aF: [50, 70] },
        { t: 2950, e: 'out', hip: [134, 176], tr: 145, hd: 22, ...feet(146, 142), ...ARMS_FWD },
        { t: 3600 },
        { t: 4200, hip: [145, G - STAND], tr: 180, hd: 0, ...ARMS_DOWN },
        { t: 4500 },
      ],
    }],
    hints: [{ type: 'label', p: [160, 200], text: 'kaum beugen, sofort hoch', at: [1700, 2400] }],
    captions: [
      [0, 'Auf die Box stellen (30–40 cm)'],
      [700, 'Runtersteigen, fallen lassen'],
      [1700, 'Kurzer Bodenkontakt …'],
      [1950, '… sofort maximal hoch'],
      [2600, 'Weich landen'],
      [3600, 'Aufrichten'],
    ],
  };
}

function jumpSquat() {
  const ax = 173;
  const top = { hip: [180, G - STAND], tr: 177, hd: 0 };
  return {
    frontalArms: true,
    props: [{ type: 'plate', at: 'nape', r: 14 }],
    figures: [{
      kf: [
        { t: 0, ...top, ...feet(ax, ax - 4), aN: { ik: ['nape', 0, 0], bend: 'down' }, aF: { ik: ['nape', -2, 0], bend: 'down' } },
        { t: 500 },
        { t: 1000, hip: [170, 172], tr: 155, hd: 14 },
        { t: 1250, e: 'in', hip: [178, 147], tr: 177, hd: 0, ...feet(ax, ax - 4, 30) },
        { t: 1550, e: 'out', hip: [178, 114], lN: [2, -2, 35], lF: [0, -4, 32] },
        { t: 1850, e: 'in', hip: [178, 150], ...feet(ax, ax - 4, 60) },
        { t: 2150, e: 'out', hip: [170, 170], tr: 157, hd: 12, ...feet(ax, ax - 4) },
        { t: 2700, ...top },
        { t: 3100 },
      ],
    }],
    captions: [
      [0, 'Leichte Stange auf dem oberen Rücken'],
      [500, 'Kurz in die Knie'],
      [1000, 'Maximal explosiv abspringen'],
      [1800, 'Weich landen'],
      [2400, 'Neu ansetzen'],
    ],
  };
}

// ---------------------------------------------------------------------------
// Strength

function backSquat() {
  const ax = 173; // near ankle; mid-foot ≈ ax + 3
  const top = { hip: [180, G - STAND], tr: 177, hd: 0 };
  const mid = { hip: [166, 182], tr: 152, hd: 14 };
  return {
    frontalArms: true,
    props: [{ type: 'plate', at: 'nape', r: 19 }],
    figures: [{
      kf: [
        { t: 0, ...top, ...feet(ax, ax - 4), aN: { ik: ['nape', 0, 0], bend: 'down' }, aF: { ik: ['nape', -2, 0], bend: 'down' } },
        { t: 600 },
        { t: 1500, ...mid },
        { t: 2200, hip: [158, 194], tr: 140, hd: 22 },
        { t: 2450 },
        { t: 3000, ...mid, e: 'in' },
        { t: 3500, ...top, e: 'out' },
        { t: 4100 },
      ],
    }],
    hints: [
      { type: 'line', from: [ax + 3, G], to: [ax + 3, 44], at: [600, 3500] },
      { type: 'label', p: [ax + 3, 36], anchor: 'middle', text: 'Stange über der Fußmitte', at: [600, 3500] },
    ],
    captions: [
      [0, 'Stange auf dem oberen Rücken, Füße fest'],
      [600, 'Hüfte nach hinten und unten'],
      [1900, 'Volle Tiefe'],
      [2450, 'Kraftvoll hochdrücken'],
      [3500, 'Oben ganz aufrichten'],
    ],
  };
}

function romanianDeadlift() {
  const top = { hip: [182, G - STAND], tr: 180, hd: 0, aN: { ik: [185.5, 158], bend: 'back' }, aF: { ik: [183.5, 158], bend: 'back' } };
  return {
    props: [{ type: 'plate', at: 'handN', r: 19 }],
    figures: [{
      kf: [
        { t: 0, ...top, ...feet(180, 176) },
        { t: 500 },
        // Hips back, knees only slightly bent, back straight, bar along the legs.
        { t: 2200, hip: [156, 160], tr: 96, hd: 12, aN: { ik: [184, 198] }, aF: { ik: [182, 198] } },
        { t: 2500 },
        { t: 3500, ...top },
        { t: 4000 },
      ],
    }],
    hints: [
      { type: 'arrow', from: ['hip', -6, -8], to: ['hip', -30, -8], at: [600, 2400] },
      { type: 'label', p: ['shoulder', 0, -26], anchor: 'middle', text: 'Rücken gerade', at: [1500, 2500] },
    ],
    captions: [
      [0, 'Stange nah an den Beinen, Knie leicht gebeugt'],
      [500, 'Hüfte nach hinten schieben'],
      [1500, 'Rücken gerade, bis etwa Mitte Schienbein'],
      [2500, 'Hüfte nach vorn, aufrichten'],
    ],
  };
}

function bulgarianSplitSquat() {
  const bench = { type: 'bench', x: 70, w: 63, h: 30 };
  const rear = { ik: [131.3, G - bench.h - 4], bend: 'down', foot: -75 }; // top of the foot on the bench
  const top = { hip: [165, 157], tr: 174, hd: 0 };
  return {
    props: [
      bench,
      { type: 'dumbbell', at: 'handN' }, { type: 'dumbbell', at: 'handF' },
      { type: 'label', x: 352, y: 20, anchor: 'end', text: 'pro Bein' },
    ],
    figures: [{
      kf: [
        { t: 0, ...top, lN: pl(191), lF: rear, aN: [3, 3], aF: [-3, -3] },
        { t: 500 },
        // Straight down until the rear knee almost touches the floor.
        { t: 2000, hip: [165, 184], tr: 168, hd: 6 },
        { t: 2300 },
        { t: 3200, ...top },
        { t: 3700 },
      ],
    }],
    hints: [
      { type: 'line', from: { x: 'toeN', y: G }, to: { x: 'toeN', y: 'kneeN', dy: -18 }, at: [1700, 2400] },
      { type: 'label', p: { x: 'toeN', y: 'kneeN', dy: -24 }, anchor: 'middle', text: 'Knie über den Zehen', at: [1700, 2400] },
    ],
    captions: [
      [0, 'Hinterer Fußrücken auf der Bank'],
      [500, 'Gerade nach unten sinken'],
      [1900, 'Hinteres Knie fast am Boden'],
      [2300, 'Über die vordere Ferse hochdrücken'],
      [3200, 'Alle Wiederholungen, dann Bein wechseln'],
    ],
  };
}

function calfRaise({ single = false } = {}) {
  const step = { type: 'step', x: 180, w: single ? 38 : 80, h: 14 };
  const toe = [192, G - step.h - 2];
  const legs = (f) => ({ pin: ['toeN', ...toe], lN: [0, 0, f], lF: single ? [5, -70, -10] : [0.5, 0.5, f] });
  const props = [step];
  let arms = ARMS_DOWN;
  if (single) {
    props.push({ type: 'wall', x: 218 });
    arms = { aN: { ik: [217, 112], bend: 'down' }, aF: [-4, 4] };
  }
  return {
    props,
    figures: [{
      kf: [
        { t: 0, ...legs(110), tr: 180, hd: 0, ...arms },
        { t: 400 },
        { t: 1300, ...legs(28) },
        { t: 2300 },
        { t: 4300, ...legs(110) },
        { t: 4700 },
      ],
    }],
    captions: single
      ? [
        [0, 'Auf einem Bein, Hand an der Wand'],
        [400, 'Ganz hoch auf den Fußballen'],
        [1300, 'Oben 1 s halten'],
        [2300, 'Langsam absenken, dann Bein wechseln'],
      ]
      : [
        [0, 'Fußballen auf der Stufe, Fersen tief'],
        [400, 'Beine gestreckt, ganz hoch'],
        [1300, 'Oben 1 s halten'],
        [2300, 'Langsam absenken'],
      ],
  };
}

function trapBarDeadlift() {
  const ax = 176;
  // High handles: the plates (centre 8 below the hands) stand on the floor.
  const bottom = { hip: [150, 176], tr: 129, hd: 22, aN: { ik: [179, G - 26], bend: 'back' }, aF: { ik: [177, G - 26], bend: 'back' } };
  return {
    props: [{ type: 'plate', at: ['handN', 0, 8], r: 18 }],
    figures: [{
      kf: [
        { t: 0, ...bottom, ...feet(ax, ax - 4) },
        { t: 500 },
        { t: 1100, hip: [178, G - STAND], tr: 180, hd: 0, aN: { ik: [179, 157.5] }, aF: { ik: [177, 157.5] } },
        { t: 1600 },
        { t: 2900, ...bottom },
        { t: 3800 },
      ],
    }],
    hints: [{ type: 'label', p: ['hip', -10, 4], anchor: 'end', text: 'Hüfte ganz strecken', at: [1050, 1650] }],
    captions: [
      [0, 'Griffe auf Fußmitte, Hüfte und Knie gebeugt'],
      [500, 'Explosiv hochdrücken'],
      [1100, 'Oben Hüfte ganz strecken'],
      [1600, 'Kontrolliert absetzen'],
      [2900, 'Alternativ: Hip Thrust'],
    ],
  };
}

function stepUp() {
  const box = { type: 'box', x: 190, w: 80, h: 46 };
  const top = G - box.h;
  const onBox = pl(205, FOOT, top);
  return {
    props: [box],
    figures: [{
      kf: [
        { t: 0, hip: [178, 160], tr: 168, hd: 0, lN: onBox, lF: pl(168), aN: [10, 20], aF: [-5, 5] },
        { t: 500 },
        { t: 1000, hip: [188, 148], tr: 162, lF: pl(168, 30), aN: [30, 60], aF: [-20, -5] },
        // Up through the front leg, swing knee high, opposite arm forward.
        { t: 1500, hip: [207, top - STAND], tr: 178, lF: [95, 0, 60], aN: [70, 150], aF: [-40, -15] },
        { t: 1800 },
        // Down under control: knee lowers, foot goes back past the box edge.
        { t: 2150, hip: [206, 110], tr: 176, lF: [30, -60, 20], aN: [30, 60], aF: [-10, 10] },
        { t: 2550, hip: [200, 125], tr: 172, lF: [-20, -25, 35] },
        { t: 3100, hip: [178, 160], tr: 168, lF: pl(168), aN: [10, 20], aF: [-5, 5] },
        { t: 3500 },
      ],
    }],
    captions: [
      [0, 'Ganzer Fuß auf der hohen Box'],
      [500, 'Über das vordere Bein hochdrücken'],
      [1400, 'Schwungknie hoch wie beim Absprung, Gegenarm mit'],
      [2100, 'Kontrolliert zurück nach unten'],
    ],
  };
}

function pullUp() {
  const bar = [180, 55];
  // Bar slightly in front of the face so the arms stay visible. bend -1 keeps
  // the elbows in front of and below the shoulders all the way up.
  const hang = { hip: [172, 140], tr: 180, hd: 0, lN: [8, -2, 45], lF: [4, -6, 40] };
  return {
    props: [{ type: 'pullbar', x: bar[0], y: bar[1] }],
    figures: [{
      kf: [
        { t: 0, ...hang, aN: { ik: bar, bend: -1 }, aF: { ik: [bar[0] - 2, bar[1]], bend: -1 } },
        { t: 700 },
        // Halfway the body is slightly behind the bar, elbows travel down-forward.
        { t: 1250, hip: [168.5, 114], tr: 192, hd: -8, lN: [16, 2, 45], lF: [12, -2, 40] },
        // Chest to the bar: shoulders at bar height.
        { t: 1800, hip: [176.5, 95.5], tr: 190, hd: -10, lN: [14, 2, 45], lF: [10, -2, 40] },
        { t: 2200 },
        { t: 3000, like: 2 },
        { t: 4000, ...hang },
        { t: 4500 },
      ],
    }],
    captions: [
      [0, 'Aus dem toten Hang starten'],
      [700, 'Brust zur Stange ziehen'],
      [1800, 'Kinn über die Stange'],
      [2200, 'Kontrolliert ganz runter'],
    ],
  };
}

function inclineDbPress() {
  const seat = { type: 'incline', x: 170, w: 34, h: 24, angle: 40, len: 72 };
  const hip = [172, G - seat.h - 7];
  const sh = along(hip, 230, SEG.torso);
  const low = { aN: { ik: [sh[0] + 7, sh[1] - 7], bend: 'down' }, aF: { ik: [sh[0] + 4, sh[1] - 7], bend: 'down' } };
  return {
    props: [seat, { type: 'dumbbell', at: 'handF', end: true }, { type: 'dumbbell', at: 'handN', end: true }],
    figures: [{
      kf: [
        { t: 0, hip, tr: 230, hd: -15, lN: { ik: [212, G - 4], bend: 'up', foot: FOOT }, lF: { ik: [207, G - 4], bend: 'up', foot: FOOT }, ...low },
        { t: 400 },
        { t: 1200, aN: { ik: [sh[0] + 4, sh[1] - 44.5] }, aF: { ik: [sh[0] + 1, sh[1] - 44.5] } },
        { t: 1600 },
        { t: 3600, ...low },
        { t: 3900 },
      ],
    }],
    hints: [{ type: 'line', from: [sh[0] + 5, sh[1] - 12], to: [sh[0] + 5, sh[1] - 62], at: [400, 3600] }],
    captions: [
      [0, 'Hanteln neben der Brust'],
      [400, 'Senkrecht nach oben drücken'],
      [1200, 'Oben kurz halten'],
      [1600, 'Langsam absenken'],
    ],
  };
}

function oneArmRow() {
  const bench = { type: 'bench', x: 120, w: 115, h: 30 };
  const top = G - bench.h;
  return {
    props: [bench, { type: 'dumbbell', at: 'handN' }],
    figures: [{
      kf: [
        {
          t: 0, hip: [150, top - 4 - 34], tr: 95, hd: 15,
          lF: [0, -90, 10], lN: pl(135),
          aF: { ik: [216, top - 4], bend: 'back' }, aN: { ik: [191, 195], bend: -1 }, // elbow back and up
        },
        { t: 400 },
        // Pull the elbow back towards the hip.
        { t: 1200, aN: { ik: [172, 164] } },
        { t: 1600 },
        { t: 2800, aN: { ik: [191, 195] } },
        { t: 3200 },
      ],
    }],
    hints: [{ type: 'arrow', from: ['shoulder', 6, -16], to: ['hip', 26, -16], at: [400, 1600] }],
    captions: [
      [0, 'Knie und Hand auf der Bank, Rücken gerade'],
      [400, 'Ellbogen zur Hüfte ziehen'],
      [1200, 'Oben kurz halten'],
      [1600, 'Langsam ablassen'],
    ],
  };
}

function landminePress() {
  const anchor = [330, G - 2];
  const r = 194;
  const arm = (a) => ({ aN: { ik: ['polar', ...anchor, r, a], bend: 'down' }, aF: { ik: ['polar', ...anchor, r, a - 0.8], bend: 'down' } });
  return {
    props: [{ type: 'landmine', anchor, at: 'handN' }],
    figures: [{
      kf: [
        { t: 0, hip: [150, G - STAND], tr: 174, hd: 0, ...feet(150, 142), ...arm(-121.7) },
        { t: 400 },
        // Up and forward along the arc of the bar.
        { t: 1300, tr: 172, ...arm(-133) },
        { t: 1600 },
        { t: 2800, tr: 174, ...arm(-121.7) },
        { t: 3100 },
      ],
    }],
    captions: [
      [0, 'Stangenende vor der Schulter'],
      [400, 'Nach vorn-oben drücken, entlang des Bogens'],
      [1300, 'Rumpf fest, kein Hohlkreuz'],
      [1600, 'Kontrolliert zurück'],
    ],
  };
}

// ---------------------------------------------------------------------------
// Core / prevention

function pallofPress() {
  // Top view: the athlete faces up (screen top), the band pulls to the left.
  const y = 175; // shoulder line
  const shL = [182, y];
  const shR = [218, y];
  const arms = (hy) => {
    const hL = [197, hy];
    const hR = [203, hy];
    return {
      hands: [200, hy], hL, hR,
      eL: solveIK(shL, hL, 24, 22, 'back').joint,
      eR: solveIK(shR, hR, 24, 22, 'fwd').joint,
    };
  };
  const base = { head: [200, y + 1], shL, shR, footL: [190, y + 14], footR: [210, y + 14], footLt: [190, y + 2], footRt: [210, y + 2] };
  const post = [50, y - 18];
  return {
    view: 'top',
    props: [
      { type: 'disk', x: post[0], y: post[1], r: 8 },
      { type: 'band', from: post, at: 'hands' },
      { type: 'label', x: 8, y: 18, text: 'Ansicht von oben' },
      { type: 'label', x: post[0], y: post[1] + 26, anchor: 'middle', text: 'Band' },
    ],
    figures: [{
      free: {
        lines: [
          { p: ['footL', 'footLt'], far: true }, { p: ['footR', 'footRt'], far: true },
          ['shL', 'shR'], ['shL', 'eL', 'hL'], ['shR', 'eR', 'hR'],
        ],
        circles: [['head', 10]],
      },
      kf: [
        { t: 0, pts: { ...base, ...arms(y - 22) } },
        { t: 500 },
        { t: 1400, pts: arms(y - 45) },
        { t: 3000 },
        { t: 3800, pts: arms(y - 22) },
        { t: 4300 },
      ],
    }],
    hints: [
      { type: 'label', p: [200, y - 72], anchor: 'middle', text: 'nicht zum Band drehen lassen', at: [1400, 3000] },
      { type: 'arrow', from: [200, y - 52], to: [200, y - 76], at: [500, 1400] },
    ],
    captions: [
      [0, 'Seitlich zum Band, Hände an der Brust'],
      [500, 'Arme gerade nach vorn drücken'],
      [1400, '1–2 s halten – nicht zum Band drehen lassen'],
      [3000, 'Langsam zurück zur Brust'],
    ],
  };
}

function deadBug() {
  const hip = [190, G - 10];
  const rest = { lN: [180, 90, 180], lF: [178, 88, 178], aN: [180, 180], aF: [178, 178] };
  return {
    props: [{ type: 'mat', x: 95, w: 200 }],
    figures: [{
      kf: [
        { t: 0, hip, tr: -90, hd: 0, ...rest },
        { t: 500 },
        { t: 1400, aN: [242, 242], lF: [97, 97, 175] },
        { t: 2000 },
        { t: 2900, ...rest },
        { t: 3300 },
        { t: 4200, aF: [242, 242], lN: [97, 97, 175] },
        { t: 4800 },
        { t: 5700, ...rest },
        { t: 6100 },
      ],
    }],
    hints: [{ type: 'label', p: [190, 237], anchor: 'middle', text: 'Unterer Rücken bleibt am Boden', static: true }],
    captions: [
      [0, 'Rückenlage: Arme senkrecht, Knie 90° über der Hüfte'],
      [500, 'Gegengleich Arm und Bein strecken'],
      [2000, 'Langsam zurück'],
      [3300, 'Seite wechseln'],
      [4800, 'Langsam zurück'],
    ],
  };
}

function tibialisRaise() {
  const wall = { type: 'wall', x: 80, w: 10 };
  const ax = 121; // heels ≈ 30–40 cm in front of the wall
  const legs = (f) => ({ lN: { ik: [ax, G - 4], bend: 'fwd', foot: f }, lF: { ik: [ax - 4, G - 4], bend: 'fwd', foot: f } });
  return {
    props: [wall],
    figures: [{
      kf: [
        { t: 0, hip: [96, 157.5], tr: 180, hd: 0, ...legs(FOOT), aN: [8, 16], aF: [2, 8] },
        { t: 400 },
        { t: 1100, ...legs(140) },
        { t: 1600 },
        { t: 3000, ...legs(FOOT) },
        { t: 3400 },
      ],
    }],
    hints: [
      { type: 'muscle', a: ['kneeN', 3, 1], b: ['ankleN', 3, 0], range: [0.12, 0.8], at: [500, 2900] },
      { type: 'label', p: ['kneeN', 14, 8], text: 'Schienbeinmuskel', at: [500, 2900] },
    ],
    captions: [
      [0, 'Rücken an die Wand, Fersen 30–40 cm davor'],
      [400, 'Zehen so hoch wie möglich ziehen'],
      [1100, 'Fersen bleiben am Boden'],
      [1600, 'Langsam absenken'],
    ],
  };
}

function nordicCurl() {
  const knee = [150, G - 8];
  const leg = (th) => ({ lN: [th, -90, -60], lF: [th, -90, -60] });
  const floor = { aN: { ik: [232, G - 6], bend: 'back' }, aF: { ik: [228, G - 6], bend: 'back' } };
  return {
    props: [{ type: 'mat', x: 40, w: 230 }],
    figures: [
      {
        // Partner holds the heels.
        pale: true,
        kf: [{
          t: 0, pin: ['kneeN', 88, G - 8], tr: 110, hd: 20, lN: [10, -90, -60], lF: [10, -90, -60],
          aN: { ik: [118, G - 13], bend: 'back' }, aF: { ik: [116, G - 13], bend: 'back' },
        }],
      },
      {
        kf: [
          { t: 0, pin: ['kneeN', ...knee], tr: 180, hd: 0, ...leg(0), aN: [25, 150], aF: [20, 145] },
          { t: 500 },
          // As slowly as possible, body straight from knee to head.
          { t: 3000, e: 'lin', tr: 130, ...leg(-50), aN: [45, 100], aF: [40, 95] },
          { t: 3400, e: 'in', tr: 108, ...leg(-72), ...floor },
          { t: 3700, e: 'out', tr: 104, ...leg(-76) },
          // Push off with the hands, pull back up with the hamstrings.
          { t: 4200, tr: 120, ...leg(-60) },
          { t: 4500, tr: 130, ...leg(-50), aN: [70, 110], aF: [65, 105] },
          { t: 5800, tr: 180, ...leg(0), aN: [25, 150], aF: [20, 145] },
          { t: 6300 },
        ],
      },
    ],
    hints: [{ type: 'label', p: ['shoulder', 4, -22], text: 'Körper bleibt gerade', fig: 1, at: [900, 3000] }],
    captions: [
      [0, 'Knien, Partner hält die Fersen'],
      [500, 'Körper gerade von Knie bis Kopf'],
      [900, 'So langsam wie möglich nach vorn'],
      [3100, 'Mit den Händen abfangen'],
      [3900, 'Abdrücken und zurück nach oben ziehen'],
    ],
  };
}

function copenhagenPlank() {
  // Seen from the front: the athlete lies on the side, head left.
  const bench = { type: 'bench', x: 250, w: 80, h: 34 };
  const ankle = [284, G - bench.h - 3];
  const support = { aN: { ik: [156, G - 4], bend: 'down' }, aF: [180, 180] };
  return {
    frontalArms: true,
    props: [bench],
    figures: [{
      kf: [
        { t: 0, pin: ['ankleN', ...ankle], tr: -105, hd: 0, lN: [105, 105, 195], lF: [95, 95, 185], ...support },
        { t: 500 },
        // Hips up: one straight line from shoulder to foot.
        { t: 1300, tr: -86.5, lN: [93.5, 93.5, 183.5], lF: [83, 83, 173] },
        { t: 4300 },
        { t: 5000, tr: -105, lN: [105, 105, 195], lF: [95, 95, 185] },
        { t: 5500 },
      ],
    }],
    hints: [
      { type: 'line', from: ['shoulder', 0, -14], to: ['ankleN', 0, -14], at: [1300, 4300] },
      { type: 'label', p: [215, 150], anchor: 'middle', text: '20 s halten', at: [1300, 4300] },
    ],
    captions: [
      [0, 'Unterarm unter der Schulter, oberes Bein auf der Bank'],
      [500, 'Hüfte hochdrücken'],
      [1300, 'Körper gerade – 20 s halten'],
      [4300, 'Absetzen, dann Seite wechseln'],
    ],
  };
}

// ---------------------------------------------------------------------------
// Technique (frisbee)

function timingDrill() {
  const apex = { hip: [204, 106], tr: 182, hd: 15, aN: [176, 180], aF: [160, 170] };
  const hand = handOf(apex);
  return {
    props: [{ type: 'disc', path: [[0, -15, 56], [1500, 100, 40], [2900, hand[0] - 6, hand[1]]], stick: [3450, 'handN', 0, -4] }],
    figures: [{
      kf: [
        // Ready, watching the disc come over the shoulder.
        { t: 0, hip: [150, 158], tr: 168, hd: 28, ...feet(152, 146), aN: [20, 70], aF: [10, 60] },
        { t: 2300 },
        // Late start: two quick steps …
        { t: 2600, hip: [160, 156], tr: 160, hd: 20, lF: pl(146, 35), lN: [60, -20, 60], aF: [60, 120], aN: [-40, -10] },
        { t: 2800, e: 'in', hip: [178, 156], lN: pl(190, 70), lF: { ik: [170, 196], foot: 20 } },
        { t: 2950, hip: [186, 172], tr: 150, lF: pl(196, 70), aN: [-60, -40], aF: [-55, -35] },
        // … jump and catch at the highest point.
        { t: 3150, e: 'in', hip: [196, 146], tr: 175, hd: 10, lN: pl(190, 30), lF: pl(196, 30), aN: [110, 140], aF: [105, 135] },
        { t: 3450, e: 'out', ...apex, lN: [4, -4, 30], lF: [0, -6, 28] },
        { t: 3750, e: 'in', hip: [200, 150], tr: 176, hd: 0, lN: pl(204, 60), lF: pl(200, 60), aN: [60, 150], aF: [40, 110] },
        { t: 4050, e: 'out', hip: [194, 172], tr: 150, hd: 10, lN: pl(204), lF: pl(200) },
        { t: 4600, hip: [205, G - STAND], tr: 180, hd: 0 },
        { t: 5000 },
      ],
    }],
    hints: [{ type: 'label', p: ['head', 0, -18], anchor: 'middle', text: 'warten …', at: [900, 2450] }],
    captions: [
      [0, 'Scheibe kommt hoch und hängend'],
      [1000, 'Warten – nicht zu früh losgehen'],
      [2500, 'Spät starten'],
      [3250, 'Am höchsten Punkt fangen'],
      [3800, 'Landen'],
    ],
  };
}

/** Short approach and one-footed takeoff (near leg), swing knee high. */
function oneFootJump({ reach = false } = {}) {
  const apexArms = reach ? { aN: [172, 176], aF: [120, 140] } : ARMS_UP;
  const apex = { hip: [180, 108], tr: 178, hd: reach ? 22 : 10, ...apexArms };
  return {
    apex,
    kf: [
      ...stride('N', 62, 113, 0),
      ...stride('F', 113, 165, 460),
      // Takeoff foot plants ahead of the hip, body leans back slightly.
      { t: 920, e: 'in', ex: 'lin', hip: [148, 158], tr: 184, lN: pl(165, 72), lF: [-20, -70, 0], aN: [-40, -20], aF: [-25, 10] },
      { t: 1080, e: 'in', hip: [163, 162], tr: 178, lF: [45, -70, 0], aN: [30, 60], aF: [25, 55] },
      { t: 1250, e: 'in', hip: [172, 146], tr: 176, lN: pl(165, 30), lF: [100, 5, 70], aN: [160, 172], aF: [150, 165] },
      { t: 1560, e: 'out', ...apex, lN: [4, -4, 30], lF: [95, 0, 60] },
      { t: 1870, e: 'in', hip: [182, 150], tr: 175, hd: 0, ...feet(186, 182, 60), aN: [60, reach ? 150 : 80], aF: [50, 70] },
      { t: 2150, e: 'out', hip: [176, 170], tr: 150, hd: 15, ...feet(186, 182) },
      { t: 2600, hip: [187, G - STAND], tr: 180, hd: 0, ...(reach ? {} : ARMS_DOWN) },
      { t: 2900 },
    ],
  };
}

function takeoffVariation() {
  const one = oneFootJump();
  const x = 150;
  const kf = [
    ...one.kf,
    { t: 3200, op: 0 },
    // Invisible: move to the standing start of set 2.
    { t: 3260, hip: [x, G - STAND], tr: 180, hd: 0, ...feet(x + 1, x - 3), ...ARMS_DOWN },
    { t: 3560, op: 1 },
    { t: 3900 },
    { t: 4500, hip: [x - 10, 178], tr: 135, hd: 25, ...ARMS_BACK },
    { t: 4750, e: 'in', hip: [x + 2, 146], tr: 176, hd: 5, ...feet(x + 1, x - 3, 30), ...ARMS_UP },
    { t: 5050, e: 'out', hip: [x + 3, 106], tr: 180, lN: [3, -3, 30], lF: [0, -5, 28], aN: [176, 180], aF: [166, 172] },
    { t: 5350, e: 'in', hip: [x + 1, 150], ...feet(x + 1, x - 3, 60), aN: [60, 80], aF: [50, 70] },
    { t: 5650, e: 'out', hip: [x - 7, 172], tr: 150, hd: 15, ...feet(x + 1, x - 3) },
    { t: 6200, hip: [x, G - STAND], tr: 180, hd: 0, ...ARMS_DOWN },
    { t: 6600 },
  ];
  return {
    figures: [{ kf }],
    captions: [
      [0, 'Satz 1 · einbeinig aus kurzem Anlauf'],
      [900, 'Satz 1 · Absprungbein vor, Schwungknie hoch'],
      [1800, 'Satz 1 · landen'],
      [3200, 'Satz 2 · beidbeinig aus dem Stand'],
      [4400, 'Satz 2 · ausholen und explosiv hoch'],
      [5300, 'Satz 2 · landen'],
    ],
  };
}

function highpointCatch() {
  const one = oneFootJump({ reach: true });
  const hand = handOf(one.apex);
  return {
    props: [{ type: 'disc', path: [[0, 390, 60], [900, 300, 40], [1400, hand[0] + 30, hand[1] + 4]], stick: [1560, 'handN', 8, -3] }],
    figures: [{ kf: one.kf }],
    hints: [{ type: 'label', p: [hand[0] + 22, hand[1] + 4], text: 'am Rand greifen', at: [1500, 2000] }],
    captions: [
      [0, 'Kurzer Anlauf'],
      [900, 'Einbeinig abspringen, Knie hoch'],
      [1300, 'Arm ganz strecken, Augen bis in die Hand'],
      [1600, 'Am Rand greifen – kein Pancake'],
      [1950, 'Sicher landen'],
    ],
  };
}

function twoVsDisc() {
  const apex = { hip: [216, 104], tr: 181, hd: 18, aN: [177, 180], aF: [165, 172] };
  const hand = handOf(apex);
  const ready = (x) => ({ hip: [x - 2, 158], tr: 168, hd: 15, ...feet(x, x - 4), aN: [20, 70], aF: [10, 60] });
  return {
    props: [{ type: 'disc', path: [[0, 380, 50], [1500, 300, 34], [2200, hand[0] + 10, hand[1] - 2]], stick: [2350, 'handN', 0, -4], fig: 1 }],
    figures: [
      {
        // Opponent: jumps late and lower.
        pale: true,
        kf: [
          { t: 0, ...ready(156) },
          { t: 1900 },
          { t: 2100, hip: [146, 176], tr: 145, hd: 25, ...ARMS_BACK },
          { t: 2300, e: 'in', hip: [156, 150], tr: 176, ...feet(156, 152, 30), aN: [110, 140], aF: [100, 132] },
          { t: 2550, e: 'out', hip: [157, 118], tr: 180, lN: [3, -3, 30], lF: [0, -5, 28], aN: [172, 178], aF: [160, 170] },
          { t: 2800, e: 'in', hip: [156, 152], ...feet(158, 154, 60), aN: [25, 45], aF: [15, 35] },
          { t: 3100, e: 'out', hip: [150, 170], tr: 150, ...feet(158, 154) },
          { t: 3600, hip: [157, G - STAND], tr: 180, hd: 0, ...ARMS_DOWN },
        ],
      },
      {
        kf: [
          { t: 0, ...ready(120) },
          { t: 900 },
          // Two steps into the spot between the opponent and the landing spot.
          { t: 1150, hip: [130, 156], tr: 160, lF: pl(116, 35), lN: [60, -20, 60], aF: [60, 120], aN: [-40, -10] },
          { t: 1350, e: 'in', ex: 'lin', hip: [152, 156], lN: pl(165, 70), lF: [-30, -70, 0] },
          { t: 1450, e: 'out', hip: [166, 160], lF: [20, -95, -35], aN: [5, 60], aF: [10, 55] },
          { t: 1550, e: 'in', hip: [190, 152], lN: pl(165, 30), lF: [85, 0, 70], aN: [50, 130], aF: [-40, -10] },
          { t: 1700, e: 'in', hip: [200, 165], lF: pl(212, 70), lN: { ik: [196, 196], foot: 20 } },
          { t: 1850, hip: [204, 176], tr: 145, hd: 25, lN: pl(216, 72), aN: [-60, -45], aF: [-50, -35] },
          // Straight up, no contact; catch higher.
          { t: 2050, e: 'in', hip: [214, 146], tr: 178, hd: 10, lN: pl(216, 30), lF: pl(212, 30), aN: [110, 140], aF: [105, 135] },
          { t: 2350, e: 'out', ...apex, lN: [3, -3, 30], lF: [0, -5, 28] },
          { t: 2650, e: 'in', hip: [216, 150], tr: 176, hd: 0, lN: pl(218, 60), lF: pl(214, 60), aN: [60, 150], aF: [40, 110] },
          { t: 2950, e: 'out', hip: [210, 170], tr: 150, hd: 10, lN: pl(218), lF: pl(214) },
          { t: 3500, hip: [219, G - STAND], tr: 180, hd: 0 },
          { t: 3900 },
        ],
      },
    ],
    hints: [
      { type: 'label', p: ['head', 0, -16], anchor: 'middle', text: 'Gegner', fig: 0, at: [0, 1800] },
      { type: 'line', from: [252, G - 6], to: [252, G + 6], static: true },
      { type: 'label', p: [252, 236], anchor: 'middle', text: 'Landepunkt', static: true },
    ],
    captions: [
      [0, 'Zwei Spieler, eine hohe Scheibe'],
      [1000, 'Position zwischen Gegner und Landepunkt'],
      [1850, 'Senkrecht hochspringen – kein Kontakt'],
      [2300, 'Höher fangen'],
      [2700, 'Landen'],
    ],
  };
}

// ---------------------------------------------------------------------------

export const EXERCISE_ANIMS = {
  'drop-stick': dropStick(),
  'box-jump': boxJump(),
  'pogo-hop': pogoHop(),
  'broad-jump': broadJump(),
  'single-leg-box-jump': singleLegBoxJump(),
  'hurdle-hop': hurdleHop(),
  bounds: bounds(),
  'approach-jump': approachJump(),
  'depth-jump': depthJump(),
  'jump-squat': jumpSquat(),
  'back-squat': backSquat(),
  'romanian-deadlift': romanianDeadlift(),
  'bulgarian-split-squat': bulgarianSplitSquat(),
  'calf-raise': calfRaise(),
  'single-leg-calf-raise': calfRaise({ single: true }),
  'trap-bar-deadlift': trapBarDeadlift(),
  'step-up': stepUp(),
  'pull-up': pullUp(),
  'incline-db-press': inclineDbPress(),
  'one-arm-row': oneArmRow(),
  'landmine-press': landminePress(),
  'pallof-press': pallofPress(),
  'dead-bug': deadBug(),
  'tibialis-raise': tibialisRaise(),
  'nordic-curl': nordicCurl(),
  'copenhagen-plank': copenhagenPlank(),
  'timing-drill': timingDrill(),
  'takeoff-variation': takeoffVariation(),
  'highpoint-catch': highpointCatch(),
  'two-vs-disc': twoVsDisc(),
};

export function hasAnim(id) {
  return Object.prototype.hasOwnProperty.call(EXERCISE_ANIMS, id);
}
