/**
 * scripts/festive_art/persona_3.mjs — badges et titres du lot Persona 3 (2.4).
 * Montages : cadres et fonds dans sources/, personnages et lieux pris dans le jeu.
 * Badge_Beyond_The_Velvet_Door.webp est une image fournie telle quelle, elle n'est pas rendue ici.
 */
import { clock } from "./shapes.mjs";
import { lin, rad, rays, svg } from "./scenes.mjs";

const AOA = "allOutAttackMode/database/img";
const PLEIN_PIED = "silhouetteMode/database/img";
/** Nom → image, lue par build_festive_art.mjs. */
export const CAST = {
  velvet: "profile/Wallpaper/Velvet_Room_Wallpaper.webp",
  evokersFrame: "scripts/festive_art/sources/three_evokers_frame.webp",
  elizabethClock: "scripts/festive_art/sources/elizabeth_clock.webp",
  trialFrame: "scripts/festive_art/sources/velvet_trial_frame.webp",
  elizabethDebout: `${PLEIN_PIED}/Elizabeth_silhouette.webp`,
  jumelles: `${AOA}/Caroline_and_Justine_Battle.webp`,
  makoto: `${AOA}/Yuki_Battle.webp`,
  kotone: `${AOA}/Kotone_Battle.webp`,
  sees: `${AOA}/Wonder_SEES_Battle.webp`,
  seesCutIn: `${AOA}/Wonder_SEES.webp`,
};

const img = (href, x, y, w, h, extra = "") =>
  `<image href="${href}" x="${x}" y="${y}" width="${w}" height="${h}" ${extra}/>`;
