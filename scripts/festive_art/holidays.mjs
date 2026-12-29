/**
 * scripts/festive_art/holidays.mjs — les fêtes de fin 2026 et de 2027 : badges, contours
 * d'avatar et titres. Les décors sont dessinés ici, les personnages sont ceux du jeu.
 */
import { rng, polar, snow, stars, star, pine, firework } from "./shapes.mjs";
import { HEART, disque, lin, losange, motion, rad, rays, ringLine, svg } from "./scenes.mjs";

const AOA = "allOutAttackMode/database/img";
const PORTRAIT = "database/portraits";
/** Nom → image détourée, lue par build_festive_art.mjs. */
export const CAST = {
  joker: `${AOA}/Joker_Starlight.webp`,
  wonder: `${AOA}/Wonder_ChineseNY.webp`,
  rin: `${AOA}/Rin_ChineseNY.webp`,
  panther: `${AOA}/Panther.webp`,
  akihiko: `${AOA}/Akihiko.webp`,
  crow: `${AOA}/Crow.webp`,
  yukari: `${AOA}/Yukari_Battle.webp`,
  teddie: `${PORTRAIT}/Teddie.webp`,
  ryuji: `${PORTRAIT}/Ryuji.webp`,
  mona: `${AOA}/Mona.webp`,
  elizabeth: `${AOA}/Elizabeth_Battle.webp`,
  /** Artwork de Jack Bros., comme Jack Frost (fourni par Hamza). */
  pyro: "scripts/festive_art/jack_bros_jack_o_lantern.webp",
};

const at = (x, y, k, body, rot = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${k})">${body}</g>`;
const img = (href, x, y, w, h, extra = "") =>
  `<image href="${href}" x="${x}" y="${y}" width="${w}" height="${h}" ${extra}/>`;

// ── Accessoires, centrés sur 0,0 ──
const gift = (c1, c2, dark) =>
  `<g stroke="${dark}" stroke-width="7" stroke-linejoin="round"><rect x="-70" y="-50" width="140" height="110" fill="${c1}"/><rect x="-80" y="-78" width="160" height="36" fill="${c1}"/><rect x="-15" y="-78" width="30" height="138" fill="${c2}"/><path d="M0 -78 C-20 -124 -72 -116 -58 -90 C-50 -76 -20 -78 0 -78 C20 -78 50 -76 58 -90 C72 -116 20 -124 0 -78Z" fill="${c2}"/></g>`;
const pumpkin = (glow = "") =>
  `<path d="M-6 -56 Q-4 -84 18 -90 L26 -78 Q12 -72 12 -54Z" fill="#3c7a34" stroke="#1d0b2e" stroke-width="7" stroke-linejoin="round"/>
  <g fill="#ff8a1f" stroke="#1d0b2e" stroke-width="7"><ellipse cx="-46" cy="4" rx="42" ry="54"/><ellipse cx="46" cy="4" rx="42" ry="54"/><ellipse cx="0" cy="4" rx="42" ry="62"/></g>
  <path d="M-52 -34 q-18 20 -14 50" stroke="#ffc170" stroke-width="7" fill="none" stroke-linecap="round"/>
  <path ${glow} d="M-46 -4 L-14 4 L-36 18Z M46 -4 L14 4 L36 18Z M-50 28 Q0 52 50 28 L38 48 L24 38 L12 54 L0 42 L-12 54 L-24 38 L-38 48Z" fill="#fff07a" stroke="#1d0b2e" stroke-width="5" stroke-linejoin="round"/>`;
const bat = (c = "#1d0b2e") =>
  `<g fill="${c}"><path class="wl" d="M-8 0 C-30 -34 -66 -34 -92 -14 C-76 -10 -72 0 -70 12 C-58 2 -48 4 -42 16 C-34 6 -22 8 -8 14Z"/><path class="wr" d="M8 0 C30 -34 66 -34 92 -14 C76 -10 72 0 70 12 C58 2 48 4 42 16 C34 6 22 8 8 14Z"/><path d="M-12 -14 L-10 -30 L-3 -18 H3 L10 -30 L12 -14 Q16 16 0 26 Q-16 16 -12 -14Z"/></g>`;
const daruma = `<path d="M0 -92 C66 -92 98 -40 98 14 C98 72 56 96 0 96 C-56 96 -98 72 -98 14 C-98 -40 -66 -92 0 -92Z" fill="#d8232f" stroke="#4b0711" stroke-width="8"/>
  <path d="M0 -58 C44 -62 70 -40 68 -8 C66 22 32 30 0 26 C-32 30 -66 22 -68 -8 C-70 -40 -44 -62 0 -58Z" fill="#fff4e2" stroke="#4b0711" stroke-width="6"/>
  <circle cx="-30" cy="-16" r="19" fill="#fff" stroke="#1a0d14" stroke-width="6"/><circle cx="-28" cy="-15" r="9" fill="#1a0d14"/><circle cx="30" cy="-16" r="19" fill="#fff" stroke="#1a0d14" stroke-width="6"/>
  <path d="M-58 -42 Q-34 -58 -10 -40 M58 -42 Q34 -58 10 -40" stroke="#1a0d14" stroke-width="11" fill="none" stroke-linecap="round"/><path d="M-18 10 Q0 2 18 10" stroke="#1a0d14" stroke-width="7" fill="none" stroke-linecap="round"/>
  <g stroke="#ffd23f" stroke-width="8" fill="none" stroke-linecap="round"><path d="M-78 38 Q-50 82 -18 84"/><path d="M78 38 Q50 82 18 84"/><path d="M-58 36 Q-40 64 -18 66"/><path d="M58 36 Q40 64 18 66"/></g><circle cy="58" r="17" fill="#ffd23f" stroke="#4b0711" stroke-width="5"/>`;
const kadomatsu = `<g stroke="#12351d" stroke-width="6" stroke-linejoin="round">${[
  [-34, 128, "#4fae5a"],
  [34, 104, "#4fae5a"],
  [0, 168, "#6bc873"],
]
  .map(
    ([x, h, c]) =>
      `<path d="M${x - 17} 40 V${40 - h + 34} L${x + 17} ${40 - h} V40Z" fill="${c}"/><path d="M${x - 17} ${40 - h * 0.45} H${x + 17}" fill="none"/><path d="M${x - 17} ${40 - h + 34} L${x + 17} ${40 - h} V${54 - h} Q${x} ${60 - h} ${x - 17} ${40 - h + 34}Z" fill="#e9f7d5"/>`
  )
  .join("")}</g>
  ${[-70, -46, -20, 20, 46, 70].map((a) => `<path d="M0 30 L${a * 1.1} ${-22 + Math.abs(a) * 0.35}" stroke="#1f6b37" stroke-width="11" stroke-linecap="round"/>`).join("")}
  <path d="M-52 22 H52 L44 92 H-44Z" fill="#d9ae58" stroke="#5b3a12" stroke-width="6" stroke-linejoin="round"/><path d="M-50 40 H50 M-47 66 H47" stroke="#8a6322" stroke-width="7"/><circle cx="-22" cy="22" r="13" fill="#ff6b81" stroke="#7a1022" stroke-width="4"/><circle cx="22" cy="20" r="13" fill="#fff" stroke="#7a1022" stroke-width="4"/>`;
