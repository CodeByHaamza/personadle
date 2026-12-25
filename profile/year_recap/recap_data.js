/**
 * profile/year_recap/recap_data.js — ce que raconte « Ton année ». Aucun DOM ici.
 *
 * Entrée : le bilan de GET /api/user/year_recap. Sortie : la liste des pages, chacune
 * avec le jeu dont elle prend le style (recap_draw.js). Une page sans rien à dire
 * n'existe pas : pas de « 0 victoire Expert » pour quelqu'un qui n'y a jamais joué.
 */

import { characters } from "../../database/characters_clean.js";
import { portraitsMap } from "../../database/portraitsMap.js";
import { getBadgeById } from "../badges/badgesData.js";
import { modeLabel, parisDateKey } from "../../js/gameCore.js";

/**
 * Les six modes ont chacun leur jeu. Choisi pour que ça colle : la rumeur (P2) pour les
 * Personae, la télé (P4) pour les emojis, l'Heure sombre (P3) pour les silhouettes.
 */
export const MODE_STYLE = {
  classic: { theme: "p1", icon: "🎭" },
  emoji: { theme: "p4", icon: "😎" },
  silhouette: { theme: "p3", icon: "👤" },
  alloutattack: { theme: "p5", icon: "💥" },
  personae: { theme: "p2", icon: "🃏" },
  music: { theme: "p5x", icon: "🎵" },
};

/**
 * L'année à raconter à cette date, ou null hors saison (20 décembre → 31 janvier).
 * @param {string} dateKey "AAAA-MM-JJ", heure de Paris
 */
export function recapSeason(dateKey = parisDateKey()) {
  const [year, month, day] = dateKey.split("-").map(Number);
  if (month === 12 && day >= 20) return year;
  if (month === 1) return year - 1;
  return null;
}

/** Le style qui correspond à un code d'opus du dataset ("P3R" → "p3"). */
export function themeForOpus(opus) {
  if (opus === "P5X") return "p5x";
  const m = /^P([1-5])/.exec(opus || "");
  return m ? `p${m[1]}` : "velvet";
}

const BY_NAME = new Map(characters.map((c) => [c.nom.toLowerCase(), c]));

/**
 * Le personnage du dataset derrière une cible enregistrée. All-Out Attack note parfois
 * « Nom de code ( Vrai nom ) » : on essaie les deux.
 */
export function findCharacter(target) {
  const name = String(target || "").trim();
  const inner = /\(\s*([^)]+?)\s*\)/.exec(name)?.[1];
  for (const candidate of [name, inner, name.replace(/\s*\(.*$/, "")]) {
    const hit = candidate && BY_NAME.get(candidate.toLowerCase());
    if (hit) return hit;
  }
  return null;
}

/**
 * Personnage le plus trouvé, et jeu le plus représenté parmi les cibles trouvées.
 * Un personnage compte UNE fois par jeu (P3, pas P3 + P3FES + P3P + P3R) : sinon les
 * jeux à rééditions gagneraient toujours.
 */
export function favorites(targets = []) {
  const chars = new Map();
  const themes = new Map();
  for (const { name, n } of targets) {
    const c = findCharacter(name);
    if (!c) continue;
    chars.set(c, (chars.get(c) || 0) + n);
    for (const theme of new Set(c.opus.map(themeForOpus)))
      if (theme !== "velvet") themes.set(theme, (themes.get(theme) || 0) + n);
  }
  const top = (map) => [...map.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
  const [character, found] = top(chars) ?? [null, 0];
  return { character, found, distinct: chars.size, theme: top(themes)?.[0] ?? "velvet" };
}

/** Portrait d'un personnage, depuis une page de profile/. */
export function portraitSrc(character) {
  const file = character && portraitsMap[character.nom];
  return file ? `../database/portraits/${file}.webp` : null;
}

function monthName(index, lang) {
  return new Intl.DateTimeFormat(lang, { month: "long" }).format(new Date(2026, index, 15));
}

/** "2026-07-14" → « 14 juillet 2026 », sans passer par le fuseau du navigateur. */
export function longDate(dateKey, lang) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Intl.DateTimeFormat(lang, { day: "numeric", month: "long", year: "numeric" }).format(
    new Date(y, m - 1, d, 12)
  );
}

/** « AllOutAttack » s'écrit en deux mots sur une carte qu'on partage. */
const modeName = (key) => modeLabel(key).replace("AllOutAttack", "All-Out Attack");

/**
 * Les pages, dans l'ordre. Aucune page pour un chiffre nul. `icon` et `tab` font l'onglet ;
 * `count` permet au chiffre de défiler jusqu'à son total ; `meter` (0 à 1) dessine une barre.
 *
 * @param {object} recap bilan de l'API
 * @param {{ pseudo: string, lang: string, t: (key: string, vars?: object) => string }} ctx
 */
