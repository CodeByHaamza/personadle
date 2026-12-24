/**
 * profile/year_recap/recap_motion.js — le mouvement de « Ton année ».
 *
 * Tout dépend du seul temps `t` (secondes depuis l'arrivée sur la page) : aucune horloge
 * ni état ici. La même fonction sert donc à l'écran, à l'image fixe (t = STILL) et à la
 * vidéo.
 *
 *   transition  chaque jeu a sa manière d'arriver (rideau, masque, journal, eau…)
 *   FX          le décor vivant, sous les textes
 *   enter       l'entrée d'un élément
 *   landing     l'impact quand le compteur touche son total
 */

import { butterfly, disc, H, halftone, poly, rays, rng, starPts, TAU, W } from "./recap_shapes.js";

/** Instant où tout est posé : c'est l'image qu'on télécharge. */
export const STILL = 3.2;
/** Le compteur atteint son total. */
export const COUNT_END = 1.5;
const WIPE = 0.65;

const clamp = (v) => Math.min(1, Math.max(0, v));
const easeOut = (p) => 1 - (1 - p) ** 4;
const easeInOut = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
/** Dépasse sa cible puis revient : l'élément « claque » en place. */
const back = (p) => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2;

/** Avancement adouci entre `start` et `start + dur`. */
export const progress = (t, start, dur) => easeOut(clamp((t - start) / dur));

/** Entrées propres à chaque jeu. */
export const MOTION = {
  velvet: { kicker: "fade", big: "rise", label: "fade", cell: "rise" },
  p1: { kicker: "drop", big: "pop", label: "rise", cell: "pop" },
  p2: { kicker: "slide", big: "stamp", label: "fade", cell: "stamp" },
  p3: { kicker: "slide", big: "slide", label: "slideRight", cell: "slide" },
  p4: { kicker: "drop", big: "pop", label: "pop", cell: "pop" },
  p5: { kicker: "drop", big: "stamp", label: "slide", cell: "stamp" },
  p5x: { kicker: "glitch", big: "glitch", label: "slideRight", cell: "glitch" },
};

/** Dessine `paint` pendant son entrée ; rien avant, tel quel après. */
export function enter(c, t, start, dur, kind, cx, cy, paint) {
  const p = clamp((t - start) / dur);
  if (p <= 0) return;
  if (p >= 1) {
    paint();
    return;
  }
  const e = easeOut(p);
  c.save();
  switch (kind) {
    case "drop":
      c.translate(0, -420 * (1 - back(p)));
      break;
    case "rise":
      c.globalAlpha *= e;
      c.translate(0, 110 * (1 - e));
      break;
    case "slide":
      c.translate(-1250 * (1 - e), 0);
      break;
    case "slideRight":
      c.translate(1250 * (1 - e), 0);
      break;
    case "pop":
      c.translate(cx, cy);
      c.scale(Math.max(0.01, back(p)), Math.max(0.01, back(p)));
      c.translate(-cx, -cy);
      break;
    case "stamp": {
      const k = 1 + 1.9 * (1 - e);
      c.globalAlpha *= Math.min(1, p * 2.5);
      c.translate(cx, cy);
      c.rotate(0.12 * (1 - e));
      c.scale(k, k);
      c.translate(-cx, -cy);
      break;
    }
    case "glitch": {
      const r = rng(1 + Math.floor(p * 9) * 131);
      r();
      c.globalAlpha *= r() > 0.3 ? 1 : 0.25;
      c.translate((r() - 0.5) * 240 * (1 - p), (r() - 0.5) * 50 * (1 - p));
      break;
    }
    default:
      c.globalAlpha *= e;
  }
  paint();
  c.restore();
}

/** Secousse quand le chiffre tombe, pour les jeux qui frappent. */
export function shake(c, id, t) {
  const amp = { p5: 20, p2: 14, p5x: 16 }[id];
  const d = t - COUNT_END;
  if (!amp || d < 0 || d > 0.4) return;
  const k = amp * (1 - d / 0.4);
  c.translate(Math.sin(d * 95) * k, Math.cos(d * 80) * k * 0.7);
}

// ── Transitions ──────────────────────────────────────────────────────────────

const clipTo = (c, trace, paint) => {
  c.save();
  c.beginPath();
  trace();
  c.clip();
  paint();
  c.restore();
};
const trace = (c, pts) => {
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
};

