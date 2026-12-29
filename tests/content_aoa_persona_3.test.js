import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { aoaCharacters } from "../allOutAttackMode/database/aoaCharacters.js";
import { personas as aoaPersonas } from "../allOutAttackMode/database/personas_allOut.js";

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