/** Tête de chèvre dorée, vue de face : cornes enroulées, barbichette. */
const goat = `<g stroke="#5a2a06" stroke-width="8" stroke-linejoin="round" stroke-linecap="round">
  <path d="M-26 -52 C-64 -120 -136 -92 -130 -34 C-126 6 -82 10 -78 -18 C-76 -34 -96 -40 -98 -24 C-112 -62 -70 -74 -50 -28Z M26 -52 C64 -120 136 -92 130 -34 C126 6 82 10 78 -18 C76 -34 96 -40 98 -24 C112 -62 70 -74 50 -28Z" fill="#fff0b8"/>
  <path d="M-46 -16 Q-92 6 -104 34 Q-70 44 -42 12Z M46 -16 Q92 6 104 34 Q70 44 42 12Z" fill="#e8a62c"/>
  <path d="M0 -66 C40 -66 56 -34 48 6 C42 42 30 74 0 78 C-30 74 -42 42 -48 6 C-56 -34 -40 -66 0 -66Z" fill="#ffd76a"/>
  <path d="M-18 76 Q0 86 18 76 Q12 112 0 124 Q-12 112 -18 76Z" fill="#fff0b8"/>
  <path d="M-30 -6 L-14 -2 M30 -6 L14 -2" fill="none"/><path d="M-13 46 Q0 60 13 46 M0 54 V64" fill="none"/></g>`;
const lantern = `<path d="M0 -74V-44M0 48V74" stroke="#f3cf6b" stroke-width="8"/><ellipse rx="58" ry="46" fill="#ff3b30" stroke="#6b0a18" stroke-width="8"/><path d="M0 -46V46M-29 -40Q-45 0 -29 40M29 -40Q45 0 29 40" stroke="#ffb03b" stroke-width="6" fill="none"/><rect x="-26" y="-56" width="52" height="15" fill="#f3cf6b"/><rect x="-26" y="41" width="52" height="15" fill="#f3cf6b"/><path d="M-10 72V100M0 72V110M10 72V100" stroke="#ff3b30" stroke-width="6"/>`;
const bow = (c, dark) =>
  `<g fill="${c}" stroke="${dark}" stroke-width="6" stroke-linejoin="round"><path d="M-8 10 L-44 78 L-22 72 L-12 92 L10 14Z M8 10 L44 78 L22 72 L12 92 L-10 14Z"/><path d="M0 0 C-34 -50 -96 -52 -92 -6 C-90 40 -34 36 0 0Z M0 0 C34 -50 96 -52 92 -6 C90 40 34 36 0 0Z"/><rect x="-17" y="-19" width="34" height="38" rx="11"/></g><path d="M-26 -8 Q-56 -24 -72 -12 M26 -8 Q56 -24 72 -12" stroke="${dark}" stroke-width="4" fill="none" opacity=".5"/>`;
const egg = (c, d) =>
  `<path d="M0 -36 C22 -30 28 4 22 18 C14 34 -14 34 -22 18 C-28 4 -22 -30 0 -36Z" fill="${c}" stroke="#3a2a4a" stroke-width="4"/><path d="M-22 -2 L-13 7 L-4 -2 L5 7 L14 -2 L23 7" stroke="${d}" stroke-width="6" fill="none"/><circle cx="-6" cy="-18" r="4" fill="${d}"/><circle cx="8" cy="-16" r="4" fill="${d}"/>`;
const heart = (c, extra = "") => `<path d="${HEART}" fill="${c}" ${extra}/>`;

