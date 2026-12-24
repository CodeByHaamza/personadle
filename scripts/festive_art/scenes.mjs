/** scripts/festive_art/scenes.mjs — les visuels eux-mêmes : badges, contours d'avatar, fonds. */
import {
  rng,
  polar,
  snow,
  stars,
  star,
  pine,
  firework,
  torii,
  butterfly,
  clock,
  holly,
} from "./shapes.mjs";

export const svg = (w, h, body, defs = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${body}</svg>`;
export const lin = (id, stops, dir = 'x1="0" y1="0" x2="0" y2="1"') =>
  `<linearGradient id="${id}" ${dir}>${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</linearGradient>`;
export const rad = (id, stops) =>
  `<radialGradient id="${id}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("")}</radialGradient>`;
/** Texte posé sur un arc ; `up` = arc du haut. */
const arcText = (id, txt, r, up, size, fill, stroke) => `
  <path id="${id}" d="${up ? `M${512 - r} 512 A${r} ${r} 0 0 1 ${512 + r} 512` : `M${512 - r} 512 A${r} ${r} 0 0 0 ${512 + r} 512`}" fill="none"/>
  <text font-family="Cinzel" font-weight="900" font-size="${size}" letter-spacing="6" fill="${fill}" stroke="${stroke}" stroke-width="10" paint-order="stroke" text-anchor="middle"><textPath href="#${id}" startOffset="50%">${txt}</textPath></text>`;

const ridge = (w, y, amp, seed, c, h) => {
  const r = rng(seed);
  let d = `M0 ${y}`;
  for (let x = 0; x <= w; x += w / 9) d += ` L${x.toFixed(0)} ${(y - r() * amp).toFixed(0)}`;
  return `<path d="${d} L${w} ${h} L0 ${h}Z" fill="${c}"/>`;
};
/** Fuji, x = sommet. */
const fuji = (
  x,
  y,
  w,
  h,
  c,
  cap
) => `<path d="M${x - w / 2} ${y} Q${x - w * 0.17} ${y - h * 0.42} ${x - w * 0.055} ${y - h} H${x + w * 0.055} Q${x + w * 0.17} ${y - h * 0.42} ${x + w / 2} ${y}Z" fill="${c}"/>
  <path d="M${x - w * 0.055} ${y - h} H${x + w * 0.055} Q${x + w * 0.1} ${y - h * 0.72} ${x + w * 0.15} ${y - h * 0.56} L${x + w * 0.09} ${y - h * 0.63} L${x + w * 0.05} ${y - h * 0.5} L${x} ${y - h * 0.64} L${x - w * 0.05} ${y - h * 0.48} L${x - w * 0.09} ${y - h * 0.62} L${x - w * 0.15} ${y - h * 0.56} Q${x - w * 0.1} ${y - h * 0.72} ${x - w * 0.055} ${y - h}Z" fill="${cap}"/>`;
export const rays = (cx, cy, R, n, c, o) => {
  let s = "";
  for (let i = 0; i < n; i++) {
    const a = ((i - 0.25) * 360) / n; // rayon centré sur la verticale
    s += `<path d="M${cx} ${cy} L${polar(cx, cy, R, a).join(" ")} L${polar(cx, cy, R, a + 180 / n).join(" ")}Z" fill="${c}" opacity="${o}"/>`;
  }
  return s;
};
const seigaiha = (x0, y0, w, h, r, c1, c2) => {
  let s = "";
  for (let y = y0, row = 0; y < y0 + h + r; y += r * 0.5, row++)
    for (let x = x0 - (row % 2 ? r : 0); x < x0 + w + r; x += r * 2)
      s += `<circle cx="${x}" cy="${y}" r="${r}" fill="${c1}" stroke="${c2}" stroke-width="4"/><circle cx="${x}" cy="${y}" r="${r * 0.62}" fill="none" stroke="${c2}" stroke-width="4"/><circle cx="${x}" cy="${y}" r="${r * 0.28}" fill="${c2}"/>`;
  return s;
};

// ── Badges (1024×1024, ronds, bord transparent) ─────────────────────────────
export function badgeSilentNight({ christmas }) {
  let ring = "";
  for (let i = 0; i < 24; i++) {
    const a = i * 15 + 7.5;
    if (a > 118 && a < 242) continue; // le ruban du titre
    ring += holly(...polar(512, 512, 444, a), 0.72, a + (i % 2 ? 100 : 80), i % 2 === 0);
  }
  for (const [a, c] of [
    [0, "#ffd23f"],
    [45, "#e3223a"],
    [90, "#4fc3ff"],
    [270, "#4fc3ff"],
    [315, "#e3223a"],
  ]) {
    const [x, y] = polar(512, 512, 444, a);
    ring += `<circle cx="${x}" cy="${y}" r="31" fill="${c}" stroke="#1a0d14" stroke-width="6"/><path d="M${x - 17} ${y - 6} a18 18 0 0 1 14 -14" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round"/>`;
  }
  return svg(
    1024,
    1024,
    `
    <circle cx="512" cy="512" r="506" fill="#d9a83a"/><circle cx="512" cy="512" r="494" fill="#0d2c1b"/>
    <g clip-path="url(#c)"><rect width="1024" height="1024" fill="#dce8f7"/>
      <image href="${christmas}" x="102" y="-346" width="820" height="1222"/>
      <rect y="820" width="1024" height="120" fill="url(#ground)"/>${snow(1024, 1024, 60, 21, 8)}</g>
    <circle cx="512" cy="512" r="398" fill="none" stroke="#f3cf6b" stroke-width="12"/>${ring}
    <path d="${`M${polar(512, 512, 498, 238).join(" ")} A498 498 0 0 0 ${polar(512, 512, 498, 122).join(" ")} L${polar(512, 512, 392, 122).join(" ")} A392 392 0 0 1 ${polar(512, 512, 392, 238).join(" ")}Z`}" fill="#a8152a" stroke="#f3cf6b" stroke-width="8"/>
    ${arcText("t", "SILENT NIGHT", 470, false, 74, "#fff3cf", "#4b0711")}`,
    `<clipPath id="c"><circle cx="512" cy="512" r="398"/></clipPath>${lin("ground", [
      [0, "#dce8f7", 0],
      [0.5, "#dce8f7"],
      [1, "#c4d9f0"],
    ])}`
  );
}

export function badgeFirstDawn() {
  let ring = "";
  for (let i = 0; i < 12; i++) {
    const a = i * 30;
    if (a > 125 && a < 235) continue;
    const [x, y] = polar(512, 512, 446, a);
    for (let k = 0; k < 5; k++) {
      const [px, py] = polar(x, y, 17, k * 72);
      ring += `<circle cx="${px}" cy="${py}" r="14" fill="${i % 2 ? "#fff" : "#ff8fa3"}" stroke="#7a1022" stroke-width="3"/>`;
    }
    ring += `<circle cx="${x}" cy="${y}" r="8" fill="#ffd23f"/>`;
  }
  return svg(
    1024,
    1024,
    `
    <circle cx="512" cy="512" r="506" fill="#f3cf6b"/><circle cx="512" cy="512" r="492" fill="#9d1328"/>
    <circle cx="512" cy="512" r="408" fill="#f3cf6b"/>
    <g clip-path="url(#c)"><rect width="1024" height="1024" fill="url(#sky)"/>
      ${rays(512, 400, 900, 18, "#fff2b8", 0.28)}
      <circle cx="512" cy="400" r="360" fill="url(#halo)"/><circle cx="512" cy="400" r="196" fill="#fff4d6"/><circle cx="512" cy="400" r="176" fill="#ff5a3c"/>
      ${fuji(512, 704, 860, 210, "#4a2a63", "#fff")}
      <g fill="#fff" opacity=".85"><path d="M110 470 h210 q26 0 26 -24 q0 -24 -28 -22 q-10 -36 -50 -28 q-30 -30 -60 0 q-44 -8 -50 30 q-48 0 -48 44Z"/><path d="M708 398 h196 q24 0 24 -22 t-26 -20 q-10 -32 -46 -26 q-28 -26 -56 2 q-40 -8 -46 26 q-46 0 -46 40Z"/></g>
      <rect y="700" width="1024" height="324" fill="#21336f"/>${seigaiha(0, 742, 1024, 280, 48, "#21336f", "#8fb4ff")}
      <path d="M462 700 h100 l80 324 h-260Z" fill="#ffb25a" opacity=".55"/>
      ${torii(512, 866, 300)}
      ${butterfly(752, 330, 0.95, "#3a8dff", "#d8f0ff", 18)}${butterfly(268, 300, 0.6, "#3a8dff", "#d8f0ff", -22)}</g>
    <circle cx="512" cy="512" r="398" fill="none" stroke="#7a1022" stroke-width="8"/>${ring}
    ${arcText("t", "FIRST DAWN", 476, false, 80, "#fff3cf", "#4b0711")}`,
    `<clipPath id="c"><circle cx="512" cy="512" r="398"/></clipPath>${lin("sky", [
      [0, "#3a2470"],
      [0.3, "#c4406f"],
      [0.55, "#ff9b52"],
      [0.72, "#ffe08a"],
    ])}${rad("halo", [
      [0, "#fff0b0", 0.95],
      [1, "#fff0b0", 0],
    ])}`
  );
}

// ── Contours d'avatar (512×512 ; l'avatar occupe le disque central, r = 186) ─
export const HOLE = 186;
export const ringLine = (r, w, c, extra = "") =>
  `<circle cx="256" cy="256" r="${r}" fill="none" stroke="${c}" stroke-width="${w}" ${extra}/>`;

/** Une animation dans un SVG marche aussi dans une balise <img>, et respecte ce réglage. */
export const motion = (css) =>
  `<style>@media (prefers-reduced-motion:no-preference){${css}}</style>`;

export function frameSantaHat() {
  const band =
    ringLine(206, 30, "#b0162a") +
    ringLine(206, 30, "#fff", 'stroke-dasharray="26 26"') +
    ringLine(223, 4, "#7a0c1c") +
    ringLine(189, 4, "#7a0c1c");
  const hat = `<g transform="translate(300 116) rotate(17)"><g class="tip"><path d="M-128 6 C-112 -70 -66 -112 6 -112 C92 -112 158 -62 176 48 L140 60 C128 18 112 -2 88 -14 C108 -2 118 12 124 26 Z" fill="#d81f36" stroke="#6b0a18" stroke-width="7" stroke-linejoin="round"/><path d="M-92 -22 C-76 -66 -40 -88 8 -90" stroke="#ff7d88" stroke-width="11" fill="none" stroke-linecap="round" opacity=".75"/><path d="M60 -28 Q100 -26 124 26" stroke="#8f0f22" stroke-width="7" fill="none" stroke-linecap="round"/><g class="pom"><circle cx="160" cy="72" r="34" fill="#fff" stroke="#b9c7d8" stroke-width="6"/><path d="M140 66 q8 -16 26 -14" stroke="#dfe8f3" stroke-width="6" fill="none" stroke-linecap="round"/></g></g>
    <path d="M-142 6 Q-4 -40 134 8 Q154 18 146 40 Q138 60 114 54 Q-4 14 -122 56 Q-146 60 -154 40 Q-158 16 -142 6Z" fill="#fff" stroke="#b9c7d8" stroke-width="6"/></g>`;
  let flakes = "";
  for (let i = 0; i < 10; i++)
    flakes += `<circle class="sn" style="animation-delay:${i * -0.47}s" cx="${40 + ((i * 97) % 430)}" cy="${330 + ((i * 53) % 90)}" r="${4 + (i % 3) * 2}" fill="#fff" stroke="#b9c7d8" stroke-width="1.5"/>`;
  return svg(
    512,
    512,
    band +
      hat +
      `<g mask="url(#ring)">${flakes}</g>` +
      motion(
        ".pom{animation:p 2.4s ease-in-out infinite;transform-origin:150px 40px}@keyframes p{0%,100%{transform:rotate(12deg)}50%{transform:rotate(-14deg)}}.sn{animation:s 4.7s linear infinite}@keyframes s{from{transform:translateY(-170px);opacity:0}20%{opacity:1}to{transform:translateY(130px);opacity:0}}"
      ),
    `<mask id="ring"><rect width="512" height="512" fill="#fff"/><circle cx="256" cy="256" r="${HOLE + 4}" fill="#000"/></mask>`
  );
}
export const HEART = "M0 14 C-34 -10 -22 -38 0 -20 C22 -38 34 -10 0 14Z";
export function frameValentine() {
  let s = ringLine(206, 30, "#8f1040") + ringLine(206, 18, "#ff5c93");
  for (let i = 0; i < 16; i++) {
    const [x, y] = polar(256, 256, 208, i * 22.5);
    s += `<g transform="translate(${x} ${y}) rotate(${i * 22.5}) scale(${i % 2 ? 0.85 : 1.35})"><path class="h" style="animation-delay:${-(i % 4) * 0.35}s" d="${HEART}" fill="${i % 2 ? "#fff" : "#ff2d6f"}" stroke="#6b0a30" stroke-width="4"/></g>`;
  }
  return svg(
    512,
    512,
    s +
      motion(
        ".h{animation:h 1.4s ease-in-out infinite}@keyframes h{30%{transform:scale(1.28)}60%{transform:scale(1)}}"
      )
  );
}
export function frameSakura() {
  let s = ringLine(204, 16, "#5b3a2e") + ringLine(208, 6, "#8a5a45");
  const flower = (k, c) =>
    `<g transform="scale(${k})">${[0, 72, 144, 216, 288].map((a) => `<path transform="rotate(${a})" d="M0 0 Q-15 -16 -7 -29 L0 -23 L7 -29 Q15 -16 0 0Z" fill="${c}" stroke="#c2527e" stroke-width="2.5"/>`).join("")}<circle r="5" fill="#ffd23f"/></g>`;
  for (let i = 0; i < 20; i++)
    s += `<g transform="translate(${polar(256, 256, 200 + (i % 3) * 9, i * 18).join(" ")}) rotate(${i * 40})">${flower(i % 3 ? 0.85 : 1.25, i % 2 ? "#ffd3e3" : "#ff9dc0")}</g>`;
  for (let i = 0; i < 7; i++)
    s += `<g transform="translate(${90 + i * 54} 20)"><path class="f" style="animation-delay:${-i * 0.9}s;animation-duration:${5 + (i % 3)}s" d="M0 0Q-9 10 0 20Q9 10 0 0Z" fill="#ffc0d6" stroke="#c2527e"/></g>`;
  return svg(
    512,
    512,
    s +
      motion(
        "@keyframes f{0%{transform:translate(0,-20px);opacity:0}15%,85%{opacity:1}100%{transform:translate(50px,470px) rotate(300deg);opacity:0}}.f{animation:f 6s linear infinite}"
      )
  );
}
export function frameEaster() {
  let s = ringLine(206, 30, "#3c8f4a") + ringLine(206, 30, "#7ed06a", 'stroke-dasharray="5 11"');
  const cols = [
    ["#ff9ac4", "#fff"],
    ["#7cc8ff", "#fff27a"],
    ["#ffe066", "#ff7b54"],
    ["#b79bff", "#fff"],
  ];
  for (let i = 0; i < 12; i++) {
    const [c, d] = cols[i % 4];
    s += `<g transform="translate(${polar(256, 256, 208, i * 30).join(" ")}) rotate(${i * 30})"><g class="e" style="animation-delay:${-i * 0.25}s"><path d="M0 -36 C22 -30 28 4 22 18 C14 34 -14 34 -22 18 C-28 4 -22 -30 0 -36Z" fill="${c}" stroke="#3a2a4a" stroke-width="4"/><path d="M-22 -2 L-13 7 L-4 -2 L5 7 L14 -2 L23 7" stroke="${d}" stroke-width="6" fill="none"/><circle cx="-6" cy="-18" r="4" fill="${d}"/><circle cx="8" cy="-16" r="4" fill="${d}"/></g></g>`;
  }
  return svg(
    512,
    512,
    s +
      motion(
        ".e{animation:e 1.8s ease-in-out infinite}@keyframes e{25%{transform:rotate(-9deg)}75%{transform:rotate(9deg)}}"
      )
  );
}
export function frameTanabata() {
  let s = ringLine(206, 40, "#131b4d") + ringLine(227, 4, "#8fb4ff") + ringLine(185, 4, "#8fb4ff");
  for (let i = 0; i < 26; i++)
    s += `<polygon class="s" style="animation-delay:${-((i * 7) % 13) * 0.3}s" transform="translate(${polar(256, 256, 192 + ((i * 11) % 28), i * 13.85).join(" ")})" points="0,-10 2.5,-2.5 10,0 2.5,2.5 0,10 -2.5,2.5 -10,0 -2.5,-2.5" fill="#fff6c9"/>`;
  const cols = ["#ff6b81", "#ffd23f", "#5fe08a", "#4fc3ff", "#c79bff"];
  for (let i = 0; i < 5; i++) {
    const [x, y] = polar(256, 256, 206, 128 + i * 26);
    s += `<g class="p" style="animation-delay:${-i * 0.5}s;transform-origin:${x}px ${y}px"><path d="M${x} ${y}V${y + 12}" stroke="#fff" stroke-width="3"/><rect x="${x - 11}" y="${y + 10}" width="22" height="46" fill="${cols[i]}" stroke="#131b4d" stroke-width="3"/><path d="M${x} ${y + 18}V${y + 46}" stroke="#131b4d" stroke-width="2.5" stroke-dasharray="6 4"/></g>`;
  }
  return svg(
    512,
    512,
    s +
      motion(
        ".s{animation:s 3.9s ease-in-out infinite}@keyframes s{50%{opacity:.15}}.p{animation:p 2.6s ease-in-out infinite}@keyframes p{50%{transform:rotate(9deg)}}"
      )
  );
}
export function frameLanterns() {
  let s =
    ringLine(206, 36, "#a30f1d") +
    ringLine(225, 6, "#f3cf6b") +
    ringLine(187, 6, "#f3cf6b") +
    ringLine(206, 8, "#f3cf6b", 'stroke-dasharray="3 22" stroke-linecap="round"');
  for (const [x, y, k, d] of [
    [70, 330, 1, 0],
    [442, 330, 1, 0.8],
    [140, 424, 0.8, 1.4],
    [372, 424, 0.8, 0.4],
  ])
    s += `<g class="l" style="animation-delay:-${d}s;transform-origin:${x}px ${y - 40 * k}px"><g transform="translate(${x} ${y}) scale(${k})"><path d="M0 -46V-26M0 30V46" stroke="#f3cf6b" stroke-width="5"/><ellipse rx="36" ry="28" fill="#ff3b30" stroke="#6b0a18" stroke-width="5"/><path d="M0 -28V28M-18 -24Q-28 0 -18 24M18 -24Q28 0 18 24" stroke="#ffb03b" stroke-width="4" fill="none"/><rect x="-16" y="-34" width="32" height="9" fill="#f3cf6b"/><rect x="-16" y="25" width="32" height="9" fill="#f3cf6b"/><path d="M-6 44V60M0 44V66M6 44V60" stroke="#ff3b30" stroke-width="4"/></g></g>`;
  return svg(
    512,
    512,
    s +
      motion(
        ".l{animation:l 3s ease-in-out infinite}@keyframes l{0%,100%{transform:rotate(-7deg)}50%{transform:rotate(7deg)}}"
      )
  );
}
export function frameBlueFlame() {
  let s = ringLine(200, 18, "#082a6b") + ringLine(196, 6, "#7fe9ff");
  for (let i = 0; i < 28; i++) {
    const h = 26 + ((i * 17) % 23);
    s += `<g transform="translate(${polar(256, 256, 200, (i * 360) / 28).join(" ")}) rotate(${(i * 360) / 28})"><path class="b" style="animation-delay:${-((i * 5) % 9) * 0.13}s" d="M-19 8 Q-20 -${h * 0.5} 2 -${h} Q0 -${h * 0.6} 13 -${h * 0.55} Q24 -8 18 8Z" fill="#1f8bff"/><path class="b" style="animation-delay:${-((i * 7) % 9) * 0.13}s" d="M-9 8 Q-10 -${h * 0.25} 2 -${h * 0.6} Q12 -8 9 8Z" fill="#c9f6ff"/></g>`;
  }
  return svg(
    512,
    512,
    s +
      motion(
        ".b{animation:b .9s ease-in-out infinite;transform-origin:0 8px}@keyframes b{50%{transform:scale(.86,1.28) skewX(7deg)}}"
      )
  );
}
export function frameVelvetWings() {
  const s =
    ringLine(206, 34, "#0e1a66") +
    ringLine(222, 5, "#e5c568") +
    ringLine(190, 5, "#e5c568") +
    ringLine(206, 5, "#6f8dff", 'stroke-dasharray="2 20" stroke-linecap="round"');
  const fly = [0, 120, 240]
    .map(
      (a, i) =>
        `<g transform="rotate(${a} 256 256)">${butterfly(256, 50, i ? 0.42 : 0.62, "#4fc3ff", "#e8f8ff", 0)}</g>`
    )
    .join("");
  return svg(
    512,
    512,
    `${s}<g class="o">${fly}</g>${motion(".o{animation:o 24s linear infinite;transform-origin:256px 256px}@keyframes o{to{transform:rotate(360deg)}}")}`
  );
}
export function frameHollyWreath() {
  let s = ringLine(204, 30, "#0f4a26");
  for (let i = 0; i < 30; i++)
    s += holly(
      ...polar(256, 256, 198 + (i % 2) * 20, i * 12),
      0.62,
      i * 12 + (i % 2 ? 112 : 66),
      i % 3 === 0
    );
  const [x, y] = [256, 462];
  for (let i = 0; i < 9; i++)
    s += `<polygon class="tw" style="animation-delay:${i * -0.53}s" points="${star(...polar(256, 256, 194 + (i % 3) * 14, i * 40 + 12), 15, 4, 4)}" fill="#fff8d8"/>`;
  s += motion(
    ".tw{transform-box:fill-box;transform-origin:center;animation:t 2.4s ease-in-out infinite}@keyframes t{0%,100%{transform:scale(.2);opacity:0}50%{transform:none;opacity:1}}.bow{transform-origin:256px 462px;animation:n 3s ease-in-out infinite}@keyframes n{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(5deg)}}"
  );
  return svg(
    512,
    512,
    `${s}<g class="bow" stroke="#5c0b18" stroke-width="5" stroke-linejoin="round"><path d="M${x} ${y} L${x - 30} ${y + 46} L${x - 4} ${y + 34} L${x} ${y}L${x + 30} ${y + 46} L${x + 4} ${y + 34}Z" fill="#b0162a"/><path d="M${x} ${y} Q${x - 66} ${y - 48} ${x - 72} ${y - 4} Q${x - 62} ${y + 34} ${x} ${y} Q${x + 66} ${y - 48} ${x + 72} ${y - 4} Q${x + 62} ${y + 34} ${x} ${y}Z" fill="#e3223a"/><circle cx="${x}" cy="${y}" r="15" fill="#ffd23f"/></g>`
  );
}
export function frameFairyLights() {
  let s = ringLine(206, 14, "#1b2a4a") + ringLine(206, 5, "#4d6aa6", 'stroke-dasharray="14 10"');
  const cols = ["#ff4a5c", "#ffd23f", "#4fc3ff", "#5fe08a", "#ff8ad4"];
  for (let i = 0; i < 20; i++) {
    const c = cols[i % 5];
    const [x, y] = polar(256, 256, 224, i * 18);
    s += `<circle class="g" style="animation-delay:${-(i % 4) * 0.4}s" cx="${x}" cy="${y}" r="27" fill="${c}" opacity=".28"/><g transform="translate(${x} ${y}) rotate(${i * 18})"><rect x="-6" y="6" width="12" height="11" fill="#1b2a4a"/><path d="M0 -20 Q15 -6 10 7 H-10 Q-15 -6 0 -20Z" fill="${c}" stroke="#fff" stroke-width="2"/><path d="M-3 -10 Q-7 -3 -5 2" stroke="#fff" stroke-width="3" fill="none"/></g>`;
  }
  return svg(
    512,
    512,
    s + motion(".g{animation:g 1.6s ease-in-out infinite}@keyframes g{50%{opacity:.75}}")
  );
}
export function frameJackFrost({ jack }) {
  let s =
    ringLine(206, 42, "#0c1c3f") +
    ringLine(206, 32, "#3f6fe0") +
    ringLine(
      214,
      7,
      "#a9c6ff",
      'stroke-dasharray="150 1400" stroke-linecap="round" class="gl" style="transform:rotate(200deg);transform-origin:256px 256px"'
    );
  for (let i = 0; i < 20; i++) {
    const a = i * 18;
    if (a > 92 && a < 170) continue; // la place de Jack
    const [x, y] = polar(256, 256, 206, a);
    s += `<g transform="translate(${x} ${y}) rotate(${a})" stroke="#fff" stroke-width="3.5" stroke-linecap="round"><path class="fl" style="animation-delay:${i * -0.31}s" d="M0 -11V11M-9.5 -5.5L9.5 5.5M-9.5 5.5L9.5 -5.5"/></g>`;
  }
  return svg(
    512,
    512,
    `${s}<image class="jk" href="${jack}" x="296" y="304" width="212" height="200"/>${motion(".fl{animation:f 3.1s ease-in-out infinite}@keyframes f{50%{transform:rotate(60deg) scale(.7)}}.gl{transform-origin:256px 256px;animation:g 9s linear infinite}@keyframes g{from{transform:rotate(200deg)}to{transform:rotate(560deg)}}.jk{transform-origin:402px 500px;animation:j 2.6s ease-in-out infinite}@keyframes j{0%,56%,100%{transform:none}64%{transform:scale(1.06,.92)}76%{transform:translateY(-15px) rotate(-5deg) scale(.97,1.04)}88%{transform:scale(1.05,.94)}}")}`
  );
}
export function frameMidnightClock() {
  let s = ringLine(212, 52, "#062b33") + ringLine(238, 5, "#6fffd0") + ringLine(188, 5, "#6fffd0");
  for (let i = 0; i < 60; i++)
    if (i % 5)
      s += `<path d="M${polar(256, 256, 234, i * 6).join(" ")} L${polar(256, 256, 226, i * 6).join(" ")}" stroke="#6fffd0" stroke-width="2.5"/>`;
  ["XII", "I", "II", "III", "IV", "V", "", "VII", "VIII", "IX", "X", "XI"].forEach((n, i) => {
    const [x, y] = polar(256, 256, 211, i * 30);
    s += `<text transform="translate(${x} ${y}) rotate(${i * 30})" text-anchor="middle" dominant-baseline="central" font-family="Cinzel,Georgia,serif" font-weight="700" font-size="${i ? 25 : 32}" fill="${i ? "#c9fff0" : "#ffe27a"}">${n}</text>`;
  });
  return svg(
    512,
    512,
    `${s}<path d="M256 4 L268 26 L256 22 L244 26Z" fill="#ffe27a"/><circle cx="256" cy="488" r="18" fill="#ffe27a"/><circle cx="265" cy="483" r="16" fill="#062b33"/><g class="turn"><path d="M256 40V72" stroke="#ffe27a" stroke-width="7" stroke-linecap="round"/><circle cx="256" cy="40" r="7" fill="#fff"/></g>${motion(".turn{animation:t 60s linear infinite;transform-origin:256px 256px}@keyframes t{to{transform:rotate(360deg)}}")}`
  );
}
export function frameShimenawa() {
  let s = ringLine(206, 38, "#8a6322");
  for (let i = 0; i < 44; i++) {
    const a = (i * 360) / 44;
    s += `<path d="M${polar(256, 256, 188, a).join(" ")} Q${polar(256, 256, 210, a + 1).join(" ")} ${polar(256, 256, 225, a + 11).join(" ")}" stroke="${i % 2 ? "#f0cf86" : "#d9ae58"}" stroke-width="10" fill="none" stroke-linecap="round"/>`;
  }
  const shide = (x, y, k) =>
    `<g transform="translate(${x} ${y}) scale(${k})"><path class="sh" style="animation-delay:${-x / 130}s" d="M-9 0 H11 V20 H25 L9 42 H23 L3 74 L6 48 H-9 L4 26 H-9Z" fill="#fff" stroke="#8a1424" stroke-width="3" stroke-linejoin="round"/></g>`;
  s += shide(104, 384, 1.25) + shide(402, 384, 1.25) + shide(172, 432, 1) + shide(334, 432, 1);
  s += `<g transform="translate(256 466)"><path d="M-46 -6 Q-28 -34 0 -14 Q28 -34 46 -6 Q28 6 0 0 Q-28 6 -46 -6Z" fill="#2f8a45" stroke="#0f3d1c" stroke-width="4"/><circle r="26" fill="#ff8a1f" stroke="#8a3a08" stroke-width="5" cy="8"/><circle cx="-8" cy="0" r="5" fill="#ffd9a0"/></g>`;
  return svg(
    512,
    512,
    s +
      motion(
        ".sh{transform-origin:0 0;animation:w 3.4s ease-in-out infinite}@keyframes w{0%,100%{transform:rotate(-9deg)}50%{transform:rotate(11deg) skewX(-5deg)}}"
      )
  );
}
export function frameFireworks() {
  let s = ringLine(206, 34, "#1a1140") + ringLine(222, 5, "#f3cf6b") + ringLine(190, 5, "#f3cf6b");
  const cols = ["#ffd23f", "#ff5a8a", "#4fc3ff", "#a77bff"];
  for (let i = 0; i < 8; i++)
    s += `<g class="fw" style="animation-delay:${((i * 3) % 8) * -0.4}s">${firework(...polar(256, 256, 211, i * 45), i % 2 ? 30 : 44, cols[i % 4], "#fff", i % 2 ? 8 : 10, 2.4)}</g>`;
  return svg(
    512,
    512,
    s +
      motion(
        ".fw{transform-box:fill-box;transform-origin:center;animation:b 3.2s ease-out infinite}@keyframes b{0%{transform:scale(.2);opacity:0}25%{transform:scale(1.08);opacity:1}70%{transform:none;opacity:1}100%{transform:scale(1.1);opacity:0}}"
      )
  );
}

// ── Fonds (1080×1920) ───────────────────────────────────────────────────────
export function wallSilentNight({ jack }) {
  let win = "";
  const house = (x, y, w, h, c) => {
    win += `<path d="M${x} ${y} v${-h} l${w / 2} ${-h * 0.62} l${w / 2} ${h * 0.62} v${h}Z" fill="${c}"/><path d="M${x - 22} ${y - h + 14} L${x + w / 2} ${y - h * 1.7} L${x + w + 22} ${y - h + 14} Q${x + w * 0.8} ${y - h - 6} ${x + w / 2} ${y - h * 1.4} Q${x + w * 0.2} ${y - h - 6} ${x - 22} ${y - h + 14}Z" fill="#eef8ff"/>`;
    for (const dx of [0.2, 0.58])
      win += `<rect x="${x + w * dx}" y="${y - h * 0.72}" width="${w * 0.22}" height="${h * 0.34}" fill="#ffd57a"/><rect x="${x + w * dx - 16}" y="${y - h * 0.72 - 16}" width="${w * 0.22 + 32}" height="${h * 0.34 + 32}" fill="#ffd57a" opacity=".2"/>`;
  };
  house(90, 1392, 190, 130, "#1c2f5c");
  house(330, 1372, 150, 104, "#233a6d");
  house(790, 1398, 210, 140, "#1c2f5c");
  house(610, 1370, 140, 98, "#233a6d");
  return svg(
    1080,
    1920,
    `<rect width="1080" height="1920" fill="url(#s)"/>${stars(1080, 1000, 230)}
    <circle cx="700" cy="470" r="520" fill="url(#h)"/><circle cx="700" cy="470" r="196" fill="#fff6d2"/><g fill="#e6d59a" opacity=".55"><circle cx="640" cy="420" r="34"/><circle cx="760" cy="510" r="48"/><circle cx="712" cy="372" r="18"/></g>
    ${ridge(1080, 1180, 260, 5, "#1a3f7d", 1920)}${ridge(1080, 1290, 170, 9, "#15325f", 1920)}${win}
    <path d="M0 1390 Q300 1330 600 1380 T1080 1370 V1920 H0Z" fill="#dff0ff"/>
    ${pine(110, 1560, 420, "#0c2b50")}${pine(985, 1570, 480, "#0c2b50")}${pine(270, 1500, 240, "#123c6b")}${pine(840, 1500, 230, "#123c6b")}
    <path d="M0 1560 Q320 1480 640 1546 T1080 1530 V1920 H0Z" fill="#b8d8f5"/><path d="M0 1720 Q360 1640 720 1712 T1080 1690 V1920 H0Z" fill="#8db9e4"/>
    <ellipse cx="548" cy="1724" rx="250" ry="26" fill="#5d8cbb" opacity=".45"/><image href="${jack}" x="328" y="1336" width="424" height="400"/>${snow(1080, 1920, 260, 33, 9)}`,
    lin("s", [
      [0, "#050c26"],
      [0.4, "#123070"],
      [0.7, "#4f86c9"],
    ]) +
      rad("h", [
        [0, "#fff6d2", 0.6],
        [1, "#fff6d2", 0],
      ])
  );
}
export function wallFirstDawn() {
  return svg(
    1080,
    1920,
    `<rect width="1080" height="1920" fill="url(#s)"/>${rays(540, 760, 1700, 22, "#fff2b8", 0.22)}
    <circle cx="540" cy="760" r="620" fill="url(#h)"/><circle cx="540" cy="760" r="286" fill="#fff4d6"/><circle cx="540" cy="760" r="260" fill="#ff5a3c"/>
    ${fuji(540, 1240, 1500, 340, "#4a2a63", "#fff")}
    <g fill="#fff" opacity=".8"><path d="M-40 700 h330 q40 0 40 -36 q0 -36 -42 -34 q-16 -54 -76 -42 q-46 -44 -92 0 q-66 -12 -76 46 q-84 0 -84 66Z"/><path d="M760 560 h300 q38 0 38 -34 t-42 -30 q-16 -48 -70 -40 q-42 -40 -86 2 q-60 -10 -70 40 q-70 0 -70 62Z"/></g>
    <rect y="1230" width="1080" height="690" fill="#21336f"/>${seigaiha(0, 1296, 1080, 640, 78, "#21336f", "#8fb4ff")}
    <path d="M440 1230 h200 l170 690 h-540Z" fill="#ffb25a" opacity=".5"/>${torii(540, 1600, 560)}
    ${butterfly(840, 330, 1.5, "#3a8dff", "#d8f0ff", 20)}${butterfly(200, 330, 0.9, "#3a8dff", "#d8f0ff", -24)}${butterfly(930, 900, 0.6, "#3a8dff", "#d8f0ff", 8)}`,
    lin("s", [
      [0, "#241a52"],
      [0.22, "#a8386f"],
      [0.42, "#ff9b52"],
      [0.6, "#ffe08a"],
    ]) +
      rad("h", [
        [0, "#fff0b0", 0.9],
        [1, "#fff0b0", 0],
      ])
  );
}
export function wallMidnight() {
  const r = rng(4);
  let city = "";
  for (let x = -20; x < 1080;) {
    const w = 60 + r() * 90;
    const h = 150 + r() * 380;
    city += `<rect x="${x.toFixed(0)}" y="${(1700 - h).toFixed(0)}" width="${w.toFixed(0)}" height="${(h + 220).toFixed(0)}" fill="#03171c"/>`;
    for (let k = 0; k < 7; k++)
      if (r() > 0.45)
        city += `<rect x="${(x + 10 + r() * (w - 26)).toFixed(0)}" y="${(1716 - h + r() * h).toFixed(0)}" width="9" height="14" fill="#a8ffe4" opacity=".75"/>`;
    x += w;
  }
  return svg(
    1080,
    1920,
    `<rect width="1080" height="1920" fill="url(#s)"/>${stars(1080, 1300, 170, 8)}
    <circle cx="540" cy="760" r="700" fill="url(#h)"/>${clock(540, 760, 372, "#ffe9a8", "#07323b")}
    ${firework(196, 300, 170, "#ffd23f", "#fff")}${firework(890, 260, 210, "#6fffd0", "#fff", 22)}${firework(160, 1190, 130, "#ff5a8a", "#fff")}${firework(930, 1240, 170, "#4fc3ff", "#fff")}
    ${city}<rect y="1500" width="1080" height="420" fill="url(#g)"/>`,
    lin("s", [
      [0, "#021a1f"],
      [0.5, "#0a5a55"],
      [0.9, "#18a07c"],
    ]) +
      rad("h", [
        [0, "#9bffdc", 0.45],
        [1, "#9bffdc", 0],
      ]) +
      lin("g", [
        [0, "#03171c", 0],
        [1, "#010b0e"],
      ])
  );
}
export function wallPhantomXmas() {
  let tree = "";
  const r = rng(11);
  for (let i = 0; i < 9; i++) {
    const y = 420 + i * 122;
    const w = 70 + i * 50;
    const j = i % 2 ? 26 : -26;
    tree += `<path d="M${540 - w + j} ${y + 128} L${540 - w * 0.55} ${y} L${540 + w * 0.62} ${y - 24} L${540 + w - j} ${y + 104}Z" fill="${i % 2 ? "#fff" : "#0a0a0a"}" stroke="${i % 2 ? "#0a0a0a" : "#fff"}" stroke-width="10"/>`;
    for (let k = 0; k <= i / 2; k++)
      tree += `<polygon points="${star(540 - w * 0.6 + r() * w * 1.2, y + 58, 26, 11, 5, r() * 60)}" fill="${i % 2 ? "#e60012" : "#ffd23f"}"/>`;
  }
  let dots = "";
  for (let y = 0; y < 26; y++)
    for (let x = 0; x < 28; x++)
      dots += `<circle cx="${x * 40 + (y % 2) * 20}" cy="${1140 + y * 32}" r="${(y * 0.55).toFixed(1)}"/>`;
  return svg(
    1080,
    1920,
    `<rect width="1080" height="1920" fill="#e60012"/>${rays(540, 900, 1700, 16, "#8c0010", 0.75)}<g fill="#0a0a0a">${dots}</g>
    <path d="M0 1560 L1080 1440 V1920 H0Z" fill="#0a0a0a"/><path d="M0 1600 L1080 1484 V1504 L0 1628Z" fill="#fff"/>${tree}
    <polygon points="${star(540, 360, 150, 62, 5, -8)}" fill="#0a0a0a"/><polygon points="${star(540, 360, 126, 52, 5, -8)}" fill="#fff"/><polygon points="${star(540, 360, 88, 36, 5, -8)}" fill="#ffd23f"/>${snow(1080, 1920, 90, 17, 12)}`
  );
}

/** Souvenirs de velours : le Compendium ouvert, des arcanes qui s'en échappent. */
export function badgeVelvetMemories() {
  let ring = "";
  for (let i = 0; i < 24; i++) {
    const a = i * 15;
    if (a > 118 && a < 242) continue;
    const [x, y] = polar(512, 512, 446, a);
    ring +=
      i % 2
        ? `<circle cx="${x}" cy="${y}" r="9" fill="#f3cf6b"/>`
        : `<polygon points="${star(x, y, 26, 9, 4)}" fill="#fff3cf"/>`;
  }
  const card = (
    x,
    y,
    rot,
    k,
    sign
  ) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${k})">
    <rect x="-70" y="-112" width="140" height="224" rx="12" fill="#0d1a6b" stroke="#f3cf6b" stroke-width="9"/>
    <rect x="-52" y="-94" width="104" height="188" rx="6" fill="none" stroke="#f3cf6b" stroke-width="3"/>${sign}</g>`;
  const moon = `<path d="M18 -44 A46 46 0 1 0 18 44 A36 36 0 1 1 18 -44Z" fill="#fff3cf"/>`;
  const sun = `<polygon points="${star(0, 0, 52, 30, 12)}" fill="#ffd96b"/><circle r="24" fill="#fff3cf"/>`;
  const page = (
    s
  ) => `<g transform="scale(${s} 1)"><path d="M0 0 C70 -58 190 -64 292 -26 L292 176 C190 140 70 146 0 200Z" fill="url(#page)" stroke="#7a5a1c" stroke-width="5"/>
    <g stroke="#b99b5b" stroke-width="7" stroke-linecap="round" fill="none">${[0, 1, 2, 3].map((i) => `<path d="M44 ${20 + i * 34} C104 ${-14 + i * 34} 180 ${-18 + i * 34} 250 ${2 + i * 34}"/>`).join("")}</g></g>`;
  return svg(
    1024,
    1024,
    `
    <circle cx="512" cy="512" r="506" fill="#f3cf6b"/><circle cx="512" cy="512" r="492" fill="#101c78"/>
    <circle cx="512" cy="512" r="408" fill="#f3cf6b"/>
    <g clip-path="url(#c)"><rect width="1024" height="1024" fill="url(#velvet)"/>
      ${Array.from({ length: 12 }, (_, i) => `<rect x="${i * 86}" width="86" height="1024" fill="url(#fold)"/>`).join("")}
      ${rays(512, 640, 900, 16, "#9fc0ff", 0.2)}
      <circle cx="512" cy="560" r="380" fill="url(#halo)"/>
      ${card(330, 380, -24, 1, moon)}${card(694, 380, 24, 1, sun)}
      ${card(512, 318, 0, 1.12, `<polygon points="${star(0, 0, 62, 20, 4)}" fill="#fff3cf"/>`)}
      <g transform="translate(512 610)">
        <path d="M-318 -8 L0 34 L318 -8 L318 212 L0 236 L-318 212Z" fill="#5b0f2b" stroke="#f3cf6b" stroke-width="9" stroke-linejoin="round"/>
        ${page(-1)}${page(1)}<path d="M0 0 V200" stroke="#7a5a1c" stroke-width="6"/></g>
      ${butterfly(512, 548, 1.05, "#3a8dff", "#d8f0ff", 0)}${butterfly(232, 560, 0.55, "#3a8dff", "#d8f0ff", -24)}${butterfly(796, 544, 0.55, "#3a8dff", "#d8f0ff", 24)}</g>
    <circle cx="512" cy="512" r="398" fill="none" stroke="#0a1147" stroke-width="8"/>${ring}
    ${arcText("t", "VELVET MEMORIES", 476, false, 68, "#fff3cf", "#060a2c")}`,
    `<clipPath id="c"><circle cx="512" cy="512" r="398"/></clipPath>${lin("velvet", [
      [0, "#0a1147"],
      [0.55, "#2443c4"],
      [1, "#0a1147"],
    ])}${lin(
      "fold",
      [
        [0, "#00001c", 0.45],
        [0.5, "#7d9bff", 0.14],
        [1, "#00001c", 0.45],
      ],
      'x1="0" y1="0" x2="1" y2="0"'
    )}${lin("page", [
      [0, "#fffaf0"],
      [1, "#ecd9ae"],
    ])}${rad("halo", [
      [0, "#cfe0ff", 0.85],
      [1, "#cfe0ff", 0],
    ])}`
  );
}
// ── Contours sans fête : un par badge qui se gagne en jouant ──
export function framePhantomStars() {
  let s =
    ringLine(206, 40, "#0b0b0b") +
    ringLine(189, 6, "#d9001b") +
    `<g class="sp">${ringLine(206, 5, "#d9001b", 'stroke-dasharray="38 16 8 16"')}</g>`;
  for (let i = 0; i < 12; i++) {
    const big = i % 3 === 0;
    const [x, y] = polar(256, 256, 214, i * 30 + 15);
    s += `<g transform="translate(${x} ${y}) rotate(${i * 47})"><g class="st" style="animation-delay:${((i * 5) % 12) * -0.2}s"><polygon points="${star(0, 0, big ? 39 : 24, big ? 17 : 10)}" fill="${i % 2 ? "#fff" : "#d9001b"}" stroke="${i % 2 ? "#0b0b0b" : "#fff"}" stroke-width="${big ? 6 : 4}" stroke-linejoin="round"/></g></g>`;
  }
  return svg(
    512,
    512,
    s +
      motion(
        ".st{animation:a 2.4s cubic-bezier(.3,1.6,.6,1) infinite}@keyframes a{0%,60%,100%{transform:none}75%{transform:scale(1.28) rotate(20deg)}}.sp{transform-origin:256px 256px;animation:r 16s linear infinite}@keyframes r{to{transform:rotate(-360deg)}}"
      )
  );
}
export function frameMidnightChannel() {
  const bars = ["#e8313a", "#ff8a00", "#fff", "#3bb54a", "#1f7fe0", "#1a1a1a"];
  const arc = (r, a, b) =>
    `M${polar(256, 256, r, a).join(" ")} A${r} ${r} 0 0 1 ${polar(256, 256, r, b).join(" ")}`;
  let s = ringLine(206, 42, "#1a1a1a") + ringLine(206, 32, "#ffe100");
  for (const from of [20, 200])
    bars.forEach(
      (c, i) =>
        (s += `<path class="bar" style="animation-delay:${i * -0.25}s" d="${arc(206, from + i * 11, from + (i + 1) * 11 + 0.4)}" stroke="${c}" stroke-width="32" fill="none"/>`)
    );
  const tv = (
    x,
    y,
    k,
    rot
  ) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${k})"><path d="M-20 -58 L0 -34 L24 -62" stroke="#1a1a1a" stroke-width="7" fill="none" stroke-linecap="round"/><rect x="-52" y="-38" width="104" height="78" rx="14" fill="#1a1a1a" stroke="#ffe100" stroke-width="5"/><rect x="-42" y="-28" width="66" height="58" rx="8" fill="#cfe9ff"/>
    ${Array.from({ length: 14 }, (_, i) => `<rect class="sta" style="animation-delay:${((i * 7) % 5) * -0.09}s" x="${-42 + ((i * 29) % 52)}" y="${-28 + ((i * 17) % 52)}" width="14" height="6" fill="${i % 2 ? "#1a1a1a" : "#fff"}"/>`).join("")}
    <circle cx="38" cy="-14" r="6" fill="#ffe100"/><circle cx="38" cy="6" r="6" fill="#e8313a"/></g>`;
  return svg(
    512,
    512,
    s +
      tv(424, 408, 1, 8) +
      tv(92, 108, 0.72, -10) +
      motion(
        ".sta{animation:s .45s steps(2) infinite}@keyframes s{50%{transform:translate(9px,14px);opacity:.15}}.bar{animation:b 1.5s ease-in-out infinite}@keyframes b{50%{opacity:.55}}"
      )
  );
}
export function frameFullMoon() {
  let s = ringLine(206, 42, "#04204a") + ringLine(228, 4, "#7fe9ff") + ringLine(186, 4, "#7fe9ff");
  let defs = "";
  // Huit phases : la pleine lune en haut, la nouvelle en bas
  for (let i = 0; i < 8; i++) {
    const [x, y] = polar(256, 256, 207, i * 45);
    const r = i ? 17 : 40;
    const off = [99, 1.5, 1, 0.5, 0, -0.5, -1, -1.5][i] * r;
    defs += `<clipPath id="m${i}"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath>`;
    s += `<g class="mo" style="animation-delay:${i * 0.5}s"><circle cx="${x}" cy="${y}" r="${r}" fill="#f3fff0" stroke="#7fe9ff" stroke-width="3"/><g clip-path="url(#m${i})"><circle cx="${x + off}" cy="${y}" r="${r}" fill="#0a3a78"/>${i ? "" : `<g fill="#a9d7be" opacity=".7"><circle cx="${x - 12}" cy="${y - 10}" r="8"/><circle cx="${x + 13}" cy="${y + 8}" r="11"/><circle cx="${x - 6}" cy="${y + 18}" r="5"/></g>`}</g></g>`;
  }
  return svg(
    512,
    512,
    `<circle class="ha" cx="256" cy="49" r="66" fill="url(#halo)"/>${s}${motion(".mo{animation:m 4s ease-in-out infinite}@keyframes m{0%,40%,100%{filter:brightness(.9)}15%{filter:brightness(1.15)}}.ha{animation:h 4s ease-in-out infinite;transform-origin:256px 49px}@keyframes h{50%{transform:scale(1.25)}}")}`,
    defs +
      rad("halo", [
        [0, "#d9fff0", 0.95],
        [1, "#7fe9ff", 0],
      ])
  );
}
export function frameEqualizer() {
  let s = ringLine(195, 16, "#101014") + ringLine(195, 3, "#f5f5f7", 'stroke-dasharray="3 9"');
  for (let i = 0; i < 60; i++) {
    const h = 16 + 30 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6));
    s += `<g transform="translate(${polar(256, 256, 203, i * 6).join(" ")}) rotate(${i * 6})"><rect class="q" style="animation-delay:${((i * 11) % 17) * -0.09}s;animation-duration:${0.8 + (i % 4) * 0.14}s" x="-6.5" y="${-h}" width="13" height="${h}" rx="4" fill="hsl(${i <= 30 ? 340 - i * 5 : 190 + (i - 30) * 5} 95% 58%)" stroke="#101014" stroke-width="2"/></g>`;
  }
  return svg(
    512,
    512,
    s +
      motion(
        ".q{animation:q 1s ease-in-out infinite}@keyframes q{0%,100%{transform:scaleY(.4)}50%{transform:scaleY(1.05)}}"
      )
  );
}
export function frameArcana() {
  const signs = [
    `<path d="M5 -13 A14 14 0 1 0 5 13 A11 11 0 1 1 5 -13Z" fill="#fff3cf"/>`,
    `<polygon points="${star(0, 0, 16, 8, 8)}" fill="#ffd96b"/>`,
    `<polygon points="${star(0, 0, 17, 6, 4)}" fill="#d8f0ff"/>`,
  ];
  let cards = "";
  for (let i = 0; i < 9; i++)
    cards += `<g transform="rotate(${i * 40} 256 256) translate(256 47)"><g class="ca" style="animation-delay:${i * -0.6}s"><rect x="-21" y="-33" width="42" height="66" rx="6" fill="${["#0d1a6b", "#5b0f2b", "#114a3a"][i % 3]}" stroke="#f3cf6b" stroke-width="5"/>${signs[i % 3]}</g></g>`;
  return svg(
    512,
    512,
    `${ringLine(206, 30, "#0a1147")}${ringLine(222, 4, "#f3cf6b")}${ringLine(190, 4, "#f3cf6b")}<g class="o">${cards}</g>${motion(".o{animation:o 40s linear infinite;transform-origin:256px 256px}@keyframes o{to{transform:rotate(360deg)}}.ca{animation:c 5.4s ease-in-out infinite}@keyframes c{0%,70%,100%{transform:none}85%{transform:scaleX(-1)}}")}`
  );
}
export function frameGoldenSeal() {
  let rayon = "";
  for (let i = 0; i < 24; i++)
    rayon += `<path transform="rotate(${i * 15} 256 256)" d="M242 34 L256 ${i % 2 ? 14 : 3} L270 34Z" fill="${i % 2 ? "#d9b45a" : "#ffe7a8"}" stroke="#2b0b3a" stroke-width="3"/>`;
  let key = "";
  for (let i = 0; i < 20; i++)
    key += `<path transform="rotate(${i * 18} 256 256) translate(256 50)" d="M-30 13 V-12 H20 V8 H-10 V-1 H6" fill="none" stroke="#ffe7a8" stroke-width="5"/>`;
  return svg(
    512,
    512,
    `<g class="so">${rayon}</g>${ringLine(206, 38, "#4a1550")}${ringLine(226, 5, "#d9b45a")}${ringLine(188, 5, "#d9b45a")}<g class="ke">${key}</g>${butterfly(256, 462, 0.62, "#ffcf4d", "#fff6d8", 180)}${motion(".so,.ke{transform-origin:256px 256px;animation:o 50s linear infinite}.ke{animation-direction:reverse}@keyframes o{to{transform:rotate(360deg)}}")}`
  );
}
export function frameShadowEyes() {
  let s = "";
  for (let i = 0; i < 26; i++)
    s += `<circle class="fu" style="animation-delay:${((i * 7) % 13) * -0.3}s" cx="${polar(256, 256, 216, i * 13.85)[0]}" cy="${polar(256, 256, 216, i * 13.85)[1]}" r="${19 + (i % 3) * 4}" fill="${["#1b0730", "#3b0f63", "#260a47"][i % 3]}"/>`;
  s += ringLine(204, 30, "#1b0730") + ringLine(189, 5, "#a24bff");
  for (let i = 0; i < 6; i++) {
    const eye = (k) =>
      `<g transform="translate(${k * 21} 0) rotate(${k * 16}) scale(1.6)"><path d="M-11 0 Q0 -11 11 0 Q0 9 -11 0Z" fill="#ffe14d"/><ellipse rx="2.4" ry="5.5" fill="#1b0730"/></g>`;
    s += `<g transform="translate(${polar(256, 256, 211, i * 60 + 30).join(" ")})"><g class="ey" style="animation-delay:${i * -1.1}s">${eye(-1)}${eye(1)}</g></g>`;
  }
  return svg(
    512,
    512,
    s +
      motion(
        ".fu{transform-box:fill-box;transform-origin:center;animation:f 3.9s ease-in-out infinite}@keyframes f{50%{transform:scale(1.32)}}.ey{animation:e 4.4s linear infinite}@keyframes e{0%,88%,100%{transform:none}94%{transform:scaleY(.06)}}"
      )
  );
}

