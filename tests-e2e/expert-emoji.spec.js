import { test, expect } from "@playwright/test";

// Compte pré-débloqué (tests-e2e/global-setup.js) : la porte d'entrée du Mode
// Expert (js/gameCore.js::applyExpertGate) redirige `?expert=1` vers le mode
// normal pour un visiteur non débloqué — ces tests couvrent le GAMEPLAY
// Expert, pas cette redirection.
test.use({ storageState: "playwright/.auth/emoji.json" });

/**
 * Émoji Expert — un émoji ment.
 *
 * Le point vérifié en priorité : le leurre est **déterministe**. Un tirage
 * aléatoire à chaque rendu se re-roulerait à chaque rechargement, et le joueur
 * identifierait l'intrus par simple élimination — le mode perdrait tout son sens.
 *
 * Pré-requis : stack Docker démarrée (make up).
 */

const EXPERT = "/emojiMode/emojiMode.html?expert=1";
const NORMAL = "/emojiMode/emojiMode.html";

const affiches = (page) =>
  page.locator("#emojiDisplay .emoji-unit").allTextContents();

const vrais = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("emojiExpert_targetEmoji")).emoji);

/**
 * Donne `combien` mauvaises réponses. La cible est écartée : en dur, un des noms
 * finissait par ÊTRE la cible du jour, la partie se gagnait et le champ se bloquait.
 */
async function seTromper(page, cle, combien) {
  const cible = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).nom, cle);
  const faux = [
    "Yukari Takeba",
    "Junpei Iori",
    "Akihiko Sanada",
    "Mitsuru Kirijo",
    "Chie Satonaka",
    "Yosuke Hanamura",
  ].filter((n) => n !== cible);
  for (const nom of faux.slice(0, combien)) {
    await page.locator("#textbar").fill(nom);
    await page.locator("#guessButton").click();
  }
}

test.describe("Émoji Expert — bascule", () => {
  test("le bouton mène à l'URL Expert et revient", async ({ page }) => {
    await page.goto(NORMAL);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("body")).not.toHaveClass(/expert-mode/);

    await page.locator("#expertToggle").click();
    await page.waitForLoadState("networkidle");
    expect(page.url()).toContain("expert=1");
    await expect(page.locator("body")).toHaveClass(/expert-mode/);
  });

  test("les deux modes ont des parties indépendantes", async ({ page }) => {
    await page.goto(NORMAL);
    await page.waitForLoadState("networkidle");
    const k = await page.evaluate(() => ({
      normal: localStorage.getItem("targetEmoji"),
      expert: localStorage.getItem("emojiExpert_targetEmoji"),
    }));
    expect(k.normal).not.toBeNull();
    expect(k.expert).toBeNull();
  });
});

test.describe("Émoji Expert — le leurre", () => {
  test("exactement un émoji affiché n'appartient pas au personnage", async ({ page }) => {
    await page.goto(EXPERT);
    await page.waitForLoadState("networkidle");

    // On épuise les essais pour que toute la séquence soit révélée.
    await seTromper(page, "emojiExpert_targetEmoji", 4);

    const vus = await affiches(page);
    const reels = await vrais(page);
    const intrus = vus.filter((e) => !reels.includes(e));

    expect(vus.length, "la longueur de la séquence ne change pas").toBeLessThanOrEqual(reels.length);
    expect(intrus.length, "un seul leurre, jamais zéro ni deux").toBe(1);
  });

  test("le leurre ne change pas au rechargement", async ({ page }) => {
    await page.goto(EXPERT);
    await page.waitForLoadState("networkidle");
    await seTromper(page, "emojiExpert_targetEmoji", 2);
    const avant = await affiches(page);

    await page.reload();
    await page.waitForLoadState("networkidle");
    const apres = await affiches(page);

    // Déterminisme : sinon le joueur repère l'intrus en rechargeant deux fois.
    expect(apres).toEqual(avant);
  });

  test("le mode normal n'affiche que de vrais émojis", async ({ page }) => {
    await page.goto(NORMAL);
    await page.waitForLoadState("networkidle");
    await seTromper(page, "targetEmoji", 2);
    const vus = await page.locator("#emojiDisplay .emoji-unit").allTextContents();
    const reels = await page.evaluate(
      () => JSON.parse(localStorage.getItem("targetEmoji")).emoji
    );
    expect(vus.every((e) => reels.includes(e)), "aucun leurre hors Expert").toBe(true);
  });
});

test.describe("Émoji Expert — abandon", () => {
  test("l'abandon révèle les VRAIS émojis et enregistre is_expert", async ({ page }) => {
    // Compte authentifié (storageState) : la session part directement en POST
    // /api/sessions au lieu d'atterrir dans la file `pendingSessions` (réservée
    // au hors-ligne/anonyme, cf. savePendingSession() dans js/gameCore.js) — on
    // intercepte donc la requête plutôt que de lire la file locale.
    const sessionRequests = [];
    page.on("request", (req) => {
      if (req.method() === "POST" && req.url().includes("/api/sessions")) {
        sessionRequests.push(req.postDataJSON());
      }
    });

    await page.goto(EXPERT);
    await page.waitForLoadState("networkidle");

    await seTromper(page, "emojiExpert_targetEmoji", 5);
    await page.locator("#giveUpButton").click();

    // La censure tombe : plus aucun intrus dans la séquence affichée.
    const vus = await affiches(page);
    const reels = await vrais(page);
    expect(vus.filter((e) => !reels.includes(e)), "le leurre disparaît à la révélation").toEqual([]);

    await expect.poll(() => sessionRequests.length, { timeout: 5000 }).toBeGreaterThan(0);
    const last = sessionRequests[sessionRequests.length - 1];
    expect(last.mode).toBe("emoji");
    expect(last.is_expert).toBe(true);
  });
});
