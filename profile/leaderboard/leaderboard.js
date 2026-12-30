/**
 * profile/leaderboard.js — Logique de la page classement PersonaDLE
 * ─────────────────────────────────────────────────────────────────
 *
 * Fonctionnalités :
 *   1. Filtres : mode (all/classic/emoji/…), période (ever/month/week/day),
 *      métrique (wins/winrate/streak/perfect/games)
 *   2. Chargement depuis GET /api/leaderboard avec les params actifs
 *   3. Rendu des lignes avec top 3 mis en avant
 *   4. Bandeau "Votre classement" si l'utilisateur est connecté
 *   5. Pagination (50 par page)
 *
 * Dépendances :
 *   - window._personadleApi  (injecté par api.js)
 *   - window._currentUser    (injecté par auth.js après initAuth())
 *   - window.__i18nReady     (injecté par i18n.js)
 */

import { deltaBadge, rankDelta, takeBaseline, viewKey } from "./rank_delta.js";

const PAGE_SIZE = 50;

// ─────────────────────────────────────────────────────────
// ÉTAT DES FILTRES
// ─────────────────────────────────────────────────────────

const filters = {
  mode: "all",
  period: "ever",
  metric: "wins",
  friendsOnly: false,
  // Dimension du classement (migration 045). L'Expert a le sien : autre pool de
  // tirage, autre barème, et un taux de victoire sans commune mesure — les
  // mélanger ne décrirait ni l'un ni l'autre.
  expert: false,
  // Parties comptées (2.4, lot 16) : "daily" | "all", ou null = défaut du serveur
  // (PERSONADLE_LEADERBOARD_DEFAULT_SCOPE). La réponse dit ce qui a été servi.
  counts: null,
  // Troisième dimension (2.3), et la seule qui change la NATURE de la ligne :
  // on n'y classe plus des joueurs mais des AMITIÉS. Mode, période et métrique
  // n'ont alors aucun sens — leurs groupes sont masqués.
  bonds: false,
  offset: 0,
};

// ─────────────────────────────────────────────────────────
// UTILITAIRES
// ─────────────────────────────────────────────────────────

