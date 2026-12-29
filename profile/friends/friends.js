/**
 * profile/friends.js — Page amis PersonaDLE (v2)
 * ─────────────────────────────────────────────────────────────
 *
 * Sections :
 *   1. Utilitaires
 *   2. État interne
 *   3. Rendus — Browse Players (liste paginée avec friendship context)
 *   4. Rendus — My Friends
 *   5. Rendus — Pending Requests
 *   6. Chargement des données
 *   7. Actions (add, accept, decline, remove)
 *   8. Recherche + pagination
 *   9. Délégation d'événements
 *  10. Point d'entrée
 *
 * Dépendances :
 *   - window._personadleApi  (injecté par api.js)
 *   - window._currentUser    (injecté par auth.js après initAuth())
 *   - window.__i18nReady     (injecté par i18n.js)
 */

import {
  addFlameIfPlayedToday,
  gainSocialLinkXp,
  applyRank10Effect,
} from "../../js/social-link.js";
import {
  MODES,
  fetchExpertStatus,
  getPendingActiveChallenge,
  installActiveChallenge as installChallenge,
  modeLabel,
  modePageHref,
  normalizeModeKey,
  readActiveChallenge,
  releaseActiveChallenge,
} from "../../js/gameCore.js";
import { seasonToday } from "../../js/season.js";

// ─────────────────────────────────────────────────────────
// 1. UTILITAIRES
// ─────────────────────────────────────────────────────────

/** Échappe les caractères spéciaux HTML. */
export function esc(str) {
  return String(str ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c]
  );
}

/** URL de l'avatar — normalise les chemins relatifs, fallback si absent.
 *  Ce fichier est servi depuis profile/friends/ (2 niveaux) — img/ est à ../../img/. */
export function avatarSrc(avatarData) {
  if (!avatarData) return "../../img/default_avatar.png";
  if (avatarData.startsWith("data:")) return avatarData;
  // Paths stored in DB are relative to profile/ (../img/...) → adjust for friends/ depth
  if (avatarData.startsWith("../img/")) return "../" + avatarData; // ../../img/
  if (avatarData.startsWith("./img/")) return "../../img/" + avatarData.slice(6);
  return avatarData;
}

/** Renders avatar wrapped in .fr-avatar-wrap with an online/offline/unknown dot. */
function avatarHTML(pseudo, avatarData, borderColor = "#ffffff", lastSeen = null) {
  const online = isOnline(lastSeen);
  // Always show dot: green = online (<30min), orange = offline, grey = never seen (null)
  const dotClass =
    lastSeen === null ? "fr-dot--unknown" : online ? "fr-dot--online" : "fr-dot--offline";
  const dot = `<span class="fr-dot ${dotClass}"></span>`;
  return `<div class="fr-avatar-wrap">
    <img class="fr-avatar"
         src="${esc(avatarSrc(avatarData))}"
         alt="${esc(pseudo)}"
         loading="lazy"
         style="border-color:${esc(borderColor)}"
         onerror="this.src='../../img/default_avatar.png'">
    ${dot}
  </div>`;
}

/** Traduit une clé i18n avec un vrai fallback string (détecte quand i18n retourne la clé brute). */
function tf(key, fallback, vars) {
  if (!window.i18n?.t) return fallback;
  const r = window.i18n.t(key, vars);
  return r && r !== key ? r : fallback;
}

/** Returns true if lastSeen ISO string is within the last 30 minutes. */
export function isOnline(lastSeen) {
  if (!lastSeen) return false;
  return Date.now() - new Date(lastSeen).getTime() < ONLINE_THRESHOLD_MS;
}

/** Returns a human-readable "X ago" string, or null if no date. */
export function formatLastSeen(isoDate) {
  if (!isoDate) return null;
  const diff = Date.now() - new Date(isoDate).getTime();
  const sec = Math.floor(diff / 1000);
  // tf() (pas t() + `||`) : t(key) renvoie la clé brute — truthy — quand i18n
  // n'est pas encore prêt, donc `||` ne retombe jamais sur le fallback anglais.
  if (sec < 60) return tf("friends.last_seen_just_now", "just now");
  const min = Math.floor(sec / 60);
  if (min < 60) return tf("friends.last_seen_minutes", "{{n}}m ago").replace("{{n}}", min);
  const hr = Math.floor(min / 60);
  if (hr < 24) return tf("friends.last_seen_hours", "{{n}}h ago").replace("{{n}}", hr);
  const days = Math.floor(hr / 24);
  if (days < 7) return tf("friends.last_seen_days", "{{n}}d ago").replace("{{n}}", days);
  return tf("friends.last_seen_long_ago", "a while ago");
}

// ─────────────────────────────────────────────────────────
// 2. ÉTAT INTERNE
// ─────────────────────────────────────────────────────────

const PAGE_SIZE = 20;

/** Time window (ms) within which a user is considered "online". */
const ONLINE_THRESHOLD_MS = 30 * 60 * 1000;

// Les clés d'état de mode à purger à l'acceptation viennent de gameCore.js
// (MODE_STATE_KEYS). Ce fichier en gardait une copie manuscrite, que
// js/challenge-notif.js dupliquait de son côté : deux tables à tenir alignées
// pour un même geste, sur les deux seuls chemins d'acceptation du produit.

// Les pages de mode viennent de gameCore.js (modePageHref), qui les résout en
// relatif depuis la page courante — ce fichier en gardait sa propre table, en
// « ../../ » codé en dur, et js/challenge-notif.js une troisième, en absolu.

let state = {
  // Données de l'API friends.list()
  friends: [], // { friendship_id, friend_id, pseudo, friend_code, avatar_data, avatar_border_color }
  pending: [], // idem, direction:'received'
  sentCodes: new Set(), // friend_codes auxquels on a envoyé une demande (pour désactiver les boutons)

  // Browse Players
  browseUsers: [], // résultats bruts de api.user.list()
  browseTotal: 0,
  browsePage: 0,
  browseQuery: "",
};

let searchTimer = null;
let _pollInterval = null;

// ─────────────────────────────────────────────────────────
// 3. RENDU — BROWSE PLAYERS
// ─────────────────────────────────────────────────────────

/**
 * Génère le HTML d'une ligne joueur dans le Browse.
 * @param {object} player  - objet retourné par api.user.list()
 */
