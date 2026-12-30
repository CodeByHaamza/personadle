/**
 * filter_change_rearms_game.test.js — Changer de filtre arme une NOUVELLE partie.
 *
 * Signalement joueur de novembre 2026 : en All-Out Attack, le changement de
 * filtre recopiait `resetGame()` à la main… sans `startGame()`. Après une partie
 * terminée (donc marquée enregistrée), la partie relancée par le filtre gardait
 * l'identifiant de la précédente : `isGameLogged()` restait vrai et sa victoire
 * n'était JAMAIS enregistrée — ni stats, ni série, ni progression Expert.
 *
 * Règle : dans les 6 modes, le rappel de `initFilterMenu()` passe par le reset
 * du mode (`resetGame(…)`, ou le bouton Rejouer en Classique), qui appelle
 * `startGame()`. On vérifie la source plutôt que d'exécuter les modes : ce sont
 * des scripts de page qui se câblent au chargement du DOM.
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..");

const MODES = {
  classic: "classiqueMode/modeClassique.js",
  emoji: "emojiMode/emojiMode.js",
  silhouette: "silhouetteMode/modeSilhouette.js",
  alloutattack: "allOutAttackMode/modeAllOutAttack.js",
  personae: "personaeMode/modePersonae.js",
  music: "musicsMode/modeMusic.js",
};

/** Corps du rappel passé à initFilterMenu(), de son ouverture au `});` qui le ferme. */
function filterCallbackBody(source) {
  const start = source.indexOf("initFilterMenu(");
  if (start === -1) return null;
  const end = source.indexOf("\n  });", start);
  return source.slice(start, end === -1 ? undefined : end);
}

describe("changement de filtre", () => {
  it.each(Object.entries(MODES))("%s : relance la partie par le reset du mode", (mode, file) => {
    const body = filterCallbackBody(readFileSync(join(ROOT, file), "utf8"));
    expect(body, `${file} : initFilterMenu() introuvable`).not.toBeNull();
    expect(/resetGame\(|newRound\(|resetButton\.click\(\)/.test(body)).toBe(true);
  });

  it.each(Object.entries(MODES))("%s : ce reset arme une nouvelle partie", (mode, file) => {
    const source = readFileSync(join(ROOT, file), "utf8");
    // Classique et Silhouette arment dans newRound(), les autres dans resetGame().
    const newRound = source.indexOf("const newRound = (random)");
    const start = newRound === -1 ? source.indexOf("function resetGame(") : newRound;
    const body = source.slice(start, source.indexOf(newRound === -1 ? "\n}" : "\n  };", start));
    expect(body, `${file} : la nouvelle partie doit appeler startGame()`).toContain(
      "startGame(STATS_SCOPE)"
    );
    // Silhouette appelait resetGame() depuis le filtre : la partie suivante gardait
    // l'identifiant de l'abandon et n'était pas enregistrée.
    if (newRound !== -1) expect(filterCallbackBody(source)).not.toContain("resetGame(");
  });

  // Deux changements de suite après la partie du jour : isGameLogged() ne connaît que
  // la partie quittée, et la cible du jour, déjà jouée, revenait au second.
  // Avant cette partie, à l'inverse, on rejoue la cible du jour : Rejouer et filtres
  // laissaient sinon tirer jusqu'à un personnage connu, compté pour la partie du jour.
  it.each(Object.entries(MODES))(
    "%s : au hasard seulement après la partie du jour",
    (mode, file) => {
      const source = readFileSync(join(ROOT, file), "utf8");
      expect(filterCallbackBody(source)).toMatch(
        /(resetGame|newRound)\(midGameGuard\.drawsAtRandom\(\)\)/
      );
      expect(source).not.toMatch(/(resetGame|newRound)\(true\)/);
    }
  );

  it("alloutattack : ne retire plus la cible à la main (c'est ce qui sautait startGame)", () => {
    const body = filterCallbackBody(readFileSync(join(ROOT, MODES.alloutattack), "utf8"));
    expect(body).not.toContain("getBetterRandomCharacter(");
  });
});