function esc(str) {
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

function t(key) {
  const val = window.i18n?.t?.(key);
  return val != null && val !== key ? val : "";
}

/**
 * Nombre d'XP lisible, groupé par milliers selon la langue de la page. Une
 * amitié très active dépasse largement les 2 700 du rang 10, et « 18450 XP » ne
 * se lit plus. Même logique que `fmtXp()` dans js/social-link.js.
 */
/** t() avec variables et vrai repli (CLAUDE.md §5). */
function tv(key, fallback, vars) {
  const r = window.i18n?.t?.(key, vars);
  return r != null && r !== key ? r : fallback;
}

/** Référence des rangs de la dernière visite pour la vue affichée (rank_delta.js). */
let _baseline = null;

/** Pastille ▲▼ d'une entrée, ou chaîne vide. */
function deltaFor(entry) {
  return deltaBadge(rankDelta(_baseline, entry.user_id, entry.rank), tv);
}

function fmtXp(n) {
  const v = Number(n) || 0;
  try {
    return v.toLocaleString(document.documentElement.lang || "en");
  } catch {
    return String(v);
  }
}

/** Formate la valeur de score selon la métrique courante. */
function formatScore(entry) {
  switch (filters.metric) {
    case "winrate":
      return `${entry.score ?? 0}%`;
    case "streak":
      return `🔥 ${entry.score ?? 0}`;
    default:
      return String(entry.score ?? 0);
  }
}

/** « 674 parties » — sous-titre d'une ligne, localisé (c'était "games" en dur). */
function gamesLabel(n) {
  const raw = t("leaderboard.games_count");
  return raw && raw !== "leaderboard.games_count"
    ? raw.replace("{{count}}", n)
    : `${n} game${n > 1 ? "s" : ""}`;
}

/** Label de la métrique courante (pour la sous-info). */
function metricLabel() {
  const labels = {
    wins: t("leaderboard.metric_wins") || "wins",
    winrate: t("leaderboard.metric_winrate") || "win rate",
    streak: t("leaderboard.metric_streak") || "best streak",
    perfect: t("leaderboard.metric_perfect") || "perfect wins",
    games: t("leaderboard.metric_games") || "games",
  };
  return labels[filters.metric] ?? filters.metric;
}

/** Renders the active filter summary banner below the filter card. */
function renderFilterNote() {
  const el = document.getElementById("lbFilterNote");
  if (!el) return;

  // En mode Amitiés, mode / période / métrique ne s'appliquent pas : les
  // rappeler ici laisserait croire l'inverse. On dit plutôt ce que le classement
  // range, et sur quoi il départage.
  if (filters.bonds) {
    const scope = filters.friendsOnly
      ? `<span class="lb-fn-sep">·</span><span class="lb-fn-chip lb-fn-chip--friends">👥 ${esc(t("leaderboard.scope_friends") || "Friends")}</span>`
      : "";
    el.innerHTML = `
      <span class="lb-fn-chips">
        <span class="lb-fn-chip lb-fn-chip--bonds">${esc(t("leaderboard.dimension_bonds") || "🤝 Social Link")}</span>
        ${scope}
      </span>
      <span class="lb-fn-note">${esc(
        t("leaderboard.bonds_note") ||
          "Friendships ranked by Social Link XP. Rank stops at 10 — the XP doesn't."
      )}</span>`;
    return;
  }

  const modeLabels = {
    all: t("leaderboard.filter_all_modes") || "All modes",
    classic: "Classic",
    emoji: "Emoji",
    silhouette: "Silhouette",
    alloutattack: "All-Out Attack",
    personae: "Personae",
    music: "Music",
  };
  const periodLabels = {
    ever: t("leaderboard.period_ever") || "All time",
    month: t("leaderboard.period_month") || "This month",
    week: t("leaderboard.period_week") || "This week",
    day: t("leaderboard.period_day") || "Today",
  };
  const metricLabels = {
    wins: t("leaderboard.metric_wins") || "Wins",
    winrate: t("leaderboard.metric_winrate") || "Win rate",
    streak: t("leaderboard.metric_streak") || "Best streak",
    perfect: t("leaderboard.metric_perfect") || "Perfect",
    games: t("leaderboard.metric_games") || "Games",
  };

  const mode = esc(modeLabels[filters.mode] ?? filters.mode);
  const period = esc(periodLabels[filters.period] ?? filters.period);
  const metric = esc(metricLabels[filters.metric] ?? filters.metric);
  const note = esc(t("leaderboard.filter_note") || "Opus filters are not factored in.");

  const friendsChip = filters.friendsOnly
    ? `<span class="lb-fn-sep">·</span><span class="lb-fn-chip lb-fn-chip--friends">👥 ${esc(t("leaderboard.scope_friends") || "Friends")}</span>`
    : "";

  // La pastille Expert est collée au mode qu'elle qualifie, en tête : « Classique »
  // et « Classique Expert » sont deux classements, pas deux affichages du même.
  const expertChip = filters.expert
    ? `<span class="lb-fn-chip lb-fn-chip--expert">${esc(t("leaderboard.dimension_expert") || "⚡ Expert")}</span><span class="lb-fn-sep">·</span>`
    : "";

  // Expert + « meilleure série » ne renvoie rien, et c'est voulu : une série se
  // compte en jours consécutifs, or l'Expert n'est pas un rendez-vous quotidien
  // (cf. api/lib/leaderboard_metrics.php). Sans cette phrase, le joueur voit une
  // page vide et conclut à une panne — c'est le même réflexe que le texte qui
  // explique pourquoi la liste d'amis est plus courte en défi Expert.
  // Ce que « parties du jour » veut dire, une fois : sans ça, un joueur qui
  // rejoue beaucoup se demande pourquoi son total a fondu (2.4, lot 16).
  const countsNote =
    filters.counts === "all"
      ? t("leaderboard.counts_all_note") || "Every game counts, replays included."
      : t("leaderboard.counts_daily_note") ||
        "Only the first game of each mode, each day, counts — replaying doesn't climb.";
  const streakNote =
    filters.expert && filters.metric === "streak"
      ? esc(
          t("leaderboard.expert_no_streak") ||
            "Best streak has no Expert ranking: a streak counts consecutive days, and Expert is not a daily run."
        )
      : `${esc(countsNote)} ${note}`;

  el.innerHTML = `
    <span class="lb-fn-chips">
      ${expertChip}
      <span class="lb-fn-chip">${mode}</span>
      <span class="lb-fn-sep">·</span>
      <span class="lb-fn-chip">${period}</span>
      <span class="lb-fn-sep">·</span>
      <span class="lb-fn-chip">${metric}</span>
      ${friendsChip}
    </span>
    <span class="lb-fn-note">${streakNote}</span>
  `;
}

// ─────────────────────────────────────────────────────────
// RENDU
// ─────────────────────────────────────────────────────────

/** Normalise les chemins avatar stockés en DB (relatifs à profile/) pour ce dossier (profile/leaderboard/). */
function avatarSrc(avatarData) {
  if (!avatarData) return "../../img/default_avatar.png";
  if (avatarData.startsWith("data:")) return avatarData;
  if (avatarData.startsWith("../img/")) return "../" + avatarData; // ../../img/
  if (avatarData.startsWith("./img/")) return "../../img/" + avatarData.slice(6);
  return avatarData;
}

/**
 * Rend le podium (3 premiers), affiché seulement sur la première page.
 *
 * Refonte 2026-09-16 (demande Hamza : « refais le style de la page ranking »,
 * la page Amis servant de référence) : les trois premiers étaient trois lignes
 * identiques aux autres, avec juste une médaille en emoji. Ils ont maintenant
 * leur estrade — 1ᵉʳ au centre et plus haut, comme sur un vrai podium.
 *
 * @param {Array<Object>} top  1 à 3 entrées, déjà triées
 * @param {number|null} myId
 */
function renderPodium(top, myId) {
  // Ordre visuel : 2 — 1 — 3 (le CSS remet 1,2,3 en colonne sur mobile)
  const order = [top[1], top[0], top[2]].filter(Boolean);
  const medals = { 1: "🥇", 2: "🥈", 3: "🥉" };

  return `
    <div class="lb-podium">
      ${order
        .map((entry) => {
          const rank = entry.rank ?? top.indexOf(entry) + 1;
          const isMe = myId && entry.user_id === myId;
          const href = isMe ? "../profile.html" : `../profile.html?view=${esc(entry.friend_code)}`;
          const border = entry.avatar_border_color
            ? `style="border-color:${esc(entry.avatar_border_color)}"`
            : "";
          return `
            <a class="lb-podium-card lb-podium-card--${rank}${isMe ? " lb-podium-card--me" : ""}"
               href="${href}" title="${esc(t("friends.view_profile") || "View profile")}">
              <span class="lb-podium-medal" aria-hidden="true">${medals[rank] ?? rank}</span>
              <img class="lb-podium-avatar"
                   src="${esc(avatarSrc(entry.avatar_data))}"
                   alt="${esc(entry.pseudo)}"
                   loading="lazy" ${border}
                   onerror="this.src='../../img/default_avatar.png'">
              <span class="lb-podium-name">${esc(entry.pseudo)}${deltaFor({ ...entry, rank })}</span>
              <span class="lb-podium-score">${esc(formatScore(entry))}</span>
              <span class="lb-podium-sub">${
                entry.total_games ? esc(gamesLabel(entry.total_games)) : esc(metricLabel())
              }</span>
            </a>`;
        })
        .join("")}
    </div>`;
}

/**
 * Rend une ligne du classement.
 * @param {{ rank, user_id, pseudo, friend_code, avatar_data, score }} entry
 * @param {number|null} myId - ID de l'utilisateur connecté (pour mise en avant)
 */
function renderRow(entry, myId) {
  const rank = entry.rank ?? filters.offset + 1;
  const isMe = myId && entry.user_id === myId;
  // Le podium prend les médailles quand il est affiché ; une ligne de top 3 en
  // garde une (classement amis à deux joueurs, page 2 d'une recherche…).
  const rankEmoji = rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : String(rank);
  const href = isMe ? "../profile.html" : `../profile.html?view=${esc(entry.friend_code)}`;
  const borderStyle = entry.avatar_border_color
    ? `style="border-color:${esc(entry.avatar_border_color)}"`
    : "";

  return `
    <a class="lb-row lb-row--${rank <= 3 ? rank : "n"} ${isMe ? "lb-row--me" : ""}"
       href="${href}"
       title="${t("friends.view_profile") || "View profile"}">
      <span class="lb-rank">${rankEmoji}</span>
      <img class="lb-avatar"
           src="${esc(avatarSrc(entry.avatar_data))}"
           alt="${esc(entry.pseudo)}"
           loading="lazy"
           ${borderStyle}
           onerror="this.src='../../img/default_avatar.png'">
      <div class="lb-info">
        <div class="lb-pseudo">${esc(entry.pseudo)}${deltaFor({ ...entry, rank })}</div>
        <div class="lb-sub">${
          entry.total_games ? esc(gamesLabel(entry.total_games)) : esc(metricLabel())
        }</div>
      </div>
      <span class="lb-score">${esc(formatScore(entry))}</span>
      <span class="lb-profile-link">→</span>
    </a>
  `;
}

/** Met à jour le bandeau "Mon classement". */
function renderMyRank(myRank) {
  const banner = document.getElementById("myRankBanner");
  if (!banner) return;

  if (!myRank || !myRank.rank) {
    banner.classList.add("hidden");
    return;
  }

  const myId = window._currentUser?.id ?? null;
  banner.innerHTML = `
    <span class="lb-my-rank__rank">#${myRank.rank}</span>
    <span class="lb-my-rank__text">${t("leaderboard.your_rank") || "Your rank"} — <strong>${esc(formatScore(myRank))}</strong> ${metricLabel()}${deltaFor({ user_id: myId, rank: myRank.rank })}</span>
  `;
  banner.classList.remove("hidden");

  // « Ta place » reste épinglée en haut de la liste (2.4, lot 15). Si ta ligne est
  // sur cette page, la toucher t'y ramène.
  const mine = document.querySelector("#leaderboardBody .lb-row--me, #leaderboardBody .lb-podium-card--me");
  banner.classList.toggle("lb-my-rank--jump", !!mine);
  banner.onclick = mine
    ? () => {
        mine.scrollIntoView({ behavior: "smooth", block: "center" });
        mine.classList.remove("lb-flash");
        void mine.offsetWidth; // relance l'animation
        mine.classList.add("lb-flash");
      }
    : null;
  if (mine) {
    banner.setAttribute("role", "button");
    banner.tabIndex = 0;
    banner.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        banner.onclick?.();
      }
    };
  } else {
    banner.removeAttribute("role");
    banner.removeAttribute("tabindex");
    banner.onkeydown = null;
  }
}