function renderBrowseEntry(player) {
  const {
    id,
    pseudo,
    friend_code,
    avatar_data,
    avatar_border_color,
    last_seen_at,
    friendship_status,
    friendship_direction,
    friendship_id,
  } = player;

  const myId = window._currentUser?.id;
  const isSelf = myId && myId === id;

  let badge = "";
  let actions = "";

  if (isSelf) {
    badge = `<span class="fr-tag fr-tag--self">${tf("friends.thats_you", "You")}</span>`;
    actions = "";
  } else if (friendship_status === "accepted") {
    badge = `<span class="fr-tag fr-tag--friend">💙 ${tf("friends.friend", "Friend")}</span>`;
    actions = `
      <a href="../profile.html?view=${esc(friend_code)}" class="fr-btn fr-btn--view fr-btn--icon" title="${tf("friends.view_profile", "View profile")}">👁</a>
      <button class="fr-btn fr-btn--danger fr-btn--icon js-remove"
              data-fid="${esc(String(friendship_id))}"
              title="${tf("friends.remove_friend", "Remove")}">✕</button>
    `;
  } else if (friendship_status === "pending" && friendship_direction === "sent") {
    badge = `<span class="fr-tag fr-tag--pending">⏳ ${tf("friends.request_sent", "Sent")}</span>`;
    actions = `<a href="../profile.html?view=${esc(friend_code)}" class="fr-btn fr-btn--view fr-btn--icon">👁</a>`;
  } else if (friendship_status === "pending" && friendship_direction === "received") {
    badge = `<span class="fr-tag fr-tag--pending">⏳ ${tf("friends.pending", "Pending")}</span>`;
    actions = `
      <button class="fr-btn fr-btn--accept fr-btn--icon js-accept"
              data-fid="${esc(String(friendship_id))}"
              title="${tf("friends.accept", "Accept")}">✓</button>
      <button class="fr-btn fr-btn--danger fr-btn--icon js-decline"
              data-fid="${esc(String(friendship_id))}"
              title="${tf("friends.decline", "Decline")}">✕</button>
    `;
  } else if (state.sentCodes.has(friend_code)) {
    badge = `<span class="fr-tag fr-tag--pending">⏳ ${tf("friends.request_sent", "Sent")}</span>`;
    actions = `<a href="../profile.html?view=${esc(friend_code)}" class="fr-btn fr-btn--view fr-btn--icon">👁</a>`;
  } else {
    // Pas de relation — bouton Add Friend
    actions = `
      <button class="fr-btn fr-btn--add js-add"
              data-code="${esc(friend_code)}"
              data-id="${esc(String(id))}"
              title="${tf("friends.add_friend", "Add friend")}">+ ${tf("friends.add_friend", "Add")}</button>
      <a href="../profile.html?view=${esc(friend_code)}" class="fr-btn fr-btn--view fr-btn--icon">👁</a>
    `;
  }

  return `
    <div class="fr-entry" data-uid="${esc(String(id))}" data-code="${esc(friend_code)}">
      ${avatarHTML(pseudo, avatar_data, avatar_border_color, last_seen_at)}
      <div class="fr-entry-info">
        <div class="fr-entry-pseudo">${esc(pseudo)} ${badge}</div>
        <div class="fr-entry-code">🔑 ${esc(friend_code)}</div>
      </div>
      <div class="fr-entry-actions">${actions}</div>
    </div>
  `;
}

/** Affiche la liste browse + met à jour le compteur et la pagination. */
function renderBrowse() {
  const list = document.getElementById("browseList");
  const countEl = document.getElementById("browseCount");
  if (!list) return;

  if (!state.browseUsers.length) {
    const msg =
      state.browseQuery.length >= 2
        ? tf("friends.no_results", "No players found.")
        : tf("friends.no_users", "No players yet.");
    list.innerHTML = `<p class="fr-empty">${esc(msg)}</p>`;
  } else {
    list.innerHTML = state.browseUsers.map(renderBrowseEntry).join("");
  }

  if (countEl) countEl.textContent = state.browseTotal;
  renderBrowsePagination();
}

/** Met à jour les boutons de pagination. */
function renderBrowsePagination() {
  const pag = document.getElementById("browsePagination");
  const prevBtn = document.getElementById("browsePrevBtn");
  const nextBtn = document.getElementById("browseNextBtn");
  const pageInfo = document.getElementById("browsePageInfo");
  if (!pag) return;

  const totalPages = Math.ceil(state.browseTotal / PAGE_SIZE);
  const currentPage = state.browsePage + 1;

  if (totalPages <= 1) {
    pag.classList.add("hidden");
    return;
  }

  pag.classList.remove("hidden");
  if (prevBtn) prevBtn.disabled = state.browsePage === 0;
  if (nextBtn) nextBtn.disabled = currentPage >= totalPages;
  if (pageInfo) pageInfo.textContent = `${currentPage} / ${totalPages}`;
}

// ─────────────────────────────────────────────────────────
// 4. RENDU — MY FRIENDS
// ─────────────────────────────────────────────────────────

// Saint-Valentin : un chocolat à chaque ami. White Day : on répond à ceux qui en ont offert un.
// Le serveur tient les dates et la règle « une fois par an » (api/lib/friend_gifts.php).
const GIFT_BY_SEASON = {
  valentine: { action: "gift_chocolate", icon: "🍫" },
  white_day: { action: "gift_white_day", icon: "🎁" },
};

export async function loadGifts() {
  const gift = GIFT_BY_SEASON[seasonToday()?.id];
  // L'ancien état reste jusqu'à la réponse : ce sondage tourne toutes les 30 s, y compris
  // pendant un envoi (sendGift)
  if (!gift) {
    state.gift = null;
    return;
  }
  try {
    const { action, sent, received } = await window._personadleApi.socialLink.gifts();
    // `action` vide : décor vu en avance avec ?season=, le serveur refusera l'envoi
    state.gift = { ...gift, sent, received, preview: action !== gift.action };
  } catch (err) {
    console.warn("[Friends] gifts:", err?.message);
  }
}

/** Le bouton cadeau d'un ami, ou rien hors saison. Exportée pour les tests. */
export function giftButton({ friend_id, pseudo }, gift = state.gift) {
  if (!gift) return "";
  const id = Number(friend_id);
  if (gift.action === "gift_white_day" && !gift.preview && !gift.received.includes(id)) return "";
  const done = gift.sent.includes(id);
  const label = done
    ? tf("friends.gift_done", "Already sent")
    : tf(`friends.${gift.action}`, "Send a gift");
  return `<button class="fr-btn fr-btn--gift fr-btn--icon js-gift" data-friend-id="${esc(String(id))}"
                data-pseudo="${esc(pseudo)}" title="${esc(label)}" aria-label="${esc(`${label} — ${pseudo}`)}"
                ${done ? "disabled" : ""}>${done ? "✓" : gift.icon}</button>`;
}

export async function sendGift(btn) {
  const { friendId, pseudo } = btn.dataset;
  const id = Number(friendId);
  btn.disabled = true;
  try {
    const res = await gainSocialLinkXp(id, state.gift.action);
    // Relu après l'attente : un sondage a pu remplacer state.gift entre-temps
    if (state.gift && !state.gift.sent.includes(id)) state.gift.sent.push(id);
    renderFriendsList();
    window.showToast?.(tf("friends.gift_sent", "🎁 Sent!", { name: pseudo, xp: res.xp_gained }));
    // Le serveur ne prévient que l'ami : c'est ici que l'expéditeur voit son rang monter
    if (res.ranked_up) {
      window._showSocialLinkRankUp?.(res.new_rank, null, {
        friendAvatar: state.friends.find((f) => Number(f.friend_id) === id)?.avatar_data,
        friendPseudo: pseudo,
      });
    }
  } catch (err) {
    btn.disabled = false;
    const key = { 403: "gift_closed", 409: "gift_done" }[err?.status] ?? "gift_failed";
    window.showToast?.(tf(`friends.${key}`, "The gift could not be sent."));
  }
}

function renderFriendEntry(entry) {
  const {
    friendship_id,
    pseudo,
    friend_code,
    avatar_data,
    avatar_border_color,
    last_seen_at,
    social_link_rank = 1,
  } = entry;
  const lastSeenText = formatLastSeen(last_seen_at);
  return `
    <div class="fr-entry" data-fid="${esc(String(friendship_id))}" data-rank="${social_link_rank}">
      ${avatarHTML(pseudo, avatar_data, avatar_border_color, last_seen_at)}
      <div class="fr-entry-info">
        <div class="fr-entry-pseudo" id="pseudo-${friendship_id}">${esc(pseudo)}<span id="flame-${friendship_id}"></span></div>
        <div class="fr-entry-code">
          🔑 ${esc(friend_code)}
          ${lastSeenText ? `<span class="fr-last-seen">· ${esc(lastSeenText)}</span>` : ""}
        </div>
      </div>
      <div class="fr-entry-actions">
        ${giftButton(entry)}
        <button class="fr-btn fr-btn--challenge fr-btn--icon js-challenge"
                data-friend-id="${esc(String(entry.friend_id))}"
                data-pseudo="${esc(pseudo)}"
                title="${tf("friends.challenge_btn", "Challenge")}"
                aria-label="${tf("friends.challenge_btn", "Challenge")} ${esc(pseudo)}">⚔</button>
        <a href="../profile.html?view=${esc(friend_code)}" class="fr-btn fr-btn--view fr-btn--icon" title="${tf("friends.view_profile", "View")}">👁</a>
        <button class="fr-btn fr-btn--danger fr-btn--icon js-remove"
                data-fid="${esc(String(friendship_id))}"
                title="${tf("friends.remove_friend", "Remove")}">✕</button>
      </div>
    </div>
  `;
}

