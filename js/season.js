/**
 * js/season.js — le décor du site pendant une fête (accueil, profil, pages de mode).
 *
 * Trois couches, toutes derrière le contenu et insensibles au clic : une guirlande en
 * haut de page, une pluie de saison (js/ambience.js), et sur l'accueil une mascotte
 * à côté du logo, qui répond quand on clique dessus. Les pages de mode n'ont que la
 * guirlande, pour ne pas gêner le jeu ; leurs confettis de victoire prennent les emojis de la
 * fête (showConfettiExplosion, gameCore.js). Images : scripts/build_festive_art.mjs.
 *
 * Les dates suivent celles des badges de fête, la veille en plus pour les fêtes d'un
 * seul jour (tests/season.test.js compare les deux). Hors saison, ce module ne charge
 * rien d'autre.
 *
 * Voir un décor hors saison : `?season=halloween`, gardé d'une page à l'autre pour
 * l'onglet ; `?season=off` l'arrête.
 */

import { parisDateKey, shiftDateKey } from "./gameCore.js";
import { readPlayerSettings } from "./settings-modal.js";

/**
 * Première saison qui contient la date : une fête courte passe avant la longue qui
 * l'entoure (Saint-Valentin et Nouvel An lunaire). `days` rend une clé MM-JJ ou
 * AAAA-MM-JJ, d'après l'année et la date demandée ; `ambience` est un nom de js/ambience.js. `emojis` : confettis de victoire, le
 * premier sert au texte partagé. `line` : ce que dit la mascotte, en anglais comme les citations.
 */
export const SEASONS = [
  {
    id: "valentine",
    days: () => ["02-13", "02-14"],
    ambience: "hearts",
    emojis: ["💘", "💕", "🍫", "🌹"],
    line: "Lookin' cool, Joker!",
  },
  {
    id: "white_day",
    days: () => ["03-13", "03-14"],
    ambience: "white_hearts",
    emojis: ["🤍", "🎁", "🍬", "💙"],
    line: "This is for you.",
  },
  {
    id: "easter",
    days: (year) => [easterSunday(year), shiftDateKey(easterSunday(year), 1)],
    ambience: "eggs",
    emojis: ["🥚", "🐣", "🌷", "🐰"],
    line: "Have a beary good Easter!",
  },
  {
    id: "tanabata",
    days: () => ["07-06", "07-07"],
    ambience: "stars",
    emojis: ["🎋", "⭐", "🌠", "✨"],
    line: "Come on, make a wish!",
  },
  // Une nuit par mois, prise sur les fêtes longues : sa mascotte ouvre la requête d'Elizabeth (js/full_moon.js)
  {
    id: "full_moon",
    days: (_year, day) => Array(2).fill(fullMoonNear(day)),
    ambience: "moon",
    emojis: ["🌕", "🦋", "🃏", "✨"],
    line: "Shall we proceed?",
    open: async () => (await import("./full_moon.js")).openFullMoon(),
  },
  {
    id: "golden_week",
    days: () => ["04-29", "05-05"],
    ambience: "sakura",
    emojis: ["🎏", "🌸", "🍡", "✨"],
    line: "A whole week off? For real?!",
  },
  {
    id: "halloween",
    days: () => ["10-25", "10-31"],
    ambience: "bats",
    emojis: ["🎃", "🦇", "👻", "🍬"],
    line: "Trick or hee-ho!",
  },
  {
    id: "christmas",
    days: () => ["12-20", "12-31"],
    ambience: "snow",
    emojis: ["🎄", "❄️", "⛄", "🎁"],
    line: "Hee-Ho!",
  },
  {
    id: "new_year",
    days: () => ["01-01", "01-10"],
    ambience: "fireworks",
    emojis: ["🎆", "🎍", "✨", "🎉"],
    line: "……!",
  },
  // Daté : la mascotte est la chèvre de 2027, et la fête change de jour chaque année
  {
    id: "lunar_new_year",
    days: () => ["2027-02-06", "2027-02-20"],
    ambience: "lanterns",
    emojis: ["🏮", "🐐", "🧧", "✨"],
    line: "Meh-eh-eh!",
  },
];

/** Dimanche de Pâques, "AAAA-MM-JJ" — même calcul que personadle_easter_sunday() (PHP). */
export function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - (b >> 2) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * (c >> 2) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  const pad = (v) => String(v).padStart(2, "0");
  return `${year}-${pad(Math.floor(n / 31))}-${pad((n % 31) + 1)}`;
}

/**
 * Pleine lune la plus proche d'une date, "AAAA-MM-JJ" à Paris — même calcul que
 * personadle_full_moon_near() (PHP), d'où vient l'explication des coefficients.
 */