/** Affiche le corps du leaderboard. */
/**
 * Podium des trois plus fortes amitiés — même forme que celui des joueurs
 * (2 — 1 — 3, la première marche plus haute), mais avec DEUX visages par carte.
 *
 * Écrit à part de `renderPodium()` plutôt que paramétré, pour la même raison que
 * `renderBonds()` : une carte d'amitié n'a pas le même contenu (deux avatars,
 * deux pseudos, le lien au centre). Fondre les deux aurait demandé des branches
 * dans chaque ligne de la fonction.
 */
function renderBondsPodium(top, myId) {
  // Ordre visuel 2 — 1 — 3 ; le CSS remet 1,2,3 en colonne sur mobile.
  const ordre = [top[1], top[0], top[2]].filter(Boolean);
  const medailles = { 1: "🥇", 2: "🥈", 3: "🥉" };

  return `
    <div class="lb-podium lb-podium--bonds">
      ${ordre
        .map((e) => {
          const rang = e.rank ?? top.indexOf(e) + 1;
          const mien = myId && (e.a.user_id === myId || e.b.user_id === myId);
          const visage = (u) => `
            <img class="lb-podium-avatar lb-bond-podium-avatar"
                 src="${esc(avatarSrc(u.avatar_data))}"
                 alt="${esc(u.pseudo)}"
                 loading="lazy"
                 style="border-color:${esc(u.avatar_border_color || "#ffffff")}"
                 onerror="this.src='../../img/default_avatar.png'">`;

          return `
            <div class="lb-podium-card lb-podium-card--${rang}${mien ? " lb-podium-card--me" : ""}">
              <span class="lb-podium-medal" aria-hidden="true">${medailles[rang] ?? rang}</span>
              <div class="lb-bond-podium-faces">
                ${visage(e.a)}
                <span class="lb-bond-podium-heart" aria-hidden="true">${e.sl_rank >= 10 ? "💛" : "❤️"}</span>
                ${visage(e.b)}
              </div>
              <span class="lb-podium-name lb-bond-podium-names">${esc(e.a.pseudo)} &amp; ${esc(e.b.pseudo)}</span>
              <span class="lb-podium-score">${fmtXp(e.xp)} XP</span>
              <span class="lb-podium-sub">${esc(
                (t("leaderboard.bonds_rank") || "Rank {{n}}").replace("{{n}}", e.sl_rank)
              )}</span>
            </div>`;
        })
        .join("")}
    </div>`;
}

