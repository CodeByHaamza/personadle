/**
 * scripts/festive_art/shapes.mjs — briques SVG des visuels de fêtes (badges, contours,
 * fonds). Les décors sont dessinés en vecteurs ; les personnages, eux, sont de VRAIES
 * images du dépôt (retour Hamza du 2026-12-23 : pas de Jack Frost redessiné).
 */

/** Tirage reproductible : regénérer un visuel ne doit pas déplacer chaque flocon. */
export const rng = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const f = (n) => Number(n.toFixed(1));

/** Point sur un cercle, 0° en haut, sens horaire. */
export const polar = (cx, cy, r, deg) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [f(cx + r * Math.cos(a)), f(cy + r * Math.sin(a))];
};

export function snow(w, h, n, seed = 7, max = 6) {
  const r = rng(seed);
  let s = "";
  for (let i = 0; i < n; i++)
    s += `<circle cx="${f(r() * w)}" cy="${f(r() * h)}" r="${f(1 + r() * r() * max)}" fill="#fff" opacity="${f(0.35 + r() * 0.65)}"/>`;
  return s;
}

export function stars(w, h, n, seed = 3) {
  const r = rng(seed);
  let s = "";
  for (let i = 0; i < n; i++)
    s += `<circle cx="${f(r() * w)}" cy="${f(r() * h)}" r="${f(0.8 + r() * 1.8)}" fill="#fff" opacity="${f(0.25 + r() * 0.7)}"/>`;
  return s;
}

/** Étoile à n branches. */
export function star(cx, cy, R, r, n = 5, rot = 0) {
  const p = [];
  for (let i = 0; i < n * 2; i++)
    p.push(polar(cx, cy, i % 2 ? r : R, rot + (i * 180) / n).join(","));
  return p.join(" ");
}

/** Sapin enneigé ; x = pied, y = sol. */
export function pine(x, y, h, dark = "#0b2340", snowy = "#dff1ff") {
  const w = h * 0.52;
  let s = `<rect x="${f(x - h * 0.04)}" y="${f(y - h * 0.1)}" width="${f(h * 0.08)}" height="${f(h * 0.12)}" fill="#1a1420"/>`;
  for (let i = 0; i < 4; i++) {
    const top = y - h + i * h * 0.2;
    const bot = top + h * 0.33;
    const hw = (w / 2) * (0.42 + i * 0.193);
    s += `<path d="M${f(x)} ${f(top)} L${f(x + hw)} ${f(bot)} Q${f(x)} ${f(bot + h * 0.05)} ${f(x - hw)} ${f(bot)}Z" fill="${dark}"/>`;
    s += `<path d="M${f(x)} ${f(top)} L${f(x + hw * 0.62)} ${f(top + (bot - top) * 0.62)} Q${f(x + hw * 0.3)} ${f(top + (bot - top) * 0.5)} ${f(x + hw * 0.12)} ${f(top + (bot - top) * 0.72)} Q${f(x - hw * 0.12)} ${f(top + (bot - top) * 0.46)} ${f(x - hw * 0.5)} ${f(top + (bot - top) * 0.5)}Z" fill="${snowy}"/>`;
  }
  return s;
}

/** Feu d'artifice : traits rayonnants et points. */
export function firework(cx, cy, R, c1, c2 = "#fff", n = 18, fat = 1) {
  let s = `<circle cx="${cx}" cy="${cy}" r="${f(R * 0.9)}" fill="${c1}" opacity=".13"/>`;
  for (let i = 0; i < n; i++) {
    const a = (i * 360) / n;
    const [x1, y1] = polar(cx, cy, R * 0.22, a);
    const [x2, y2] = polar(cx, cy, R * (i % 2 ? 0.72 : 0.92), a);
    const [x3, y3] = polar(cx, cy, R * (i % 2 ? 0.84 : 1.05), a);
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${i % 2 ? c2 : c1}" stroke-width="${f(R * 0.032 * fat)}" stroke-linecap="round"/>`;
    s += `<circle cx="${x3}" cy="${y3}" r="${f(R * 0.032 * fat)}" fill="${i % 2 ? c1 : c2}"/>`;
  }
  return s + `<circle cx="${cx}" cy="${cy}" r="${f(R * 0.07)}" fill="${c2}"/>`;
}

