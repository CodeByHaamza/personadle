/**
 * profile/year_recap/recap_shapes.js — les formes de base de « Ton année », partagées par
 * le dessin (recap_draw.js) et l'animation (recap_motion.js).
 */

export const W = 1080;
export const H = 1920;
export const TAU = Math.PI * 2;

/** Tirage fixe : la neige et les confettis ne doivent pas sauter d'un rendu à l'autre. */
export const rng = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export function poly(c, pts, fill, stroke, lw = 8) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.lineJoin = "round";
    c.stroke();
  }
}
export function disc(c, x, y, r, fill, stroke, lw = 6) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.stroke();
  }
}
export function gradient(c, stops) {
  const g = c.createLinearGradient(0, 0, 0, H);
  stops.forEach(([o, col]) => g.addColorStop(o, col));
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
}
export function rays(c, x, y, n, fill, offset = 0) {
  for (let i = 0; i < n; i++) {
    const a = offset + (i * TAU) / n;
    const b = a + TAU / n / 2;
    poly(
      c,
      [
        [x, y],
        [x + Math.cos(a) * 2400, y + Math.sin(a) * 2400],
        [x + Math.cos(b) * 2400, y + Math.sin(b) * 2400],
      ],
      fill
    );
  }
}
export function starPts(x, y, R, r, n = 5, rot = -Math.PI / 2) {
  return Array.from({ length: n * 2 }, (_, i) => {
    const a = rot + (i * Math.PI) / n;
    const d = i % 2 ? r : R;
    return [x + Math.cos(a) * d, y + Math.sin(a) * d];
  });
}
export function halftone(c, y0, y1, fill, up = false) {
  c.fillStyle = fill;
  const rows = Math.floor((y1 - y0) / 34);
  for (let j = 0; j <= rows; j++) {
    const r = 15 * (up ? 1 - j / rows : j / rows);
    for (let i = 0; i < 30; i++) {
      c.beginPath();
      c.arc(i * 40 + (j % 2) * 20, y0 + j * 34, r, 0, TAU);
      c.fill();
    }
  }
}
export function butterfly(c, x, y, k, fill, rot = 0, flap = 1) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  for (const side of [1, -1]) {
    c.save();
    c.scale(side * k * flap, k);
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(18, -52, 74, -78, 92, -52);
    c.bezierCurveTo(104, -28, 66, 2, 0, 6);
    c.bezierCurveTo(44, 8, 74, 34, 58, 58);
    c.bezierCurveTo(42, 76, 12, 46, 0, 14);
    c.fill();
    c.restore();
  }
  c.restore();
}