const TRANSITIONS = {
  /** Le rideau de velours se ferme, puis s'ouvre sur la page. */
  velvet(c, p, paint) {
    const open = p < 0.45 ? 0 : easeInOut((p - 0.45) / 0.55);
    const w = p < 0.45 ? (W / 2) * easeInOut(p / 0.45) : (W / 2) * (1 - open);
    if (p >= 0.45) paint();
    for (const side of [0, 1]) {
      const x0 = side ? W - w : 0;
      for (let i = 0; i < 6; i++) {
        c.fillStyle = i % 2 ? "#16237c" : "#0d1650";
        c.fillRect(x0 + (w / 6) * i, 0, w / 6 + 1, H);
      }
      c.fillStyle = "#e5c568";
      c.fillRect(side ? x0 : w - 12, 0, 12, H);
    }
  },
  /** Le masque : un cercle d'or s'ouvre. */
  p1(c, p, paint) {
    const r = 1200 * easeInOut(p);
    clipTo(c, () => c.arc(540, 800, r, 0, TAU), paint);
    disc(c, 540, 800, r, null, "#ffe7a8", 26 * (1 - p) + 2);
    disc(c, 540, 800, r * 0.9, null, "rgba(217,180,90,.6)", 12 * (1 - p) + 1);
  },
  /** La une du journal arrive en tournoyant. */
  p2(c, p, paint) {
    const e = easeOut(p);
    c.save();
    c.translate(540, 960);
    c.rotate((1 - e) * -9);
    c.scale(Math.max(0.02, e), Math.max(0.02, e));
    c.translate(-540, -960);
    clipTo(c, () => c.rect(0, 0, W, H), paint);
    c.restore();
  },
  /** L'eau monte. */
  p3(c, p, paint) {
    const y = H + 120 - (H + 300) * easeInOut(p);
    const wave = (dy) => {
      const pts = [];
      for (let x = -20; x <= W + 20; x += 40)
        pts.push([x, y + dy + Math.sin(x / 110 + p * 14) * 44]);
      return [...pts, [W + 20, H + 40], [-20, H + 40]];
    };
    poly(c, wave(-70), "rgba(127,233,255,.55)");
    poly(c, wave(-30), "#fff");
    clipTo(c, () => trace(c, wave(0)), paint);
  },
  /** La télé s'allume : une ligne, puis l'image. */
  p4(c, p, paint) {
    c.fillStyle = "#0b0b0b";
    c.fillRect(0, 0, W, H);
    const w = W * easeOut(clamp(p / 0.35));
    const h = Math.max(10, H * easeInOut(clamp((p - 0.35) / 0.5)));
    clipTo(c, () => c.rect(540 - w / 2, 960 - h / 2, w, h), paint);
    const flash = 1 - clamp((p - 0.3) / 0.6);
    c.fillStyle = `rgba(255,255,255,${flash})`;
    c.fillRect(540 - w / 2, 960 - h / 2, w, h);
  },
  /** Trois coups de lame. */
  p5(c, p, paint) {
    const bands = [0, 1, 2].map((i) => {
      const e = easeOut(clamp((p - i * 0.16) / 0.6));
      const x1 = -500 + (W + 1000) * e;
      const y = i * 640;
      return [
        [-500, y - 40 + 160],
        [x1, y - 40 - 60],
        [x1 - 160, y + 660 - 60],
        [-500, y + 660 + 160],
      ];
    });
    for (const b of bands)
      poly(
        c,
        b.map(([x, y]) => [x + 46, y]),
        "#fff"
      );
    for (const b of bands)
      poly(
        c,
        b.map(([x, y]) => [x + 22, y]),
        "#0b0b0b"
      );
    clipTo(c, () => bands.forEach((b) => trace(c, b)), paint);
  },
  /** L'image se reconstruit par blocs, décalée en rouge et cyan. */
  p5x(c, p, paint) {
    const r = rng(41);
    const cells = [];
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 6; x++) if (r() < p * 1.25) cells.push([x * 180, y * 120]);
    clipTo(c, () => cells.forEach(([x, y]) => c.rect(x, y, 180, 120)), paint);
    const f = rng(1 + Math.floor(p * 14) * 37);
    f();
    for (let i = 0; i < 9; i++) {
      c.fillStyle =
        i % 2 ? `rgba(0,229,255,${0.75 * (1 - p)})` : `rgba(255,23,68,${0.75 * (1 - p)})`;
      c.fillRect(f() * W - 200, f() * H, 300 + f() * 500, 14 + f() * 60);
    }
  },
};

export function transition(c, id, t, paint) {
  const p = clamp(t / WIPE);
  if (p >= 1) paint();
  else TRANSITIONS[id](c, p, paint);
}

// ── Impact du compteur ───────────────────────────────────────────────────────