// ── Badges ──
export function badgeChristmas2026({ jack }) {
  let guirlande = "";
  for (let rang = 0; rang < 4; rang++)
    for (let i = 0, n = 3 + rang * 2; i < n; i++) {
      const u = i / (n - 1) - 0.5;
      const y = 268 + rang * 74 + (0.25 - u * u) * 70;
      guirlande += `<circle cx="${512 + u * (74 + rang * 62)}" cy="${y}" r="12" fill="${["#ffd23f", "#ff4a5c", "#6fd8ff"][(i + rang) % 3]}" stroke="#fff" stroke-width="3"/>`;
    }
  return disque({
    ring: "#9d1328",
    edge: "#f3cf6b",
    cerne: "#4b0711",
    encre: "#fff3cf",
    texte: "CHRISTMAS 2026",
    taille: 70,
    orne: (x, y, i) =>
      i % 2
        ? `<circle cx="${x}" cy="${y}" r="13" fill="#fff"/>`
        : `<circle cx="${x}" cy="${y}" r="25" fill="${i % 4 ? "#2f9e5a" : "#ffd23f"}" stroke="#4b0711" stroke-width="5"/><path d="M${x - 13} ${y - 5} a14 14 0 0 1 11 -11" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/>`,
    defs:
      lin("fond", [
        [0, "#0b1a4a"],
        [0.6, "#3a5fc4"],
        [1, "#bcd8ff"],
      ]) +
      rad("halo", [
        [0, "#fff3b0", 0.9],
        [1, "#fff3b0", 0],
      ]),
    scene: `<rect width="1024" height="1024" fill="url(#fond)"/>${stars(1024, 520, 60, 8)}<circle cx="512" cy="360" r="380" fill="url(#halo)"/>
      ${pine(236, 800, 380)}${pine(806, 800, 420)}${pine(512, 800, 640, "#14623a", "#e9fff2")}${guirlande}<polygon points="${star(512, 168, 52, 22)}" fill="#ffd23f" stroke="#8a5a08" stroke-width="7" stroke-linejoin="round"/>
      <path d="M60 770 Q300 700 512 756 T980 752 V1024 H60Z" fill="#f2f8ff"/>${at(250, 742, 0.95, gift("#2f9e5a", "#ffd23f", "#0f3d1c"), -5)}${at(786, 730, 1.15, gift("#e3223a", "#fff", "#4b0711"), 6)}${at(702, 806, 0.66, gift("#4f7bff", "#ffd23f", "#0b1a4a"), -4)}
      ${img(jack, 292, 432, 420, 396)}${snow(1024, 900, 70, 31, 9)}`,
  });
}
export function badgeNewYear2027() {
  return disque({
    ring: "#141b52",
    edge: "#f3cf6b",
    cerne: "#0a0d2e",
    encre: "#ffe9a8",
    texte: "NEW YEAR 2027",
    taille: 76,
    orne: losange("#ffd23f", "#ff5a5f"),
    defs:
      lin("fond", [
        [0, "#0c1040"],
        [0.55, "#6a2a86"],
        [0.8, "#ff7a59"],
      ]) +
      rad("halo", [
        [0, "#ffe08a", 0.95],
        [1, "#ffe08a", 0],
      ]),
    scene: `<rect width="1024" height="1024" fill="url(#fond)"/>${stars(1024, 520, 70, 4)}
      ${firework(280, 290, 150, "#ff5a8a")}${firework(748, 270, 165, "#4fc3ff")}${firework(516, 196, 120, "#ffd23f")}${firework(180, 480, 80, "#a77bff", "#fff", 14)}${firework(860, 470, 84, "#7cf0a0", "#fff", 14)}
      <circle cx="512" cy="620" r="360" fill="url(#halo)"/><rect y="790" width="1024" height="240" fill="#7a1022"/><path d="M0 790 H1024" stroke="#f3cf6b" stroke-width="10"/>
      ${at(238, 716, 1.5, kadomatsu)}${at(786, 716, 1.5, kadomatsu)}${at(512, 620, 2.1, daruma)}`,
  });
}
export function badgeLunarNewYear2027({ rin }) {
  const nuage = (x, y, k) =>
    at(
      x,
      y,
      k,
      `<path d="M-90 30 h180 q30 0 30 -28 q0 -28 -32 -26 q-12 -44 -58 -34 q-36 -34 -70 0 q-50 -10 -58 34 q-34 0 -34 28 q0 26 42 26Z" fill="#fff0c4" stroke="#b9721a" stroke-width="7"/><path d="M-60 6 q20 -26 42 0 q-14 14 -26 2 M26 4 q20 -26 42 0 q-14 14 -26 2" stroke="#b9721a" stroke-width="6" fill="none"/>`
    );
  return disque({
    ring: "#8f0f1e",
    edge: "#f3cf6b",
    cerne: "#4b0711",
    encre: "#ffe9a8",
    texte: "YEAR OF THE GOAT",
    taille: 62,
    orne: (x, y, i) =>
      i % 4 === 1
        ? `<circle cx="${x}" cy="${y}" r="33" fill="#f3cf6b" stroke="#4b0711" stroke-width="5"/><text x="${x}" y="${y + 2}" text-anchor="middle" dominant-baseline="central" font-family="'Yu Mincho','MS Mincho',serif" font-weight="700" font-size="42" fill="#8f0f1e">未</text>`
        : `<circle cx="${x}" cy="${y}" r="8" fill="#f3cf6b"/>`,
    defs:
      lin("fond", [
        [0, "#5c0716"],
        [0.6, "#c21a2b"],
        [1, "#ff8a3c"],
      ]) +
      rad("lune", [
        [0, "#fffbe6"],
        [0.75, "#ffe49a"],
        [1, "#f5b942"],
      ]),
    scene: `<rect width="1024" height="1024" fill="url(#fond)"/>${rays(512, 480, 900, 20, "#ffd76a", 0.12)}<circle cx="512" cy="450" r="308" fill="url(#lune)" stroke="#f3cf6b" stroke-width="10"/>
      ${at(512, 300, 1.35, goat)}${at(206, 330, 1.05, lantern, -5)}${at(818, 330, 1.05, lantern, 5)}${nuage(250, 640, 1.1)}${nuage(790, 660, 1.2)}
      ${img(rin, 206, 400, 612, 553)}`,
  });
}
export function badgeWhiteDay({ crow }) {
  const r = rng(9);
  let petales = "";
  for (let i = 0; i < 26; i++)
    petales += at(
      120 + r() * 784,
      130 + r() * 620,
      0.7 + r() * 0.9,
      heart(i % 3 ? "#fff" : "#ffd23f", 'opacity=".9"'),
      r() * 90 - 45
    );
  return disque({
    ring: "#f4f8ff",
    edge: "#d9b45a",
    cerne: "#ffffff",
    encre: "#2d4f7e",
    texte: "WHITE DAY",
    taille: 88,
    orne: (x, y, i, a) =>
      i % 2
        ? `<circle cx="${x}" cy="${y}" r="9" fill="#d9b45a"/>`
        : at(x, y, 1.05, heart("#8fc4ff", 'stroke="#2d5f9e" stroke-width="4"'), a),
    defs:
      lin("fond", [
        [0, "#5fa8ef"],
        [0.6, "#cfe6ff"],
        [1, "#fff"],
      ]) +
      rad("halo", [
        [0, "#fff", 0.95],
        [1, "#fff", 0],
      ]),
    scene: `<rect width="1024" height="1024" fill="url(#fond)"/>${rays(512, 450, 900, 18, "#fff", 0.35)}<circle cx="512" cy="450" r="380" fill="url(#halo)"/>${petales}
      ${img(crow, 162, 236, 720, 684)}${at(322, 780, 1.25, gift("#fff", "#8fc4ff", "#2d4f7e"))}`,
  });
}
export function badgeHalloween({ pyro }) {
  return disque({
    ring: "#2a0f45",
    edge: "#ff8a1f",
    cerne: "#14061f",
    encre: "#ffd08a",
    texte: "HALLOWEEN",
    taille: 88,
    orne: (x, y, i, a) =>
      i % 2
        ? `<circle cx="${x}" cy="${y}" r="9" fill="#ff8a1f"/>`
        : at(x, y, 0.34, bat("#ffb45e"), a),
    defs:
      lin("fond", [
        [0, "#150630"],
        [0.55, "#6a1f86"],
        [1, "#ff7a1f"],
      ]) +
      rad("lune", [
        [0, "#fffbe0"],
        [0.8, "#ffe28a"],
        [1, "#ffc04a"],
      ]),
    scene: `<rect width="1024" height="1024" fill="url(#fond)"/>${stars(1024, 520, 60, 12)}<circle cx="560" cy="400" r="270" fill="url(#lune)"/>
      ${at(250, 300, 1.15, bat(), -12)}${at(810, 260, 0.95, bat(), 14)}${at(212, 500, 0.7, bat(), 8)}${at(832, 480, 0.75, bat(), -8)}
      <path d="M0 820 Q240 740 512 800 T1024 780 V1024 H0Z" fill="#1d0b2e"/>
      ${at(236, 760, 0.95, pumpkin(), -8)}${at(806, 748, 0.9, pumpkin(), 8)}${img(pyro, 226, 190, 590, 641)}`,
  });
}

