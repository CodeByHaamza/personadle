/**
 * profile/holidays.js — la carte « fête en cours » du profil : ce qu'il y a à gagner, où on en
 * est, et combien de jours il reste. Masquée quand il ne se passe rien.
 *
 * Données : GET /api/user/holidays (api/lib/holidays.php). Le même objet nourrit le chapitre
 * Fêtes du Compendium, qui réutilise holidayRange() et HOLIDAY_ICON.
 */

import { getBadgeById } from "./badges/badgesData.js";

export const HOLIDAY_ICON = {
  christmas: "🎄",
  silent_night: "🎅",
  first_dawn: "🌅",
  new_year: "🎆",
  community_goal: "🤝",
  lunar_new_year: "🏮",
  valentine: "💘",
  white_day: "🤍",
  easter: "🥚",
  golden_week: "🎏",
  tanabata: "🎋",
  halloween: "🎃",
};

const t = (key, vars) => window.i18n?.t?.(`holidays.${key}`, vars) ?? key;
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );
const lang = () => document.documentElement.lang || "en";

/** « 20 – 31 décembre 2026 », ou une seule date pour une fête d'un jour. */
export function holidayRange({ from, to }, locale = lang()) {
  // Midi UTC : la date affichée est la bonne dans tous les fuseaux
  const at = (d) => new Date(`${d}T12:00:00Z`);
  const fmt = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" });
  return from === to ? fmt.format(at(from)) : fmt.formatRange(at(from), at(to));
}

/**
 * Miniature 128 px du badge, ~8 Ko au lieu de 150 : la carte se charge avec le profil. Même
 * dossier et mêmes noms que les miniatures de la 2.4 (scripts/badge_thumbs.py).
 */
export const holidayThumb = (img) =>
  String(img ?? "").replace(/images\/([^/]+)\.\w+$/, (_, stem) => {
    const name = stem.toLowerCase().replace(/[^a-z0-9]+/g, "_");
    return `thumbs/${name.replace(/^_|_$/g, "")}.webp`;
  });

const bar = (value, max) =>
  `<span class="holiday-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${Math.min(value, max)}"><i style="width:${Math.min(100, (value / max) * 100).toFixed(1)}%"></i></span>`;

const line = (img, done, text, extra = "") =>
  `<li class="holiday-line${done ? " is-done" : ""}"><img src="${esc(img)}" alt="" loading="lazy"><span>${done ? "✓ " : ""}${esc(text)}${extra}</span></li>`;

function block(h) {
  const lines = [];
  const badgeImg = holidayThumb(getBadgeById(h.badge.slug)?.img);
  if (h.goal) {
    const n = (v) => new Intl.NumberFormat(lang()).format(v);
    lines.push(
      line(
        badgeImg,
        h.badge.owned,
        t("goal_progress", { count: n(h.goal.count), target: n(h.goal.target) }),
        ` · ${esc(t(h.goal.joined ? "goal_joined" : "goal_join"))}${bar(h.goal.count, h.goal.target)}`
      )
    );
  } else {
    const kind = h.frame ? "badge_frame" : "badge";
    lines.push(line(badgeImg, h.badge.owned, t(`${kind}_${h.badge.owned ? "done" : "todo"}`)));
  }
  if (h.title) {
    const { owned, modes_won: won, modes_needed: need, name, image_path: img } = h.title;
    const vars = { name: name[lang()] || name.en, won, need };
    lines.push(
      line(
        `../${img}`,
        owned,
        t(owned ? "title_done" : "title_todo", vars),
        owned ? "" : bar(won, need)
      )
    );
  }
  const left = h.days_left === 1 ? t("last_day") : t("days_left", { n: h.days_left });
  return `<section class="holiday-block" data-holiday="${esc(h.id)}">
    <h4><span aria-hidden="true">${HOLIDAY_ICON[h.id] ?? "🎉"}</span> ${esc(t(`name.${h.id}`))} <small>${esc(left)}</small></h4>
    <ul>${lines.join("")}</ul>
  </section>`;
}

/** Affiche les fêtes en cours dans #holidayCard ; la carte reste cachée s'il n'y en a pas. */
export function renderHolidayCard(holidays, doc = document) {
  const card = doc.getElementById("holidayCard");
  if (!card) return;
  const active = holidays.filter((h) => h.status === "active");
  card.hidden = active.length === 0;
  doc.getElementById("holidayList").innerHTML = active.map(block).join("");
}

let _holidays = [];
let _langWatch = null;

/** À appeler une fois la session connue (et à chaque connexion). */
export async function initHolidayCard() {
  if (!document.getElementById("holidayCard") || !window._currentUser) return;
  try {
    ({ holidays: _holidays } = await window._personadleApi.user.holidays());
    renderHolidayCard(_holidays);
  } catch (e) {
    console.warn("[Holidays]", e?.message || e);
    return;
  }
  // Même raison que « Ton année » : la langue du compte peut arriver après coup
  _langWatch ??= new MutationObserver(() => renderHolidayCard(_holidays));
  _langWatch.observe(document.documentElement, { attributeFilter: ["lang"] });
}