/**
 * Classement des AMITIÉS : une ligne = un lien entre deux joueurs.
 *
 * Volontairement séparé de `renderLeaderboard()` plutôt que paramétré : la ligne
 * n'a ni la même structure (deux avatars, deux pseudos), ni le même sens (un
 * rang y décrit une relation, pas une performance). Fondre les deux dans une
 * fonction à branches aurait rendu les deux illisibles.
 *
 * Pas de podium : un top 3 en marches vient récompenser des individus, et ce
 * classement-ci n'en récompense aucun.
 */
function renderBonds(data) {
  _baseline = null; // un rang d'amitié ne se compare pas à un rang de joueur
  const body = document.getElementById("leaderboardBody");
  const myId = window._currentUser?.id ?? null;
  const entries = data.entries ?? [];

  if (!entries.length) {
    const texte = filters.friendsOnly
      ? t("leaderboard.bonds_none_mine") || "You don't have a Social Link with any XP yet."
      : t("leaderboard.bonds_none") || "No Social Link has earned XP yet.";
    body.innerHTML = `
      <div class="lb-empty">
        <span class="lb-empty__icon">🤝</span>
        <p class="lb-empty__text">${esc(texte)}</p>
      </div>`;
    renderMyRank(null);
    return;
  }

  const medailles = { 1: "🥇", 2: "🥈", 3: "🥉" };

  // Podium sur la première page, dès qu'il y a un vrai top 3 — comme les autres
  // classements. Je l'avais d'abord écarté en me disant qu'un podium récompense
  // des individus ; le retour de Hamza a tranché, et il a raison : l'écart de
  // traitement se voyait immédiatement, et une amitié au sommet mérite la même
  // mise en avant qu'un joueur.
  const podium = filters.offset === 0 && entries.length >= 3;

  body.innerHTML =
    (podium
      ? renderBondsPodium(entries.slice(0, 3), myId) +
        `<div class="lb-podium-divider"><span>${esc(t("leaderboard.others") || "Others")}</span></div>`
      : "") +
    (podium ? entries.slice(3) : entries)
    .map((e) => {
      // « me concerne » : le lien est mis en avant si j'en suis l'un des deux
      // côtés, exactement comme une ligne de classement normale l'est pour moi.
      const mien = myId && (e.a.user_id === myId || e.b.user_id === myId);
      const cote = (u) => `
        <div class="lb-bond-side">
          <img class="lb-bond-avatar"
               src="${esc(avatarSrc(u.avatar_data))}"
               alt="${esc(u.pseudo)}"
               loading="lazy"
               style="border-color:${esc(u.avatar_border_color || "#ffffff")}"
               onerror="this.src='../../img/default_avatar.png'">
          <span class="lb-bond-name">${esc(u.pseudo)}</span>
        </div>`;

      return `
        <div class="lb-row lb-bond-row${mien ? " lb-row--me" : ""}">
          <span class="lb-rank">${medailles[e.rank] ?? e.rank}</span>
          ${cote(e.a)}
          <span class="lb-bond-link" aria-hidden="true">
            <span class="lb-bond-heart">${e.sl_rank >= 10 ? "💛" : "❤️"}</span>
            <span class="lb-bond-rank">${esc(
              (t("leaderboard.bonds_rank") || "Rank {{n}}").replace("{{n}}", e.sl_rank)
            )}</span>
          </span>
          ${cote(e.b)}
          <span class="lb-bond-xp">${fmtXp(e.xp)} XP</span>
        </div>`;
    })
    .join("");

  renderMyRank(data.my_rank ?? null);
}