// ── Contours d'avatar ──
/** Six fils, un par jeu, tressés autour de l'avatar et noués par des cœurs. */
const BRINS = ["#ff5a6e", "#ff9a2f", "#ffd23f", "#5fe08a", "#4fc3ff", "#c79bff"];
const tresse = (phase, turns, R, amp) =>
  Array.from({ length: 121 }, (_, i) => {
    const a = i * 3;
    const r = R + amp * Math.sin(((a * turns + phase) * Math.PI) / 180);
    return `${i ? "L" : "M"}${polar(256, 256, r, a)
      .map((n) => n.toFixed(1))
      .join(" ")}`;
  }).join("") + "Z";
export function badgePowerOfBonds() {
  const r = rng(12);
  const rubans = BRINS.map((c, i) => {
    const [x, y] = polar(512, 512, 560, i * 60 + 30);
    const [mx, my] = polar(512, 430, 300, i * 60 + 88);
    const d = `M${x.toFixed(0)} ${y.toFixed(0)} Q${mx.toFixed(0)} ${my.toFixed(0)} 512 430`;
    return `<path d="${d}" fill="none" stroke="#1a0f45" stroke-width="46"/><path d="${d}" fill="none" stroke="${c}" stroke-width="34"/><path d="${d}" fill="none" stroke="#fff" stroke-width="6" opacity=".5" transform="translate(-6 -6)"/>`;
  }).join("");
  // La foule, bras levés : chacun compte pour un
  const foule = [0, 1]
    .map((rang) =>
      Array.from({ length: 6 - rang }, (_, i) => {
        const x = 512 + (i - (5 - rang) / 2) * 138 + (r() - 0.5) * 18;
        const y = 748 + rang * 84;
        const c = ["#4a35a0", "#231556"][rang];
        const h = 74 + r() * 26;
        return `<g fill="none" stroke="${c}" stroke-width="24" stroke-linecap="round"><path d="M${x - 34} ${y + 58} L${x - 48} ${y - h + 34}M${x + 34} ${y + 58} L${x + 50} ${y - h + 26}"/></g><circle cx="${x}" cy="${y}" r="34" fill="${c}"/><path d="M${x - 52} ${y + 130} Q${x - 50} ${y + 36} ${x} ${y + 36} T${x + 52} ${y + 130}Z" fill="${c}"/>`;
      }).join("")
    )
    .join("");
  return disque({
    ring: "#2a1c63",
    edge: "#ffe9a8",
    cerne: "#120a33",
    encre: "#fff3cf",
    texte: "POWER OF BONDS",
    taille: 68,
    orne: (x, y, i) =>
      `<circle cx="${x}" cy="${y}" r="${i % 2 ? 9 : 19}" fill="${i % 2 ? "#fff" : BRINS[(i / 2) % 6]}" stroke="#120a33" stroke-width="4"/>`,
    defs:
      lin("fond", [
        [0, "#1b1050"],
        [0.55, "#6b3fc0"],
        [1, "#ffb07a"],
      ]) +
      rad("halo", [
        [0, "#fff6cf"],
        [0.4, "#ffe08a", 0.7],
        [1, "#ffe08a", 0],
      ]),
    scene: `<rect width="1024" height="1024" fill="url(#fond)"/>${stars(1024, 700, 70, 5)}${rays(512, 430, 900, 18, "#fff1c0", 0.12)}${rubans}<circle cx="512" cy="430" r="240" fill="url(#halo)"/>
      <polygon points="${star(512, 430, 132, 58)}" fill="#ffd23f" stroke="#7a4a06" stroke-width="14" stroke-linejoin="round"/>${at(512, 440, 1.7, heart("#ff3d6e", 'stroke="#7a0b2c" stroke-width="5"'))}${foule}`,
  });
}
export function badgeHeeHoFriend({ jack, pyro }) {
  return disque({
    ring: "#1f3fa8",
    edge: "#ffd23f",
    cerne: "#0b1a4a",
    encre: "#fff",
    texte: "HEE-HO, FRIEND!",
    taille: 70,
    orne: losange("#ffd23f", "#8fd8ff"),
    defs: lin(
      "fond",
      [
        [0, "#59b8ff"],
        [0.49, "#bfe6ff"],
        [0.5, "#ff9a2f"],
        [1, "#7a2a9e"],
      ],
      'x1="0" y1="0" x2="1" y2="0.25"'
    ),
    scene: `<rect width="1024" height="1024" fill="url(#fond)"/>${rays(512, 620, 1000, 20, "#fff", 0.16)}
      <path d="M352 178 H672 Q722 178 722 228 V318 Q722 368 672 368 H566 L512 430 L470 368 H352 Q302 368 302 318 V228 Q302 178 352 178Z" fill="#fff" stroke="#0b1a4a" stroke-width="14" stroke-linejoin="round"/>
      ${at(420, 288, 1.9, heart("#ff3d6e", 'stroke="#7a0b2c" stroke-width="5"'), -8)}${at(604, 288, 1.9, heart("#ff3d6e", 'stroke="#7a0b2c" stroke-width="5"'), 8)}<polygon points="${star(512, 272, 46, 19)}" fill="#ffd23f" stroke="#7a4a06" stroke-width="7"/>
      <path d="M60 800 Q512 720 964 800 V1024 H60Z" fill="#0b1a4a" opacity=".55"/>${img(pyro, 494, 420, 400, 434)}${img(jack, 134, 470, 400, 377)}`,
  });
}
export function frameBondThreads() {
  const brins = BRINS.map((c, i) => {
    const d = tresse(i * 60, 6, 206, 15);
    return `<path d="${d}" fill="none" stroke="#1a0f45" stroke-width="13"/><path d="${d}" fill="none" stroke="${c}" stroke-width="8"/>`;
  }).join("");
  const noeuds = Array.from({ length: 6 }, (_, i) => {
    const [x, y] = polar(256, 256, 206, i * 60 + 30);
    return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="h" style="animation-delay:${i * -0.4}s">${heart(BRINS[i], 'stroke="#1a0f45" stroke-width="5"')}</g></g>`;
  }).join("");
  return svg(
    512,
    512,
    `<g class="t">${brins}</g>${noeuds}${motion(".t{transform-origin:256px 256px;animation:t 40s linear infinite}@keyframes t{to{transform:rotate(360deg)}}.h{animation:h 2.4s ease-in-out infinite}@keyframes h{50%{transform:scale(1.22)}}")}`
  );
}
export function frameDaruma() {
  let s = ringLine(206, 38, "#141b52") + ringLine(226, 5, "#f3cf6b") + ringLine(186, 5, "#f3cf6b");
  for (let i = 0; i < 18; i++) {
    const a = i * 20;
    if (a > 105 && a < 255) continue;
    s += `<g transform="translate(${polar(256, 256, 206, a).join(" ")}) rotate(${a})"><polygon class="tw" style="animation-delay:${i * -0.4}s" points="${star(0, 0, i % 2 ? 9 : 16, i % 2 ? 4 : 6, 4)}" fill="${i % 2 ? "#ff7a7f" : "#ffd23f"}"/></g>`;
  }
  s += at(92, 398, 0.62, kadomatsu, -8) + at(420, 398, 0.62, kadomatsu, 8);
  for (const [x, k, d] of [
    [256, 0.62, 0],
    [170, 0.42, 0.7],
    [342, 0.42, 1.3],
  ])
    s += `<g transform="translate(${x} ${x === 256 ? 444 : 440})"><g class="da" style="animation-delay:-${d}s;transform-origin:0 ${96 * k}px"><g transform="scale(${k})">${daruma}</g></g></g>`;
  return svg(
    512,
    512,
    s +
      motion(
        ".da{animation:d 2.8s ease-in-out infinite}@keyframes d{0%,60%,100%{transform:none}10%{transform:rotate(17deg)}22%{transform:rotate(-13deg)}34%{transform:rotate(8deg)}46%{transform:rotate(-4deg)}}.tw{animation:t 3.2s ease-in-out infinite}@keyframes t{50%{transform:scale(.35);opacity:.4}}"
      )
  );
}
export function frameWhiteRibbon() {
  let s =
    ringLine(206, 38, "#fff") +
    ringLine(206, 22, "#dbeaff") +
    ringLine(226, 5, "#d9b45a") +
    ringLine(186, 5, "#d9b45a") +
    ringLine(
      206,
      9,
      "#fff",
      'stroke-dasharray="120 1200" stroke-linecap="round" class="gl" style="transform-origin:256px 256px"'
    );
  for (let i = 0; i < 14; i++) {
    const a = i * 24 - 156;
    s += `<g transform="translate(${polar(256, 256, 206, a).join(" ")}) rotate(${a})"><g class="h" style="animation-delay:${i * -0.35}s">${at(0, 6, i % 2 ? 0.55 : 0.85, heart(i % 2 ? "#ffd76a" : "#7fb8ff", 'stroke="#2d5f9e" stroke-width="4"'))}</g></g>`;
  }
  return svg(
    512,
    512,
    `${s}<g transform="translate(256 440)"><g class="bw">${at(0, 0, 0.74, bow("#fff", "#5b7fae"))}</g></g>${motion(".gl{animation:g 5s linear infinite}@keyframes g{to{transform:rotate(360deg)}}.h{animation:h 2.4s ease-in-out infinite}@keyframes h{50%{transform:translateY(-7px) scale(1.15)}}.bw{animation:b 3s ease-in-out infinite}@keyframes b{0%,100%{transform:rotate(-3deg)}50%{transform:rotate(3deg) scale(1.05)}}")}`
  );
}
export function framePumpkins({ pyro }) {
  let s =
    ringLine(206, 40, "#1d0b2e") +
    ringLine(206, 26, "#4a1c73") +
    ringLine(227, 5, "#ff8a1f") +
    ringLine(185, 5, "#ff8a1f");
  for (let i = 0; i < 6; i++) {
    const a = [-58, -30, -4, 24, 52, 80][i];
    s += `<g transform="translate(${polar(256, 256, 208, a).join(" ")}) rotate(${a}) scale(.42)"><g class="b" style="animation-delay:${i * -0.13}s">${bat("#ffb45e")}</g></g>`;
  }
  for (const [a, k, d] of [
    [180, 0.6, 0],
    [214, 0.6, 0.8],
    [246, 0.44, 2.3],
    [274, 0.32, 1.2],
  ]) {
    const [x, y] = polar(256, 256, 204, a);
    s += at(x, y, k, pumpkin(`class="g" style="animation-delay:-${d}s"`), (180 - a) * -0.25);
  }
  return svg(
    512,
    512,
    s +
      `<image class="pj" href="${pyro}" x="286" y="272" width="222" height="241"/>` +
      motion(
        ".wl,.wr{animation:l .5s ease-in-out infinite alternate}.wr{animation-name:r}@keyframes l{to{transform:scaleX(.55) rotate(16deg)}}@keyframes r{to{transform:scaleX(.55) rotate(-16deg)}}.b{animation:b 1.9s ease-in-out infinite}@keyframes b{50%{transform:translateY(-14px)}}.g{animation:g 2.7s linear infinite}@keyframes g{0%,38%,46%,72%,100%{fill:#fff07a}42%,76%{fill:#b8520a}}.pj{transform-origin:397px 505px;animation:j 3.4s ease-in-out infinite}@keyframes j{0%,100%{transform:rotate(-3deg)}50%{transform:translateY(-10px) rotate(4deg)}}"
      )
  );
}

// ── Titres : bandeaux de 1146 × 284, au format des titres existants ──
const T = { w: 1146, h: 284 };
/** `lignes` : [texte, taille, y] ; la phrase reste en anglais sur l'image, comme les autres titres. */
const bandeau = ({
  defs,
  fond,
  devant = "",
  lignes,
  x,
  police,
  encre,
  cerne,
  trait = 12,
  lisere,
  rot = 0,
  ancre = "middle",
}) =>
  svg(
    T.w,
    T.h,
    `${fond}<g transform="rotate(${rot} ${x} 150)" font-family="${police}" font-weight="900" text-anchor="${ancre}" fill="${encre}" stroke="${cerne}" stroke-width="${trait}" stroke-linejoin="round" paint-order="stroke">${lignes
      .map(
        ([txt, size, y, extra = ""]) =>
          `<text x="${x}" y="${y}" font-size="${size}" ${extra}>${txt}</text>`
      )
      .join(
        ""
      )}</g>${devant}<rect x="9" y="9" width="${T.w - 18}" height="${T.h - 18}" fill="none" stroke="${lisere}" stroke-width="4"/>`,
    defs
  );
const horizontal = 'x1="0" y1="0" x2="1" y2="0"';
const plein = (id) => `<rect width="${T.w}" height="${T.h}" fill="url(#${id})"/>`;

export const TITLES = {
  jack_ho_ho_hee_ho: ({ jack }) =>
    bandeau({
      police: "Montserrat",
      encre: "#fff",
      cerne: "#0c2f7a",
      trait: 18,
      x: 430,
      rot: -3,
      lisere: "#fff",
      lignes: [["HO HO HEE-HO!", 96, 186, 'textLength="740"']],
      defs: lin(
        "f",
        [
          [0, "#0b1a4a"],
          [0.55, "#3f6fe0"],
          [1, "#bfe0ff"],
        ],
        horizontal
      ),
      fond: `${plein("f")}${pine(60, 300, 190)}${pine(720, 300, 170)}${pine(1110, 300, 220)}<path d="M0 262 Q300 226 620 254 T1146 238 V284 H0Z" fill="#fff"/>`,
      devant: `${img(jack, 838, 8, 286, 270)}${snow(T.w, T.h, 70, 13, 8)}`,
    }),
  joker_new_game_plus: ({ joker }) =>
    bandeau({
      police: "Oswald",
      encre: "#fff",
      cerne: "#0b0b0f",
      trait: 20,
      x: 372,
      lisere: "#ffd23f",
      lignes: [
        ["NEW GAME", 118, 162],
        [
          "2027 — PRESS START",
          36,
          226,
          'font-weight="600" letter-spacing="7" fill="#ffd23f" stroke-width="8"',
        ],
      ],
      defs: lin(
        "f",
        [
          [0, "#14082e"],
          [0.6, "#5a1c86"],
          [1, "#e0234a"],
        ],
        horizontal
      ),
      fond: `${plein("f")}${firework(120, 80, 84, "#ff5a8a")}${firework(640, 64, 78, "#4fc3ff")}${firework(680, 232, 58, "#ffd23f", "#fff", 14)}${firework(1060, 60, 90, "#ffd23f")}`,
      devant: `<g font-family="Oswald" font-weight="900"><text x="636" y="166" font-size="128" fill="#ffd23f" stroke="#0b0b0f" stroke-width="20" paint-order="stroke" stroke-linejoin="round">+</text></g>${img(joker, 776, -8, 370, 322)}`,
    }),
  wonder_the_goat: ({ wonder }) =>
    bandeau({
      police: "Cinzel",
      encre: "#ffe08a",
      cerne: "#4b0711",
      trait: 16,
      x: 500,
      lisere: "#f3cf6b",
      lignes: [
        ["THE G.O.A.T.", 82, 158],
        ["GREATEST OF ALL THIEVES", 27, 212, 'letter-spacing="4" fill="#fff" stroke-width="7"'],
      ],
      defs: lin(
        "f",
        [
          [0, "#4b0711"],
          [0.6, "#c21a2b"],
          [1, "#ff9a3c"],
        ],
        horizontal
      ),
      fond: `${plein("f")}${rays(930, 150, 700, 22, "#ffd76a", 0.14)}<circle cx="930" cy="150" r="128" fill="#ffe49a" stroke="#f3cf6b" stroke-width="8"/>`,
      devant: `${at(108, 136, 0.72, goat)}${img(wonder, 790, 14, 284, 271)}`,
    }),
  panther_heartbreaker: ({ panther }) =>
    bandeau({
      police: "Playfair",
      encre: "#fff",
      cerne: "#8f1040",
      trait: 16,
      x: 410,
      rot: -3,
      lisere: "#ffd7e2",
      lignes: [["Heartbreaker", 112, 190]],
      defs: lin(
        "f",
        [
          [0, "#ff9fc0"],
          [0.5, "#ff3b76"],
          [1, "#8f1040"],
        ],
        horizontal
      ),
      fond: `${plein("f")}${Array.from({ length: 16 }, (_, i) => at(40 + ((i * 197) % 760), 40 + ((i * 83) % 230), 0.7 + (i % 4) * 0.35, heart("#fff", `opacity="${0.18 + (i % 3) * 0.12}"`), ((i * 37) % 60) - 30)).join("")}`,
      devant: `${at(764, 66, 1.5, `${heart("#fff", 'stroke="#6b0a30" stroke-width="4"')}<path d="M2 -20 L-7 -9 L5 -3 L-3 12" stroke="#6b0a30" stroke-width="4.5" fill="none"/>`, 10)}${img(panther, 812, -2, 320, 293)}`,
    }),
  akihiko_three_times_over: ({ akihiko }) =>
    bandeau({
      police: "Cinzel",
      encre: "#fff",
      cerne: "#2d4f7e",
      trait: 14,
      x: 440,
      lisere: "#d9b45a",
      lignes: [
        ["THREE TIMES", 74, 136],
        ["OVER", 74, 216],
      ],
      defs: lin(
        "f",
        [
          [0, "#fff"],
          [0.5, "#b9d8ff"],
          [1, "#4f86cc"],
        ],
        horizontal
      ),
      fond: `${plein("f")}${rays(440, 142, 700, 20, "#fff", 0.3)}`,
      devant: `${at(96, 190, 0.85, gift("#fff", "#8fc4ff", "#2d4f7e"), -6)}${at(236, 222, 0.5, gift("#8fc4ff", "#fff", "#2d4f7e"), 5)}${at(706, 218, 0.55, gift("#ffd76a", "#fff", "#6b4a10"), 4)}${img(akihiko, 818, 4, 300, 373)}`,
    }),
  teddie_egg_hunter: ({ teddie }) =>
    bandeau({
      police: "Montserrat",
      encre: "#fff",
      cerne: "#2f7a3e",
      trait: 20,
      x: 440,
      rot: -2,
      lisere: "#fff",
      lignes: [["EGG HUNTER", 104, 160]],
      defs: lin("f", [
        [0, "#8fe0ff"],
        [1, "#fff3b0"],
      ]),
      fond: `${plein("f")}<path d="M0 214 Q280 168 600 206 T1146 190 V284 H0Z" fill="#7ed06a"/><path d="M0 240 Q320 206 660 236 T1146 226 V284 H0Z" fill="#4fae5a"/>`,
      devant: `${[
        [70, "#ff9ac4", "#fff"],
        [190, "#7cc8ff", "#fff27a"],
        [330, "#ffe066", "#ff7b54"],
        [480, "#b79bff", "#fff"],
        [610, "#ff8a7a", "#fff27a"],
        [728, "#8ff0c0", "#fff"],
      ]
        .map(([x, c, d], i) => at(x, 236 + (i % 2) * 8, 0.95, egg(c, d), i * 23 - 50))
        .join("")}${img(teddie, 806, -22, 306, 306)}`,
    }),
  ryuji_off_duty: ({ ryuji }) =>
    bandeau({
      police: "P5",
      encre: "#111",
      cerne: "#fff",
      trait: 20,
      x: 420,
      rot: -4,
      lisere: "#111",
      lignes: [["OFF DUTY", 142, 200]],
      defs: lin(
        "f",
        [
          [0, "#ffe100"],
          [1, "#ffb300"],
        ],
        horizontal
      ),
      fond: `${plein("f")}${rays(900, 160, 1200, 22, "#fff", 0.28)}<path d="M700 0 L1146 0 V284 H610Z" fill="#111"/><path d="M716 0 L734 0 L644 284 H626Z" fill="#fff"/>${Array.from({ length: 7 }, (_, i) => `<polygon points="${star(760 + ((i * 131) % 370), 30 + ((i * 97) % 230), 26, 11, 5, i * 20)}" fill="#ffe100" opacity=".9"/>`).join("")}`,
      devant: img(ryuji, 806, -4, 314, 296),
    }),
  yukari_make_a_wish: ({ yukari }) =>
    bandeau({
      police: "Playfair",
      encre: "#fff6c9",
      cerne: "#0b1240",
      trait: 14,
      x: 396,
      lisere: "#8fb4ff",
      lignes: [["Make a Wish", 108, 206]],
      defs: lin(
        "f",
        [
          [0, "#0b1240"],
          [0.6, "#2a3f9e"],
          [1, "#7a4fc0"],
        ],
        horizontal
      ),
      fond: `${plein("f")}${stars(T.w, T.h, 150, 6)}<path d="M0 250 Q420 60 1146 40" stroke="#bcd0ff" stroke-width="70" opacity=".13" fill="none"/>${[
        [60, "#ff6b81"],
        [120, "#ffd23f"],
        [180, "#5fe08a"],
        [500, "#4fc3ff"],
        [560, "#c79bff"],
      ]
        .map(
          ([x, c], i) =>
            `<g transform="rotate(${i % 2 ? 6 : -6} ${x} 0)"><path d="M${x} 0 V${22 + (i % 3) * 14}" stroke="#fff" stroke-width="3"/><rect x="${x - 15}" y="${20 + (i % 3) * 14}" width="30" height="66" fill="${c}"/><path d="M${x} ${32 + (i % 3) * 14} v42" stroke="#0b1240" stroke-width="3" stroke-dasharray="8 5"/></g>`
        )
        .join("")}`,
      devant: `<path d="M640 118 L726 96" stroke="#fff6c9" stroke-width="6" stroke-linecap="round" opacity=".8"/><polygon points="${star(748, 90, 30, 12)}" fill="#fff6c9"/>${img(yukari, 822, -6, 300, 446)}`,
    }),
  trick_or_hee_ho: ({ pyro }) =>
    bandeau({
      police: "Abril",
      encre: "#ff9a2f",
      cerne: "#14061f",
      trait: 16,
      x: 470,
      lisere: "#ff8a1f",
      lignes: [
        ["Trick", 88, 122],
        ["or Hee-Ho!", 96, 220],
      ],
      defs:
        lin(
          "f",
          [
            [0, "#ff7a1f"],
            [0.35, "#6a1f86"],
            [1, "#14061f"],
          ],
          horizontal
        ) +
        rad("l", [
          [0, "#ffe28a"],
          [1, "#ff9a2f"],
        ]),
      fond: `${plein("f")}<circle cx="944" cy="130" r="118" fill="url(#l)"/>${at(690, 66, 0.7, bat("#14061f"), -10)}${at(620, 52, 0.45, bat("#14061f"), 12)}${at(1080, 60, 0.5, bat("#ff9a2f"), 6)}`,
      devant: `${at(118, 178, 0.95, pumpkin())}${img(pyro, 816, 4, 252, 274)}`,
    }),
};

// ── Décor du site pendant la fête (js/season.js) ──

/** Une guirlande qui se répète : un pas de 360, deux arcs de ficelle, des objets accrochés. */
const guirlande = (fil, objets, { fond = "", anim = "swing" } = {}) => {
  const y = (x) => 8 + 26 * (1 - (((x % 180) - 90) / 90) ** 2);
  const pend = objets
    .map(
      ([x, k, body], i) =>
        `<g transform="translate(${x} ${y(x).toFixed(1)})"><g class="${anim}" style="animation-delay:${(i * -0.7).toFixed(1)}s"><g transform="scale(${k})">${body}</g></g></g>`
    )
    .join("");
  return svg(
    360,
    96,
    `${fond}${fil("M-4 7 Q90 62 180 8 Q270 62 364 7")}${pend}${motion(".swing{animation:s 3.6s ease-in-out infinite}@keyframes s{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(6deg)}}.blink{animation:b 2.8s ease-in-out infinite}@keyframes b{50%{opacity:.35}}")}`
  );
};
const ficelle =
  (c, w = 3) =>
  (d) =>
    `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
const bas = (dy, body) => `<g transform="translate(0 ${dy})">${body}</g>`;
const ampoule = (c) =>
  `<circle cy="16" r="20" fill="${c}" opacity=".25"/><rect x="-5" y="-2" width="10" height="9" fill="#274b33"/><path d="M0 32 C-11 24 -9 6 0 6 C9 6 11 24 0 32Z" fill="${c}"/><path d="M-3 12 q-3 6 0 11" stroke="#fff" stroke-width="2" fill="none" opacity=".8"/>`;
const tanzaku = (c) =>
  `<path d="M0 0V10" stroke="#fff" stroke-width="2"/><rect x="-10" y="10" width="20" height="46" fill="${c}"/><path d="M0 18V48" stroke="#0b1240" stroke-width="2.5" stroke-dasharray="6 4"/>`;
const shide = `<path d="M-8 0 H9 V15 H20 L7 32 H18 L3 56 L6 37 H-7 L3 20 H-8Z" fill="#fff" stroke="#8a6322" stroke-width="2" stroke-linejoin="round"/>`;
const carpe = (c, d) =>
  `<path d="M-46 -13 Q0 -26 36 -6 L58 -17 L52 1 L58 17 L36 8 Q0 26 -46 13Z" fill="${c}" stroke="${d}" stroke-width="4" stroke-linejoin="round"/><circle cx="-30" cy="-3" r="7" fill="#fff" stroke="${d}" stroke-width="3"/><circle cx="-31" cy="-3" r="2.6" fill="${d}"/><path d="M-12 -14 q9 14 0 28 M4 -13 q9 13 0 26 M20 -9 q8 9 0 19" stroke="#fff" stroke-width="4" fill="none"/>`;
/** Une phase de lune : `part` éclairée de 0 à 1, à droite (croissante) ou à gauche. */
const phase = (part, croissante) => {
  const r = 17;
  const bord = croissante ? 1 : 0;
  const bombe = part > 0.5 === croissante ? 1 : 0;
  return `<circle r="${r}" fill="#12302f" stroke="#8fae5c" stroke-width="2"/><path d="M0 ${-r} A${r} ${r} 0 0 ${bord} 0 ${r} A${(Math.abs(1 - 2 * part) * r).toFixed(1)} ${r} 0 0 ${bombe} 0 ${-r}Z" fill="#f6eda0"/>`;
};
const [ROUGE, OR, VERT, BLEU, MAUVE] = ["#ff5a6e", "#ffd23f", "#5fe08a", "#4fc3ff", "#c79bff"];
const suite = (pas, k, make) =>
  Array.from({ length: Math.round(360 / pas) }, (_, i) => [pas / 2 + i * pas, k, make(i)]);

export const GARLANDS = {
  christmas: () =>
    guirlande(
      (d) =>
        `<path d="${d}" fill="none" stroke="#1d6b3a" stroke-width="13" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#2f9e5a" stroke-width="17" stroke-dasharray="3 6"/>`,
      suite(40, 1, (i) => ampoule([ROUGE, OR, BLEU, VERT][i % 4 === 3 ? 1 : i % 3])),
      { anim: "blink" }
    ),
  new_year: () =>
    guirlande(
      (d) =>
        `<path d="${d}" fill="none" stroke="#a87a2c" stroke-width="15"/><path d="${d}" fill="none" stroke="#f0cf86" stroke-width="13" stroke-dasharray="9 4"/>`,
      suite(60, 0.95, () => bas(5, shide))
    ),
  lunar_new_year: () =>
    guirlande(
      ficelle("#f3cf6b", 4),
      suite(90, 0.42, () => bas(70, lantern))
    ),
  valentine: () =>
    guirlande(
      ficelle("#fff"),
      suite(45, 1, (i) =>
        bas(
          24,
          heart(
            ["#ff2d6f", "#fff", "#ff8fb3"][i % 3 === 2 ? 2 : i % 2],
            'stroke="#8f1040" stroke-width="3"'
          )
        )
      )
    ),
  white_day: () =>
    guirlande(ficelle("#d9b45a"), [
      ...suite(60, 0.95, (i) =>
        bas(24, heart(i % 2 ? "#8fc4ff" : "#fff", 'stroke="#2d5f9e" stroke-width="3"'))
      ),
      [180, 0.42, bas(46, bow("#fff", "#2d5f9e"))],
    ]),
  easter: () =>
    guirlande(
      ficelle("#fff"),
      suite(45, 0.62, (i) =>
        bas(
          36,
          egg(
            ...[
              ["#ff9ac4", "#fff"],
              ["#7cc8ff", "#fff27a"],
              ["#ffe066", "#ff7b54"],
              ["#b79bff", "#fff"],
            ][i % 4]
          )
        )
      )
    ),
  golden_week: () =>
    guirlande(
      ficelle("#333"),
      suite(120, 0.72, (i) =>
        bas(
          22,
          [carpe("#2b3a67", "#10162e"), carpe("#e3223a", "#4b0711"), carpe("#2f86d8", "#0f2f52")][i]
        )
      )
    ),
  tanabata: () =>
    guirlande(
      ficelle("#bcd0ff"),
      suite(40, 0.95, (i) =>
        i % 3 === 2
          ? `<polygon points="${star(0, 20, 13, 5)}" fill="#fff6c9"/>`
          : tanzaku([ROUGE, OR, VERT, BLEU, MAUVE][i % 5])
      )
    ),
  // Un cycle entier : la pleine lune tombe au milieu, plus grosse que les autres
  full_moon: () =>
    guirlande(
      ficelle("#8fae5c", 2.5),
      [0.08, 0.3, 0.5, 0.78, 1, 0.78, 0.5, 0.3, 0.08].map((part, i) => [
        20 + i * 40,
        i === 4 ? 1.45 : 0.85,
        bas(i === 4 ? 20 : 26, phase(part, i < 5)),
      ])
    ),
  halloween: () =>
    guirlande(
      ficelle("#14061f", 4),
      suite(60, 1, (i) => (i % 2 ? at(0, 20, 0.3, bat("#ff9a2f")) : at(0, 30, 0.3, pumpkin())))
    ),
};

