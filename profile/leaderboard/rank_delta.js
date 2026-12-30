/**
 * profile/leaderboard/rank_delta.js — ▲▼ depuis ta dernière visite (2.4, lot 15).
 *
 * Le serveur ne garde aucun rang passé (leaderboard_cache est recalculé chaque
 * heure, sans historique) : l'évolution se mesure donc dans le navigateur, contre
 * les rangs que CE joueur a vus la dernière fois sur la même vue — même dimension,
 * mode, période, métrique, filtre amis, et même jour / semaine / mois pour les
 * périodes bornées (un classement du jour repart de zéro chaque matin).
 *
 * Une visite dure 12 h : pendant ce temps, un simple rechargement ne change pas les
 * flèches. La visite suivante se compare à celle-ci, qu'elle ait lieu le soir même ou
 * trois semaines plus tard.
 */

import { parisDateKey } from "../../js/gameCore.js";

export const RANK_BASELINE_PREFIX = "lbRanks:";
export const BASELINE_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_STORED = 120;

/** Début de la période affichée, pour qu'un classement borné ne se compare qu'à lui-même. */
export function periodInstance(period, today = parisDateKey()) {
  if (period === "day") return today;
  if (period === "month") return today.slice(0, 7);
  if (period === "week") {
    const d = new Date(`${today}T12:00:00Z`);
    const back = (d.getUTCDay() + 6) % 7; // lundi = 0
    d.setUTCDate(d.getUTCDate() - back);
    return d.toISOString().slice(0, 10);
  }
  return "ever";
}

/** Clé de la vue (une référence par vue). */
export function viewKey({ expert, mode, period, metric, friendsOnly, counts }, today) {
  return [
    RANK_BASELINE_PREFIX + (expert ? "expert" : "normal"),
    mode,
    period,
    periodInstance(period, today),
    metric,
    friendsOnly ? "friends" : "all",
    // « Parties du jour » et « toutes les parties » sont deux classements (lot 16).
    counts || "daily",
  ].join("|");
}

function _read(storage, key) {
  try {
    const v = JSON.parse(storage.getItem(key) || "null");
    return v && typeof v.at === "number" && v.ranks && typeof v.ranks === "object" ? v : null;
  } catch {
    return null;
  }
}

/**
 * Retire les vues d'un jour, d'une semaine ou d'un mois terminés : leur clé ne resservira
 * jamais, et elles s'accumulaient jusqu'à remplir le stockage dont le jeu a besoin.
 */
function _dropPastPeriods(storage, today) {
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
  for (const k of keys) {
    if (!k?.startsWith(RANK_BASELINE_PREFIX)) continue;
    const [, , period, instance] = k.split("|"); // l'ordre de viewKey()
    if (instance !== periodInstance(period, today)) storage.removeItem(k);
  }
}

/**
 * Écart de rang d'un joueur : positif = il a monté. null = rien à comparer
 * (pas de référence, ou joueur absent de la référence).
 */
export function rankDelta(baseline, userId, rank) {
  const before = baseline?.ranks?.[userId];
  if (!Number.isInteger(before) || !Number.isInteger(rank)) return null;
  return before - rank;
}

/**
 * Renvoie les rangs auxquels comparer la vue (ceux de la visite d'avant), et retient les
 * rangs affichés quand une nouvelle visite commence. `prev` garde la visite d'avant.
 *
 * @param {string} key
 * @param {{user_id: number, rank: number}[]} rows  lignes affichées (+ « ma place »)
 * @param {{storage?: Storage, now?: number, write?: boolean}} [opts]
 */
export function takeBaseline(
  key,
  rows,
  { storage = localStorage, now = Date.now(), write = true } = {}
) {
  const stored = _read(storage, key);
  const newVisit = !stored || now - stored.at >= BASELINE_TTL_MS;
  const before = newVisit ? stored?.ranks : (stored.prev ?? stored.ranks);
  // `write: false` sur les pages 2+ : une page partielle ne doit pas devenir la
  // référence de toute la vue.
  if (write && newVisit) {
    const ranks = {};
    for (const r of rows.slice(0, MAX_STORED)) {
      if (Number.isInteger(r?.user_id) && Number.isInteger(r?.rank)) ranks[r.user_id] = r.rank;
    }
    try {
      _dropPastPeriods(storage, parisDateKey(new Date(now)));
      storage.setItem(key, JSON.stringify({ at: now, ranks, prev: before }));
    } catch {
      /* stockage plein : pas de flèches la prochaine fois, rien de cassé */
    }
  }
  return before ? { ranks: before } : null;
}

/** Pastille HTML d'un écart (« ▲2 », « ▼1 »), vide sans changement. */
export function deltaBadge(delta, t = (k, f) => f) {
  if (!delta) return "";
  const up = delta > 0;
  const n = Math.abs(delta);
  const label = up
    ? t("leaderboard.rank_up", `Up ${n} since your last visit`, { n })
    : t("leaderboard.rank_down", `Down ${n} since your last visit`, { n });
  return `<span class="lb-delta lb-delta--${up ? "up" : "down"}" title="${label}" aria-label="${label}">${
    up ? "▲" : "▼"
  }${n}</span>`;
}
