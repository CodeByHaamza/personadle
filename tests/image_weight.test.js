/**
 * image_weight.test.js — badges et fonds d'écran restent légers, et leurs chemins justes.
 *
 * En décembre 2026 ces deux dossiers pesaient 238 Mo (des PNG de 8 Mo affichés en 80 px).
 * Une image trop lourde se corrige avec `python scripts/optimize_images.py`.
 */

import { describe, it, expect } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const BADGES = "profile/badges/images";
const WALLPAPERS = "profile/Wallpaper";

const files = (dir) =>
  readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name));

describe("poids des images du profil", () => {
  for (const [dir, maxKo] of [
    [BADGES, 250],
    [WALLPAPERS, 900],
    ["profile/titles", 300],
  ]) {
    it(`${dir} : aucun PNG, rien au-dessus de ${maxKo} Ko`, () => {
      const fautifs = files(dir).filter(
        (f) => extname(f).toLowerCase() === ".png" || statSync(f).size > maxKo * 1000
      );
      expect(fautifs, "lancer python scripts/optimize_images.py").toEqual([]);
    });
  }
});

describe("chemins des images", () => {
  const absents = (source, regex, toPath) =>
    [...readFileSync(join(ROOT, source), "utf8").matchAll(regex)]
      .map((m) => toPath(m[1]))
      .filter((p) => !existsSync(join(ROOT, p)));

  it("chaque badge de badgesData.js a son fichier", () => {
    const regex = /BADGE_IMG_BASE \+ "([^"]+)"/g;
    expect(absents("profile/badges/badgesData.js", regex, (n) => `${BADGES}/${n}`)).toEqual([]);
  });

  it("chaque fond d'écran a son fichier", () => {
    const regex = /src: "\.\.\/(profile\/Wallpaper\/[^"]+)"/g;
    for (const source of ["profile/share-card.js", "profile/wallpapers-ui.js"]) {
      expect(
        absents(source, regex, (p) => p),
        source
      ).toEqual([]);
    }
  });

  it("les chemins en base (bdd_mysql.sql) existent aussi", () => {
    const regex = /'(profile\/(?:badges\/images|Wallpaper)\/(?:[^'\n]|'')+\.\w+)'/g;
    expect(absents("sql/bdd_mysql.sql", regex, (p) => p.replaceAll("''", "'"))).toEqual([]);
  });
});