// ─────────────────────────────────────────────────────────
// 5b. DÉFIER DEPUIS L'ONGLET AMIS (2.2)
// ─────────────────────────────────────────────────────────
// Retour joueur : « il devrait y avoir un bouton pour défier un ami depuis
// l'onglet Amis ». Un défi se joue dans un mode, avec le pool, les filtres et
// la dimension Expert de la page de ce mode — tout ça vit dans les pages de
// mode, pas ici. Plutôt que de recharger les six datasets sur cette page, on
// demande le mode, puis on emmène le joueur sur la page du mode avec l'ami
// présélectionné (`?challenge=<friend_id>`) : initChallengeButton() y ouvre la
// modale de défi sur cet ami (js/gameCore.js).

const MODE_ICONS = {
  classic: "🔤",
  emoji: "😄",
  silhouette: "👤",
  alloutattack: "⚔️",
  personae: "✨",
  music: "🎵",
};

/** Ouvre le choix du mode sous le bouton ⚔ de l'ami. Exportée pour les tests. */
export function openChallengeModePicker(anchorBtn, friendId, pseudo) {
  closeChallengeModePicker();
  const picker = document.createElement("div");
  picker.id = "frModePicker";
  picker.className = "fr-mode-picker";
  picker.setAttribute("role", "dialog");
  picker.setAttribute("aria-label", tf("friends.challenge_pick_mode", "Which mode?"));
  picker.innerHTML = `
    <p class="fr-mode-picker__title">⚔ ${tf("friends.challenge_pick_mode", "Which mode?")} <strong>${esc(pseudo)}</strong></p>
    <p class="fr-mode-picker__note">${tf(
      "friends.challenge_pick_note",
      "Your score of the day is used — if you haven't played that mode yet, you'll play it first."
    )}</p>
    <div class="fr-mode-picker__grid">
      ${MODES.map(
        ({ key, label }) =>
          `<a class="fr-mode-picker__btn" href="${modePageHref(key)}?challenge=${encodeURIComponent(friendId)}">${MODE_ICONS[key] ?? "🎮"} ${label === "AllOutAttack" ? "All-Out" : label}</a>`
      ).join("")}
    </div>
    <div class="fr-mode-picker__expert" id="frModePickerExpert" hidden></div>`;
  anchorBtn.closest(".fr-entry")?.appendChild(picker);
  // Ligne ⚡ Expert, remplie en asynchrone : elle ne propose que les modes que
  // LES DEUX joueurs ont débloqués — le serveur refuse un défi Expert vers un
  // ami non débloqué, et la modale du mode ne le listerait pas (impasse).
  fillExpertChallengeRow(picker, friendId).catch(() => {});
  // Fermeture au clic ailleurs / Échap — après le tick courant, sinon le clic
  // qui vient d'ouvrir le sélecteur le referme aussitôt.
  setTimeout(() => {
    document.addEventListener("click", _onDocClickClosePicker);
    document.addEventListener("keydown", _onEscClosePicker);
  }, 0);
}

/**
 * Modes Expert débloqués par le joueur ET par l'ami, pour la ligne ⚡ du
 * sélecteur. Côté ami, l'API ne répond que mode par mode (`?expert_mode=`) :
 * une requête par mode débloqué chez soi, en parallèle, six au maximum.
 * Exportée pour les tests.
 *
 * @returns {Promise<string[]>} clés de mode, dans l'ordre de MODES
 */
export async function expertModesSharedWith(friendId) {
  const status = await fetchExpertStatus();
  if (status.state !== "ok") return [];
  const mine = MODES.map((m) => m.key).filter((key) => status.modes?.[key]?.unlocked === true);
  if (!mine.length) return [];

  const api = window._personadleApi;
  if (!api?.friends?.list) return [];
  const checks = await Promise.all(
    mine.map(async (mode) => {
      try {
        const data = await api.friends.list({ expert_mode: mode });
        const friend = (data.friends ?? []).find((f) => String(f.friend_id) === String(friendId));
        return friend?.expert_unlocked === true ? mode : null;
      } catch {
        return null;
      }
    })
  );
  return checks.filter(Boolean);
}

async function fillExpertChallengeRow(picker, friendId) {
  const row = picker.querySelector("#frModePickerExpert");
  if (!row) return;
  const shared = await expertModesSharedWith(friendId);
  // Le sélecteur a pu être fermé entre-temps.
  if (!shared.length || !row.isConnected) return;
  row.innerHTML = `
    <p class="fr-mode-picker__title">${tf("friends.challenge_expert_row", "⚡ Expert — unlocked by you both")}</p>
    <div class="fr-mode-picker__grid">
      ${shared
        .map((key) => {
          const label = MODES.find((m) => m.key === key)?.label ?? key;
          return `<a class="fr-mode-picker__btn fr-mode-picker__btn--expert" href="${modePageHref(key, true)}&challenge=${encodeURIComponent(friendId)}">⚡ ${label === "AllOutAttack" ? "All-Out" : label}</a>`;
        })
        .join("")}
    </div>`;
  row.hidden = false;
}

function closeChallengeModePicker() {
  document.getElementById("frModePicker")?.remove();
  document.removeEventListener("click", _onDocClickClosePicker);
  document.removeEventListener("keydown", _onEscClosePicker);
}
function _onDocClickClosePicker(e) {
  if (!e.target.closest("#frModePicker")) closeChallengeModePicker();
}
function _onEscClosePicker(e) {
  if (e.key === "Escape") closeChallengeModePicker();
}

// ─────────────────────────────────────────────────────────
// 5c. ONGLETS (2.2)
// ─────────────────────────────────────────────────────────
const TABS = ["friends", "inbox", "find"];
const TAB_STORAGE_KEY = "friendsTab";
let _browseLoaded = false;

/** Onglet initial : ?tab= dans l'URL, sinon le dernier ouvert, sinon Amis. Exportée pour les tests. */
export function initialTab() {
  const fromUrl = new URLSearchParams(window.location.search).get("tab");
  if (TABS.includes(fromUrl)) return fromUrl;
  try {
    const saved = localStorage.getItem(TAB_STORAGE_KEY);
    if (TABS.includes(saved)) return saved;
  } catch {
    /* localStorage indisponible : Amis par défaut */
  }
  return "friends";
}

export function activateTab(tab) {
  if (!TABS.includes(tab)) tab = "friends";
  document.querySelectorAll(".fr-tab").forEach((b) => {
    const on = b.dataset.tab === tab;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", String(on));
  });
  document.querySelectorAll(".fr-tab-panel").forEach((p) => {
    p.classList.toggle("hidden", p.dataset.tabPanel !== tab);
  });
  try {
    localStorage.setItem(TAB_STORAGE_KEY, tab);
  } catch {
    /* ignore */
  }
  // « Trouver » charge la liste des joueurs à sa première ouverture seulement :
  // c'était l'un des cinq blocs affichés d'office, pour rien la plupart du temps.
  if (tab === "find" && !_browseLoaded) {
    _browseLoaded = true;
    loadBrowse("", 0);
  }
  if (tab === "find") document.getElementById("browseSearch")?.focus({ preventScroll: true });
}

function setupTabs() {
  document.querySelectorAll(".fr-tab").forEach((b) => {
    b.addEventListener("click", () => activateTab(b.dataset.tab));
  });
  activateTab(initialTab());
}

/** Pastille d'un onglet : cachée à 0. Exportée pour les tests. */
export function setTabBadge(id, count) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = String(count);
  el.classList.toggle("hidden", !(count > 0));
}

