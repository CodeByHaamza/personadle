/**
 * filter_guard.test.js — Changer de filtre ou rejouer en cours de partie = abandon
 * (js/filter_guard.js + setBeforeChange de js/filterMenu.js), 2.4 lot 12.
 *
 * Ce qui compte :
 *  - rien ne se passe pour une partie pas commencée, finie, déjà enregistrée ou de défi ;
 *  - Annuler laisse filtres ET partie intacts ;
 *  - Confirmer enregistre la partie en abandon (même session que le bouton) ;
 *  - dans les six modes, le menu reçoit bien ce garde.
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createMidGameGuard } from "../js/filter_guard.js";
import { initFilterMenu } from "../js/filterMenu.js";
import { markGameLogged, startGame } from "../js/gameCore.js";

const SCOPE = "Classic";

function guards(state, confirmFn, extra = {}) {
  return createMidGameGuard({
    scope: SCOPE,
    modeKey: "classic",
    sessionMode: "Classic",
    isExpert: false,
    getState: () => ({ startedAt: Date.now() - 12_000, filters: ["P5"], ...state }),
    confirmFn,
    ...extra,
  });
}

/** Le cas courant : le joueur passe à un autre jeu. */
const guard = (state, confirmFn) => () => guards(state, confirmFn).beforeFilterChange(["P3"]);

const pending = () => JSON.parse(localStorage.getItem("pendingSessions") || "[]");

beforeEach(() => {
  localStorage.clear();
  delete window._personadleApi; // savePendingSession met alors en file locale
  window.showToast = vi.fn();
  window.history.pushState({}, "", "/classiqueMode/classiqueMode.html");
  startGame(SCOPE); // un identifiant de partie, comme au chargement d'un mode
});

describe("createMidGameGuard", () => {
  it("lets the change through silently when no game is in progress", () => {
    const confirmFn = vi.fn(() => false);
    expect(guard({ attempts: 0, gameOver: false, targetName: "Ann Takamaki" }, confirmFn)()).toBe(
      true
    );
    expect(guard({ attempts: 3, gameOver: true, targetName: "Ann Takamaki" }, confirmFn)()).toBe(
      true
    );
    expect(guard({ attempts: 3, gameOver: false, targetName: null }, confirmFn)()).toBe(true);
    expect(confirmFn).not.toHaveBeenCalled();
    expect(pending()).toEqual([]);
  });

  it("cancel keeps everything as it was", () => {
    const confirmFn = vi.fn(() => false);
    expect(guard({ attempts: 3, gameOver: false, targetName: "Ann Takamaki" }, confirmFn)()).toBe(
      false
    );
    expect(confirmFn).toHaveBeenCalledOnce();
    expect(pending()).toEqual([]);
  });

  it("confirm records the game as a give-up, once", () => {
    const g = guard({ attempts: 3, gameOver: false, targetName: "Ann Takamaki" }, () => true);
    expect(g()).toBe(true);
    const sessions = pending();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({
      mode: "classic",
      result: "giveup",
      attempts: 3,
      target_name: "Ann Takamaki",
      active_filters: ["P5"],
      is_expert: false,
    });
    expect(window.showToast).toHaveBeenCalledOnce();
    // Déjà enregistrée : un second changement passe sans redemander ni réenregistrer.
    expect(g()).toBe(true);
    expect(pending()).toHaveLength(1);
  });

  it("a choice that restarts nothing (deselect all, empty pool) neither warns nor reveals", () => {
    const state = { attempts: 2, gameOver: false, targetName: "Ann Takamaki" };
    const confirmFn = vi.fn(() => true);
    expect(guards(state, confirmFn).beforeFilterChange([])).toBe(true);
    const aoa = guards(state, confirmFn, { restartsWith: (next) => next.includes("P5") });
    expect(aoa.beforeFilterChange(["PTS"])).toBe(true);
    expect(confirmFn).not.toHaveBeenCalled();
    expect(window.showToast).not.toHaveBeenCalled();
    expect(pending()).toEqual([]);

    // La partie s'arrête au filtre suivant : c'est là qu'elle compte.
    expect(aoa.beforeFilterChange(["P5"])).toBe(true);
    expect(pending()).toHaveLength(1);
  });

  it("after deselect all, the give-up keeps the filters the target was drawn with", () => {
    let filters = ["P5"];
    const g = createMidGameGuard({
      scope: SCOPE,
      modeKey: "classic",
      sessionMode: "Classic",
      isExpert: false,
      getState: () => ({
        attempts: 2,
        gameOver: false,
        targetName: "Ann Takamaki",
        startedAt: Date.now(),
        filters,
      }),
      confirmFn: () => true,
    });
    g.beforeFilterChange([]);
    filters = [];
    g.beforeFilterChange(["P3"]);
    expect(pending()[0].active_filters).toEqual(["P5"]);
  });

  it("Replay mid-game follows the same rule", () => {
    const state = { attempts: 3, gameOver: false, targetName: "Ann Takamaki" };
    expect(guards(state, () => false).beforeReplay()).toBe(false);
    expect(pending()).toEqual([]);
    expect(guards(state, () => true).beforeReplay()).toBe(true);
    expect(pending()[0]).toMatchObject({ result: "giveup", attempts: 3 });

    const never = vi.fn(() => false);
    startGame(SCOPE);
    expect(guards({ ...state, gameOver: true }, never).beforeReplay()).toBe(true);
    expect(guards({ ...state, attempts: 0 }, never).beforeReplay()).toBe(true);
    expect(never).not.toHaveBeenCalled();
  });
});