function renderLeaderboard(data) {
  const body = document.getElementById("leaderboardBody");
  const myId = window._currentUser?.id ?? null;
  const entries = data.entries ?? [];

  if (!entries.length) {
    const emptyText = filters.friendsOnly
      ? t("leaderboard.no_friends") || "None of your friends appear in this ranking yet."
      : t("leaderboard.no_entries") || "No entries for this period.";
    const emptySub = filters.friendsOnly
      ? ""
      : `<p class="lb-empty__sub">${t("leaderboard.no_entries_sub") || "Play some games to appear here!"}</p>`;
    body.innerHTML = `
      <div class="lb-empty">
        <span class="lb-empty__icon">${filters.friendsOnly ? "👥" : "📊"}</span>
        <p class="lb-empty__text">${emptyText}</p>
        ${emptySub}
      </div>`;
    renderMyRank(null);
    return;
  }

  // ▲▼ depuis la dernière visite (rank_delta.js) : la référence est lue AVANT le
  // rendu, et remplacée seulement depuis la première page.
  const rows = entries.map((e, i) => ({ user_id: e.user_id, rank: e.rank ?? filters.offset + i + 1 }));
  if (myId && data.my_rank?.rank) rows.push({ user_id: myId, rank: data.my_rank.rank });
  _baseline = takeBaseline(viewKey(filters), rows, { write: filters.offset === 0 });

  // Podium sur la première page seulement, et seulement s'il y a un vrai top 3.
  const podium = filters.offset === 0 && entries.length >= 3;
  let html = podium ? renderPodium(entries.slice(0, 3), myId) : "";
  if (podium) {
    html += `<div class="lb-podium-divider"><span>${esc(
      t("leaderboard.others") || "Others"
    )}</span></div>`;
  }
  (podium ? entries.slice(3) : entries).forEach((entry) => {
    html += renderRow(entry, myId);
  });

  body.innerHTML = html;

  // Bandeau perso
  renderMyRank(data.my_rank ?? null);
}

