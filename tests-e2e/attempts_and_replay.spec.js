import { test, expect } from "@playwright/test";
import { gotoSettled } from "./helpers/page.js";

/**
 * Le compte des essais, et Rejouer en pleine partie.
 *
 * ── Gagner du premier coup vaut 1, dans les six modes ───────────────────────
 * Émoji a envoyé 2 pendant quatre mois : le compteur partait de 1 et la bonne
 * réponse l'incrémentait aussi. Aucune erreur, juste plus une seule victoire
 * parfaite en Émoji. `tests/modeAttemptsConsistency.test.js` ne peut pas le voir
 * (il lit le source) : il faut jouer une vraie partie.
 *
 * ── Rejouer une partie entamée = abandon ────────────────────────────────────
 * js/filter_guard.js. Sans ça, la partie rejouée devenait « la première du
 * jour », celle que compte le classement.
 *
 * Visiteur sans compte : les parties attendent dans `pendingSessions`.
 */

const MODES = [
  { mode: "classic", path: "/classiqueMode/classiqueMode.html", key: "target", name: (t) => t.nom },
  { mode: "emoji", path: "/emojiMode/emojiMode.html", key: "targetEmoji", name: (t) => t.nom },
  {
    mode: "silhouette",
    path: "/silhouetteMode/silhouette.html",
    key: "silhouetteTarget",
    name: (t) => t.nom,
  },
  {
    mode: "alloutattack",
    path: "/allOutAttackMode/allOutAttack.html",
    key: "aoaTarget",
    name: (t) => t,
  },
  {
    mode: "personae",
    path: "/personaeMode/personae.html",
    key: "personaeTarget",
    name: (t) => (Array.isArray(t.user) ? t.user[0] : t.user),
  },
  { mode: "music", path: "/musicsMode/musics.html", key: "musicTarget", name: (t) => t.titre },
];

/** Nom de la cible en cours (All-Out Attack la stocke en texte nu). */
async function cible(page, { key, name }) {
  const raw = await page.evaluate((k) => localStorage.getItem(k), key);
  try {
    return name(JSON.parse(raw));
  } catch {
    return raw;
  }
}

const parties = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("pendingSessions") || "[]"));

async function proposer(page, nom) {
  await page.locator("#textbar").fill(nom);
  await page.locator("#guessButton").click();
}

test.describe("Une victoire du premier coup compte 1 essai", () => {
  for (const m of MODES) {
    test(m.mode, async ({ page }) => {
      await gotoSettled(page, m.path);
      await proposer(page, await cible(page, m));
      await expect.poll(async () => (await parties(page)).length).toBe(1);
      expect((await parties(page))[0]).toMatchObject({ mode: m.mode, result: "win", attempts: 1 });
    });
  }

  test("emoji : recharger la page après la victoire n'ajoute pas d'essai", async ({ page }) => {
    const emoji = MODES[1];
    await gotoSettled(page, emoji.path);
    await proposer(page, await cible(page, emoji));
    const compteur = () => page.evaluate(() => localStorage.getItem("attemptsEmoji"));
    const avant = await compteur();
    await page.reload();
    await expect(page.locator("#victoryBox")).toBeVisible();
    expect(await compteur()).toBe(avant);
  });
});

test.describe("Rejouer en pleine partie", () => {
  for (const m of MODES.slice(0, 2)) {
    test(`${m.mode} : libre avant le premier essai, abandon ensuite`, async ({ page }) => {
      const messages = [];
      let accepter = false;
      page.on("dialog", (d) => {
        messages.push(d.message());
        return accepter ? d.accept() : d.dismiss();
      });
      await gotoSettled(page, m.path);

      await page.locator("#resetButton").click();
      expect(messages, "aucun essai : rien à perdre").toEqual([]);

      const visee = await cible(page, m);
      const faux = ["Yukari Takeba", "Junpei Iori"].find((n) => n !== visee);
      await proposer(page, faux);

      await page.locator("#resetButton").click();
      expect(messages).toHaveLength(1);
      expect(await cible(page, m), "Annuler garde la partie").toBe(visee);
      expect(await parties(page)).toEqual([]);

      accepter = true;
      await page.locator("#resetButton").click();
      expect(messages).toHaveLength(2);
      expect(await cible(page, m)).not.toBe(visee);
      await expect.poll(async () => (await parties(page)).length).toBe(1);
      expect((await parties(page))[0]).toMatchObject({
        result: "giveup",
        attempts: 1,
        target_name: visee,
      });
    });
  }
});