/** Liseré clair, trait sombre et ombre portée : ce qui détache un personnage de son décor. */
const contour = (id, clair, sombre, r = 3) =>
  `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
    <feMorphology in="SourceAlpha" operator="dilate" radius="${r}" result="a"/><feFlood flood-color="${clair}"/><feComposite in2="a" operator="in" result="lisere"/>
    <feMorphology in="SourceAlpha" operator="dilate" radius="${r + 3}" result="b"/><feFlood flood-color="${sombre}"/><feComposite in2="b" operator="in" result="trait"/>
    <feGaussianBlur in="b" stdDeviation="14" result="f"/><feOffset in="f" dy="12" result="o"/><feFlood flood-color="#000" flood-opacity=".6"/><feComposite in2="o" operator="in" result="ombre"/>
    <feMerge><feMergeNode in="ombre"/><feMergeNode in="trait"/><feMergeNode in="lisere"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;

/** Personnage fondu dans une scène de nuit : trait fin, teinte froide, lune sur les bords hauts, lueur diffuse derrière. */
const clairDeLune = (id, lueur) =>
  `<filter id="${id}" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">
    <feGaussianBlur in="SourceAlpha" stdDeviation="22" result="f"/><feFlood flood-color="${lueur}" flood-opacity=".55"/><feComposite in2="f" operator="in" result="halo"/>
    <feMorphology in="SourceAlpha" operator="dilate" radius="1.3" result="b"/><feFlood flood-color="#060a20"/><feComposite in2="b" operator="in" result="trait"/>
    <feColorMatrix in="SourceGraphic" values=".9 0 .02 0 0  0 .93 .04 0 0  .02 .05 1 0 .02  0 0 0 1 0" result="teinte"/>
    <feOffset in="SourceAlpha" dx="1" dy="5" result="d"/><feComposite in="SourceAlpha" in2="d" operator="out" result="bord"/><feGaussianBlur in="bord" stdDeviation="1.4" result="bordDoux"/><feFlood flood-color="#cfeaff" flood-opacity=".7"/><feComposite in2="bordDoux" operator="in" result="l1"/><feComposite in="l1" in2="SourceAlpha" operator="in" result="lune"/>
    <feMerge><feMergeNode in="halo"/><feMergeNode in="trait"/><feMergeNode in="teinte"/><feMergeNode in="lune"/></feMerge></filter>`;

export function badgeThreeEvokers({ evokersFrame, makoto, kotone, sees }) {
  const anneau = "M512 4 A508 508 0 1 0 512.1 4Z M512 94 A418 418 0 1 1 511.9 94Z";
  return svg(
    1024,
    1024,
    `<g clip-path="url(#dedans)"><rect width="1024" height="1024" fill="url(#fond)"/>${rays(512, 330, 900, 18, "#6f7dff", 0.12)}
      <g mask="url(#ciel)">${img(evokersFrame, 0, 0, 1024, 1024)}</g>
      <g filter="url(#bleu)">${img(makoto, -126, 262, 560, 844)}</g>
      <g clip-path="url(#droite)"><g filter="url(#rose)">${img(kotone, 446, 158, 570, 827)}</g></g>
      <rect y="600" width="1024" height="424" fill="url(#pied)"/>
      <g filter="url(#blanc)">${img(sees, 146, 208, 752, 744)}</g>
      <rect y="720" width="1024" height="304" fill="url(#pied)" opacity=".7"/>
      <circle cx="512" cy="512" r="418" fill="none" stroke="#050a1e" stroke-width="34" opacity=".45" filter="url(#flou)"/></g>
    <g clip-path="url(#anneau)">${img(evokersFrame, 0, 0, 1024, 1024)}</g>`,
    `<clipPath id="dedans"><circle cx="512" cy="512" r="420"/></clipPath><clipPath id="anneau"><path d="${anneau}" clip-rule="evenodd"/></clipPath><clipPath id="droite"><rect x="655" width="369" height="1024"/></clipPath>
    ${rad("fond", [
      [0, "#4a62c8"],
      [0.55, "#1c2566"],
      [1, "#0a0f30"],
    ])}${lin("pied", [
      [0, "#070b26", 0],
      [0.8, "#070b26", 0.9],
      [1, "#070b26"],
    ])}
    ${lin("fondu", [
      [0, "#fff"],
      [0.27, "#fff"],
      [0.4, "#000"],
      [1, "#000"],
    ])}<mask id="ciel"><rect width="1024" height="1024" fill="url(#fondu)"/><g filter="url(#flou)"><ellipse cx="312" cy="350" rx="66" ry="92"/><ellipse cx="702" cy="360" rx="62" ry="80"/><ellipse cx="442" cy="356" rx="30" ry="40"/><ellipse cx="596" cy="356" rx="22" ry="34"/></g></mask>
    ${clairDeLune("bleu", "#3f9dff")}${clairDeLune("rose", "#ff6fae")}${clairDeLune("blanc", "#7fd0ff")}<filter id="flou"><feGaussianBlur stdDeviation="14"/></filter>`
  );
}

/** Scène montée dans le cadre d'une image source : `r` est le rayon intérieur du cadre. */
const encadre = (cadre, r, scene, defs) =>
  svg(
    1024,
    1024,
    `<g clip-path="url(#dedans)">${scene}<circle cx="512" cy="512" r="${r}" fill="none" stroke="#02040c" stroke-width="34" opacity=".5" filter="url(#flou)"/></g><g clip-path="url(#anneau)">${img(cadre, 0, 0, 1024, 1024)}</g>`,
    `<clipPath id="dedans"><circle cx="512" cy="512" r="${r + 2}"/></clipPath><clipPath id="anneau"><path d="M512 4 A508 508 0 1 0 512.1 4Z M512 ${512 - r} A${r} ${r} 0 1 1 511.9 ${512 - r}Z" clip-rule="evenodd"/></clipPath><filter id="flou"><feGaussianBlur stdDeviation="14"/></filter>${defs}`
  );

const decorVelours = (velvet) =>
  `${img(velvet, 72, -34, 880, 1311, 'preserveAspectRatio="xMidYMin slice"')}<rect width="1024" height="1024" fill="#0a1a8a" opacity=".3"/><circle cx="512" cy="400" r="430" fill="url(#halo)"/>`;
const defsVelours = `${contour("trait", "#dfe8ff", "#07104a", 2)}${rad("halo", [
  [0, "#8fb4ff", 0.8],
  [1, "#2a55ff", 0],
])}${lin("pied", [
  [0, "#0a1a6e", 0],
  [0.6, "#0a1a6e", 0.95],
  [1, "#050c3c"],
])}`;

const badgeVelvetTrial = ({ trialFrame, velvet, elizabethDebout, jumelles }) =>
  encadre(
    trialFrame,
    409,
    `${decorVelours(velvet)}<g opacity=".9">${clock(512, 330, 215, "#f3cf6b", "#0d1c66", { hands: false })}</g>
    <g filter="url(#trait)">${img(elizabethDebout, 246, 122, 520, 1460)}</g><rect y="500" width="1024" height="524" fill="url(#pied)"/>
    <g filter="url(#trait)">${img(jumelles, 196, 392, 640, 715)}</g>`,
    defsVelours
  );
export const BADGES = {
  Badge_Three_Evokers: badgeThreeEvokers,
  Badge_Velvet_Trial: badgeVelvetTrial,
};

// ── Titres : 1146 × 284, au format des titres existants ──
const titre = (body, defs, lisere) =>
  svg(
    1146,
    284,
    `${body}<rect x="7" y="7" width="1132" height="270" fill="none" stroke="${lisere}" stroke-width="3" opacity=".9"/>`,
    defs
  );

export const TITLES = {
  elizabeth_shall_we_proceed: ({ elizabethClock }) =>
    titre(
      `<rect width="1146" height="284" fill="url(#f)"/><g opacity=".16">${clock(560, 150, 250, "#8fc4ff", "#0b1560", { hands: false })}</g>
      <g mask="url(#bord)">${img(elizabethClock, 777, 0, 369, 285.5)}</g>
      <g font-family="Playfair" font-style="italic" font-weight="900" fill="#fff" filter="url(#lueur)"><text x="70" y="132" font-size="118">Shall We</text><text x="176" y="238" font-size="124">Proceed?</text></g>`,
      `${lin(
        "f",
        [
          [0, "#050a34"],
          [0.55, "#0c1668"],
          [1, "#0b1a7c"],
        ],
        'x1="0" y1="0" x2="1" y2="0"'
      )}
      ${lin(
        "fondu",
        [
          [0, "#000"],
          [0.14, "#fff"],
          [1, "#fff"],
        ],
        'x1="0" y1="0" x2="1" y2="0"'
      )}<mask id="bord" maskUnits="userSpaceOnUse" x="777" y="0" width="369" height="284"><rect x="777" width="369" height="284" fill="url(#fondu)"/></mask>
      <filter id="lueur" x="-10%" y="-20%" width="120%" height="140%"><feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="#3aa8ff"/><feDropShadow dx="0" dy="0" stdDeviation="11" flood-color="#2f8cff" flood-opacity=".9"/></filter>`,
      "#d5def2"
    ),
  wonder_take_it_back: ({ seesCutIn }) =>
    titre(
      `<rect width="1146" height="284" fill="#a90426"/>${[
        [620, "#8c0019"],
        [520, "#b3052a"],
        [512, "#7a0016"],
        [500, "#c90a34"],
        [330, "#e80f42"],
        [322, "#a30322"],
        [312, "#f01a4c"],
        [170, "#ff2a55"],
      ]
        .map(([r, c]) => `<circle cx="880" cy="110" r="${r}" fill="${c}"/>`)
        .join("")}
      <text x="1160" y="292" text-anchor="end" font-family="Montserrat" font-weight="900" font-size="210" letter-spacing="-8" transform="skewX(-12)" fill="#3a0008" opacity=".28">S.E.E.S.</text>
      <g filter="url(#trait)"><g clip-path="inset(0 60px 0 0)">${img(seesCutIn, 772, 6, 372, 384)}</g></g>
      <g font-family="Montserrat" font-weight="900" fill="#fff" stroke="#2a0006" stroke-width="12" paint-order="stroke" stroke-linejoin="round" transform="skewX(-14)"><text x="106" y="134" font-size="108" letter-spacing="-3">I'LL TAKE</text><text x="222" y="236" font-size="108" letter-spacing="-3">IT BACK</text></g>`,
      contour("trait", "#fff", "#2a0006", 1.5),
      "#fff"
    ),
};