/** Met à jour la pagination. */
function renderPagination(total) {
  const paginationEl = document.getElementById("lbPagination");
  const pageInfoEl = document.getElementById("lbPageInfo");
  const prevBtn = document.getElementById("lbPrevBtn");
  const nextBtn = document.getElementById("lbNextBtn");

  if (total <= PAGE_SIZE) {
    paginationEl?.classList.add("hidden");
    return;
  }

  paginationEl?.classList.remove("hidden");

  const currentPage = Math.floor(filters.offset / PAGE_SIZE) + 1;
  const totalPages = Math.ceil(total / PAGE_SIZE);

  if (pageInfoEl) {
    pageInfoEl.textContent = `${currentPage} / ${totalPages}`;
  }

  if (prevBtn) prevBtn.disabled = filters.offset === 0;
  if (nextBtn) nextBtn.disabled = filters.offset + PAGE_SIZE >= total;
}

// ─────────────────────────────────────────────────────────
// CHARGEMENT
// ─────────────────────────────────────────────────────────

/** Numéro de la dernière demande : une réponse dépassée par un autre clic est ignorée. */
let _request = 0;

async function loadLeaderboard() {
  const request = ++_request;
  const api = window._personadleApi;
  const body = document.getElementById("leaderboardBody");

  if (filters.friendsOnly && !window._currentUser) {
    renderFilterNote();
    if (body)
      body.innerHTML = `
      <div class="lb-empty">
        <span class="lb-empty__icon">🔒</span>
        <p class="lb-empty__text">${t("leaderboard.login_for_friends") || "Log in to see your friends leaderboard."}</p>
      </div>`;
    document.getElementById("myRankBanner")?.classList.add("hidden");
    document.getElementById("lbPagination")?.classList.add("hidden");
    return;
  }

  if (!api) {
    if (body)
      body.innerHTML = `<p class="lb-loading">${t("ui.offline") || "Offline — leaderboard unavailable."}</p>`;
    return;
  }

  if (body) body.innerHTML = `<p class="lb-loading">${t("ui.loading") || "Loading…"}</p>`;
  renderFilterNote();

  try {
    const data = await api.leaderboard.get({
      mode: filters.mode,
      period: filters.period,
      metric: filters.metric,
      limit: PAGE_SIZE,
      offset: filters.offset,
      friends_only: filters.friendsOnly ? 1 : 0,
      expert: filters.expert ? 1 : 0,
      ...(filters.counts ? { scope: filters.counts } : {}),
      ...(filters.bonds ? { view: "bonds" } : {}),
    });

    if (request !== _request) return;

    // La pastille suit la vue réellement servie (défaut du serveur compris).
    if (!filters.bonds && data.scope) {
      const countsGroup = document.getElementById("countsFilter");
      if (countsGroup) activatePill(countsGroup, data.scope);
      if (filters.counts !== data.scope) {
        filters.counts = data.scope;
        renderFilterNote();
      }
    }

    if (filters.bonds) {
      renderBonds(data);
      renderPagination(data.total ?? 0);
    } else {
      renderLeaderboard(data);
      renderPagination(data.count ?? 0);
    }
  } catch (err) {
    if (request !== _request) return;
    if (body) {
      const msg =
        err.status === 0
          ? t("ui.offline") || "Offline — leaderboard unavailable."
          : t("leaderboard.error") || "Could not load leaderboard.";
      body.innerHTML = `
        <div class="lb-empty">
          <span class="lb-empty__icon">⚠️</span>
          <p class="lb-empty__text">${msg}</p>
        </div>`;
    }
  }
}

