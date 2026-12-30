/**
 * season.test.js — le décor de fête de l'accueil et du profil (js/season.js)
 */

import { readFileSync, existsSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  SEASONS,
  currentSeason,
  easterSunday,
  fullMoonNear,
  renderSeason,
  seasonFor,
} from "../js/season.js";
import { setAmbience } from "../js/ambience.js";
import { showConfettiExplosion } from "../js/gameCore.js";
import { buildShareText } from "../js/share_result.js";

const checkBadgesAfterGame = vi.hoisted(() => vi.fn());
vi.mock("../profile/badges/badgesManager.js", () => ({ checkBadgesAfterGame }));

const layers = () => document.querySelectorAll(".season-garland, .season-mascot, .ambience-layer");

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  history.replaceState(null, "", "/");
  HTMLCanvasElement.prototype.getContext = () =>
    new Proxy({}, { get: () => () => ({}), set: () => true });
  globalThis.Path2D = class {};
  window.matchMedia = vi.fn(() => ({ matches: true }));
  document.body.innerHTML = '<header id="homepage"><a><img id="imgHomePage"></a></header>';
  setAmbience(null);
});

describe("seasonFor", () => {
  it.each([
    ["2026-12-19", undefined],
    ["2026-12-20", "christmas"],
    ["2026-12-31", "christmas"],
    ["2027-01-01", "new_year"],
    ["2027-01-10", "new_year"],
    ["2027-01-11", undefined],
    ["2027-02-06", "lunar_new_year"],
    ["2027-02-14", "valentine"],
    ["2027-02-15", "lunar_new_year"],
    ["2028-02-08", undefined],
    ["2027-03-14", "white_day"],
    ["2027-03-28", "easter"],
    ["2027-03-29", "easter"],
    ["2027-05-05", "golden_week"],
    ["2027-07-07", "tanabata"],
    ["2027-10-31", "halloween"],
    ["2027-11-01", undefined],
    ["2027-01-21", undefined],
    ["2027-01-22", "full_moon"],
    ["2027-01-23", undefined],
    ["2027-08-17", "full_moon"],
    ["2028-07-06", "tanabata"],
    ["2028-12-31", "full_moon"],
  ])("%s → %s", (day, id) => {
    expect(seasonFor(day)?.id).toBe(id);
  });

  it("calcule Pâques comme le serveur", () => {
    expect([2024, 2025, 2026, 2027, 2038].map(easterSunday)).toEqual([
      "2024-03-31",
      "2025-04-20",
      "2026-04-05",
      "2027-03-28",
      "2038-04-25",
    ]);
  });

  // Même liste dans tests/php/FullMoonTest.php : la page et le serveur doivent tomber d'accord
  it("calcule les pleines lunes comme le serveur", () => {
    const moons = new Set();
    for (let day = Date.UTC(2027, 0, 1); day < Date.UTC(2028, 0, 1); day += 86400000)
      moons.add(fullMoonNear(new Date(day).toISOString().slice(0, 10)));
    expect([...moons]).toEqual([
      "2026-12-24",
      "2027-01-22",
      "2027-02-21",
      "2027-03-22",
      "2027-04-21",
      "2027-05-20",
      "2027-06-19",
      "2027-07-18",
      "2027-08-17",
      "2027-09-16",
      "2027-10-15",
      "2027-11-14",
      "2027-12-13",
      "2028-01-12",
    ]);
    expect(fullMoonNear("2040-12-20")).toBe("2040-12-18");
  });

  it("couvre les dates de chaque badge de fête du catalogue", () => {
    const sql = readFileSync("sql/bdd_mysql.sql", "utf8");
    for (const [slug, id, from, to] of [
      ["christmas_2026", "christmas", "2026-12-20", "2026-12-31"],
      ["new_year_2027", "new_year", "2027-01-01", "2027-01-10"],
      ["lunar_new_year_2027", "lunar_new_year", "2027-02-06", "2027-02-20"],
      ["halloween", "halloween", "10-25", "10-31"],
    ]) {
      expect(sql).toMatch(new RegExp(`'${slug}'[\\s\\S]{0,900}?'${from}:${to}'`));
      const full = (d) => (d.length === 5 ? `2027-${d}` : d);
      expect(seasonFor(full(from))?.id).toBe(id);
      expect(seasonFor(full(to))?.id).toBe(id);
    }
  });

  it("a une guirlande et une mascotte pour chaque saison", () => {
    for (const { id } of SEASONS) {
      expect(existsSync(`img/season/garland_${id}.svg`), id).toBe(true);
      expect(existsSync(`img/season/mascot_${id}.webp`), id).toBe(true);
    }
  });
});