function renderFriendsList() {
  const list = document.getElementById("friendsList");
  const countEl = document.getElementById("friendsCount");
  if (!list) return;

  if (!state.friends.length) {
    list.innerHTML = `<p class="fr-empty">${tf("friends.no_friends", "No friends yet.")}</p>`;
  } else {
    list.innerHTML = state.friends.map(renderFriendEntry).join("");
  }
  if (countEl) countEl.textContent = state.friends.length;

  // Effet True Confidant pour les amis rang 10. La liste se re-rend à chaque
  // poll (30 s) : la célébration (burst + label) ne joue qu'à la première
  // apparition de chaque ami dans cette session, le marqueur permanent (anneau
  // + pastille) est reposé à chaque rendu.
  list.querySelectorAll('.fr-entry[data-rank="10"]').forEach((entry, idx) => {
    const fid = entry.dataset.fid;
    const first = !_rank10Celebrated.has(fid);
    _rank10Celebrated.add(fid);
    applyRank10Effect(
      entry.querySelector(".fr-avatar"),
      entry.querySelector(".fr-entry-pseudo"),
      idx * 150,
      { celebrate: first }
    );
  });
}

/** Amis (friendship_id) dont la célébration rang 10 a déjà joué dans cette session. */
const _rank10Celebrated = new Set();

// ─────────────────────────────────────────────────────────
// 5. RENDU — PENDING REQUESTS
// ─────────────────────────────────────────────────────────

function renderPendingEntry(entry) {
  const { friendship_id, pseudo, friend_code, avatar_data, avatar_border_color, last_seen_at } =
    entry;
  return `
    <div class="fr-entry" data-fid="${esc(String(friendship_id))}">
      ${avatarHTML(pseudo, avatar_data, avatar_border_color, last_seen_at)}
      <div class="fr-entry-info">
        <div class="fr-entry-pseudo">${esc(pseudo)}</div>
        <div class="fr-entry-code">🔑 ${esc(friend_code)}</div>
      </div>
      <div class="fr-entry-actions">
        <button class="fr-btn fr-btn--accept js-accept"
                data-fid="${esc(String(friendship_id))}"
                title="${tf("friends.accept", "Accept")}">✓ ${tf("friends.accept", "Accept")}</button>
        <button class="fr-btn fr-btn--danger fr-btn--icon js-decline"
                data-fid="${esc(String(friendship_id))}"
                title="${tf("friends.decline", "Decline")}">✕</button>
      </div>
    </div>
  `;
}

function renderPendingSection() {
  const section = document.getElementById("pendingSection");
  const list = document.getElementById("pendingList");
  const countEl = document.getElementById("pendingCount");
  if (!list || !section) return;

  // Filtrer seulement les reçues (direction === 'received')
  const received = state.pending.filter((p) => p.direction === "received");

  setTabBadge("tabFriendsBadge", received.length);

  if (!received.length) {
    section.classList.add("hidden");
    return;
  }

  section.classList.remove("hidden");
  list.innerHTML = received.map(renderPendingEntry).join("");
  if (countEl) countEl.textContent = received.length;
}

// ─────────────────────────────────────────────────────────
// 6. CHARGEMENT DES DONNÉES
// ─────────────────────────────────────────────────────────

/** Charge friends + pending depuis /api/friends. */
async function loadFriends() {
  const api = window._personadleApi;
  if (!api) return;

  try {
    const [data] = await Promise.all([api.friends.list(), loadGifts()]);
    // L'API retourne { friends, pending_requests }
    state.friends = data.friends ?? [];
    state.pending = data.pending_requests ?? [];

    // Codes des demandes envoyées (direction=sent) → pour désactiver les boutons browse
    state.sentCodes = new Set(
      state.pending.filter((p) => p.direction === "sent").map((p) => p.friend_code)
    );

    // Marquer les demandes reçues comme vues (l'utilisateur les voit maintenant)
    if (state.pending.some((p) => p.direction === "received")) {
      api.notifications.markSeen().catch(() => {});
    }
  } catch (err) {
    console.error("[Friends] loadFriends failed:", err?.status, err?.message, err);
    state.friends = [];
    state.pending = [];
  }

  renderFriendsList();
  renderPendingSection();

  // Ajouter la flamme 🔥 si on a interagi ensemble aujourd'hui
  state.friends.forEach((f) => {
    const el = document.getElementById(`flame-${f.friendship_id}`);
    if (el) addFlameIfPlayedToday(f, el.parentElement);
  });
}

/**
 * Charge les joueurs pour la section Browse.
 * @param {string}  q       - Texte de recherche ('' = tous)
 * @param {number}  page    - Page (0-indexed)
 */
async function loadBrowse(q = "", page = 0) {
  const api = window._personadleApi;
  const list = document.getElementById("browseList");
  if (!api || !list) return;

  list.innerHTML = `<p class="fr-empty fr-loading">${tf("ui.loading", "Loading…")}</p>`;

  try {
    const data = await api.publicProfile.list({
      q,
      limit: PAGE_SIZE,
      offset: page * PAGE_SIZE,
    });

    state.browseUsers = data.users ?? [];
    state.browseTotal = data.total ?? 0;
    state.browsePage = page;
    state.browseQuery = q;
  } catch {
    state.browseUsers = [];
    state.browseTotal = 0;
    list.innerHTML = `<p class="fr-empty">${tf("friends.load_error", "Could not load players.")}</p>`;
    return;
  }

  renderBrowse();
}

// ─────────────────────────────────────────────────────────
// 7. ACTIONS
// ─────────────────────────────────────────────────────────

/** Envoie une demande d'ami par friend_code. */
async function sendFriendRequest(friendCode, targetId) {
  const api = window._personadleApi;
  if (!api) return;

  try {
    await api.friends.request(friendCode);
    state.sentCodes.add(friendCode);

    // Mise à jour inline dans Browse
    const entry = document.querySelector(`.fr-entry[data-code="${CSS.escape(friendCode)}"]`);
    if (entry) {
      const actions = entry.querySelector(".fr-entry-actions");
      const infoDiv = entry.querySelector(".fr-entry-pseudo");
      if (actions)
        actions.innerHTML = `<a href="../profile.html?view=${esc(friendCode)}" class="fr-btn fr-btn--view fr-btn--icon">👁</a>`;
      if (infoDiv && !infoDiv.querySelector(".fr-tag")) {
        infoDiv.insertAdjacentHTML(
          "beforeend",
          `<span class="fr-tag fr-tag--pending">⏳ ${tf("friends.request_sent", "Sent")}</span>`
        );
      }
    }
  } catch (err) {
    console.error("[Friends] sendFriendRequest failed:", err?.status, err?.message, err?.data);
    alert(err.message || tf("friends.error_send", "Could not send friend request."));
  }
}

/** Accepte ou refuse une demande. */
async function respondToRequest(friendshipId, action) {
  const api = window._personadleApi;
  if (!api) return;

  try {
    await api.friends.respond(friendshipId, action);
    await loadFriends();
    // Rafraîchir le browse pour mettre à jour les statuts
    await loadBrowse(state.browseQuery, state.browsePage);
  } catch (err) {
    alert(err.message || tf("friends.error_respond", "Could not process this request."));
  }
}

/** Supprime un ami. */
async function removeFriend(friendshipId) {
  const api = window._personadleApi;
  if (!api) return;

  const confirmed = confirm(tf("friends.confirm_remove", "Remove this friend?"));
  if (!confirmed) return;

  try {
    await api.friends.remove(friendshipId);
    state.friends = state.friends.filter((f) => f.friendship_id !== friendshipId);
    renderFriendsList();
    // Rafraîchir browse pour changer le bouton
    await loadBrowse(state.browseQuery, state.browsePage);
  } catch (err) {
    alert(err.message || tf("friends.error_remove", "Could not remove friend."));
  }
}

// ─────────────────────────────────────────────────────────
// 8. RECHERCHE + ADD BY CODE (barre unifiée)
// ─────────────────────────────────────────────────────────

/** Pattern d'un friend code valide : exactement 8 chars alphanumériques. */
const CODE_RE = /^[A-Z0-9]{8}$/;