export function fullMoonNear(dateKey) {
  const epoch = 2440587.5;
  const noon = Date.parse(`${dateKey}T12:00:00Z`) / 86400000 + epoch;
  const n = Math.round((noon - 2451550.09766) / 29.530588861 - 0.5) + 0.5;
  const sin = (degrees) => Math.sin((degrees * Math.PI) / 180);
  const sun = 2.5534 + 29.1053567 * n;
  const moon = 201.5643 + 385.81693528 * n;
  const lat = 160.7108 + 390.67050284 * n;
  const jd =
    2451550.09766 +
    29.530588861 * n -
    0.40614 * sin(moon) +
    0.17302 * sin(sun) +
    0.01614 * sin(2 * moon) +
    0.01043 * sin(2 * lat) +
    0.00734 * sin(moon - sun) -
    0.00515 * sin(moon + sun) +
    0.00209 * sin(2 * sun) -
    0.00111 * sin(moon - 2 * lat);
  return parisDateKey(new Date((jd - 0.0008 - epoch) * 86400000));
}

/** La saison d'une date "AAAA-MM-JJ" (heure de Paris), ou null. */
export function seasonFor(dateKey) {
  const year = dateKey.slice(0, 4);
  const full = (d) => (d.length === 5 ? `${year}-${d}` : d);
  return (
    SEASONS.find(({ days }) => {
      const [from, to] = days(Number(year), dateKey);
      return dateKey >= full(from) && dateKey <= full(to);
    }) ?? null
  );
}

const PREVIEW_KEY = "personadle_season_preview";

function _preview() {
  try {
    const asked = new URLSearchParams(location.search).get("season");
    if (asked === "off") sessionStorage.removeItem(PREVIEW_KEY);
    else if (asked) sessionStorage.setItem(PREVIEW_KEY, asked);
    const id = sessionStorage.getItem(PREVIEW_KEY);
    return SEASONS.find((s) => s.id === id) ?? null;
  } catch {
    return null;
  }
}

/** La saison du moment, réglage ou non : l'aperçu demandé, sinon celle du jour. */
export function seasonToday() {
  return _preview() ?? seasonFor(parisDateKey());
}

/** La saison à afficher : null si le joueur a coupé le décor. */
export function currentSeason() {
  return readPlayerSettings().anim_seasonal === false ? null : seasonToday();
}

const _url = (file) => new URL(`../img/season/${file}`, import.meta.url).href;

/** Clics sur la mascotte avant le badge secret Hee-Ho, Friend! */
const CLICKS_FOR_BADGE = 10;

function _mascot(season, logo) {
  const link = logo.closest("a") ?? logo;
  let box = link.parentElement;
  if (!box.classList.contains("season-logo")) {
    // Le logo est un lien : un bouton n'a pas le droit d'être dedans
    box = document.createElement("div");
    box.className = "season-logo";
    link.replaceWith(box);
    box.append(link);
  }
  const mascot = document.createElement("button");
  mascot.type = "button";
  mascot.className = "season-mascot";
  mascot.setAttribute("aria-label", season.line);
  mascot.innerHTML = `<img src="${_url(`mascot_${season.id}.webp`)}" alt=""><span class="season-bubble" aria-hidden="true"></span>`;
  let clicks = 0;
  let quiet = 0;
  mascot.addEventListener("click", () => {
    if (season.open) return season.open();
    mascot.querySelector(".season-bubble").textContent = season.line;
    mascot.classList.remove("is-talking");
    void mascot.offsetWidth; // relance l'animation du saut
    mascot.classList.add("is-talking");
    clearTimeout(quiet);
    quiet = setTimeout(() => mascot.classList.remove("is-talking"), 1600);
    if (++clicks === CLICKS_FOR_BADGE) _befriend();
  });
  box.append(mascot);
}

/** Note l'amitié dans le profil et laisse le système de badges l'accorder. */
async function _befriend() {
  try {
    const profile = JSON.parse(localStorage.getItem("personaUserProfile") || "{}");
    if (profile.mascotFriend) return;
    localStorage.setItem("personaUserProfile", JSON.stringify({ ...profile, mascotFriend: true }));
    await (await import("../profile/badges/badgesManager.js")).checkBadgesAfterGame();
  } catch (e) {
    console.warn("[Season]", e?.message || e);
  }
}

/**
 * Pose le décor du jour, ou l'enlève si le joueur l'a coupé.
 * @param {{garlandOnly?: boolean}} [opts] pages de mode : ni animation ni mascotte
 */
export async function renderSeason({ garlandOnly = false } = {}) {
  const season = currentSeason();
  const body = document.body;
  document.querySelectorAll(".season-garland, .season-mascot").forEach((el) => el.remove());
  if (!season) {
    if (body.dataset.season && !garlandOnly)
      (await import("./ambience.js")).setSeasonAmbience(null);
    delete body.dataset.season;
    delete body.dataset.confetti;
    return;
  }
  body.dataset.season = season.id;
  body.dataset.confetti = season.emojis.join(" ");

  const garland = document.createElement("div");
  garland.className = "season-garland";
  garland.setAttribute("aria-hidden", "true");
  garland.style.backgroundImage = `url("${_url(`garland_${season.id}.svg`)}")`;
  body.prepend(garland);
  if (garlandOnly) return;

  const logo = document.getElementById("imgHomePage");
  if (logo) _mascot(season, logo);
  (await import("./ambience.js")).setSeasonAmbience(season.ambience);
}

export function initSeason(opts) {
  window.addEventListener("personadle:settings-saved", () => renderSeason(opts));
  return renderSeason(opts);
}