// ── Badges de jeu : même gabarit, un anneau et une scène ──
export const disque = ({ ring, edge, orne, scene, texte, taille = 72, encre, cerne, defs }) =>
  svg(
    1024,
    1024,
    `
    <circle cx="512" cy="512" r="506" fill="${edge}"/><circle cx="512" cy="512" r="492" fill="${ring}"/>
    <circle cx="512" cy="512" r="408" fill="${edge}"/><g clip-path="url(#c)">${scene}</g>
    <circle cx="512" cy="512" r="398" fill="none" stroke="${cerne}" stroke-width="8"/>
    ${Array.from({ length: 24 }, (_, i) => i * 15)
      .filter((a) => a <= 112 || a >= 248)
      .map((a, i) => orne(...polar(512, 512, 446, a), i, a))
      .join("")}
    ${arcText("t", texte, 476, false, taille, encre, cerne)}`,
    `<clipPath id="c"><circle cx="512" cy="512" r="398"/></clipPath>${defs}`
  );
export const losange = (c1, c2) => (x, y, i) =>
  i % 2
    ? `<circle cx="${x}" cy="${y}" r="8" fill="${c2}"/>`
    : `<polygon points="${star(x, y, 25, 9, 4)}" fill="${c1}"/>`;

/** Fil rouge : deux masques que relie un même fil, noué en cœur. */
export function badgeRedString() {
  const masque = (
    x,
    y,
    rot,
    k,
    face,
    trait
  ) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${k} ${Math.abs(k)})">
    <path d="M-120 -70 C-78 -128 78 -128 120 -70 C142 10 96 122 0 158 C-96 122 -142 10 -120 -70Z" fill="${face}" stroke="${trait}" stroke-width="10" stroke-linejoin="round"/>
    <path d="M-84 -18 Q-52 -58 -18 -14 Q-52 6 -84 -18Z M84 -18 Q52 -58 18 -14 Q52 6 84 -18Z" fill="${trait}"/>
    <path d="M-40 74 Q0 108 40 74" stroke="${trait}" stroke-width="11" fill="none" stroke-linecap="round"/>
    <path d="M-52 8 V44" stroke="#e0234a" stroke-width="11" stroke-linecap="round"/></g>`;
  const fil =
    "M116 700 C210 900 330 820 396 700 C470 566 512 640 512 700 C512 640 554 566 628 700 C694 820 814 900 908 700";
  const coeur =
    "M512 366 C452 262 318 300 338 412 C352 494 452 540 512 612 C572 540 672 494 686 412 C706 300 572 262 512 366Z";
  return disque({
    ring: "#6b1233",
    edge: "#f6c9d4",
    cerne: "#3a0519",
    encre: "#fff",
    texte: "RED STRING",
    taille: 84,
    orne: losange("#ffd7e2", "#ff6f91"),
    defs:
      lin("fond", [
        [0, "#231152"],
        [0.5, "#8d2a6b"],
        [1, "#ff8f7a"],
      ]) +
      rad("halo", [
        [0, "#ffe3ea", 0.95],
        [1, "#ff9db5", 0],
      ]),
    scene: `<rect width="1024" height="1024" fill="url(#fond)"/>${rays(512, 440, 900, 18, "#ffd7e2", 0.13)}<circle cx="512" cy="440" r="330" fill="url(#halo)"/>
      <path d="${coeur}" fill="#e0234a" opacity=".22"/><path d="${coeur}" fill="none" stroke="#5c0720" stroke-width="28"/><path d="${coeur}" fill="none" stroke="#ff2f5c" stroke-width="16"/>
      ${masque(272, 610, -14, 1.04, "#fff8ee", "#2a0b3d")}${masque(752, 610, 14, 1.04, "#2a0b3d", "#ffd7e2")}
      <path d="${fil}" fill="none" stroke="#5c0720" stroke-width="26" stroke-linecap="round"/><path d="${fil}" fill="none" stroke="#ff2f5c" stroke-width="15" stroke-linecap="round"/>
      <circle cx="512" cy="686" r="25" fill="#ff2f5c" stroke="#5c0720" stroke-width="7"/>${butterfly(512, 226, 0.8, "#3a8dff", "#d8f0ff", 0)}`,
  });
}
/** Défis : une carte de visite clouée par une dague, en rouge et noir. */
export function badgeCallingCard() {
  const eclat = (x, y, R, rot, f, s) =>
    `<polygon points="${star(x, y, R, R * 0.42, 5, rot)}" fill="${f}" stroke="${s}" stroke-width="9" stroke-linejoin="round"/>`;
  let trame = "";
  for (let y = 0; y < 12; y++)
    for (let x = 0; x < 22; x++)
      trame += `<circle cx="${x * 48 + (y % 2) * 24}" cy="${1010 - y * 40}" r="${Math.max(1, 17 - y * 1.5)}" fill="#0b0b0b"/>`;
  const lettres = [..."I ACCEPT"]
    .map((ch, i) =>
      ch === " "
        ? ""
        : `<g transform="translate(${-206 + i * 59} ${[4, -6, 6, -3, 5, -5, 2, -4][i]}) rotate(${[-7, 0, 6, -5, 4, -6, 5, -3][i]})"><rect x="-27" y="-38" width="54" height="74" fill="${["#fff", "#fff", "#ffe94d", "#d9001b", "#fff", "#0b0b0b", "#ffe94d", "#fff"][i]}" stroke="#0b0b0b" stroke-width="4"/><text text-anchor="middle" y="22" font-family="Cinzel" font-weight="900" font-size="58" fill="${["#0b0b0b", "#0b0b0b", "#0b0b0b", "#fff", "#d9001b", "#fff", "#0b0b0b", "#0b0b0b"][i]}">${ch}</text></g>`
    )
    .join("");
  return disque({
    ring: "#0b0b0b",
    edge: "#fff",
    cerne: "#0b0b0b",
    encre: "#fff",
    texte: "CALLING CARD",
    taille: 78,
    orne: (x, y, i, a) =>
      `<polygon points="${star(x, y, i % 2 ? 16 : 30, i % 2 ? 7 : 13, 5, a)}" fill="${i % 2 ? "#fff" : "#d9001b"}"/>`,
    defs: "",
    scene: `<rect width="1024" height="1024" fill="#d9001b"/>${rays(512, 520, 900, 14, "#8f0012", 1)}${trame}
      <polygon points="${star(512, 510, 392, 250, 13, 8)}" fill="#0b0b0b"/><polygon points="${star(512, 510, 352, 226, 13, 8)}" fill="#fff"/><polygon points="${star(512, 510, 332, 212, 13, 8)}" fill="#0b0b0b"/>
      <g transform="translate(512 540) rotate(-11)"><rect x="-262" y="-158" width="524" height="330" rx="10" fill="#0b0b0b" opacity=".55" transform="translate(18 22)"/><rect x="-262" y="-158" width="524" height="330" rx="10" fill="#d9001b" stroke="#fff" stroke-width="13"/>
        <path d="M-262 60 L262 -30 V172 H-262Z" fill="#0b0b0b"/>${[0, 1, 2].map((i) => `<circle r="${118 - i * 36}" cy="-34" fill="none" stroke="#fff" stroke-width="7" opacity=".28"/>`).join("")}
        <g transform="translate(0 66)">${lettres}</g></g>
      <g transform="translate(640 372) rotate(34)"><path d="M-17 -34 H17 L11 122 L0 158 L-11 122Z" fill="#eef3fa" stroke="#0b0b0b" stroke-width="7" stroke-linejoin="round"/><path d="M0 -30 V146" stroke="#9fb0c6" stroke-width="5"/><path d="M-62 -50 Q0 -30 62 -50 L58 -26 Q0 -8 -58 -26Z" fill="#ffd23f" stroke="#0b0b0b" stroke-width="7"/><rect x="-15" y="-150" width="30" height="106" rx="8" fill="#0b0b0b" stroke="#fff" stroke-width="6"/><circle cy="-164" r="23" fill="#d9001b" stroke="#fff" stroke-width="7"/></g>
      ${eclat(226, 318, 74, -14, "#fff", "#0b0b0b")}${eclat(806, 720, 60, 20, "#ffe94d", "#0b0b0b")}${eclat(268, 754, 40, 8, "#d9001b", "#fff")}`,
  });
}
/** Podium : trois marches d'or sous les projecteurs. */
export function badgeTopOfTheRanks() {
  const marche = (x, y, w, n, c) =>
    `<path d="M${x - w / 2} ${y} H${x + w / 2} V1024 H${x - w / 2}Z" fill="${c[0]}" stroke="#2b1400" stroke-width="8"/><path d="M${x - w / 2} ${y} l26 -32 H${x + w / 2 - 26} l26 32Z" fill="${c[1]}" stroke="#2b1400" stroke-width="8" stroke-linejoin="round"/><text x="${x}" y="${y + 98}" text-anchor="middle" font-family="Cinzel" font-weight="900" font-size="88" fill="#2b1400">${n}</text>`;
  const conf = rng(12);
  const laurier = (s) =>
    `<g transform="translate(512 392) scale(${s} 1)">${Array.from({ length: 9 }, (_, i) => {
      const a = 172 - i * 17;
      const [x, y] = polar(0, 0, 182, a);
      return `<ellipse transform="translate(${x} ${y}) rotate(${a - 28})" rx="17" ry="42" fill="#ffd96b" stroke="#6b4300" stroke-width="5"/>`;
    }).join("")}</g>`;
  return disque({
    ring: "#3a1262",
    edge: "#ffd96b",
    cerne: "#1c0533",
    encre: "#fff3cf",
    texte: "TOP OF THE RANKS",
    taille: 62,
    orne: losange("#ffd96b", "#fff3cf"),
    defs:
      lin("nuit", [
        [0, "#170636"],
        [0.6, "#5b1f94"],
        [1, "#a23bb0"],
      ]) +
      rad("halo", [
        [0, "#fff3b8", 0.95],
        [1, "#ffc84d", 0],
      ]) +
      lin("spot", [
        [0, "#fff8d8", 0.75],
        [1, "#fff8d8", 0],
      ]),
    scene: `<rect width="1024" height="1024" fill="url(#nuit)"/><path d="M120 80 L330 1000 H40Z M904 80 L694 1000 H984Z M512 60 L700 900 H324Z" fill="url(#spot)" opacity=".55"/>${rays(512, 392, 800, 20, "#ffd96b", 0.14)}
      <circle cx="512" cy="392" r="280" fill="url(#halo)"/>${laurier(1)}${laurier(-1)}
      <g transform="translate(512 398)"><path d="M-116 76 L-138 -62 L-64 6 L0 -104 L64 6 L138 -62 L116 76Z" fill="#ffd23f" stroke="#6b4300" stroke-width="10" stroke-linejoin="round"/><path d="M-116 76 H116 V108 H-116Z" fill="#ffb01f" stroke="#6b4300" stroke-width="10" stroke-linejoin="round"/><circle cx="-138" cy="-68" r="17" fill="#ff5a8a" stroke="#6b4300" stroke-width="7"/><circle cx="138" cy="-68" r="17" fill="#ff5a8a" stroke="#6b4300" stroke-width="7"/><circle cy="-112" r="21" fill="#4fc3ff" stroke="#6b4300" stroke-width="7"/><polygon points="${star(0, 38, 31, 13, 5)}" fill="#fff" stroke="#6b4300" stroke-width="5"/></g>
      ${marche(312, 694, 196, "II", ["#b9c6d8", "#eef4fb"])}${marche(712, 722, 196, "III", ["#cf8a4e", "#f3bd8b"])}${marche(512, 640, 208, "I", ["#ffc42e", "#fff0a8"])}
      ${Array.from({ length: 30 }, (_, i) => `<rect transform="translate(${150 + conf() * 724} ${150 + conf() * 440}) rotate(${i * 41})" width="19" height="11" fill="${["#ff5a8a", "#4fc3ff", "#fff", "#7ee081"][i % 4]}"/>`).join("")}`,
  });
}
/** Éveil : le masque se fend, la flamme bleue passe. */
export function badgeAwakening() {
  const flamme = (x, y, k, c, rot = 0) =>
    `<path transform="translate(${x} ${y}) rotate(${rot}) scale(${k})" d="M0 0 C-92 -44 -88 -142 -28 -206 C-34 -150 -4 -146 4 -190 C10 -236 -12 -268 -20 -308 C62 -264 108 -178 92 -96 C84 -44 46 -8 0 0Z" fill="${c}"/>`;
  let feu = "";
  for (let i = 0; i < 9; i++)
    feu += flamme(
      150 + i * 92,
      940 - (i % 2) * 26,
      1.55 + ((i * 7) % 4) * 0.24,
      "#0d49c9",
      (i - 4) * 5
    );
  for (let i = 0; i < 8; i++)
    feu += flamme(196 + i * 92, 962, 1.12 + ((i * 5) % 4) * 0.17, "#2fa4ff", (i - 3.5) * 5);
  for (let i = 0; i < 7; i++)
    feu += flamme(242 + i * 90, 972, 0.72 + ((i * 3) % 3) * 0.12, "#c9f6ff", (i - 3) * 4);
  const visage =
    "M-196 -120 C-120 -214 120 -214 196 -120 C226 20 150 196 0 268 C-150 196 -226 20 -196 -120Z";
  return disque({
    ring: "#0a1a4d",
    edge: "#7fe0ff",
    cerne: "#030a24",
    encre: "#e8fbff",
    texte: "AWAKENING",
    taille: 86,
    orne: losange("#c9f6ff", "#2fa4ff"),
    defs:
      rad("fond", [
        [0, "#2b5ce0"],
        [0.55, "#0d1f66"],
        [1, "#040a24"],
      ]) +
      rad("oeil", [
        [0, "#fff"],
        [0.4, "#ffe14d"],
        [1, "#ff9d00", 0],
      ]),
    scene: `<rect width="1024" height="1024" fill="url(#fond)"/>${rays(512, 500, 900, 22, "#7fe0ff", 0.1)}${feu}
      <g transform="translate(512 474)"><path d="${visage}" fill="#0a0f24" transform="translate(12 16)" opacity=".5"/><path d="${visage}" fill="#f8fbff" stroke="#0a0f24" stroke-width="13" stroke-linejoin="round"/>
        <path d="M30 -192 L-14 -96 L44 -34 L-6 48 L52 112 L14 262 C152 196 226 20 196 -120 C160 -166 98 -190 30 -192Z" fill="#101c4d" stroke="#0a0f24" stroke-width="10" stroke-linejoin="round"/>
        <path d="M-148 -46 Q-88 -112 -30 -40 Q-88 -4 -148 -46Z" fill="#0a0f24"/><circle cx="104" cy="-44" r="66" fill="url(#oeil)"/><path d="M50 -40 Q104 -98 158 -46 Q104 -8 50 -40Z" fill="#ffe14d" stroke="#0a0f24" stroke-width="7"/><ellipse cx="104" cy="-46" rx="9" ry="22" fill="#0a0f24"/>
        <path d="M-92 116 Q-46 154 2 134" stroke="#0a0f24" stroke-width="13" fill="none" stroke-linecap="round"/><path d="M-88 8 V74" stroke="#2fa4ff" stroke-width="13" stroke-linecap="round"/>
        <path d="M60 128 L88 156 L106 128 L128 146 L144 104" stroke="#7fe0ff" stroke-width="10" fill="none" stroke-linejoin="round" stroke-linecap="round"/></g>
      ${[
        [262, 250, 20],
        [770, 236, -18],
        [826, 636, 40],
        [200, 612, -30],
      ]
        .map(
          ([x, y, r]) =>
            `<path transform="translate(${x} ${y}) rotate(${r})" d="M-30 16 L-6 -30 L32 -8 L12 28Z" fill="#f8fbff" stroke="#0a0f24" stroke-width="7" stroke-linejoin="round"/>`
        )
        .join("")}`,
  });
}
/** Wild Card : une carte par mode, en éventail. */
export function badgeWildCard() {
  const modes = [
    [
      "#6b2260",
      `<path d="M-46 -26 C-28 -50 28 -50 46 -26 C54 6 34 46 0 60 C-34 46 -54 6 -46 -26Z" fill="#fff8ee"/><path d="M-32 -8 q12 -14 24 0 q-12 8 -24 0Z M32 -8 q-12 -14 -24 0 q12 8 24 0Z" fill="#6b2260"/>`,
    ],
    [
      "#ffc800",
      `<circle r="48" fill="#1a1a1a"/><circle cx="-17" cy="-12" r="9" fill="#ffe100"/><circle cx="17" cy="-12" r="9" fill="#ffe100"/><path d="M-26 12 Q0 40 26 12" stroke="#ffe100" stroke-width="9" fill="none" stroke-linecap="round"/>`,
    ],
    [
      "#0668b3",
      `<circle cy="-20" r="26" fill="#04204a"/><path d="M-50 52 Q-46 8 0 8 Q46 8 50 52Z" fill="#04204a"/>`,
    ],
    [
      "#d9001b",
      `<polygon points="${star(0, 0, 58, 24, 5)}" fill="#fff" stroke="#0b0b0b" stroke-width="7" stroke-linejoin="round"/>`,
    ],
    ["#5a2ea6", butterfly(0, -4, 0.62, "#7fe9ff", "#fff")],
    [
      "#1b1b22",
      `<path d="M-20 38 V-38 L36 -50 V24" stroke="#00e5ff" stroke-width="11" fill="none" stroke-linejoin="round"/><ellipse cx="-34" cy="40" rx="19" ry="14" fill="#ff1744"/><ellipse cx="22" cy="26" rx="19" ry="14" fill="#ff1744"/>`,
    ],
  ];
  const cartes = modes
    .map(
      ([c, signe], i) =>
        `<g transform="translate(512 850) rotate(${-46 + i * 18.4}) translate(0 -424)"><rect x="-82" y="-128" width="164" height="256" rx="17" fill="#fff8e4" stroke="#1c0f3d" stroke-width="9"/><rect x="-66" y="-112" width="132" height="224" rx="10" fill="${c}" stroke="#d9b45a" stroke-width="6"/>${signe}</g>`
    )
    .join("");
  return disque({
    ring: "#12305e",
    edge: "#ffd96b",
    cerne: "#071631",
    encre: "#fff3cf",
    texte: "WILD CARD",
    taille: 90,
    orne: losange("#ffd96b", "#7fe9ff"),
    defs:
      lin("ciel", [
        [0, "#1c0f3d"],
        [0.55, "#27509e"],
        [1, "#4fc3ff"],
      ]) +
      rad("halo", [
        [0, "#fff", 0.95],
        [1, "#9fdcff", 0],
      ]),
    scene: `<rect width="1024" height="1024" fill="url(#ciel)"/>${rays(512, 850, 1000, 24, "#fff", 0.12)}${stars(1024, 520, 60)}<circle cx="512" cy="800" r="360" fill="url(#halo)"/>${cartes}
      <g transform="translate(512 730)"><rect x="-98" y="-146" width="196" height="296" rx="19" fill="#fff8e4" stroke="#1c0f3d" stroke-width="10"/><rect x="-79" y="-127" width="158" height="258" rx="11" fill="#1b2f9a" stroke="#d9b45a" stroke-width="7"/><polygon points="${star(0, -8, 70, 25, 8)}" fill="#ffd96b"/><circle cy="-8" r="34" fill="#1b2f9a" stroke="#ffd96b" stroke-width="6"/><text y="11" text-anchor="middle" font-family="Cinzel" font-weight="900" font-size="54" fill="#fff3cf">0</text></g>`,
  });
}
export const BADGES = {
  Badge_Red_String: badgeRedString,
  Badge_Calling_Card: badgeCallingCard,
  Badge_Top_Of_The_Ranks: badgeTopOfTheRanks,
  Badge_Awakening: badgeAwakening,
  Badge_Wild_Card: badgeWildCard,
  Badge_Silent_Night: badgeSilentNight,
  Badge_First_Dawn: badgeFirstDawn,
  Badge_Velvet_Memories: badgeVelvetMemories,
};
export const FRAMES = {
  holly_wreath: frameHollyWreath,
  fairy_lights: frameFairyLights,
  fireworks: frameFireworks,
  santa_hat: frameSantaHat,
  shimenawa: frameShimenawa,
  midnight_clock: frameMidnightClock,
  valentine: frameValentine,
  sakura: frameSakura,
  easter: frameEaster,
  tanabata: frameTanabata,
  lanterns: frameLanterns,
  blue_flame: frameBlueFlame,
  velvet_wings: frameVelvetWings,
  jack_frost: frameJackFrost,
  phantom_stars: framePhantomStars,
  midnight_channel: frameMidnightChannel,
  full_moon: frameFullMoon,
  equalizer: frameEqualizer,
  arcana: frameArcana,
  golden_seal: frameGoldenSeal,
  shadow_eyes: frameShadowEyes,
};
export const WALLPAPERS = {
  silent_night: wallSilentNight,
  first_dawn: wallFirstDawn,
  midnight_countdown: wallMidnight,
  phantom_christmas: wallPhantomXmas,
};
