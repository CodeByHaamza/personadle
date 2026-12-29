/**
 * scripts/build_festive_art.mjs — `node scripts/build_festive_art.mjs`
 * Rend les visuels de fêtes (scripts/festive_art/) dans leurs dossiers de service.
 *   - contours et guirlandes : SVG tels quels (nets à toute taille, quelques Ko) ;
 *   - badges, titres, mascottes et fonds : WebP, capturés par Chromium (polices du site, dégradés exacts).
 * Rendu en PNG par Playwright, puis converti en WebP par le canvas de la page.
 */
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as scenes from "./festive_art/scenes.mjs";
import * as holidays from "./festive_art/holidays.mjs";
import * as persona3 from "./festive_art/persona_3.mjs";

const BADGES = { ...scenes.BADGES, ...holidays.BADGES };
const FRAMES = { ...scenes.FRAMES, ...holidays.FRAMES };

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = (dir) => (mkdirSync(join(root, dir), { recursive: true }), join(root, dir));

const frames = out("profile/frames");

const dataUri = (path, type) =>
  `data:image/${type};base64,${readFileSync(join(root, path)).toString("base64")}`;
/** Les vraies images : le fond de Noël du site, et Jack Frost (artwork de Jack Bros., fourni par Hamza). */
const ART = {
  christmas: dataUri("profile/Wallpaper/Christmas_Wallpaper.webp", "webp"),
  jack: dataUri("scripts/festive_art/jack_bros_jack_frost.webp", "webp"),
  // Les personnages des titres et badges : les images détourées que le jeu affiche déjà
  ...Object.fromEntries(
    Object.entries(holidays.CAST).map(([name, path]) => [name, dataUri(path, "webp")])
  ),
};

for (const [name, draw] of Object.entries(FRAMES))
  writeFileSync(join(frames, `${name}.svg`), draw(ART) + "\n");
const season = out("img/season");
for (const [name, draw] of Object.entries(holidays.GARLANDS))
  writeFileSync(join(season, `garland_${name}.svg`), draw(ART) + "\n");

// Le lot Persona 3 a sa propre distribution : certains noms (makoto, kotone…) y visent d'autres images
const ART_P3 = Object.fromEntries(
  Object.entries(persona3.CAST).map(([name, path]) => [name, dataUri(path, "webp")])
);

const FONTS = {
  Cinzel: "google/cinzel_normal_latin_3.woff2",
  Abril: "google/abril_fatface_normal_latin_1.woff2",
  Oswald: "google/oswald_normal_latin_11.woff2",
  Montserrat: "google/montserrat_normal_latin_9.woff2",
  Playfair: "google/playfair_display_italic_latin_13.woff2",
  P5: "Persona5Font.ttf",
};
const faces = Object.entries(FONTS)
  .map(
    ([name, file]) =>
      `@font-face{font-family:${name};src:url(data:font/${file.split(".")[1]};base64,${readFileSync(join(root, "font", file)).toString("base64")});font-weight:100 900}`
  )
  .join("");
const css = `${faces}*{margin:0}body{background:transparent}svg{display:block}`;

const browser = await chromium.launch();
async function render(draw, w, h, file, quality) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.setContent(`<style>${css}</style>${draw(ART)}`);
  await page.evaluate(() =>
    Promise.all([...document.querySelectorAll("image")].map((i) => i.decode?.()))
  );
  await page.evaluate(
    (names) =>
      Promise.all(
        names.flatMap((n) => [700, 900].map((p) => document.fonts.load(`${p} 40px ${n}`)))
      ),
    Object.keys(FONTS)
  );
  const png = await page.screenshot({ omitBackground: true, type: "png" });
  const webp = await page.evaluate(
    async ([src, width, height, q]) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = Object.assign(document.createElement("canvas"), { width, height });
      c.getContext("2d").drawImage(img, 0, 0);
      return c.toDataURL("image/webp", q).split(",")[1];
    },
    [`data:image/png;base64,${png.toString("base64")}`, w, h, quality]
  );
  const buf = Buffer.from(webp, "base64");
  writeFileSync(file, buf);
  console.log(`${file.slice(root.length + 1)} — ${Math.round(buf.length / 1024)} Ko`);
  await page.close();
}
await Promise.all([
  ...Object.entries(BADGES).map(([n, d]) =>
    render(d, 1024, 1024, join(out("profile/badges/images"), `${n}.webp`), 0.88)
  ),
  ...Object.entries(holidays.MASCOTS).map(([n, d]) =>
    render(d, 300, 300, join(season, `mascot_${n}.webp`), 0.88)
  ),
  ...Object.entries(holidays.TITLES).map(([n, d]) =>
    render(d, 1146, 284, join(out("profile/titles"), `${n}.webp`), 0.9)
  ),
  ...Object.entries(persona3.BADGES).map(([n, d]) =>
    render(() => d(ART_P3), 1024, 1024, join(out("profile/badges/images"), `${n}.webp`), 0.88)
  ),
  ...Object.entries(persona3.TITLES).map(([n, d]) =>
    render(() => d(ART_P3), 1146, 284, join(out("profile/titles"), `${n}.webp`), 0.9)
  ),
  ...Object.entries(scenes.WALLPAPERS).map(([n, d]) =>
    render(d, 1080, 1920, join(out("profile/Wallpaper/festive"), `${n}.webp`), 0.86)
  ),
]);
await browser.close();
