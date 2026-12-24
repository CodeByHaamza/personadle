/**
 * profile/year_recap/recap_draw.js — les pages de « Ton année », peintes dans un canvas
 * 1080×1920. Un style par jeu : le décor, l'étiquette, le gros chiffre et les cases.
 *
 * Chaque style se peint en couches : bg (fixe) → recap_motion.js FX (vivant) → mid (fixe) →
 * les textes, qui entrent l'un après l'autre. Sans `time`, tout est posé : c'est l'image.
 *
 * Canvas et non html2canvas (comme la carte de profil) : ce qui est affiché EST l'image
 * partagée, sans seconde mise en page ni dépendance chargée depuis un CDN.
 */

import { disc, gradient, H, halftone, poly, rng, starPts, TAU, W } from "./recap_shapes.js";
import {
  COUNT_END,
  enter,
  FX,
  landing,
  MOTION,
  progress,
  shake,
  STILL,
  transition,
} from "./recap_motion.js";

export { H, W };

/** Coupe un texte en lignes qui tiennent dans `max`. */
export function wrapText(c, text, max) {
  const lines = [];
  let line = "";
  // Un nombre reste collé au mot d'avant : « rang 7 » ne se coupe pas
  const words = String(text).replace(/ (?=\d+$)/, "\u00a0");
  for (const word of words.split(/[ \n]+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && c.measureText(next).width > max) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

const _fits = new Map();
/** Taille et lignes qui font tenir un texte. Mémorisé : l'animation redessine sans cesse. */
function fitText(c, str, font, size, max, maxLines) {
  const key = [str, font, size, max, maxLines].join("|");
  if (!_fits.has(key)) {
    let s = size;
    let lines;
    do {
      c.font = font.replace("{}", String(s));
      lines = wrapText(c, str, max);
      if (lines.length <= maxLines && lines.every((l) => c.measureText(l).width <= max)) break;
      s -= 4;
    } while (s > 24);
    _fits.set(key, { s, lines });
  }
  const hit = _fits.get(key);
  return { s: hit.s, lines: [...hit.lines] };
}

/**
 * Texte centré, réduit jusqu'à tenir en `maxLines`. Rend la hauteur occupée.
 * `font` : la police sans la taille — « 900 {}px Oswald ».
 */
function text(
  c,
  str,
  x,
  y,
  {
    font,
    size,
    max = 900,
    maxLines = 2,
    fill,
    stroke,
    lw = 14,
    shadow,
    lh = 1.12,
    rot = 0,
    fit = str,
  }
) {
  if (!str) return 0;
  // `fit` : le texte qui donne la taille. Un compteur qui défile garde celle de son total.
  const { s, lines } = fitText(c, fit, font, size, max, maxLines);
  if (fit !== str) lines.splice(0, lines.length, str);
  c.font = font.replace("{}", String(s));
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  c.lineJoin = "round";
  const top = -((lines.length - 1) * s * lh) / 2 + s * 0.35;
  lines.forEach((l, i) => {
    const ly = top + i * s * lh;
    if (shadow) {
      c.fillStyle = shadow;
      c.fillText(l, 9, ly + 9);
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = lw;
      c.strokeText(l, 0, ly);
    }
    c.fillStyle = fill;
    c.fillText(l, 0, ly);
  });
  c.restore();
  return lines.length * s * lh;
}

/** Largeur d'un texte sur une ligne, pour tailler une étiquette à sa mesure. */
function widthOf(c, str, font, size, max) {
  c.font = font.replace("{}", String(size));
  return Math.min(max, c.measureText(str).width);
}

// ── Les styles ───────────────────────────────────────────────────────────────
// Chacun : bg(c) décor · kicker(c, str, y) étiquette · big / label / note : options
// de texte · cell(c, x, y, w, h, i) case de la carte finale · value / caption.

export const THEMES = {
  /** Velvet Room : velours bleu, or, tentures. */
  velvet: {
    bg(c) {
      gradient(c, [
        [0, "#0a1147"],
        [0.55, "#1c2f9a"],
        [1, "#070b30"],
      ]);
      for (let i = 0; i < 14; i++) {
        const g = c.createLinearGradient(i * 80, 0, i * 80 + 80, 0);
        g.addColorStop(0, "rgba(0,0,20,.5)");
        g.addColorStop(0.5, "rgba(110,140,255,.16)");
        g.addColorStop(1, "rgba(0,0,20,.5)");
        c.fillStyle = g;
        c.fillRect(i * 80, 0, 80, H);
      }
      const g = c.createRadialGradient(540, 860, 60, 540, 860, 820);
      g.addColorStop(0, "rgba(150,180,255,.42)");
      g.addColorStop(1, "rgba(150,180,255,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      c.strokeStyle = "#e5c568";
      c.lineWidth = 7;
      c.strokeRect(48, 48, W - 96, H - 96);
      c.lineWidth = 2.5;
      c.strokeRect(68, 68, W - 136, H - 136);
      for (const [x, y] of [
        [58, 58],
        [W - 58, 58],
        [58, H - 58],
        [W - 58, H - 58],
      ]) {
        disc(c, x, y, 30, "#0a1147", "#e5c568", 6);
        poly(c, starPts(x, y, 20, 8, 4), "#e5c568");
      }
    },
    kicker(c, s, y) {
      text(c, s, 540, y, {
        font: 'italic 700 {}px "Playfair Display", serif',
        size: 62,
        fill: "#e5c568",
      });
      poly(
        c,
        [
          [330, y + 82],
          [540, y + 76],
          [750, y + 82],
          [540, y + 88],
        ],
        "#e5c568"
      );
    },
    big: {
      font: '900 {}px Cinzel, "Playfair Display", serif',
      size: 330,
      fill: "#fff7da",
      stroke: "#0a1147",
      shadow: "#060a2c",
    },
    label: { font: '700 {}px "Playfair Display", serif', size: 60, fill: "#fff" },
    note: { font: 'italic 400 {}px "Playfair Display", serif', size: 42, fill: "#cfd9ff" },
    cell(c, x, y, w, h) {
      c.fillStyle = "rgba(6,10,44,.72)";
      c.fillRect(x, y, w, h);
      c.strokeStyle = "#e5c568";
      c.lineWidth = 4;
      c.strokeRect(x, y, w, h);
    },
    value: "#fff7da",
    caption: "#e5c568",
    frame: "#e5c568",
  },

  /** Persona 1 : masque blanc de Philémon, pourpre et or, colonnes grecques. */
  p1: {
    bg(c) {
      gradient(c, [
        [0, "#2b0b3a"],
        [0.6, "#5a1a4f"],
        [1, "#16051f"],
      ]);
      // Demi-masque de Philémon
      c.save();
      c.globalAlpha = 0.2;
      c.fillStyle = "#fff";
      c.beginPath();
      c.moveTo(130, 520);
      c.bezierCurveTo(300, 330, 780, 330, 950, 520);
      c.bezierCurveTo(1000, 800, 860, 1010, 700, 1020);
      c.bezierCurveTo(610, 1010, 580, 900, 540, 900);
      c.bezierCurveTo(500, 900, 470, 1010, 380, 1020);
      c.bezierCurveTo(220, 1010, 80, 800, 130, 520);
      c.fill();
      c.globalAlpha = 1;
      c.fillStyle = "#3f1247";
      for (const s of [1, -1]) {
        c.beginPath();
        c.ellipse(540 + s * 200, 700, 120, 54, s * 0.22, 0, TAU);
        c.fill();
      }
      c.restore();
      c.fillStyle = "#d9b45a";
      for (const y of [30, H - 112]) {
        c.fillRect(0, y, W, 8);
        c.fillRect(0, y + 74, W, 8);
        c.strokeStyle = "#d9b45a";
        c.lineWidth = 7;
        for (let x = -10; x < W; x += 90) {
          c.beginPath();
          c.moveTo(x, y + 64);
          c.lineTo(x, y + 20);
          c.lineTo(x + 66, y + 20);
          c.lineTo(x + 66, y + 58);
          c.lineTo(x + 28, y + 58);
          c.lineTo(x + 28, y + 40);
          c.stroke();
        }
      }
    },
    kicker(c, s, y) {
      text(c, s, 540, y, { font: "700 {}px Cinzel, serif", size: 58, fill: "#ffe7a8" });
    },
    big: {
      font: "900 {}px Cinzel, serif",
      size: 400,
      fill: "#ffe7a8",
      stroke: "#2b0b3a",
      lw: 22,
      shadow: "#12031a",
    },
    label: { font: "700 {}px Cinzel, serif", size: 58, fill: "#fff" },
    note: { font: 'italic 400 {}px "Playfair Display", serif', size: 46, fill: "#f0cfe6" },
    cell(c, x, y, w, h) {
      c.fillStyle = "rgba(22,5,31,.78)";
      c.fillRect(x, y, w, h);
      c.fillStyle = "#d9b45a";
      c.fillRect(x, y, w, 8);
      c.fillRect(x, y + h - 8, w, 8);
    },
    value: "#ffe7a8",
    caption: "#f0cfe6",
    frame: "#d9b45a",
  },

  /** Persona 2 : la rumeur. Coupure de presse, rouge sang, zodiaque. */
  p2: {
    bg(c) {
      gradient(c, [
        [0, "#7d0a14"],
        [0.5, "#b3121f"],
        [1, "#2a0307"],
      ]);
    },
    mid(c) {
      // Coupure de journal
      c.save();
      c.translate(540, 900);
      c.rotate(-0.035);
      c.fillStyle = "rgba(0,0,0,.45)";
      c.fillRect(-448, -458, 930, 980);
      const r = rng(9);
      const edge = [];
      for (let x = -470; x <= 470; x += 47) edge.push([x, -490 + r() * 20]);
      for (let x = 470; x >= -470; x -= 47) edge.push([x, 490 - r() * 20]);
      poly(c, edge, "#f1e6cc");
      c.fillStyle = "rgba(60,40,20,.16)";
      for (let i = 0; i < 3; i++)
        for (let k = 0; k < 6; k++)
          c.fillRect(-420 + i * 290, 330 + k * 22, 250 - (k === 5 ? 90 : 0), 8);
      c.fillStyle = "#1c1410";
      c.fillRect(-430, -300, 860, 7);
      c.fillRect(-430, -288, 860, 2);
      c.restore();
    },
    kicker(c, s) {
      text(c, s, 556, 528, {
        font: '400 {}px "Abril Fatface", serif',
        size: 78,
        max: 820,
        maxLines: 1,
        fill: "#1c1410",
        rot: -0.035,
      });
    },
    big: {
      font: '400 {}px "Abril Fatface", serif',
      size: 300,
      max: 800,
      maxLines: 1,
      fill: "#b3121f",
      rot: -0.035,
    },
    label: {
      font: '400 {}px "Special Elite", monospace',
      size: 56,
      max: 780,
      fill: "#1c1410",
      rot: -0.035,
      y: 1060,
    },
    note: { font: '400 {}px "Special Elite", monospace', size: 48, fill: "#ffe6c4", y: 1530 },
    finalBg(c) {
      gradient(c, [
        [0, "#7d0a14"],
        [0.5, "#b3121f"],
        [1, "#2a0307"],
      ]);
    },
    finalMid(c) {
      const r = rng(5);
      const edge = [];
      for (let x = 50; x <= 1030; x += 49) edge.push([x, 60 + r() * 22]);
      for (let x = 1030; x >= 50; x -= 49) edge.push([x, 1862 - r() * 22]);
      poly(c, edge, "#f1e6cc");
      c.fillStyle = "#1c1410";
      c.fillRect(100, 262, 880, 7);
      c.fillRect(100, 276, 880, 2);
    },
    finalKicker(c, s, y) {
      text(c, s, 540, y, {
        font: '400 {}px "Abril Fatface", serif',
        size: 80,
        max: 860,
        maxLines: 1,
        fill: "#1c1410",
      });
    },
    finalInk: "#1c1410",
    cell(c, x, y, w, h, i) {
      c.fillStyle = i % 2 ? "#1c1410" : "#b3121f";
      c.fillRect(x, y, w, h);
    },
    value: "#fff4dc",
    caption: "#f3d9b0",
    frame: "#1c1410",
    meter: "#b3121f",
  },

  /** Persona 3 : l'Heure sombre. Lune, eau, lames bleues. */
  p3: {
    bg(c) {
      gradient(c, [
        [0, "#031a3d"],
        [0.45, "#0668b3"],
        [0.75, "#19c3f0"],
        [1, "#042a57"],
      ]);
      const g = c.createRadialGradient(760, 430, 80, 760, 430, 700);
      g.addColorStop(0, "rgba(225,255,240,.8)");
      g.addColorStop(1, "rgba(150,230,255,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      disc(c, 760, 430, 260, "#f3fff0");
      for (const [x, y, r] of [
        [680, 350, 48],
        [840, 480, 66],
        [760, 590, 32],
        [880, 330, 26],
      ])
        disc(c, x, y, r, "rgba(170,215,190,.55)");
      poly(
        c,
        [
          [-40, 980],
          [700, 560],
          [760, 560],
          [20, 1010],
        ],
        "rgba(255,255,255,.22)"
      );
      poly(
        c,
        [
          [-40, 1810],
          [1120, 1510],
          [1120, 1700],
          [-40, 1990],
        ],
        "rgba(2,22,58,.55)"
      );
      poly(
        c,
        [
          [-40, 1790],
          [1120, 1490],
          [1120, 1508],
          [-40, 1808],
        ],
        "#fff"
      );
      poly(
        c,
        [
          [-40, 1990],
          [1120, 1690],
          [1120, 1706],
          [-40, 2006],
        ],
        "#7fe9ff"
      );
    },
    kicker(c, s, y) {
      const w = widthOf(c, s, "italic 800 {}px Montserrat, sans-serif", 56, 860) + 90;
      poly(
        c,
        [
          [540 - w / 2 + 26, y - 56],
          [540 + w / 2 + 26, y - 56],
          [540 + w / 2 - 26, y + 56],
          [540 - w / 2 - 26, y + 56],
        ],
        "#fff"
      );
      text(c, s, 540, y, {
        font: "italic 800 {}px Montserrat, sans-serif",
        size: 56,
        max: 860,
        maxLines: 1,
        fill: "#0668b3",
      });
    },
    big: {
      font: "italic 900 {}px Montserrat, sans-serif",
      size: 420,
      fill: "#fff",
      shadow: "rgba(2,22,58,.65)",
    },
    label: { font: "italic 800 {}px Montserrat, sans-serif", size: 64, fill: "#fff" },
    note: { font: "italic 600 {}px Montserrat, sans-serif", size: 44, fill: "#bff4ff" },
    cell(c, x, y, w, h, i) {
      poly(
        c,
        [
          [x + 22, y],
          [x + w, y],
          [x + w - 22, y + h],
          [x, y + h],
        ],
        i % 2 ? "#f4fbff" : "#042450"
      );
    },
    value: (i) => (i % 2 ? "#0668b3" : "#fff"),
    caption: (i) => (i % 2 ? "#04396b" : "#7fe9ff"),
    frame: "#fff",
    meter: "#19c3f0",
  },

  /** Persona 4 : Midnight Channel. Jaune, mire télé, ronds. */
  p4: {
    bg(c) {
      c.fillStyle = "#ffe100";
      c.fillRect(0, 0, W, H);
    },
    mid(c) {
      ["#e8313a", "#ff8a00", "#fff", "#3bb54a", "#1f7fe0", "#1a1a1a"].forEach((col, i) => {
        poly(
          c,
          [
            [-20, 1330 + i * 34],
            [1100, 1190 + i * 34],
            [1100, 1224 + i * 34],
            [-20, 1364 + i * 34],
          ],
          col
        );
      });
    },
    kicker(c, s, y) {
      const w = widthOf(c, s, "700 {}px Oswald, sans-serif", 62, 840) + 90;
      c.fillStyle = "#1a1a1a";
      c.beginPath();
      c.roundRect(540 - w / 2, y - 60, w, 120, 60);
      c.fill();
      text(c, s, 540, y, {
        font: "700 {}px Oswald, sans-serif",
        size: 62,
        max: 840,
        maxLines: 1,
        fill: "#ffe100",
      });
    },
    big: {
      font: "700 {}px Oswald, sans-serif",
      size: 180,
      max: 980,
      maxLines: 1,
      fill: "#1a1a1a",
      stroke: "#fff",
      lw: 26,
    },
    num: { y: 760, labelY: 1010, meterY: 1090, noteY: 1650, big: { size: 460, lw: 34 } },
    label: {
      font: "700 {}px Oswald, sans-serif",
      size: 66,
      fill: "#1a1a1a",
      stroke: "#ffe100",
      lw: 16,
    },
    note: {
      font: "700 {}px Oswald, sans-serif",
      size: 48,
      fill: "#1a1a1a",
      stroke: "#ffe100",
      lw: 14,
    },
    finalInk: "#1a1a1a",
    cell(c, x, y, w, h, i) {
      c.fillStyle = i % 2 ? "#ff8a00" : "#1a1a1a";
      c.beginPath();
      c.roundRect(x, y, w, h, 34);
      c.fill();
    },
    value: (i) => (i % 2 ? "#1a1a1a" : "#ffe100"),
    caption: (i) => (i % 2 ? "#1a1a1a" : "#fff"),
    frame: "#1a1a1a",
    meter: "#ff8a00",
  },

  /** Persona 5 : carte de visite. Rouge, noir, lettres découpées. */
  p5: {
    bg(c) {
      c.fillStyle = "#d9001b";
      c.fillRect(0, 0, W, H);
    },
    kicker: ransom,
    big: {
      font: "normal {}px Persona5, Oswald, sans-serif",
      size: 250,
      max: 860,
      fill: "#fff",
      stroke: "#d9001b",
      lw: 26,
      rot: -0.07,
    },
    num: { y: 820, big: { size: 440 } },
    label: { font: "700 {}px Oswald, sans-serif", size: 64, max: 700, fill: "#fff" },
    note: {
      font: "700 {}px Oswald, sans-serif",
      size: 60,
      max: 860,
      fill: "#fff",
      stroke: "#0b0b0b",
      lw: 30,
    },
    finalBg(c) {
      c.fillStyle = "#d9001b";
      c.fillRect(0, 0, W, H);
    },
    finalMid(c) {
      halftone(c, 1200, 1940, "#0b0b0b");
      poly(
        c,
        [
          [-20, 330],
          [1100, 200],
          [1100, 1010],
          [-20, 1130],
        ],
        "#0b0b0b"
      );
      poly(
        c,
        [
          [-20, 300],
          [1100, 170],
          [1100, 186],
          [-20, 318],
        ],
        "#fff"
      );
    },
    cell(c, x, y, w, h, i) {
      const k = i % 2 ? 1 : -1;
      const pts = [
        [x + 8, y + 10 * k],
        [x + w - 4, y - 8 * k],
        [x + w - 12, y + h + 6 * k],
        [x, y + h - 10 * k],
      ];
      poly(c, pts, i % 2 ? "#fff" : "#0b0b0b", i % 2 ? "#0b0b0b" : "#fff", 9);
    },
    // La police Persona 5 est faite pour un titre : illisible à la taille d'une case.
    valueFont: "700 {}px Oswald, sans-serif",
    value: (i) => (i % 2 ? "#d9001b" : "#fff"),
    caption: (i) => (i % 2 ? "#0b0b0b" : "#fff"),
    frame: "#fff",
    meter: "#d9001b",
  },

  /** Persona 5X : métro la nuit, décalage rouge / cyan, grand X. */
  p5x: {
    bg(c) {
      c.fillStyle = "#101014";
      c.fillRect(0, 0, W, H);
      for (const [dx, col] of [
        [-22, "#00e5ff"],
        [22, "#ff1744"],
        [0, "#f5f5f7"],
      ]) {
        c.globalAlpha = dx ? 0.75 : 1;
        poly(
          c,
          [
            [dx - 60, 160],
            [dx + 170, 160],
            [dx + 1140, 1600],
            [dx + 910, 1600],
          ],
          col
        );
        poly(
          c,
          [
            [dx + 1140, 160],
            [dx + 910, 160],
            [dx - 60, 1600],
            [dx + 170, 1600],
          ],
          col
        );
      }
      c.globalAlpha = 1;
      poly(
        c,
        [
          [-20, 620],
          [1100, 540],
          [1100, 1230],
          [-20, 1310],
        ],
        "#101014"
      );
      poly(
        c,
        [
          [-20, 604],
          [1100, 524],
          [1100, 540],
          [-20, 620],
        ],
        "#ff1744"
      );
      poly(
        c,
        [
          [-20, 1310],
          [1100, 1230],
          [1100, 1246],
          [-20, 1326],
        ],
        "#00e5ff"
      );
      c.fillStyle = "rgba(255,255,255,.05)";
      for (let y = 0; y < H; y += 8) c.fillRect(0, y, W, 3);
      // Ligne de métro
      c.strokeStyle = "#ff1744";
      c.lineWidth = 14;
      c.beginPath();
      c.moveTo(0, 1730);
      c.lineTo(420, 1730);
      c.lineTo(520, 1790);
      c.lineTo(W, 1790);
      c.stroke();
      for (const [x, y] of [
        [180, 1730],
        [640, 1790],
        [880, 1790],
      ])
        disc(c, x, y, 22, "#101014", "#f5f5f7", 10);
    },
    kicker(c, s, y) {
      const w = widthOf(c, s, "900 {}px Montserrat, sans-serif", 58, 860) + 80;
      c.fillStyle = "#ff1744";
      c.fillRect(540 - w / 2 - 10, y - 50, w, 112);
      c.fillStyle = "#f5f5f7";
      c.fillRect(540 - w / 2, y - 60, w, 112);
      text(c, s, 540, y - 4, {
        font: "900 {}px Montserrat, sans-serif",
        size: 58,
        max: 860,
        maxLines: 1,
        fill: "#101014",
      });
    },
    big: { font: "900 {}px Montserrat, sans-serif", size: 400, fill: "#f5f5f7", glitch: true },
    label: { font: "900 {}px Montserrat, sans-serif", size: 60, fill: "#f5f5f7" },
    note: {
      font: "700 {}px Montserrat, sans-serif",
      size: 46,
      fill: "#f5f5f7",
      stroke: "#101014",
      lw: 18,
    },
    cell(c, x, y, w, h, i) {
      c.fillStyle = i % 2 ? "#00e5ff" : "#ff1744";
      c.fillRect(x - 7, y + 7, w, h);
      c.fillStyle = "#1b1b22";
      c.fillRect(x, y, w, h);
    },
    value: "#f5f5f7",
    caption: (i) => (i % 2 ? "#00e5ff" : "#ff6b86"),
    frame: "#ff1744",
  },
};

/** Lettres découpées dans des magazines, façon carte de visite des Voleurs fantômes. */
function ransom(c, str, y) {
  const styles = [
    { f: "700 {}px Oswald, sans-serif", bg: "#fff", ink: "#0b0b0b" },
    { f: '400 {}px "Abril Fatface", serif', bg: "#0b0b0b", ink: "#fff" },
    { f: "900 {}px Montserrat, sans-serif", bg: "#ffe94d", ink: "#0b0b0b" },
    { f: '400 {}px "Special Elite", monospace', bg: "#fff", ink: "#d9001b" },
    { f: "900 {}px Cinzel, serif", bg: "#0b0b0b", ink: "#fff" },
  ];
  const r = rng(77);
  const chars = [...str.toUpperCase()];
  let size = 84;
  let boxes;
  let total;
  do {
    total = 0;
    boxes = chars.map((ch, i) => {
      if (ch === " ") return { ch, w: size * 0.4 };
      const st = styles[(i * 3 + (i >> 1)) % styles.length];
      c.font = st.f.replace("{}", String(size));
      return { ch, st, w: c.measureText(ch).width + size * 0.26 };
    });
    total = boxes.reduce((s, b) => s + b.w, 0);
    size -= 4;
  } while (total > 960 && size > 30);
  size += 4;
  let x = 540 - total / 2;
  for (const b of boxes) {
    if (b.st) {
      c.save();
      c.translate(x + b.w / 2, y + (r() - 0.5) * size * 0.22);
      c.rotate((r() - 0.5) * 0.24);
      const h = size * (1.2 + r() * 0.2);
      c.fillStyle = b.st.bg;
      c.fillRect(-b.w / 2, -h / 2, b.w, h);
      c.fillStyle = b.st.ink;
      c.font = b.st.f.replace("{}", String(size));
      c.textAlign = "center";
      c.textBaseline = "alphabetic";
      c.fillText(b.ch, 0, size * 0.35);
      c.restore();
    }
    x += b.w;
  }
}

/** Image recadrée au centre, bord inclus. */
function cover(c, img, x, y, w, h) {
  const k = Math.max(w / img.width, h / img.height);
  const sw = w / k;
  const sh = h / k;
  // Portraits en pied : garder le haut, là où est le visage.
  c.drawImage(img, (img.width - sw) / 2, (img.height - sh) * 0.12, sw, sh, x, y, w, h);
}

/** Portrait dans une vieille télé (P4). */
function tv(c, img, x, y, w, h, t) {
  c.fillStyle = "#1a1a1a";
  c.beginPath();
  c.roundRect(x - 50, y - 50, w + 100, h + 130, 60);
  c.fill();
  c.strokeStyle = "#1a1a1a";
  c.lineWidth = 16;
  c.beginPath();
  c.moveTo(x + w / 2 - 130, y - 190);
  c.lineTo(x + w / 2, y - 50);
  c.lineTo(x + w / 2 + 130, y - 190);
  c.stroke();
  c.save();
  c.beginPath();
  c.roundRect(x, y, w, h, 46);
  c.clip();
  c.fillStyle = "#cfe9ff";
  c.fillRect(x, y, w, h);
  if (img) cover(c, img, x, y, w, h);
  const snow = 1 - progress(t, 0.7, 0.7);
  if (snow > 0) {
    const r = rng(1 + Math.floor(t * 30));
    for (let i = 0; i < 900; i++) {
      c.fillStyle = r() > 0.5 ? `rgba(255,255,255,${snow})` : `rgba(20,20,30,${snow})`;
      c.fillRect(x + r() * w, y + r() * h, 26, 9);
    }
  }
  c.fillStyle = "rgba(0,0,0,.13)";
  for (let k = y; k < y + h; k += 12) c.fillRect(x, k, w, 4);
  c.restore();
  disc(c, x + w - 30, y + h + 40, 20, "#ffe100");
  disc(c, x + w - 90, y + h + 40, 20, "#e8313a");
}

/** Page Amitié : deux portraits, le lien se tend entre eux selon le rang. */
function duo(c, th, page, images, t) {
  const y = 700;
  const r = 185;
  const p = progress(t, 1.0, 0.9);
  enter(c, t, 0.45, 0.5, "slide", 285, y, () =>
    face(c, th, images.avatar, 285, y, r, images.frame)
  );
  enter(c, t, 0.45, 0.5, "slideRight", 795, y, () => face(c, th, images.friend, 795, y, r));
  if (p <= 0) return;
  // Le fil rouge, de l'un à l'autre
  c.save();
  c.beginPath();
  c.rect(285, 0, 510 * p, H);
  c.clip();
  for (const [w, color] of [
    [24, "#5c0720"],
    [13, "#ff2f5c"],
  ]) {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(285, y + r);
    c.bezierCurveTo(400, y + r + 130, 680, y + r + 130, 795, y + r);
    c.stroke();
  }
  c.restore();
  const beat = 1 + 0.09 * Math.max(0, Math.sin(t * 6.3));
  enter(c, t, 1.35, 0.45, "pop", 540, y + 20, () => {
    c.save();
    c.translate(540, y + 20);
    c.scale(1.15 * beat, 1.15 * beat);
    // Le cœur se remplit avec le rang du Social Link
    const heart = new Path2D(
      "M0 70 C-96 6 -92 -62 -46 -68 C-20 -70 -4 -52 0 -34 C4 -52 20 -70 46 -68 C92 -62 96 6 0 70Z"
    );
    c.fillStyle = "#fff";
    c.fill(heart);
    c.save();
    c.clip(heart);
    c.fillStyle = "#ff2f5c";
    c.fillRect(-100, 70 - 140 * page.duo.bond * progress(t, 1.5, 0.8), 200, 140);
    c.restore();
    c.strokeStyle = "#042450";
    c.lineWidth = 9;
    c.stroke(heart);
    c.restore();
  });
}

/** Portrait rond, avec son contour s'il en a un. */
function face(c, th, img, x, y, r, frame) {
  c.save();
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.clip();
  c.fillStyle = "#fff";
  c.fillRect(x - r, y - r, r * 2, r * 2);
  if (img) cover(c, img, x - r, y - r, r * 2, r * 2);
  c.restore();
  disc(c, x, y, r, null, th.frame, 14);
  const f = (r * 2 * 512) / 372;
  if (frame) c.drawImage(frame, x - f / 2, y - f / 2, f, f);
}

/** Page Style : le titre porté en bandeau, les badges épinglés dessous. */
function worn(c, images, t) {
  const { banner, pins = [] } = images;
  if (banner)
    enter(c, t, 1.4, 0.4, "slide", 540, 1130, () => {
      const w = 760;
      const h = (w * banner.height) / banner.width;
      c.drawImage(banner, 540 - w / 2, 1130 - h / 2, w, h);
    });
  const size = 220;
  const step = size + 20;
  pins.forEach((img, i) => {
    const x = 540 + (i - (pins.length - 1) / 2) * step;
    enter(c, t, 1.7 + i * 0.14, 0.45, "pop", x, 1530, () => {
      disc(c, x, 1530, size / 2 + 8, "#101014");
      c.drawImage(img, x - size / 2, 1530 - size / 2, size, size);
    });
  });
}

const pick = (v, i) => (typeof v === "function" ? v(i) : v);

/** Décor fixe, peint une fois par style et par taille : seule la couche vivante se recalcule. */
const _layers = new Map();
function layer(c, id, paint) {
  if (!paint) return;
  const k = c.canvas.width / W;
  const key = `${id}@${k}`;
  if (!_layers.has(key)) {
    const cv = document.createElement("canvas");
    cv.width = c.canvas.width;
    cv.height = c.canvas.height;
    const g = cv.getContext("2d");
    g.scale(k, k);
    paint(g);
    _layers.set(key, cv);
  }
  c.drawImage(_layers.get(key), 0, 0, W, H);
}

function backdrop(c, id, th, t, final) {
  layer(c, `${id}-bg-${final}`, final && th.finalBg ? th.finalBg : th.bg);
  FX[id](c, t, final);
  layer(
    c,
    `${id}-mid-${final}`,
    final && th.finalMid ? th.finalMid : final && th.finalBg ? null : th.mid
  );
}

/** Barre de réussite des pages de mode : une vraie part gagnée, remplie sous les yeux. */
function meter(c, th, ratio, p, y) {
  const w = 620;
  const x = 540 - w / 2;
  c.fillStyle = "rgba(0,0,0,.55)";
  c.fillRect(x - 8, y - 8, w + 16, 50);
  c.fillStyle = "rgba(255,255,255,.22)";
  c.fillRect(x, y, w, 34);
  c.fillStyle = th.meter ?? th.frame;
  c.fillRect(x, y, w * ratio * p, 34);
  c.fillStyle = "rgba(255,255,255,.75)";
  c.fillRect(x + w * ratio * p - 5, y, 5, 34);
}

function drawFinal(c, id, th, page, images, t) {
  const m = MOTION[id];
  backdrop(c, id, th, t, true);
  enter(c, t, 0.35, 0.45, m.kicker, 540, 190, () =>
    (th.finalKicker ?? th.kicker)(c, page.kicker, 190)
  );
  const ink = th.finalInk ?? "#fff";
  // Le jaune de P4 et le papier de P2 demandent un texte sombre, cerné de clair.
  const halo = th.finalInk ? undefined : "rgba(0,0,0,.55)";

  // Avatar, et le personnage de l'année à sa droite
  const { avatar, portrait, frame } = images;
  const ax = portrait ? 400 : 540;
  if (portrait) enter(c, t, 0.75, 0.5, "pop", 730, 640, () => face(c, th, portrait, 730, 640, 150));
  if (avatar)
    enter(c, t, 0.5, 0.55, "pop", ax, 560, () => {
      face(c, th, avatar, ax, 560, 210, frame);
    });

  enter(c, t, 0.85, 0.45, m.big, 540, 900, () =>
    text(c, page.big, 540, 900, {
      ...th.big,
      rot: 0,
      size: 120,
      max: 920,
      maxLines: 1,
      lw: 18,
      ...(th.finalInk ? { fill: ink } : {}),
    })
  );
  enter(c, t, 1.05, 0.4, "rise", 540, 1010, () =>
    text(c, page.label, 540, 1010, {
      ...th.label,
      rot: 0,
      size: 46,
      max: 900,
      maxLines: 1,
      fill: ink,
      stroke: halo ?? th.label.stroke,
      lw: 10,
    })
  );

  const cw = 290;
  const ch = 260;
  page.stats.forEach((s, i) => {
    const x = 75 + (i % 3) * (cw + 30);
    const y = 1110 + Math.floor(i / 3) * (ch + 34);
    // L'alternance suit la case, pas la rangée : le damier reste un damier.
    const k = i + Math.floor(i / 3);
    const at = 1.15 + i * 0.13;
    enter(c, t, at, 0.4, m.cell ?? "pop", x + cw / 2, y + ch / 2, () => {
      c.save();
      th.cell(c, x, y, cw, ch, k);
      c.restore();
      const shown = s.count ? s.count.fmt(s.count.to * progress(t, at, 0.9)) : s.value;
      text(c, shown, x + cw / 2, y + 108, {
        font: th.valueFont ?? th.big.font,
        size: 104,
        max: cw - 44,
        maxLines: 2,
        fill: pick(th.value, k),
        fit: s.value,
      });
      text(c, s.label, x + cw / 2, y + 212, {
        font: th.label.font,
        size: 34,
        max: cw - 36,
        maxLines: 2,
        fill: pick(th.caption, k),
      });
    });
  });
}

function drawStory(c, id, th, page, images, t) {
  const m = MOTION[id];
  backdrop(c, id, th, t, false);
  enter(c, t, 0.35, 0.45, m.kicker, 540, 280, () => th.kicker(c, page.kicker, 280));
  // `num` : réglages d'un style quand le gros texte est un nombre, plus court qu'un nom.
  const num = page.emblem
    ? { y: 1100, labelY: 1350, noteY: 1540, big: { size: 130 } }
    : page.worn
      ? { y: 730, labelY: 930, noteY: 1290, big: { size: 250 } }
      : page.duo
        ? { y: 1090, labelY: 1260, noteY: 1420, big: { size: 170, maxLines: 1 } }
        : page.count
          ? th.num
          : null;
  let bigY = num?.y ?? 850;
  let labelY = num?.labelY ?? th.label.y ?? 1140;
  const noteY = num?.noteY ?? th.note.y ?? (page.portrait ? 1650 : 1430);
  const meterY = num?.meterY ?? noteY - 130;
  if (page.portrait) {
    enter(c, t, 0.45, 0.45, "pop", 540, 790, () => tv(c, images.portrait, 290, 520, 500, 540, t));
    bigY = 1295;
    labelY = 1540;
  }
  if (page.emblem && images.emblem)
    enter(c, t, 0.4, 0.55, "pop", 540, 700, () => c.drawImage(images.emblem, 270, 400, 540, 540));
  landing(c, id, t, 540, bigY);
  const { glitch, ...big } = { ...th.big, ...num?.big };
  const shown = page.count
    ? page.count.fmt(page.count.to * progress(t, 0.55, COUNT_END - 0.55))
    : page.big;
  enter(c, t, 0.5, 0.4, m.big, 540, bigY, () => {
    if (glitch) {
      const d = 12 + 46 * (1 - progress(t, 0.5, 1.1));
      text(c, shown, 540 - d, bigY, { ...big, fill: "#00e5ff", fit: page.big });
      text(c, shown, 540 + d, bigY, { ...big, fill: "#ff1744", fit: page.big });
    }
    text(c, shown, 540, bigY, { ...big, fit: page.big });
  });
  enter(c, t, 1.25, 0.4, m.label, 540, labelY, () => text(c, page.label, 540, labelY, th.label));
  if (page.meter !== undefined)
    enter(c, t, 1.35, 0.3, "rise", 540, noteY, () =>
      meter(c, th, page.meter, progress(t, 1.45, 0.7), meterY)
    );
  if (page.duo) duo(c, th, page, images, t);
  if (page.worn) worn(c, images, t);
  enter(c, t, 1.7, 0.4, "rise", 540, noteY, () => text(c, page.note, 540, noteY, th.note));
}

/**
 * Peint une page.
 * @param {CanvasRenderingContext2D} c  toute taille au format 9:16
 * @param {object} page       cf. recap_data.js → buildPages()
 * @param {{avatar?: CanvasImageSource, portrait?: CanvasImageSource, frame?: CanvasImageSource,
 *           emblem?: CanvasImageSource, banner?: CanvasImageSource, friend?: CanvasImageSource,
 *           pins?: CanvasImageSource[]}} images
 * @param {number} [time]     secondes depuis l'arrivée sur la page ; STILL = tout est posé
 * @param {CanvasImageSource|null} [from]  la page quittée, sous la transition
 */
export function drawPage(c, page, images = {}, time = STILL, from = null) {
  const id = THEMES[page.theme] ? page.theme : "velvet";
  const th = THEMES[id];
  c.save();
  c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0);
  c.clearRect(0, 0, W, H);
  if (from) c.drawImage(from, 0, 0, W, H);
  transition(c, id, from ? time : STILL, () => {
    c.save();
    shake(c, id, time);
    (page.final ? drawFinal : drawStory)(c, id, th, page, images, time);
    c.restore();
  });
  // Signature : bandeau sombre, lisible sur tous les décors
  c.fillStyle = "rgba(0,0,0,.62)";
  c.beginPath();
  c.roundRect(350, 1794, 380, 66, 33);
  c.fill();
  text(c, "personadle.net", 540, 1826, {
    font: "700 {}px Montserrat, sans-serif",
    size: 34,
    fill: "#fff",
    maxLines: 1,
  });
  c.restore();
}

/** Polices à charger avant de peindre : un canvas ne se redessine pas tout seul. */
export const FONTS = [
  "900 40px Cinzel",
  "700 40px Cinzel",
  '700 40px "Playfair Display"',
  'italic 400 40px "Playfair Display"',
  'italic 700 40px "Playfair Display"',
  '400 40px "Abril Fatface"',
  '400 40px "Special Elite"',
  "900 40px Montserrat",
  "700 40px Montserrat",
  "700 40px Oswald",
  "40px Persona5",
];