// ─────────────────────────────────────────────────────────
// FILTRES — GESTION DES PILLS
// ─────────────────────────────────────────────────────────

/**
 * Active une pill dans un groupe et met à jour le filtre correspondant.
 * @param {HTMLElement} groupEl - Conteneur des pills
 * @param {string} value        - Valeur sélectionnée
 */
function activatePill(groupEl, value) {
  groupEl.querySelectorAll(".lb-pill").forEach((pill) => {
    pill.classList.toggle("active", pill.dataset.value === value);
  });
}

/** Attache les listeners sur les groupes de filtres. */
function attachFilterListeners() {
  const modeGroup = document.getElementById("modeFilter");
  const periodGroup = document.getElementById("periodFilter");
  const metricGroup = document.getElementById("metricFilter");

  modeGroup?.addEventListener("click", (e) => {
    const pill = e.target.closest(".lb-pill");
    if (!pill) return;
    filters.mode = pill.dataset.value;
    filters.offset = 0;
    activatePill(modeGroup, filters.mode);
    loadLeaderboard();
  });

  periodGroup?.addEventListener("click", (e) => {
    const pill = e.target.closest(".lb-pill");
    if (!pill) return;
    filters.period = pill.dataset.value;
    filters.offset = 0;
    activatePill(periodGroup, filters.period);
    loadLeaderboard();
  });

  metricGroup?.addEventListener("click", (e) => {
    const pill = e.target.closest(".lb-pill");
    if (!pill) return;
    filters.metric = pill.dataset.value;
    filters.offset = 0;
    activatePill(metricGroup, filters.metric);
    loadLeaderboard();
  });

  const dimensionGroup = document.getElementById("dimensionFilter");
  dimensionGroup?.addEventListener("click", (e) => {
    const pill = e.target.closest(".lb-pill");
    if (!pill) return;
    filters.expert = pill.dataset.value === "expert";
    filters.bonds = pill.dataset.value === "bonds";
    filters.offset = 0;
    activatePill(dimensionGroup, pill.dataset.value);
    // La carte des filtres prend l'ambiance Expert : l'écart de contexte doit se
    // voir sans relire la pastille, comme pour les défis Expert.
    document
      .querySelector(".lb-filters-card")
      ?.classList.toggle("lb-filters-card--expert", filters.expert);
    // Les filtres sans objet pour les amitiés sont MASQUÉS, pas désactivés : un
    // groupe grisé laisse croire qu'il s'appliquera peut-être.
    for (const id of ["modeFilter", "periodFilter", "metricFilter", "countsFilter"]) {
      document.getElementById(id)?.closest(".lb-filter-group")?.classList.toggle("hidden", filters.bonds);
    }
    loadLeaderboard();
  });

  const countsGroup = document.getElementById("countsFilter");
  countsGroup?.addEventListener("click", (e) => {
    const pill = e.target.closest(".lb-pill");
    if (!pill) return;
    filters.counts = pill.dataset.value;
    filters.offset = 0;
    activatePill(countsGroup, filters.counts);
    loadLeaderboard();
  });

  document.getElementById("scopeFilter")?.addEventListener("click", (e) => {
    const pill = e.target.closest(".lb-pill");
    if (!pill) return;
    filters.friendsOnly = pill.dataset.value === "friends";
    filters.offset = 0;
    activatePill(document.getElementById("scopeFilter"), pill.dataset.value);
    loadLeaderboard();
  });

  // Pagination
  document.getElementById("lbPrevBtn")?.addEventListener("click", () => {
    if (filters.offset === 0) return;
    filters.offset = Math.max(0, filters.offset - PAGE_SIZE);
    loadLeaderboard();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  document.getElementById("lbNextBtn")?.addEventListener("click", () => {
    filters.offset += PAGE_SIZE;
    loadLeaderboard();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}

// ─────────────────────────────────────────────────────────
// POINT D'ENTRÉE
// ─────────────────────────────────────────────────────────

document.addEventListener("DOMContentLoaded", async () => {
  if (window.__i18nReady) await window.__i18nReady;

  attachFilterListeners();
  loadLeaderboard(); // calls renderFilterNote() internally
});
