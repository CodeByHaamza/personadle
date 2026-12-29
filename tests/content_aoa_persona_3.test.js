import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { aoaCharacters } from "../allOutAttackMode/database/aoaCharacters.js";
import { personas as aoaPersonas } from "../allOutAttackMode/database/personas_allOut.js";
import { badgesList } from "../profile/badges/badgesData.js";
import { isTitleConditionMet, titleConditionText } from "../profile/titles-ui.js";

/**
 * Lot Persona 3 de la 2.4 : Elizabeth, Wonder SEES et Anri Lumina.
 *
 * Fichiers présents, table des portraits et doublons : déjà couverts pour tout le
 * roster par content_aoa_skins_2_3.test.js. Ici, ce que ce lot a décidé.
 */

const LOT = [
  { nom: "Elizabeth", gif: "Elizabeth", opus: ["P3"] },
  { nom: "Wonder SEES ( Nagisa Kamishiro )", gif: "Wonder_SEES", opus: ["P5X"] },
  { nom: "Anri Lumina ( Aran Hirano )", gif: "Anri_Lumina", opus: ["P5X"] },
];

// Chemin hors du `new URL("…littéral…")` : Vite le réécrirait en adresse d'asset.
const PAGE = "PersonaDLE_Update_Documentation/PersonaDLE 2.4/PersonaDLE_Update.html";
const page = readFileSync(fileURLToPath(new URL("../" + PAGE, import.meta.url)), "utf8");

describe("All-Out Attack — lot Persona 3 (2.4)", () => {
  // Elizabeth en P3 et non P5X : décision Hamza, alors que l'animation vient de P5X.
  it.each(LOT)("$nom est dans le roster, sous le bon jeu", ({ nom, gif, opus }) => {
    expect(aoaCharacters.find((c) => c.nom === nom)).toEqual({ nom, gif, opus });
  });

  it.each(LOT)("$nom est proposé à la saisie, une seule fois", ({ nom }) => {
    expect(aoaPersonas.filter((p) => p === nom)).toHaveLength(1);
  });

  it("les tenues s'ajoutent à la tenue de base, sans la remplacer", () => {
    const noms = aoaCharacters.map((c) => c.nom);
    expect(noms).toContain("Wonder ( Nagisa Kamishiro )");
    expect(noms).toContain("Anri ( Aran Hirano )");
  });

  it.each(LOT)("$nom a ses trois images sur la page des nouveautés", ({ gif }) => {
    for (const fichier of [
      `img/${gif}.webp`,
      `allOutAttack/${gif}.webp`,
      `img/${gif}_Battle.webp`,
    ]) {
      expect(page).toContain(`allOutAttackMode/database/${fichier}`);
    }
  });
});

describe("Badges et titres — lot Persona 3 (2.4)", () => {
  const met = (id, characterModeMap) =>
    badgesList.find((b) => b.id === id).check({}, { characterModeMap });
  const AOA = "alloutattack";

  it("Three Evokers demande les trois leaders, en All-Out Attack", () => {
    const deux = { "Makoto Yuki": [AOA], "Kotone Shiomi": [AOA] };
    expect(met("three_evokers", deux)).toBe(false);
    expect(met("three_evokers", { ...deux, "Wonder ( Nagisa Kamishiro )": [AOA] })).toBe(false);
    expect(met("three_evokers", { ...deux, "Wonder SEES ( Nagisa Kamishiro )": [AOA] })).toBe(true);
  });

  it("Velvet Trial demande les gardiennes dans les deux modes", () => {
    const map = { Elizabeth: [AOA, "silhouette"], "Caroline & Justine": [AOA] };
    expect(met("velvet_trial", map)).toBe(false);
    map["Caroline & Justine"].push("silhouette");
    expect(met("velvet_trial", map)).toBe(true);
  });

  it("Beyond the Velvet Door demande Elizabeth dans les quatre modes", () => {
    expect(met("beyond_the_velvet_door", { Elizabeth: ["classic", "emoji", "silhouette"] })).toBe(false);
    expect(met("beyond_the_velvet_door", { Elizabeth: ["classic", "emoji", "silhouette", AOA] })).toBe(true);
  });

  // La page ne connaît pas l'Expert : elle ne doit pas réclamer ces titres après une
  // victoire en normal, le serveur les refuserait à chaque visite.
  it.each(["elizabeth_expert", "wonder_sees_expert"])("%s attend le serveur, avec un texte lisible", (key) => {
    const title = { condition_type: "targets_found", condition_mode: key };
    const characterModeMap = {
      Elizabeth: ["classic", "silhouette", AOA],
      "Wonder SEES ( Nagisa Kamishiro )": [AOA],
    };
    expect(isTitleConditionMet(title, { profile: { characterModeMap }, stats: {} })).toBe(false);
    expect(titleConditionText(title)).toMatch(/Expert/);
  });
});
