/**
 * js/filter_guard.js — Quitter une partie entamée (filtre ou Rejouer) = abandon (2.4, lot 12).
 *
 * L'« étape B anti-triche », annoncée dans le changelog de la 2.3. Changer de filtre
 * relance la partie avec une nouvelle cible, et la partie en cours disparaissait
 * sans être enregistrée. Dans les six modes, on pouvait donc esquiver une cible
 * difficile — trois essais ratés, un filtre décoché, nouvelle cible — sans que
 * l'abandon compte dans les stats ni dans les quêtes Expert « d'affilée ».
 *
 * Désormais, au PREMIER changement de filtre d'une partie entamée :
 *  1. un avertissement demande confirmation (« cette partie comptera comme un
 *     abandon ») — Annuler laisse filtres et partie intacts ;
 *  2. confirmé, la partie est enregistrée en abandon : la MÊME session que le bouton
 *     « Abandonner » (buildGameSession + savePendingSession, stats locales,
 *     déblocages), sans le seuil d'essais du bouton, puis le mode relance la partie
 *     comme avant.
 *
 * Même règle pour le bouton **Rejouer**, cliquable en pleine partie : sans elle, la
 * cible du jour ratée disparaissait et la partie rejouée devenait « la première du
 * jour », celle que compte le classement (game_sessions.is_daily). Et avant le premier
 * essai, Rejouer ne fait rien tant que la partie du jour n'est pas faite
 * (`drawsAtRandom()`) : sinon on relançait jusqu'à un personnage qu'on connaît.
 *
 * Ne déclenche rien : une partie pas commencée (0 essai), déjà finie ou déjà
 * enregistrée, une partie de défi (elle n'est jamais enregistrée en quotidien), un
 * changement de filtre qui ne relance rien (« tout décocher » laisse la partie en
 * place : l'avertissement viendra au filtre suivant, quand elle s'arrête vraiment).
 * Les filtres posés par programme (défi) ne passent pas par ce garde : seuls les
 * clics du menu (js/filterMenu.js) le consultent.
 */

import {
  buildGameSession,
  isChallengePlay,
  isDailyDone,
  isGameLogged,
  markGameLogged,
  savePendingSession,
} from "./gameCore.js";
import { updateProfileStats } from "../profile/profileStats.js";
import { checkUnlocksAfterGame } from "./unlock-notify.js";

function _t(key, fallback, vars) {
  const r = window.i18n?.t?.(key, vars);
  return r != null && r !== key ? r : fallback;
}

/**
 * Crée les gardes d'un mode : `beforeFilterChange(next)` pour setBeforeChange()
 * (js/filterMenu.js), `beforeReplay()` pour le bouton Rejouer, et `drawsAtRandom()` pour
 * la partie qui suit l'un ou l'autre.
 *
 * @param {object} o
 * @param {string}  o.scope      portée de stats du mode (STATS_SCOPE)
 * @param {string}  o.modeKey    clé de défi ("classic", "alloutattack"…)
 * @param {string}  o.sessionMode `mode` passé à buildGameSession (comme le bouton Abandonner)
 * @param {string}  [o.statsMode] `mode` passé à updateProfileStats (défaut : sessionMode)
 * @param {boolean} o.isExpert
 * @param {(next: string[]) => boolean} [o.restartsWith] ce choix de filtres relance-t-il
 *                 la partie ? Doit suivre le rappel d'initFilterMenu() du mode.
 * @param {() => {attempts: number, gameOver: boolean, targetName: ?string,
 *                 filters?: string[], startedAt: number}} o.getState
 * @param {(msg: string) => boolean} [o.confirmFn]
 * @returns {{beforeFilterChange: (next: string[]) => boolean, beforeReplay: () => boolean,
 *            drawsAtRandom: () => boolean}}
 *          before… : vrai = l'action peut continuer
 */
export function createMidGameGuard({
  scope,
  modeKey,
  sessionMode,
  statsMode = sessionMode,
  isExpert,
  restartsWith = (next) => next.length > 0,
  getState,
  confirmFn = (msg) => window.confirm(msg),
}) {
  // Filtres du tirage, retenus quand « tout décocher » vide la liste sans relancer :
  // le serveur recalcule la cible du jour avec ceux qu'on lui envoie.
  let drawnWith = null;

  const leave = (confirmKey, confirmFallback) => {
    const st = getState();
    const inProgress =
      st.attempts > 0 &&
      !st.gameOver &&
      !!st.targetName &&
      !isGameLogged(scope) &&
      !isChallengePlay(modeKey);
    if (!inProgress) return true;

    if (!confirmFn(_t(confirmKey, confirmFallback))) return false;

    const timeSpent = Math.max(0, Math.floor((Date.now() - st.startedAt) / 1000));
    if (!isExpert) updateProfileStats({ result: "giveup", mode: statsMode, timeSpent });
    savePendingSession(
      buildGameSession({
        mode: sessionMode,
        targetName: st.targetName,
        isExpert,
        result: "giveup",
        attempts: st.attempts,
        timeMs: timeSpent * 1000,
        filters: drawnWith ?? st.filters ?? [],
        clientSessionId: markGameLogged(scope),
      })
    );
    if (!isExpert) checkUnlocksAfterGame(statsMode);
    window.showToast?.(
      _t("ui.filter_midgame_done", `Game counted as a give-up — it was ${st.targetName}.`, {
        target: st.targetName,
      })
    );
    return true;
  };

  // Partie du jour enregistrée (finie ou abandonnée) : sa réponse est connue, on tire
  // autre chose. Sinon la cible du jour revient. Pendant un défi, au hasard : la donner
  // là la gâcherait, une partie de défi n'est pas enregistrée.
  const drawsAtRandom = () => isDailyDone(scope) || isChallengePlay(modeKey);

  return {
    drawsAtRandom,
    beforeFilterChange: (next) => {
      if (!restartsWith(next)) {
        drawnWith ??= getState().filters ?? null;
        return true;
      }
      const ok = leave(
        "ui.filter_midgame_confirm",
        "Changing filters now ends this game: it will count as a give-up in your stats. Change anyway?"
      );
      if (ok) drawnWith = null;
      return ok;
    },
    beforeReplay: () => {
      const { attempts, gameOver, targetName } = getState();
      if (attempts === 0 && !gameOver && targetName && !drawsAtRandom()) {
        // La même cible reviendrait, avec un flash neuf en Silhouette Expert ou un autre
        // leurre en Émoji Expert : la partie reste comme elle est.
        window.showToast?.(
          _t("ui.replay_daily_first", "Play today's game first: “Replay” draws new ones after it.")
        );
        return false;
      }
      const ok = leave(
        "ui.replay_midgame_confirm",
        "Replaying now ends this game: it will count as a give-up in your stats. Start a new one anyway?"
      );
      if (ok) drawnWith = null;
      return ok;
    },
  };
}