describe("renderSeason", () => {
  it.each(SEASONS.map((s) => s.id))("pose guirlande, mascotte et animation : %s", async (id) => {
    history.replaceState(null, "", `/?season=${id}`);
    await renderSeason();
    await renderSeason();
    expect(layers()).toHaveLength(3);
    expect(document.body.dataset.season).toBe(id);
    expect(document.querySelector(".season-garland").getAttribute("aria-hidden")).toBe("true");
    const mascot = document.querySelector(".season-mascot");
    expect(mascot.closest("a")).toBeNull(); // un bouton dans un lien serait invalide
    expect(mascot.getAttribute("aria-label")).toBeTruthy();
  });

  it("garde l'aperçu d'une page à l'autre, jusqu'à ?season=off", () => {
    history.replaceState(null, "", "/?season=halloween");
    expect(currentSeason().id).toBe("halloween");
    history.replaceState(null, "", "/profile/profile.html");
    expect(currentSeason().id).toBe("halloween");
    history.replaceState(null, "", "/?season=off");
    currentSeason();
    expect(sessionStorage).toHaveLength(0);
  });

  it("n'affiche plus rien quand le joueur coupe le décor", async () => {
    history.replaceState(null, "", "/?season=christmas");
    await renderSeason();
    localStorage.setItem("personaSettings", '{"anim_seasonal":false}');
    await renderSeason();
    expect(layers()).toHaveLength(0);
    expect(document.body.dataset.season).toBeUndefined();
  });

  it("laisse passer l'animation du thème choisi par le joueur", async () => {
    history.replaceState(null, "", "/?season=halloween");
    await renderSeason();
    const season = document.querySelector(".ambience-layer");
    setAmbience("petals");
    expect(document.querySelectorAll(".ambience-layer")).toHaveLength(1);
    expect(document.querySelector(".ambience-layer")).not.toBe(season);
    setAmbience(null);
    expect(document.querySelectorAll(".ambience-layer")).toHaveLength(1);
  });

  it("ne pose que la guirlande sur une page de mode", async () => {
    history.replaceState(null, "", "/?season=halloween");
    await renderSeason({ garlandOnly: true });
    expect([...layers()].map((el) => el.className)).toEqual(["season-garland"]);
  });

  it("la mascotte parle, et dix clics notent l'amitié une seule fois", async () => {
    history.replaceState(null, "", "/?season=christmas");
    await renderSeason();
    const mascot = document.querySelector(".season-mascot");
    for (let i = 0; i < 9; i++) mascot.click();
    expect(mascot.textContent).toBe("Hee-Ho!");
    expect(localStorage.getItem("personaUserProfile")).toBeNull();
    mascot.click();
    mascot.click();
    await vi.waitFor(() => expect(checkBadgesAfterGame).toHaveBeenCalledTimes(1));
    expect(JSON.parse(localStorage.getItem("personaUserProfile")).mascotFriend).toBe(true);
  });
});

describe("la fête dans le jeu", () => {
  it("donne ses emojis aux confettis de victoire, et rien une fois coupée", async () => {
    globalThis.Audio = class {
      play = () => Promise.resolve();
    };
    history.replaceState(null, "", "/?season=halloween");
    await renderSeason({ garlandOnly: true });
    showConfettiExplosion({ count: 12 });
    const bats = SEASONS.find((s) => s.id === "halloween").emojis;
    const shown = [...document.querySelectorAll(".confetti-emoji")].map((e) => e.textContent);
    expect(shown.every((e) => bats.includes(e))).toBe(true);
    localStorage.setItem("personaSettings", '{"anim_seasonal":false}');
    await renderSeason({ garlandOnly: true });
    expect(document.body.dataset.confetti).toBeUndefined();
  });

  it("signe le résultat partagé avec la fête du jour joué", () => {
    const first = (day) =>
      buildShareText({ mode: "music", result: "win", attempts: 2, day }).split("\n")[0];
    expect(first("2027-12-24")).toMatch(/— 24\/12 🎄$/);
    expect(first("2026-11-20")).toMatch(/— 20\/11$/);
  });
});