const BURST = {
  velvet: { colors: ["#e5c568", "#fff7da", "#78c8ff"], shape: "star" },
  p1: { colors: ["#ffe7a8", "#d9b45a", "#fff"], shape: "star" },
  p2: { colors: ["#f1e6cc", "#b3121f", "#1c1410"], shape: "paper" },
  p3: { colors: ["#7fe9ff", "#fff", "#19c3f0"], shape: "drop" },
  p4: { colors: ["#e8313a", "#3bb54a", "#1f7fe0", "#fff", "#ff8a00"], shape: "paper" },
  p5: { colors: ["#fff", "#0b0b0b", "#d9001b"], shape: "bigStar" },
  p5x: { colors: ["#ff1744", "#00e5ff", "#f5f5f7"], shape: "bar" },
};

/** Onde de choc et éclats au moment où le chiffre atteint son total. */
export function landing(c, id, t, x, y) {
  const d = (t - COUNT_END) / 1.1;
  if (d <= 0 || d >= 1) return;
  const { colors, shape } = BURST[id];
  c.save();
  c.globalAlpha = 1 - d;
  disc(c, x, y, 120 + 900 * easeOut(d), null, colors[0], 40 * (1 - d) + 1);
  const r = rng(23);
  for (let i = 0; i < 46; i++) {
    const a = r() * TAU;
    const far = (260 + r() * 720) * easeOut(d);
    const size = 12 + r() * 26;
    c.save();
    c.translate(x + Math.cos(a) * far, y + Math.sin(a) * far + 520 * d * d);
    c.rotate(a + d * (r() * 12 - 6));
    const color = colors[i % colors.length];
    if (shape === "drop") disc(c, 0, 0, size * 0.6, color);
    else if (shape === "star") poly(c, starPts(0, 0, size, size * 0.35, 4), color);
    else if (shape === "bigStar")
      poly(c, starPts(0, 0, size * 1.7, size * 0.7), color, "#0b0b0b", 5);
    else {
      c.fillStyle = color;
      if (shape === "bar") c.fillRect(-size * 2, -4, size * 4, 8);
      else c.fillRect(-size, -size * 0.6, size * 2, size * 1.2);
    }
    c.restore();
  }
  c.restore();
}

// ── Décors vivants ───────────────────────────────────────────────────────────

/** Particules sans état : chacune a sa trajectoire, seul `t` la fait avancer. */
function drift(t, n, seed, speed, draw) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x0 = r() * W;
    const y0 = r();
    const v = speed * (0.5 + r());
    const size = r();
    const y = (((y0 * (H + 200) + v * t) % (H + 200)) + H + 200) % (H + 200);
    draw(x0 + Math.sin(t * (0.6 + size) + i) * 34, y - 100, size, i);
  }
}
const flap = (t, i = 0) => 0.45 + 0.55 * Math.abs(Math.sin(t * 5 + i * 1.7));