/**
 * Gère la saisie dans la barre de recherche unifiée.
 * Si la valeur est un friend code (8 chars alnum), on affiche le bouton "+ Add".
 * Sinon on lance la recherche de joueurs.
 */
function handleSearchInput(value) {
  clearTimeout(searchTimer);

  const clearBtn = document.getElementById("browseSearchClear");
  const addBtn = document.getElementById("browseSearchAddBtn");
  const msg = document.getElementById("addByCodeMsg");

  const trimmed = value.trim();
  const isCode = CODE_RE.test(trimmed.toUpperCase());

  if (clearBtn) clearBtn.classList.toggle("hidden", !trimmed.length);
  if (addBtn) addBtn.classList.toggle("hidden", !isCode);
  // Effacer le message de résultat précédent dès que l'utilisateur retape
  if (msg && trimmed.length > 0) {
    msg.className = "fr-add-code-msg hidden";
  }

  searchTimer = setTimeout(() => {
    loadBrowse(trimmed, 0);
  }, 350);
}

/**
 * Envoie une demande d'ami depuis la barre unifiée (quand c'est un code détecté).
 */
async function handleAddByCode() {
  const input = document.getElementById("browseSearch");
  const msg = document.getElementById("addByCodeMsg");
  const addBtn = document.getElementById("browseSearchAddBtn");
  if (!input || !msg || !addBtn) return;

  const code = input.value.trim().toUpperCase();
  if (!CODE_RE.test(code)) return;

  addBtn.disabled = true;
  msg.className = "fr-add-code-msg hidden";

  try {
    await window._personadleApi.friends.request(code);
    state.sentCodes.add(code);
    msg.textContent = tf("friends.add_success", "Friend request sent!");
    msg.className = "fr-add-code-msg fr-add-code-msg--success";
    input.value = "";
    addBtn.classList.add("hidden");
    document.getElementById("browseSearchClear")?.classList.add("hidden");
    await loadBrowse(state.browseQuery, state.browsePage);
  } catch (err) {
    msg.textContent = err.message || tf("friends.error_send", "Could not send friend request.");
    msg.className = "fr-add-code-msg fr-add-code-msg--error";
  } finally {
    addBtn.disabled = false;
  }
}

// ─────────────────────────────────────────────────────────
// 8a. ÉTAT LOCAL D'UN DÉFI
// ─────────────────────────────────────────────────────────

/**
 * Installe un défi comme « en cours » sur CET appareil. Le geste vit dans
 * gameCore.js (installActiveChallenge) — partagé avec la notification
 * (js/challenge-notif.js). Ré-exporté ici pour Accepter, Reprendre, et les
 * tests qui l'importent depuis cette page. Prend le vocabulaire historique de
 * ce fichier ({ mid, modeKey, date, … }).
 *
 * @param {{ mid:number, modeKey:string, date?:string, score:number, senderId:number,
 *           challengeFilters?:string, challengeTarget?:string|null, isExpert:boolean }} c
 */
export function installActiveChallenge(c) {
  return installChallenge({
    msgId: c.mid,
    mode: c.modeKey,
    score: c.score,
    senderId: c.senderId,
    challengeDate: c.date || null,
    challengeFilters: c.challengeFilters ?? null,
    challengeTarget: c.challengeTarget ?? null,
    isExpert: c.isExpert,
  });
}

// ─────────────────────────────────────────────────────────
// 8b. MESSAGERIE
// ─────────────────────────────────────────────────────────

async function loadMessages() {
  const api = window._personadleApi;
  const list = document.getElementById("messagesList");
  const section = document.getElementById("messagesSection");
  if (!api || !list || !section) return;

  try {
    const data = await api.messages.list({ limit: 30 });
    const msgs = data.messages ?? [];

    const unreadCnt = msgs.filter(
      (m) => m.status === "unread" && m.receiver_id === window._currentUser?.id
    ).length;
    const unreadEl = document.getElementById("unreadCount");
    if (unreadEl) {
      unreadEl.textContent = unreadCnt;
      unreadEl.classList.toggle("hidden", unreadCnt === 0);
    }
    setTabBadge("tabInboxBadge", unreadCnt);

    // La section vit dans son onglet : vide, elle le dit, elle ne disparaît plus.
    section.classList.remove("hidden");
    if (!msgs.length) {
      list.innerHTML = `<p class="fr-empty">${tf("friends.msg_empty", "No messages yet.")}</p>`;
      return;
    }
    list.innerHTML = msgs.map(renderMessage).join("");
  } catch {
    section.classList.remove("hidden");
    list.innerHTML = `<p class="fr-empty">${tf("friends.load_error", "Could not load messages.")}</p>`;
  }
}

// ─────────────────────────────────────────────────────────
// 8c. POLLING TEMPS RÉEL
// ─────────────────────────────────────────────────────────

function startPolling() {
  if (_pollInterval) return;
  _pollInterval = setInterval(async () => {
    if (window._currentUser) await loadFriends();
  }, 30_000);
}

function stopPolling() {
  clearInterval(_pollInterval);
  _pollInterval = null;
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopPolling();
  else if (window._currentUser) startPolling();
});

const MODE_ICON = {
  classic: "🧩",
  emoji: "🎭",
  silhouette: "👤",
  alloutattack: "⚔️",
  personae: "🌟",
  music: "🎵",
};

function formatMsgDate(iso) {
  const d = new Date(iso);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString([], { day: "2-digit", month: "2-digit" });
}

function renderStatusBadge(status) {
  const map = {
    unread: { label: tf("friends.status_unread", "New"), cls: "fr-status--new" },
    read: { label: tf("friends.status_read", "Read"), cls: "fr-status--read" },
    accepted: { label: tf("friends.status_accepted", "In progress"), cls: "fr-status--active" },
    beaten: { label: tf("friends.status_beaten", "Beaten"), cls: "fr-status--beaten" },
    expired: { label: tf("friends.status_expired", "Expired"), cls: "fr-status--expired" },
  };
  const s = map[status] ?? { label: esc(status), cls: "" };
  return `<span class="fr-status ${s.cls}">${esc(s.label)}</span>`;
}