/** Torii ; x = centre, y = sol. */
export function torii(x, y, h, c = "#d8232f", dark = "#5c0b18") {
  const w = h * 1.08;
  const p = (dx, dy) => `${f(x + dx * w)} ${f(y - dy * h)}`;
  return `<path d="M${p(-0.36, 0)} L${p(-0.31, 0.86)} L${p(-0.23, 0.86)} L${p(-0.27, 0)}Z M${p(0.36, 0)} L${p(0.31, 0.86)} L${p(0.23, 0.86)} L${p(0.27, 0)}Z" fill="${c}"/>
    <path d="M${p(-0.41, 0.64)} H${f(x + 0.41 * w)} V${f(y - 0.56 * h)} H${f(x - 0.41 * w)}Z" fill="${c}"/>
    <path d="M${p(-0.035, 0.85)} H${f(x + 0.035 * w)} V${f(y - 0.62 * h)} H${f(x - 0.035 * w)}Z" fill="${dark}"/>
    <path d="M${p(-0.52, 0.99)} Q${p(0, 0.85)} ${p(0.52, 0.99)} L${p(0.48, 0.84)} Q${p(0, 0.76)} ${p(-0.48, 0.84)}Z" fill="${c}"/>
    <path d="M${p(-0.55, 1.05)} Q${p(0, 0.9)} ${p(0.55, 1.05)} L${p(0.52, 0.97)} Q${p(0, 0.84)} ${p(-0.52, 0.97)}Z" fill="${dark}"/>
    <path d="M${p(-0.37, 0)} L${p(-0.365, 0.08)} H${f(x - 0.262 * w)} L${p(-0.255, 0)}Z M${p(0.37, 0)} L${p(0.365, 0.08)} H${f(x + 0.262 * w)} L${p(0.255, 0)}Z" fill="${dark}"/>`;
}

/** Papillon (Philémon, la Velvet Room). */
export function butterfly(x, y, k, c1 = "#4fc3ff", c2 = "#e8f8ff", rot = 0) {
  const wing = `<path d="M0 0 C18 -52 74 -78 92 -52 C104 -28 66 2 0 6Z" fill="${c1}" stroke="#08204f" stroke-width="4"/>
    <path d="M0 6 C44 8 74 34 58 58 C42 76 12 46 0 14Z" fill="${c1}" stroke="#08204f" stroke-width="4"/>
    <path d="M14 -8 C34 -40 66 -56 78 -44 C82 -30 52 -10 14 -8Z M14 14 C36 18 54 34 46 46 C36 52 20 34 14 14Z" fill="${c2}" opacity=".85"/>`;
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${k})">${wing}<g transform="scale(-1 1)">${wing}</g><path d="M0 -20 Q6 4 0 40 Q-6 4 0 -20Z" fill="#08204f"/></g>`;
}

/** Cadran romain (P3) : anneaux, chiffres, aiguilles vers minuit. */
export function clock(
  cx,
  cy,
  R,
  c = "#ffe9a8",
  face = "#0a2a3a",
  { hands = true, minute = -6 } = {}
) {
  const num = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
  let s = `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${face}" stroke="${c}" stroke-width="${f(R * 0.035)}"/>
    <circle cx="${cx}" cy="${cy}" r="${f(R * 0.66)}" fill="none" stroke="${c}" stroke-width="${f(R * 0.012)}"/>`;
  for (let i = 0; i < 60; i++) {
    const [x1, y1] = polar(cx, cy, R * 0.95, i * 6);
    const [x2, y2] = polar(cx, cy, R * (i % 5 ? 0.92 : 0.88), i * 6);
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${f(R * (i % 5 ? 0.008 : 0.018))}"/>`;
  }
  num.forEach((n, i) => {
    const [x, y] = polar(cx, cy, R * 0.77, i * 30);
    s += `<text transform="translate(${x} ${y}) rotate(${i * 30})" text-anchor="middle" dominant-baseline="central" font-family="Cinzel" font-weight="700" font-size="${f(R * 0.15)}" fill="${c}">${n}</text>`;
  });
  if (hands)
    s += `<g fill="${c}"><path transform="rotate(-1 ${cx} ${cy})" d="M${cx - R * 0.045} ${cy + R * 0.1} L${cx} ${cy - R * 0.45} L${cx + R * 0.045} ${cy + R * 0.1}Z"/>
      <path transform="rotate(${minute} ${cx} ${cy})" d="M${cx - R * 0.028} ${cy + R * 0.14} L${cx} ${cy - R * 0.64} L${cx + R * 0.028} ${cy + R * 0.14}Z"/>
      <circle cx="${cx}" cy="${cy}" r="${f(R * 0.06)}"/></g>`;
  return s;
}

/** Une branche de houx, orientée vers le haut. */
export function holly(x, y, k, rot = 0, berries = true) {
  const leaf = `<path d="M0 0 Q10 -10 4 -20 Q18 -20 14 -36 Q28 -38 22 -56 Q30 -62 26 -78 Q12 -76 8 -64 Q-4 -62 -2 -46 Q-14 -40 -8 -26 Q-16 -14 0 0Z" fill="#1c7a3e" stroke="#0a3a1c" stroke-width="3"/><path d="M1 -4 Q8 -40 22 -70" stroke="#7fd08a" stroke-width="2.5" fill="none"/>`;
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${k})"><g transform="rotate(-62)">${leaf}</g><g transform="rotate(18)">${leaf}</g>${
    berries
      ? `<g stroke="#6b0714" stroke-width="3"><circle cx="-8" cy="4" r="11" fill="#e3223a"/><circle cx="11" cy="3" r="11" fill="#e3223a"/><circle cx="1" cy="-11" r="11" fill="#ff4a5c"/></g><g fill="#fff"><circle cx="-12" cy="0" r="3"/><circle cx="7" cy="-1" r="3"/><circle cx="-3" cy="-15" r="3"/></g>`
      : ""
  }</g>`;
}