export function buildPages(recap, { pseudo, lang, t }) {
  const nf = new Intl.NumberFormat(lang);
  const n = (v) => nf.format(v);
  /** Clé au singulier (`_one`) ou au pluriel (`_many`). */
  const tn = (key, count, vars = {}) =>
    t(`recap.${key}_${count > 1 ? "many" : "one"}`, { count: n(count), ...vars });
  const counter = (to, fmt = (v) => n(v)) => ({ to, fmt: (v) => fmt(Math.round(v)) });
  const fav = favorites(recap.targets);
  // En heures : « 57 h » se compare entre amis, « 2 jours 9 h » non.
  const minutes = Math.round(recap.time_ms / 60000);
  const inHours = minutes >= 60;
  const clock = counter(
    inHours ? Math.round(minutes / 60) : minutes,
    (v) => `${n(v)} ${inHours ? "h" : "min"}`
  );
  const time = clock.fmt(clock.to);
  const pages = [];

  pages.push({
    theme: "velvet",
    icon: "🦋",
    tab: String(recap.year),
    kicker: t("recap.intro_kicker"),
    big: String(recap.year),
    label: t("recap.intro_label", { pseudo }),
    note: recap.first_date ? t("recap.since", { date: longDate(recap.first_date, lang) }) : "",
  });

  pages.push({
    theme: "p3",
    icon: "📅",
    tab: t("recap.tab_days"),
    kicker: t("recap.days_kicker"),
    big: n(recap.days),
    count: counter(recap.days),
    label: tn("days_label", recap.days),
    note: recap.longest_run > 1 ? t("recap.days_note", { count: n(recap.longest_run) }) : "",
  });

  // Un mode, un onglet, un jeu — dans l'ordre du site
  for (const [key, { theme, icon }] of Object.entries(MODE_STYLE)) {
    const mode = recap.modes.find((m) => m.mode === key);
    if (!mode) continue;
    const rate = mode.wins / mode.games;
    const song =
      key === "music" && recap.song ? t("recap.song_note", { title: recap.song.name }) : "";
    pages.push({
      theme,
      icon,
      tab: modeName(key),
      kicker: modeName(key),
      big: n(mode.wins),
      count: counter(mode.wins),
      label: tn("mode_wins", mode.wins, { games: n(mode.games) }),
      meter: rate,
      note: song || t("recap.mode_note", { rate: n(Math.round(rate * 100)) }),
    });
  }

  if (fav.character) {
    pages.push({
      theme: "p4",
      icon: "📺",
      tab: t("recap.tab_character"),
      kicker: t("recap.char_kicker"),
      big: fav.character.nom,
      label: tn("char_label", fav.found),
      note: fav.distinct > 1 ? t("recap.char_note", { count: n(fav.distinct) }) : "",
      portrait: portraitSrc(fav.character),
    });
  }

  const { social } = recap;
  const bond = social?.best_friend;
  if (social?.friends > 0) {
    pages.push({
      theme: "p3",
      icon: "🤝",
      tab: t("recap.tab_friends"),
      kicker: t("recap.friends_kicker"),
      big: bond ? bond.pseudo : n(social.friends),
      count: bond ? undefined : counter(social.friends),
      label: bond
        ? t("recap.friends_bond", { rank: bond.rank })
        : tn("friends_label", social.friends),
      note: [
        bond && `${n(social.friends)} ${tn("friends_label", social.friends)}`,
        social.friends_made > 0 && tn("friends_made", social.friends_made),
      ]
        .filter(Boolean)
        .join(" · "),
      duo: bond ? { avatar: bond.avatar, bond: bond.rank / 10 } : null,
    });
  }

  if (social?.challenges_won > 0 || social?.challenges_sent > 0) {
    const { challenges_won: won, challenges_sent: sent, challenge_mode: at } = social;
    pages.push({
      theme: "p5",
      icon: "⚔️",
      tab: t("recap.tab_challenges"),
      kicker: t("recap.challenges_kicker"),
      big: n(won || sent),
      count: counter(won || sent),
      label: tn(won ? "challenges_won" : "challenges_sent", won || sent),
      note: at ? t("recap.challenges_note", { mode: modeName(at) }) : "",
    });
  }

  const expert = recap.modes.filter((m) => m.expert_wins > 0);
  if (expert.length) {
    const best = expert.reduce((a, b) => (b.expert_wins > a.expert_wins ? b : a));
    const games = recap.modes.reduce((sum, m) => sum + m.expert_games, 0);
    pages.push({
      theme: "velvet",
      icon: "⚡",
      tab: t("recap.tab_expert"),
      kicker: t("recap.expert_kicker"),
      big: n(recap.expert_wins),
      count: counter(recap.expert_wins),
      label: tn("mode_wins", recap.expert_wins, { games: n(games) }),
      meter: recap.expert_wins / games,
      note: t("recap.expert_note", { mode: modeName(best.mode), count: expert.length }),
    });
  }

  if (recap.time_ms >= 60000) {
    const best = recap.by_month.indexOf(Math.max(...recap.by_month));
    pages.push({
      theme: "p2",
      icon: "⏱️",
      tab: t("recap.tab_time"),
      kicker: t("recap.time_kicker"),
      big: time,
      count: clock,
      label: t("recap.time_label"),
      note: t("recap.time_note", { month: monthName(best, lang) }),
    });
  }

  // Un rang ne se dit que s'il flatte : « top 80 % » n'est pas un souvenir.
  const { ranking } = recap;
  const half = ({ position, total }) => position <= Math.max(1, total / 2);
  const top = recap.rank
    ? Math.max(1, Math.ceil((recap.rank.position / recap.rank.total) * 100))
    : 100;
  const placed = ranking && half(ranking);
  if (placed || (ranking?.best_week && ranking.best_week <= 10)) {
    pages.push({
      theme: "p1",
      icon: "🏆",
      tab: t("recap.tab_ranking"),
      kicker: t("recap.ranking_kicker"),
      big: `#${n(placed ? ranking.position : ranking.best_week)}`,
      label: placed
        ? t("recap.ranking_label", { total: n(ranking.total) })
        : t("recap.ranking_week"),
      note: ranking.podiums
        ? tn("ranking_podiums", ranking.podiums)
        : top <= 50
          ? t("recap.rank_note", { top: n(top) })
          : "",
    });
  }

  const loot = recap.badges + recap.titles;
  if (loot > 0) {
    pages.push({
      theme: "p5",
      icon: "🏅",
      tab: t("recap.tab_loot"),
      kicker: t("recap.loot_kicker"),
      big: n(loot),
      count: counter(loot),
      label: tn("loot_label", loot),
      note: t("recap.loot_split", { badges: n(recap.badges), titles: n(recap.titles) }),
    });
  }

  const { style } = recap;
  const rare = style?.rare_badge;
  const emblem = rare && getBadgeById(rare.id);
  // Comme pour le rang : un badge que la moitié des joueurs possède n'est pas rare
  if (emblem && rare.pct <= 50) {
    const share = (pct) => (pct < 1 ? "< 1" : n(Math.round(pct)));
    const translated = t(`badges.${rare.id}.name`);
    pages.push({
      theme: "velvet",
      icon: "💎",
      tab: t("recap.tab_rare"),
      kicker: t("recap.rare_kicker"),
      big: translated === `badges.${rare.id}.name` ? rare.name : translated,
      label: t("recap.rare_label", { pct: share(rare.pct) }),
      note:
        style.rare_title && style.rare_title.pct <= 50
          ? t("recap.rare_title", {
              name: style.rare_title.name,
              pct: share(style.rare_title.pct),
            })
          : "",
      emblem: emblem.img,
    });
  }

  if (style?.custom_pct > 0) {
    const percent = new Intl.NumberFormat(lang, { style: "percent" });
    const custom = counter(style.custom_pct, (v) => percent.format(v / 100));
    const pinned = style.pinned.map(getBadgeById).filter(Boolean);
    pages.push({
      theme: "p5x",
      icon: "🎨",
      tab: t("recap.tab_style"),
      kicker: t("recap.style_kicker"),
      big: custom.fmt(custom.to),
      count: custom,
      label: t("recap.style_label"),
      note: style.title
        ? t("recap.style_title", { name: style.title.name })
        : style.custom_pct < 50
          ? t("recap.style_low")
          : "",
      worn: {
        banner: style.title?.image ? `../${style.title.image}` : null,
        pins: pinned.map((b) => b.img),
        names: pinned.map((b) => b.name),
      },
    });
  }

  const mode = recap.modes[0];
  const stat = (value, key) => ({
    value: n(value),
    count: counter(value),
    label: t(`recap.${key}`),
  });
  pages.push({
    theme: fav.theme,
    icon: "✨",
    tab: t("recap.tab_final"),
    final: true,
    kicker: t("recap.final_kicker", { year: recap.year }),
    big: pseudo,
    label: fav.character ? t("recap.final_label", { name: fav.character.nom }) : "",
    portrait: portraitSrc(fav.character),
    stats: [
      stat(recap.days, "stat_days"),
      stat(recap.wins, "stat_wins"),
      stat(recap.perfects, "stat_perfects"),
      { value: time, count: clock, label: t("recap.stat_time") },
      stat(recap.longest_run, "stat_run"),
      { value: mode ? modeName(mode.mode) : "—", label: t("recap.stat_mode") },
    ],
  });
  return pages;
}