function renderMessage(msg) {
  const isReceived = msg.receiver_id === window._currentUser?.id;
  const fromPseudo = isReceived ? msg.sender.pseudo : msg.receiver.pseudo;
  const fromAvatar = isReceived ? msg.sender.avatar : msg.receiver.avatar;
  const time = formatMsgDate(msg.created_at);
  const isChallenge = msg.type === "challenge";
  const isUnread = msg.status === "unread" && isReceived;

  const direction = isReceived
    ? `<b>${esc(fromPseudo)}</b>`
    : `${tf("friends.sent_to", "To")} <b>${esc(msg.receiver.pseudo)}</b>`;

  let content = "";
  let actions = "";

  if (msg.type === "friend_declined") {
    content = `<span class="fr-msg-declined">✗ <b>${esc(msg.sender.pseudo)}</b> ${tf("friends.declined_request", "declined your friend request.")}</span>`;
    if (isUnread) {
      actions = `<button class="fr-btn fr-btn--view js-mark-read" data-mid="${msg.id}">${tf("friends.mark_read", "✓ Mark read")}</button>`;
    }
  } else if (msg.type === "gift") {
    const which =
      { gift_white_day: "white_day", full_moon: "full_moon" }[msg.content] ?? "chocolate";
    content = `<span class="fr-msg-content">${tf(`friends.gift_${isReceived ? "msg" : "to"}_${which}`, "🎁")}</span>`;
    if (isUnread) {
      actions = `<button class="fr-btn fr-btn--view js-mark-read" data-mid="${msg.id}">${tf("friends.mark_read", "✓ Mark read")}</button>`;
    }
  } else if (isChallenge) {
    const modeKey = (msg.challenge_mode ?? "").toLowerCase();
    const modeIcon = MODE_ICON[modeKey] ?? "🎮";
    const modeName = esc((msg.challenge_mode ?? "").toUpperCase());
    const dateLabel = msg.challenge_date ?? "";
    const score = msg.challenge_score ?? "?";

    // Dimension du défi (migration 037). `challenge_is_expert` n'était lu que par
    // les boutons (data-isexpert) : à l'œil, un défi Expert et un défi normal
    // étaient identiques dans la Boîte, alors qu'ils n'ont ni le même pool, ni le
    // même barème, ni les mêmes prérequis. La pastille le dit, la classe porte
    // l'écart visuel — même palette que la pop-up d'arrivée (challenge-notif.css)
    // et que la carte d'envoi (.challenge-card--expert, global.css).
    const isExpert = !!msg.challenge_is_expert;
    const expertCls = isExpert ? " fr-challenge-card--expert" : "";
    const expertPill = isExpert
      ? `<span class="fr-challenge-expert-pill">${tf("challenge.notif_expert_tag", "⚡ EXPERT")}</span>`
      : "";

    if (msg.status === "beaten") {
      content = `
        <div class="fr-challenge-card fr-challenge-card--won${expertCls}">
          <span class="fr-challenge-mode-badge">${modeIcon} ${modeName}</span>
          ${expertPill}
          <span class="fr-challenge-outcome">🏆 ${tf("friends.challenge_beaten", "Challenge beaten!")}</span>
          <span class="fr-challenge-date">${esc(dateLabel)}</span>
        </div>`;
    } else if (msg.status === "expired") {
      content = `
        <div class="fr-challenge-card fr-challenge-card--lost${expertCls}">
          <span class="fr-challenge-mode-badge">${modeIcon} ${modeName}</span>
          ${expertPill}
          <span class="fr-challenge-outcome">✗ ${tf("friends.challenge_failed", "Challenge failed")}</span>
          <span class="fr-challenge-date">${esc(dateLabel)}</span>
        </div>`;
    } else {
      content = `
        <div class="fr-challenge-card${expertCls}">
          <div class="fr-challenge-header">
            <span class="fr-challenge-mode-badge">${modeIcon} ${modeName}</span>
            ${expertPill}
            <span class="fr-challenge-date">${esc(dateLabel)}</span>
          </div>
          <span class="fr-challenge-score">${tf("friends.challenge_beat", "Beat")} <b>${score}</b> attempts</span>
        </div>`;
      if (isReceived && msg.status === "unread") {
        actions = `
          <button class="fr-btn fr-btn--accept js-accept-challenge"
                  data-mid="${msg.id}"
                  data-mode="${esc(msg.challenge_mode ?? "")}"
                  data-date="${esc(msg.challenge_date ?? "")}"
                  data-score="${msg.challenge_score}"
                  data-senderid="${msg.sender_id}"
                  data-filters="${esc(msg.challenge_filters ?? "[]")}"
                  data-target="${esc(msg.challenge_target ?? "")}"
                  data-isexpert="${msg.challenge_is_expert ? "1" : "0"}">
            ${tf("friends.challenge_accept", "⚔ Accept")}
          </button>
          <button class="fr-btn fr-btn--danger js-decline-msg" data-mid="${msg.id}">
            ${tf("friends.challenge_decline", "✕")}
          </button>`;
      } else if (isReceived && msg.status === "accepted") {
        // ── LA porte de sortie d'un défi bloqué ────────────────────────────
        // Un défi `accepted` n'affichait AUCUN bouton ici : le seul moyen d'en
        // sortir était le bandeau « Abandonner », qui ne s'affiche que sur la
        // bonne page ET la bonne dimension ET si la case locale est encore
        // valable. Dès que cette case disparaissait (autre appareil, cache vidé,
        // acceptation d'un jour précédent, cible devenue injouable), le joueur
        // restait « en défi en cours » sans plus rien pour y toucher — et son
        // ami ne recevait jamais de résultat. C'est le blocage signalé en prod.
        //
        // Deux issues explicites, adossées au message lui-même (donc disponibles
        // même sans état local) : y retourner, ou renoncer.
        actions = `
          <button class="fr-btn fr-btn--accept js-resume-challenge"
                  data-mid="${msg.id}"
                  data-mode="${esc(msg.challenge_mode ?? "")}"
                  data-date="${esc(msg.challenge_date ?? "")}"
                  data-score="${msg.challenge_score}"
                  data-senderid="${msg.sender_id}"
                  data-filters="${esc(msg.challenge_filters ?? "[]")}"
                  data-target="${esc(msg.challenge_target ?? "")}"
                  data-isexpert="${msg.challenge_is_expert ? "1" : "0"}">
            ${tf("friends.challenge_resume", "▶ Resume")}
          </button>
          <button class="fr-btn fr-btn--danger js-abandon-challenge"
                  data-mid="${msg.id}"
                  data-mode="${esc(msg.challenge_mode ?? "")}"
                  data-isexpert="${msg.challenge_is_expert ? "1" : "0"}">
            ${tf("friends.challenge_give_up", "Give up")}
          </button>`;
      }
    }
  } else {
    content = `<span class="fr-msg-content">${esc(msg.content ?? "")}</span>`;
    if (isUnread) {
      actions = `<button class="fr-btn fr-btn--view js-mark-read" data-mid="${msg.id}">${tf("friends.mark_read", "✓ Mark read")}</button>`;
    }
  }

  return `
    <div class="fr-msg ${isChallenge ? "fr-msg--challenge" : ""} ${isUnread ? "fr-msg--unread" : ""}"
         data-mid="${msg.id}" data-status="${esc(msg.status)}">
      <img class="fr-msg-avatar"
           src="${esc(avatarSrc(fromAvatar))}"
           alt="${esc(fromPseudo)}"
           onerror="this.src='../../img/default_avatar.png'">
      <div class="fr-msg-body">
        <div class="fr-msg-meta">
          ${direction}
          <span class="fr-msg-time">· ${esc(time)}</span>
          ${renderStatusBadge(msg.status)}
          <button class="fr-msg-delete js-delete-msg"
                  data-mid="${msg.id}"
                  title="${tf("friends.delete_msg", "Delete")}"
                  aria-label="${tf("friends.delete_msg", "Delete")}"><svg class="fr-trash-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path fill="currentColor" d="M6 1.5h4l.6 1.5H14v1.5H2V3h3.4L6 1.5zM3 5.5h10l-.8 8.6A1.5 1.5 0 0 1 10.7 15.5H5.3a1.5 1.5 0 0 1-1.5-1.4L3 5.5zm3 2v6h1.3v-6H6zm2.7 0v6H10v-6H8.7z"/></svg></button>
        </div>
        ${content}
        ${actions ? `<div class="fr-msg-actions">${actions}</div>` : ""}
      </div>
    </div>
  `;
}

async function clearReadMessages() {
  const api = window._personadleApi;
  const resolved = ["read", "beaten", "expired"];
  const allMsgEls = [...document.querySelectorAll(".fr-msg[data-mid][data-status]")];
  const els = allMsgEls.filter((el) => resolved.includes(el.dataset.status));
  // Défis en cours (acceptés, pas encore joués jusqu'au bout) : jamais supprimés
  // automatiquement — ce n'est ni "lu" ni "résolu", et supprimer le message
  // effacerait aussi la trace du défi côté ami (DELETE partagé, pas un masquage
  // par utilisateur, cf. api/messages/index.php). On prévient juste pourquoi
  // la poubelle ne les a pas touchés.
  const keptActiveCount = allMsgEls.filter((el) => el.dataset.status === "accepted").length;

  if (els.length) {
    // Optimistic: remove from DOM immediately, then fire API deletes in background
    const ids = els.map((el) => +el.dataset.mid);
    els.forEach((el) => el.remove());

    if (api) {
      await Promise.all(ids.map((id) => api.messages.delete(id).catch(() => {})));
    }

    const list = document.getElementById("messagesList");
    if (list && !list.querySelector(".fr-msg")) {
      list.innerHTML = `<p class="fr-empty">${tf("friends.msg_empty", "No messages yet.")}</p>`;
      document.getElementById("messagesSection")?.classList.add("hidden");
    }
  }

  if (keptActiveCount > 0 && typeof window.showToast === "function") {
    window.showToast(
      tf(
        "friends.msg_clear_kept_active",
        `${keptActiveCount} challenge(s) in progress were kept — finish them first.`,
        { count: keptActiveCount }
      )
    );
  }
}

