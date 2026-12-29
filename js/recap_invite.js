/**
 * js/recap_invite.js — sur l'accueil, la fenêtre qui invite à ouvrir « Ton année ».
 *
 * Une fois par année et par appareil, du 20 décembre au 31 janvier (recapSeason()), pour un
 * joueur connecté qui a joué cette année-là. Un invité ne voit rien : il n'a pas de bilan.
 * Elle attend que les autres fenêtres (maintenance, cadeau, série perdue…) soient fermées.
 *
 * Le bilan est lu par code ami, comme le ferait un visiteur : le lire pour soi accorderait
 * son badge avant que le joueur l'ait ouvert (api/user/year_recap.php).
 */

import { recapSeason } from "../profile/year_recap/recap_season.js";
import { closeModal, openModal } from "./modal.js";
import { siteRootPrefix } from "./gameCore.js";

const SEEN_KEY = "recapInviteSeen";
const MODAL_ID = "recapInvite";
/** Le temps que la page se pose et que la fenêtre de série perdue (800 ms) passe devant. */
const FIRST_LOOK_MS = 1500;
const RETRY_MS = 1000;

/** Tout ce qui peut déjà occuper l'écran de l'accueil. */
const BUSY = [
  '[aria-modal="true"]',
  ".divine-overlay",
  ".maintenance-screen",
  ".challenge-overlay",
  ".news-modal",
  ".daily-modal",
  "#streak-recovery-overlay",
  "#cn-overlay",
  "#cr-overlay",
  "#sl-rankup-overlay",
].join(",");

const t = (key, vars) => window.i18n?.t?.(`recap.${key}`, vars) ?? key;

/** Vrai si une autre fenêtre est ouverte. */
export function screenIsBusy(doc = document) {
  return [...doc.querySelectorAll(BUSY)].some(
    (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden"
  );
}

function seenYear() {
  try {
    return Number(localStorage.getItem(SEEN_KEY)) || 0;
  } catch {
    return Infinity; // rien à retenir : mieux vaut se taire que revenir à chaque visite
  }
}

/** L'année à proposer à ce joueur, ou null. */
export function inviteYear(user, season = recapSeason(), seen = seenYear()) {
  if (!user?.friend_code || !season || seen >= season) return null;
  return Number(String(user.created_at).slice(0, 4)) <= season ? season : null;
}

function ensureCss() {
  if (document.getElementById("recapInviteCss")) return Promise.resolve();
  return new Promise((resolve) => {
    const link = document.createElement("link");
    link.id = "recapInviteCss";
    link.rel = "stylesheet";
    link.href = `${siteRootPrefix()}css/recap_invite.css`;
    link.onload = link.onerror = resolve;
    document.head.appendChild(link);
  });
}

/** Construit et ouvre la fenêtre. */
export function showRecapInvite(recap) {
  document.getElementById(MODAL_ID)?.remove();
  const { year } = recap;
  const el = document.createElement("div");
  el.id = MODAL_ID;
  el.className = "recap-invite hidden";
  el.setAttribute("aria-labelledby", "recapInviteTitle");
  el.innerHTML = `
    <div class="recap-invite__card">
      <span class="recap-invite__year" aria-hidden="true"></span>
      <h2 id="recapInviteTitle"></h2>
      <p class="recap-invite__text"></p>
      <ul class="recap-invite__stats"></ul>
      <div class="recap-invite__actions">
        <a class="recap-invite__open" href="${siteRootPrefix()}profile/profile.html?recap=${year}&open=1"></a>
        <button type="button" class="recap-invite__later"></button>
      </div>
    </div>`;
  const $ = (sel) => el.querySelector(sel);
  $(".recap-invite__year").textContent = year;
  $("h2").textContent = t("invite_title", { year });
  $(".recap-invite__text").textContent = t("card_desc");
  $(".recap-invite__stats").replaceChildren(
    ...["wins", "days", "perfects"]
      .filter((key) => recap[key] > 0)
      .map((key) => {
        const li = document.createElement("li");
        const n = document.createElement("strong");
        n.textContent = recap[key].toLocaleString(document.documentElement.lang || "en");
        li.append(n, t(`invite_${key}`));
        return li;
      })
  );
  $(".recap-invite__open").textContent = t("invite_open");
  $(".recap-invite__later").textContent = t("invite_later");

  const remove = () => el.remove();
  const close = () => {
    closeModal(MODAL_ID);
    remove();
  };
  $(".recap-invite__later").addEventListener("click", close);
  el.addEventListener("click", (e) => e.target === el && close());
  document.body.appendChild(el);
  openModal(MODAL_ID, { onClose: remove });
}

/** À appeler sur l'accueil une fois le joueur connu. */
export async function initRecapInvite() {
  const user = window._currentUser;
  const year = inviteYear(user);
  if (!year) return;
  try {
    const { recap } = await window._personadleApi.user.yearRecap(year, user.friend_code);
    if (!recap.games) return;
    await Promise.all([ensureCss(), new Promise((r) => setTimeout(r, FIRST_LOOK_MS))]);
    while (screenIsBusy()) await new Promise((r) => setTimeout(r, RETRY_MS));
    localStorage.setItem(SEEN_KEY, String(year));
    showRecapInvite(recap);
  } catch (e) {
    console.warn("[Recap]", e?.message || e);
  }
}