/** La mascotte posée sur le logo de l'accueil, 300 × 300. */
const mascotte = (body) => svg(300, 300, body);
export const MASCOTS = {
  christmas: ({ jack }) => mascotte(img(jack, 0, 16, 300, 283)),
  new_year: () => mascotte(at(150, 160, 1.4, daruma)),
  lunar_new_year: () => mascotte(at(150, 136, 1.02, goat)),
  valentine: ({ mona }) =>
    mascotte(
      `${img(mona, 40, 6, 232, 292)}${at(92, 262, 2.2, heart("#ff2d6f", 'stroke="#6b0a30" stroke-width="4"'), -12)}`
    ),
  white_day: ({ crow }) =>
    mascotte(
      `${img(crow, 0, 8, 300, 285)}${at(62, 246, 0.72, gift("#fff", "#8fc4ff", "#2d4f7e"), -6)}`
    ),
  easter: ({ teddie }) =>
    mascotte(
      `${img(teddie, 0, 0, 300, 300)}${at(56, 256, 1.05, egg("#ff9ac4", "#fff"), -14)}${at(112, 268, 0.8, egg("#7cc8ff", "#fff27a"), 12)}`
    ),
  // Le buste sort de la lune par le haut, elle le coupe en bas
  full_moon: ({ elizabeth }) =>
    mascotte(
      `<clipPath id="b"><path d="M0 0H300V150H290A140 140 0 0 1 10 150H0Z"/></clipPath>
      <circle cx="150" cy="150" r="146" fill="#1b2ce0"/><circle cx="150" cy="150" r="138" fill="#f6eda0"/><circle cx="92" cy="86" r="20" fill="#dfe08a"/><circle cx="238" cy="132" r="13" fill="#dfe08a"/>
      <g clip-path="url(#b)">${img(elizabeth, -478, -112, 1240, 1120)}</g>`
    ),
  golden_week: ({ ryuji }) => mascotte(img(ryuji, 0, 14, 300, 283)),
  tanabata: ({ yukari }) => mascotte(img(yukari, 46, 0, 202, 300)),
  halloween: ({ pyro }) => mascotte(img(pyro, 12, 0, 276, 300)),
};

export const BADGES = {
  Badge_Christmas_2026: badgeChristmas2026,
  Badge_New_Year_2027: badgeNewYear2027,
  Badge_Lunar_New_Year_2027: badgeLunarNewYear2027,
  Badge_White_Day: badgeWhiteDay,
  Badge_Halloween: badgeHalloween,
  Badge_Power_Of_Bonds: badgePowerOfBonds,
  Badge_Hee_Ho_Friend: badgeHeeHoFriend,
};
export const FRAMES = {
  daruma: frameDaruma,
  white_ribbon: frameWhiteRibbon,
  pumpkins: framePumpkins,
  bond_threads: frameBondThreads,
};