// ─────────────────────────────────────────────────────────
// 9. DÉLÉGATION D'ÉVÉNEMENTS
// ─────────────────────────────────────────────────────────

function attachListeners() {
  // ── Barre de recherche unifiée (search + add by code) ──
  const searchInput = document.getElementById("browseSearch");
  const clearBtn = document.getElementById("browseSearchClear");
  const addBtn = document.getElementById("browseSearchAddBtn");

  searchInput?.addEventListener("input", (e) => handleSearchInput(e.target.value));

  clearBtn?.addEventListener("click", () => {
    if (searchInput) searchInput.value = "";
    clearBtn.classList.add("hidden");
    addBtn?.classList.add("hidden");
    const msg = document.getElementById("addByCodeMsg");
    if (msg) msg.className = "fr-add-code-msg hidden";
    loadBrowse("", 0);
  });

  addBtn?.addEventListener("click", handleAddByCode);

  // Touche Entrée quand le bouton Add est visible → déclencher l'ajout
  searchInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && addBtn && !addBtn.classList.contains("hidden")) {
      handleAddByCode();
    }
  });

  // ── Pagination browse ─────────────────────────────────
  document.getElementById("browsePrevBtn")?.addEventListener("click", () => {
    if (state.browsePage > 0) loadBrowse(state.browseQuery, state.browsePage - 1);
  });

  document.getElementById("browseNextBtn")?.addEventListener("click", () => {
    const totalPages = Math.ceil(state.browseTotal / PAGE_SIZE);
    if (state.browsePage + 1 < totalPages) loadBrowse(state.browseQuery, state.browsePage + 1);
  });

  // ── Délégation globale (boutons dynamiques) ───────────
  document.addEventListener("click", async (e) => {
    // + Add
    const addEntryBtn = e.target.closest(".js-add");
    if (addEntryBtn) {
      addEntryBtn.disabled = true;
      await sendFriendRequest(addEntryBtn.dataset.code, addEntryBtn.dataset.id);
      return;
    }

    // 🍫 Cadeau de fête
    const giftBtn = e.target.closest(".js-gift");
    if (giftBtn) {
      await sendGift(giftBtn);
      return;
    }

    // ✓ Accept
    const acceptBtn = e.target.closest(".js-accept");
    if (acceptBtn) {
      acceptBtn.disabled = true;
      await respondToRequest(parseInt(acceptBtn.dataset.fid, 10), "accept");
      return;
    }

    // ✕ Decline
    const declineBtn = e.target.closest(".js-decline");
    if (declineBtn) {
      declineBtn.disabled = true;
      await respondToRequest(parseInt(declineBtn.dataset.fid, 10), "decline");
      return;
    }

    // ✕ Remove friend
    const removeBtn = e.target.closest(".js-remove");
    if (removeBtn) {
      await removeFriend(parseInt(removeBtn.dataset.fid, 10));
      return;
    }

    // ⚔ Défier cet ami — choix du mode, puis départ vers la page du mode
    const challengeBtn = e.target.closest(".js-challenge");
    if (challengeBtn) {
      e.stopPropagation();
      openChallengeModePicker(
        challengeBtn,
        challengeBtn.dataset.friendId,
        challengeBtn.dataset.pseudo
      );
      return;
    }

    // ── Messages : Accept challenge ───────────────────────
    const acceptChallenge = e.target.closest(".js-accept-challenge");
    if (acceptChallenge) {
      const mid = parseInt(acceptChallenge.dataset.mid);
      const mode = acceptChallenge.dataset.mode?.toLowerCase();
      const date = acceptChallenge.dataset.date;
      const score = parseInt(acceptChallenge.dataset.score);
      const senderId = parseInt(acceptChallenge.dataset.senderid);
      const challengeFilters = acceptChallenge.dataset.filters ?? "[]";
      const challengeTarget = acceptChallenge.dataset.target || null;
      // Dimension du défi (migration 037) : décide de la page d'arrivée
      // (`?expert=1`) et de la case de stockage.
      const challengeIsExpert = acceptChallenge.dataset.isexpert === "1";

      // Une case par dimension, mais UNE SEULE par dimension — accepter ici
      // l'écraserait silencieusement si un autre défi de la MÊME dimension est
      // en cours, le laissant bloqué en 'accepted' pour toujours côté serveur
      // (jamais résolu en beaten/expired, cf. DEV_CHANGELOG.md).
      const pending = getPendingActiveChallenge(challengeIsExpert);
      if (pending && pending.msgId !== mid) {
        if (typeof window.showToast === "function") {
          window.showToast(
            `${tf("challenge.already_active", "Finish your current challenge first.")} (${modeLabel(pending.mode) ?? pending.mode})`
          );
        }
        return;
      }

      acceptChallenge.disabled = true;
      // ── Rien n'est modifié tant qu'on ne sait pas qu'on peut aboutir ────────
      // Même correctif que js/challenge-notif.js : marquer « accepted » puis
      // écrire activeChallenge avant de savoir s'il existe une page cible et si
      // le serveur a bien enregistré laissait des défis bloqués « en cours »,
      // injouables et non annulables.
      const modeKey = normalizeModeKey(mode) ?? String(mode ?? "").toLowerCase();
      // `?expert=1` pour un défi Expert : sans lui le joueur atterrit en mode
      // normal, où sa partie ne résoudra jamais le défi (cases distinctes).
      const dest = modePageHref(modeKey, challengeIsExpert);
      if (!dest) {
        console.error(`[challenge] mode inconnu « ${mode} » → aucune page cible`);
        acceptChallenge.disabled = false;
        alert(tf("challenge.unknown_mode", "This challenge's mode is unavailable."));
        return;
      }

      const api = window._personadleApi;
      if (!api) {
        acceptChallenge.disabled = false;
        alert(tf("challenge.offline", "You need to be online to accept a challenge."));
        return;
      }

      // Défi Expert sur un mode que CE joueur n'a pas débloqué : refuser avant
      // d'écrire quoi que ce soit. Accepter le mènerait dans une impasse — la
      // porte Expert le renverrait en mode normal, où sa bannière (qui ne lit
      // que la dimension courante) ne verrait pas le défi : ni jouable, ni
      // abandonnable. La notification (js/challenge-notif.js) tenait déjà cette
      // garde ; ce chemin-ci, non — le même défi était donc acceptable ou pas
      // selon l'endroit d'où on cliquait.
      // Seul un refus FERME bloque : sur `unavailable` (réseau), on laisse
      // passer plutôt que d'empêcher un joueur légitime d'accepter.
      if (challengeIsExpert) {
        const status = await fetchExpertStatus();
        if (status.state === "ok" && status.modes?.[modeKey]?.unlocked === false) {
          acceptChallenge.disabled = false;
          alert(
            tf(
              "challenge.expert_locked",
              "Unlock this mode's Expert first to accept this challenge."
            )
          );
          return;
        }
      }

      try {
        await api.messages.updateStatus(mid, "accepted");
      } catch (err) {
        console.error("[challenge] acceptation refusée par le serveur", err);
        acceptChallenge.disabled = false;
        alert(tf("challenge.accept_failed", "Could not accept the challenge. Try again."));
        return;
      }

      installActiveChallenge({
        mid,
        modeKey,
        date,
        score,
        senderId,
        challengeFilters,
        challengeTarget,
        isExpert: challengeIsExpert,
      });

      // XP Social Link : challenge accepté. Un défi Expert rapporte davantage
      // (les deux joueurs ont dû débloquer le mode pour qu'il existe) — la
      // notification appliquait déjà ce barème, pas ce chemin-ci.
      if (senderId) {
        gainSocialLinkXp(senderId, challengeIsExpert ? "challenge_expert" : "challenge").catch(
          () => {}
        );
      }
      // `dest` a été résolu et validé avant toute écriture.
      window.location.href = dest;
      return;
    }

    // ── Messages : Reprendre un défi en cours ─────────────
    const resumeChallenge = e.target.closest(".js-resume-challenge");
    if (resumeChallenge) {
      const ds = resumeChallenge.dataset;
      const mid = parseInt(ds.mid, 10);
      const modeKey = normalizeModeKey(ds.mode) ?? String(ds.mode ?? "").toLowerCase();
      const isExpert = ds.isexpert === "1";
      const dest = modePageHref(modeKey, isExpert);
      if (!dest) {
        alert(tf("challenge.unknown_mode", "This challenge's mode is unavailable."));
        return;
      }

      // « Reprendre » ne faisait QUE rediriger : la page du mode ne joue le défi
      // que si la case locale `activeChallenge` existe, et elle n'existe que sur
      // l'appareil où le défi a été accepté. Depuis un autre appareil ou après
      // un cache vidé — précisément les cas que ce bouton devait couvrir — le
      // joueur retombait sur la partie du jour, sans un mot (signalé par Hamza
      // sur un défi « accepté » côté serveur seulement). Le message porte tout
      // ce qu'il faut : on reconstruit l'état local comme à l'acceptation, sans
      // repasser par le serveur (le statut y est déjà `accepted`).
      const local = readActiveChallenge(isExpert);
      if (local?.msgId !== mid) {
        const pending = getPendingActiveChallenge(isExpert);
        if (pending && pending.msgId !== mid) {
          if (typeof window.showToast === "function") {
            window.showToast(
              `${tf("challenge.already_active", "Finish your current challenge first.")} (${modeLabel(pending.mode) ?? pending.mode})`
            );
          }
          return;
        }
        installActiveChallenge({
          mid,
          modeKey,
          date: ds.date,
          score: parseInt(ds.score, 10),
          senderId: parseInt(ds.senderid, 10),
          challengeFilters: ds.filters ?? "[]",
          challengeTarget: ds.target || null,
          isExpert,
        });
      }
      window.location.href = dest;
      return;
    }

    // ── Messages : Abandonner un défi en cours ────────────
    const abandonChallenge = e.target.closest(".js-abandon-challenge");
    if (abandonChallenge) {
      const mid = parseInt(abandonChallenge.dataset.mid, 10);
      const isExpert = abandonChallenge.dataset.isexpert === "1";
      if (
        !window.confirm(
          tf("challenge.abandon_confirm", "Give up this challenge? It will not count as a loss.")
        )
      ) {
        return;
      }

      abandonChallenge.disabled = true;
      const api = window._personadleApi;
      try {
        // `read` et non `expired` : le joueur n'a pas tenté et manqué le défi,
        // il y renonce. Même distinction que le bandeau (js/challenge-banner.js)
        // — les confondre ferait croire à l'expéditeur qu'une partie a eu lieu.
        //
        // ATTENDU, jamais en fire-and-forget : purger le local avant la réponse
        // laisserait le défi `accepted` en base — donc toujours bloquant — avec
        // un client qui se croit libéré (même piège que performRecovery(),
        // CLAUDE.md §7).
        await api.messages.updateStatus(mid, "read");
      } catch {
        abandonChallenge.disabled = false;
        alert(tf("challenge.abandon_failed", "Could not give up the challenge. Try again."));
        return;
      }

      // L'état local n'existe peut-être pas (abandon depuis un autre appareil,
      // cache vidé) : on ne le défait que s'il correspond bien à CE défi, sinon
      // on effacerait un autre défi en cours de la même dimension.
      const local = readActiveChallenge(isExpert);
      if (local?.msgId === mid) releaseActiveChallenge(local);

      await loadMessages();
      if (typeof window.showToast === "function") {
        window.showToast(
          tf("challenge.abandoned", "Challenge given up. You can accept another one.")
        );
      }
      return;
    }

    // ── Messages : Mark read / Decline ────────────────────
    const markReadBtn = e.target.closest(".js-mark-read, .js-decline-msg");
    if (markReadBtn) {
      const mid = parseInt(markReadBtn.dataset.mid);
      await window._personadleApi?.messages.updateStatus(mid, "read").catch(() => {});
      await loadMessages();
      return;
    }

    // ── Messages : Delete individual ──────────────────────
    const deleteBtn = e.target.closest(".js-delete-msg");
    if (deleteBtn) {
      const mid = parseInt(deleteBtn.dataset.mid);
      await window._personadleApi?.messages.delete(mid).catch(() => {});
      deleteBtn.closest(".fr-msg")?.remove();
      const list = document.getElementById("messagesList");
      if (list && !list.querySelector(".fr-msg")) {
        list.innerHTML = `<p class="fr-empty">${tf("friends.msg_empty", "No messages yet.")}</p>`;
        document.getElementById("messagesSection")?.classList.add("hidden");
      }
      return;
    }
  });

  // ── Vider les messages résolus ────────────────────────
  document.getElementById("clearMsgsBtn")?.addEventListener("click", clearReadMessages);
}