export const FX = {
  velvet(c, t) {
    drift(t, 44, 7, -95, (x, y, s, i) => {
      c.globalAlpha = 0.35 + 0.6 * Math.abs(Math.sin(t * 2.4 + i));
      poly(c, starPts(x, y, 7 + s * 15, 2 + s * 4, 4), "#e5c568");
    });
    c.globalAlpha = 1;
    for (const [i, x, y, k] of [
      [0, 850, 520, 1.25],
      [1, 200, 1560, 0.85],
      [2, 760, 1690, 0.6],
    ])
      butterfly(
        c,
        x + Math.sin(t * 0.8 + i * 2) * 90,
        y + Math.cos(t * 1.1 + i) * 60,
        k,
        "rgba(120,200,255,.88)",
        Math.sin(t * 0.8 + i) * 0.4,
        flap(t, i)
      );
  },
  p1(c, t) {
    rays(c, 540, 800, 20, "rgba(255,214,120,.09)", t * 0.09);
    drift(t, 30, 13, -70, (x, y, s) => disc(c, x, y, 2 + s * 6, "rgba(255,215,106,.6)"));
    butterfly(
      c,
      830 + Math.sin(t * 0.9) * 70,
      470 + Math.cos(t * 1.3) * 50,
      1.7,
      "#ffd76a",
      0.3 + Math.sin(t) * 0.2,
      flap(t)
    );
  },
  /** La roue du zodiaque tourne sous le journal ; des coupures tombent. */
  p2(c, t, final) {
    if (final) rays(c, 540, 700, 12, "rgba(255,220,170,.09)", t * 0.05);
    c.save();
    c.translate(540, 830);
    c.rotate(t * 0.12 - STILL * 0.12);
    for (const r of [760, 640, 470]) disc(c, 0, 0, r, null, "rgba(255,220,170,.28)", 5);
    c.fillStyle = "rgba(255,220,170,.4)";
    c.strokeStyle = "rgba(255,220,170,.28)";
    c.lineWidth = 5;
    c.font = '84px "Playfair Display", serif';
    c.textAlign = "center";
    c.textBaseline = "middle";
    [..."♈♉♊♋♌♍♎♏♐♑♒♓"].forEach((z, i) => {
      c.save();
      c.rotate((i * TAU) / 12);
      c.fillText(`${z}\uFE0E`, 0, -700);
      c.beginPath();
      c.moveTo(0, -470);
      c.lineTo(0, -640);
      c.stroke();
      c.restore();
    });
    c.restore();
    drift(t, 16, 19, 170, (x, y, s, i) => {
      c.save();
      c.translate(x, y);
      c.rotate(t * (s - 0.5) * 3 + i);
      c.fillStyle = "rgba(241,230,204,.75)";
      c.fillRect(-20 - s * 16, -14, 40 + s * 32, 28);
      c.fillStyle = "rgba(60,40,20,.45)";
      c.fillRect(-14 - s * 10, -4, 28 + s * 20, 4);
      c.restore();
    });
  },
  /** Bulles, ronds dans l'eau, reflets de lune. */
  p3(c, t) {
    c.save();
    c.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      const p = (i / 8 + t * 0.11) % 1;
      c.strokeStyle = `rgba(255,255,255,${0.55 * (1 - p)})`;
      c.beginPath();
      c.ellipse(260, 1720, 40 + p * 640, 10 + p * 165, 0, 0, TAU);
      c.stroke();
    }
    drift(t, 34, 29, -130, (x, y, s) =>
      disc(c, x, y, 4 + s * 15, "rgba(255,255,255,.1)", "rgba(200,245,255,.6)", 3)
    );
    disc(c, 760, 430, 285 + Math.sin(t * 1.6) * 16, null, "rgba(243,255,240,.35)", 10);
    c.restore();
  },
  p4(c, t) {
    rays(c, 540, 860, 18, "rgba(255,166,0,.38)", t * 0.14);
    for (const [x, y, r, i] of [
      [60, 180, 230, 0],
      [1010, 1640, 300, 1],
    ]) {
      const k = 1 + Math.sin(t * 2.6 + i * 2) * 0.06;
      disc(c, x, y, r * k, null, "#fff", 50);
      disc(c, x, y, r * 0.57 * k, "#ff8a00");
    }
  },
  /** L'éclat noir bat, les étoiles tournent. */
  p5(c, t, final) {
    rays(c, 540, final ? 700 : 880, 14, "#a80014", 0.1 + t * 0.12);
    if (final) {
      poly(c, starPts(960, 1000, 100, 42, 5, t * 0.7), "#fff", "#0b0b0b", 14);
      return;
    }
    halftone(c, 1180, 1940, "#0b0b0b");
    halftone(c, -20, 420, "#0b0b0b", true);
    const k = 1 + Math.sin(t * 5.2) * 0.018;
    const rot = 0.2 + Math.sin(t * 1.3) * 0.035;
    poly(c, starPts(540, 880, 860 * k, 520, 11, rot), "#0b0b0b");
    poly(c, starPts(540, 880, 780 * k, 480, 11, rot), "#fff");
    poly(c, starPts(540, 880, 740 * k, 456, 11, rot), "#0b0b0b");
    poly(c, starPts(140, 1640, 130, 54, 5, -1.2 + (t - STILL) * 0.8), "#fff", "#0b0b0b", 14);
    poly(c, starPts(950, 250, 110, 46, 5, -1.9 - (t - STILL) * 0.6), "#0b0b0b", "#fff", 12);
  },
  /** Le métro passe, le signal saute. */
  p5x(c, t) {
    drift(t, 14, 31, 0, (x, y, s, i) => {
      const dx = ((x + t * (500 + s * 900)) % (W + 500)) - 400;
      c.fillStyle = i % 2 ? "rgba(0,229,255,.35)" : "rgba(255,23,68,.35)";
      c.fillRect(dx, y, 160 + s * 240, 5);
    });
    const x = ((t * 460) % (W + 360)) - 240;
    c.fillStyle = "#f5f5f7";
    for (let i = 0; i < 3; i++) {
      const wx = x - i * 74;
      c.fillRect(wx, (wx < 420 ? 1730 : wx > 520 ? 1790 : 1730 + (wx - 420) * 0.6) - 9, 62, 18);
    }
    const beat = t % 1.7;
    if (beat < 0.12) {
      const y = 200 + ((Math.floor(t / 1.7) * 613) % 1400);
      c.fillStyle = "rgba(0,229,255,.28)";
      c.fillRect(0, y, W, 90);
      c.fillStyle = "rgba(255,23,68,.28)";
      c.fillRect(0, y + 60, W, 40);
    }
  },
};