describe("drawsAtRandom — la partie du jour d'abord", () => {
  const idle = { attempts: 0, gameOver: false, targetName: "Ann Takamaki" };

  it("faux tant que la partie du jour n'est pas enregistrée, et Rejouer le dit", () => {
    const g = guards(idle);
    expect(g.beforeReplay()).toBe(true);
    expect(g.drawsAtRandom()).toBe(false);
    expect(window.showToast).toHaveBeenCalledOnce();
  });

  it("vrai ensuite, même après une nouvelle partie, et sans message", () => {
    markGameLogged(SCOPE);
    startGame(SCOPE);
    const g = guards(idle);
    expect(g.beforeReplay()).toBe(true);
    expect(g.drawsAtRandom()).toBe(true);
    expect(window.showToast).not.toHaveBeenCalled();
  });

  it("vrai dès l'abandon confirmé en pleine partie", () => {
    const g = guards({ ...idle, attempts: 3 }, () => true);
    g.beforeReplay();
    expect(g.drawsAtRandom()).toBe(true);
  });

  it("vrai pendant un défi : la partie n'est pas enregistrée, elle gâcherait la cible du jour", () => {
    localStorage.setItem("activeChallenge", JSON.stringify({ mode: "classic", target: "Joker" }));
    const g = guards(idle);
    g.beforeReplay();
    expect(g.drawsAtRandom()).toBe(true);
    expect(window.showToast).not.toHaveBeenCalled();
  });
});

describe("filterMenu — setBeforeChange", () => {
  function mount() {
    document.body.innerHTML = `
      <div class="filter-panel" id="filterPanel">
        <button id="filterToggleBtn"></button>
        <div class="filter-dropdown" id="filterDropdown">
          <div class="filter-group"><button class="filter-main-btn active" data-opus="P1"></button></div>
          <div class="filter-group"><button class="filter-main-btn active" data-opus="P5X"></button></div>
        </div>
      </div>`;
    const onChange = vi.fn();
    const api = initFilterMenu("filters_GuardTest", ["P1", "P5X"], onChange);
    return { api, onChange };
  }

  it("a refusing guard cancels the click; an accepting one lets it apply", () => {
    const { api, onChange } = mount();
    const refuse = vi.fn(() => false);
    api.setBeforeChange(refuse);
    document.querySelector('[data-opus="P1"]').click();
    expect(refuse).toHaveBeenCalledWith(["P5X"]);
    expect(api.getActive()).toEqual(["P1", "P5X"]);
    expect(onChange).not.toHaveBeenCalled();

    api.setBeforeChange(() => true);
    document.querySelector('[data-opus="P1"]').click();
    expect(api.getActive()).toEqual(["P5X"]);
    expect(onChange).toHaveBeenCalledOnce();
  });
});

describe("the six modes install both guards", () => {
  const MODES = [
    "classiqueMode/modeClassique.js",
    "emojiMode/emojiMode.js",
    "silhouetteMode/modeSilhouette.js",
    "allOutAttackMode/modeAllOutAttack.js",
    "personaeMode/modePersonae.js",
    "musicsMode/modeMusic.js",
  ];
  it.each(MODES)("%s", (file) => {
    const src = readFileSync(join(__dirname, "..", file), "utf8");
    expect(src).toContain("_filterApi.setBeforeChange(midGameGuard.beforeFilterChange)");
    expect(src).toContain("midGameGuard.beforeReplay()");
  });
});