// ─────────────────────────────────────────────────────────
// 10. POINT D'ENTRÉE
// ─────────────────────────────────────────────────────────

document.addEventListener("DOMContentLoaded", async () => {
  // Attendre i18n
  if (window.__i18nReady) await window.__i18nReady;

  if (window._authReady) await window._authReady;

  const connected = document.getElementById("friendsConnected");
  const guest = document.getElementById("friendsGuest");

  if (window._currentUser) {
    connected?.classList.remove("hidden");
    guest?.classList.add("hidden");

    attachListeners();
    setupTabs();

    // Amis et boîte en parallèle ; « Trouver » se charge à l'ouverture de son onglet.
    await Promise.all([loadFriends(), loadMessages()]);

    startPolling();
  } else {
    connected?.classList.add("hidden");
    guest?.classList.remove("hidden");

    // Serveur injoignable ≠ pas connecté. Afficher « Connectez-vous » à quelqu'un
    // dont la session est valide l'envoie se reconnecter en boucle sans que rien
    // ne débloque (bug signalé le 2026-08-15). On dit ce qui s'est réellement
    // passé, et on propose de réessayer.
    if (window._authUnavailable) _renderUnreachableState(guest);
  }
});

/**
 * Bascule la carte « non connecté » en carte « serveur injoignable ».
 * Réutilise le même bloc plutôt que d'en ajouter un second au HTML : seuls le
 * texte et l'action changent.
 */
function _renderUnreachableState(guest) {
  if (!guest) return;

  const t = (key, fallback) => {
    const r = window.i18n?.t?.(key);
    return r != null && r !== key ? r : fallback;
  };

  const icon = guest.querySelector(".fr-guest-icon");
  const texte = guest.querySelector('[data-i18n="friends.login_required"]');
  const lien = guest.querySelector("a.fr-btn");

  if (icon) icon.textContent = "📡";
  if (texte) {
    texte.setAttribute("data-i18n", "friends.server_unreachable");
    texte.textContent = t(
      "friends.server_unreachable",
      "Could not reach the server. Your session is probably still valid — try again."
    );
  }
  if (lien) {
    // Un bouton de rechargement, pas un lien vers la page de connexion : le joueur
    // est déjà connecté, l'envoyer se reconnecter ne réglerait rien.
    const bouton = document.createElement("button");
    bouton.className = lien.className;
    bouton.type = "button";
    bouton.setAttribute("data-i18n", "friends.retry");
    bouton.textContent = t("friends.retry", "Retry");
    bouton.addEventListener("click", () => window.location.reload());
    lien.replaceWith(bouton);
  }
}
