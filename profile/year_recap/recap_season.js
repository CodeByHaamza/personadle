/**
 * profile/year_recap/recap_season.js — quand « Ton année » est ouverte.
 *
 * À part de recap_data.js : l'accueil a besoin de la date, pas du dataset de personnages
 * que recap_data.js charge avec lui.
 */

import { parisDateKey } from "../../js/gameCore.js";

/** L'année du bilan à montrer aujourd'hui, ou null hors saison (20 décembre → 31 janvier). */
export function recapSeason(dateKey = parisDateKey()) {
  const [year, month, day] = dateKey.split("-").map(Number);
  if (month === 12 && day >= 20) return year;
  if (month === 1) return year - 1;
  return null;
}
