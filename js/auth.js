/**
 * js/auth.js — Gestion de l'authentification côté frontend
 * ─────────────────────────────────────────────────────────────────────────────
 * Ce module orchestre :
 *   1. La restauration de session au chargement de page (GET /api/auth/me)
 *   2. L'ouverture/fermeture des modales Login & Register
 *   3. La soumission des formulaires login/register (appels api.auth.*)
 *   4. La migration automatique du localStorage vers le compte cloud
 *      (appelée une seule fois juste après l'inscription)
 *   5. La déconnexion
 *   6. La sync des sessions en attente après connexion
 *   7. Le push du profil local vers le cloud à chaque chargement de page
 *      (_syncLocalProfileToCloud(), appelée depuis initAuth())
 *
 * POURQUOI UN MODULE SÉPARÉ
 * ─────────────────────────────────────────────────────────────────────────────
 * L'UI auth est présente dans profile.html et potentiellement dans d'autres
 * pages. Centraliser la logique ici évite la duplication et facilite
 * l'ajout futur d'autres pages nécessitant l'auth.
 *
 * ÉTAT GLOBAL
 * ─────────────────────────────────────────────────────────────────────────────
 * window._currentUser : null | { id, email, pseudo, lang, friend_code, ... }
 *   Initialisé par initAuth() au chargement.
 *   Mis à jour après login/register/logout.
 *   Les autres modules peuvent lire window._currentUser pour savoir si
 *   l'utilisateur est connecté sans refaire d'appel réseau.
 *
 * UTILISATION
 * ─────────────────────────────────────────────────────────────────────────────
 *   import { initAuth } from '../js/auth.js';
 *   await initAuth();
 *   // Ensuite : window._currentUser est défini
 */

import { api, ApiError } from "./api.js";
import { applySiteNotices } from "./site_notices.js";
import { openModal, closeModal } from "./modal.js";
import { claimDayState, clearAccountLocalState, ownsQueuedEntry } from "./gameCore.js";

// syncPending() (js/api.js) ne peut pas importer gameCore.js (cycle gameCore ↔ api,
// cf. CLAUDE.md §4) : on lui passe le filtre de propriétaire par le même pont
// window.* que _personadleApi.
window._personadleOwnsQueuedEntry = ownsQueuedEntry;

// ─────────────────────────────────────────────────────────────────────────────
// ÉTAT
// ─────────────────────────────────────────────────────────────────────────────

/** Utilisateur connecté, ou null si anonyme. Lecture seule depuis l'extérieur. */
window._currentUser = null;

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS UI
// ─────────────────────────────────────────────────────────────────────────────

/** Affiche un message d'erreur dans un élément <p> dédié et le rend visible. */
function showAuthError(el, msg) {
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
}

/** Cache un message d'erreur. */
function hideAuthError(el) {
  if (!el) return;
  el.textContent = "";
  el.classList.add("hidden");
}

/** Traduit une clé i18n avec un vrai fallback (window.i18n.t renvoie la clé brute si absente). */
function _t(key, fallback) {
  const r = window.i18n?.t?.(key);
  return r != null && r !== key ? r : fallback;
}

// Le backend (toujours en anglais) renvoie un jeu fini de messages d'erreur —
// on les mappe vers leurs traductions plutôt que d'afficher le texte brut.
// Voir api/auth/login.php et api/auth/register.php pour la liste exhaustive.
const LOGIN_ERROR_MAP = {
  "Email (or username) and password are required": () =>
    _t("auth.error_missing_fields", "Email (or username) and password are required."),
  "Invalid email or password": () =>
    _t("auth.error_wrong_credentials", "Incorrect email or password."),
  "Account banned. Contact support if you think this is an error.": () =>
    _t("auth.error_banned", "Account banned. Contact support if you think this is an error."),
};

/**
 * Message de ban complet (migration 042) : la raison donnée par l'admin et
 * l'échéance, quand le serveur les renvoie (`code: "banned"`).
 * @param {ApiError} err
 * @returns {string|null} null si ce n'est pas un ban détaillé
 */
export function resolveBanMessage(err) {
  const d = err?.data;
  if (!d || d.code !== "banned") return null;
  const parts = [];
  if (d.until) {
    let when = d.until;
    try {
      when = new Intl.DateTimeFormat(window.i18n?.getCurrentLang?.() ?? "en", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(String(d.until).replace(" ", "T") + "Z"));
    } catch {
      /* format brut */
    }
    parts.push(
      _t("auth.banned_until", "Account suspended until {{date}}.", { date: when }).replace(
        "{{date}}",
        when
      )
    );
  } else {
    parts.push(_t("auth.banned_permanent", "Account banned."));
  }
  if (d.reason)
    parts.push(
      _t("auth.banned_reason", "Reason: {{reason}}", { reason: d.reason }).replace(
        "{{reason}}",
        d.reason
      )
    );
  return parts.join(" ");
}

const REGISTER_ERROR_MAP = {
  "Invalid email address": () =>
    _t("auth.error_invalid_email", "Please enter a valid email address."),
  "Username must be between 3 and 50 characters": () =>
    _t("auth.error_pseudo_length", "Username must be between 3 and 50 characters."),
  "Username can only contain letters, numbers, hyphens, dots and underscores": () =>
    _t(
      "auth.error_pseudo_chars",
      "Username can only contain letters, numbers, hyphens, dots and underscores."
    ),
  "Password must be at least 8 characters": () =>
    _t("auth.error_password_length", "Password must be at least 8 characters."),
  "This password is too common — please choose a less predictable one": () =>
    _t(
      "auth.error_password_common",
      "This password is too common — please choose a less predictable one."
    ),
  "This email is already registered": () =>
    _t("auth.error_email_taken", "This email is already in use."),
  "This username is already taken": () =>
    _t("auth.error_pseudo_taken", "This username is already taken."),
  "Registration failed — please try again": () =>
    _t("auth.error_generic", "An error occurred. Please try again."),
};

/**
 * Résout le message d'erreur à afficher pour un échec de connexion.
 * Mappe les messages backend connus (toujours en anglais) vers leur
 * traduction ; retombe sur le message brut puis sur un message générique.
 * @param {string} [message] - err.message d'une ApiError (voir js/api.js)
 */
export function resolveLoginError(message) {
  return LOGIN_ERROR_MAP[message]?.() || message || _t("auth.error_generic", "Login failed");
}

/**
 * Idem pour un échec d'inscription. Voir resolveLoginError().
 * @param {string} [message]
 */
export function resolveRegisterError(message) {
  return (
    REGISTER_ERROR_MAP[message]?.() || message || _t("auth.error_generic", "Registration failed")
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MISE À JOUR DE L'UI selon l'état de connexion
// ─────────────────────────────────────────────────────────────────────────────

// Un autre compte s'est connecté dans un autre onglet (la connexion n'existe que sur la page
// Profil) : la partie restée ouverte ici est celle du compte précédent, et compterait pour lui.
window.addEventListener("storage", (e) => {
  const switched = e.key === "dayStateOwner" && e.oldValue && e.oldValue !== e.newValue;
  if (switched && document.getElementById("guessButton")) window.location.reload();
});

/**
 * Met à jour les éléments de la page qui dépendent de l'état connecté/déconnecté.
 *
 * Convention : les éléments avec [data-auth="connected"] sont visibles si connecté,
 * ceux avec [data-auth="anonymous"] sont visibles si déconnecté.
 *
 * @param {object|null} user
 * @param {boolean} [authoritative=true] - false quand le serveur n'a PAS pu être
 *   joint : on affiche l'UI anonyme faute de mieux, mais sans toucher au seed du
 *   joueur. Purger `playerUserId` sur un simple blip réseau changerait sa cible
 *   du jour (getPlayerSeedId() retomberait sur anonPlayerId) — le puzzle du jour
 *   se mettrait à changer tout seul.
 * @param {{key: string, cluster: string}|null} [pusherConfig=null] - Identifiants
 *   publics Pusher renvoyés par GET /api/auth/me, consommés par
 *   js/notifications.js pour s'abonner au canal temps réel de l'utilisateur.
 */
export function updateAuthUI(user, authoritative = true, pusherConfig = null) {
  window._currentUser = user;
  if (pusherConfig) {
    window._pusherKey = pusherConfig.key;
    window._pusherCluster = pusherConfig.cluster;
  }

  // Sync the player seed ID used by getDailyTarget() in gameCore.js.
  // Logged-in  → use numeric user_id (consistent across devices/sessions)
  // Logged-out → remove user_id; getPlayerSeedId() will fall back to anonPlayerId
  if (user) {
    localStorage.setItem("playerUserId", String(user.id));
    claimDayState(user.id);
  } else if (authoritative) {
    localStorage.removeItem("playerUserId");
  }

  // Afficher/masquer les zones selon l'état
  document.querySelectorAll('[data-auth="connected"]').forEach((el) => {
    el.style.display = user ? "" : "none";
  });
  document.querySelectorAll('[data-auth="anonymous"]').forEach((el) => {
    el.style.display = user ? "none" : "";
  });

  // Remplir les éléments portant [data-auth-field]
  if (user) {
    document.querySelectorAll("[data-auth-field]").forEach((el) => {
      const field = el.getAttribute("data-auth-field");
      if (field in user) el.textContent = user[field];
    });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// MIGRATION localStorage → cloud
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Construit le payload de migration depuis localStorage et l'envoie à l'API.
 *
 * Appelé une seule fois, juste après l'inscription réussie.
 * Un flag `migratedToCloud` dans localStorage empêche toute double migration.
 *
 * Structure du payload :
 *   {
 *     profile: <contenu de 'personaUserProfile'>,   // stats, avatar, badges...
 *     pendingSessions: <contenu de 'pendingSessions'> // parties jouées offline
 *   }
 */
async function migrateLocalStorageToCloud() {
  // Éviter une double migration si elle a déjà eu lieu
  if (localStorage.getItem("migratedToCloud") === "true") return;

  const profileRaw = localStorage.getItem("personaUserProfile");
  const sessionsRaw = localStorage.getItem("pendingSessions");

  // Rien à migrer
  if (!profileRaw && !sessionsRaw) {
    localStorage.setItem("migratedToCloud", "true");
    return;
  }

  let profile = null;
  let pendingSessions = [];

  try {
    if (profileRaw) profile = JSON.parse(profileRaw);
    if (sessionsRaw) pendingSessions = JSON.parse(sessionsRaw);
  } catch {
    // JSON corrompu — on migre ce qu'on peut
  }

  // Appareil partagé : les parties hors ligne d'un AUTRE compte (marquées
  // `_owner`) ne sont pas celles du nouvel inscrit — elles restent en file pour
  // leur propriétaire. Seules celles jouées en invité (sans propriétaire) migrent.
  const foreign = Array.isArray(pendingSessions)
    ? pendingSessions.filter((s) => !ownsQueuedEntry(s, null))
    : [];
  if (Array.isArray(pendingSessions)) {
    pendingSessions = pendingSessions
      .filter((s) => ownsQueuedEntry(s, null))
      .map(({ _owner, ...s }) => s);
  }

  try {
    const result = await api.user.migrate({ profile, pendingSessions });
    console.info(
      `[Auth] Migration complete — ${result.migrated_sessions} sessions migrated,` +
        ` ${result.skipped_sessions} skipped.`
    );

    // Migration réussie : vider la queue locale (les sessions sont en BDD) —
    // sauf ce qui appartient à un autre compte de cet appareil.
    if (foreign.length) localStorage.setItem("pendingSessions", JSON.stringify(foreign));
    else localStorage.removeItem("pendingSessions");
    localStorage.setItem("migratedToCloud", "true");
  } catch (e) {
    // 409 = déjà migré côté serveur → marquer localement pour ne plus réessayer
    if (e?.status === 409) {
      localStorage.setItem("migratedToCloud", "true");
      return;
    }
    // 5xx = erreur serveur irrécupérable (ex: colonne manquante) → ne pas boucler
    if (e?.status >= 500) {
      console.warn("[Auth] Migration server error — stopping retries:", e.message);
      localStorage.setItem("migratedToCloud", "true");
      return;
    }
    // Erreur réseau / timeout → réessai autorisé au prochain chargement
    console.warn("[Auth] Migration failed (will retry later):", e.message);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// FORMULAIRE LOGIN
// ─────────────────────────────────────────────────────────────────────────────

function setupLoginForm() {
  const form = document.getElementById("loginForm");
  const error = document.getElementById("loginError");
  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAuthError(error);

    const identifier = document.getElementById("loginEmail")?.value.trim() ?? "";
    const password = document.getElementById("loginPassword")?.value ?? "";
    const rememberMe = document.getElementById("loginRememberMe")?.checked ?? true;

    const btn = form.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;

    try {
      const { user } = await api.auth.login({ identifier, password, remember_me: rememberMe });
      // Un 200 sans `user` (contrat rompu, proxy qui réécrit la réponse…) fermait
      // la modale et laissait la page en état fantôme : ni connecté, ni message.
      if (!user?.id) throw new Error("Invalid login response");
      updateAuthUI(user);
      closeModal("loginModal");
      localStorage.removeItem("_crInitDone");
      window.dispatchEvent(new CustomEvent("personadle:auth-login", { detail: { user } }));

      // Synchroniser les sessions en attente accumulées en offline
      await api.stats.syncPending().catch(() => {});
    } catch (err) {
      // err peut ne pas être une ApiError (ex: réponse serveur vide/invalide qui fait
      // échouer un `const { user } = ...` en amont) — ne jamais afficher un message
      // JS brut à l'utilisateur, seulement les messages backend connus/mappés.
      showAuthError(
        error,
        err instanceof ApiError
          ? (resolveBanMessage(err) ?? resolveLoginError(err.message))
          : _t("auth.error_generic", "Login failed")
      );
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  // ── Mot de passe oublié → bascule vers la demande de réinitialisation ──
  const resetForm = document.getElementById("resetRequestForm");
  const resetMsg = document.getElementById("resetMsg");

  document.getElementById("forgotPasswordBtn")?.addEventListener("click", () => {
    hideAuthError(error);
    form.classList.add("hidden");
    resetForm?.classList.remove("hidden");
  });
  document.getElementById("cancelReset")?.addEventListener("click", () => {
    resetForm?.classList.add("hidden");
    form.classList.remove("hidden");
  });

  resetForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("resetEmail")?.value.trim() ?? "";
    const btn = resetForm.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;
    try {
      await api.auth.requestReset({ email });
    } catch (_) {
      /* anti-énumération : message identique quoi qu'il arrive */
    }
    if (resetMsg) {
      resetMsg.textContent = _t(
        "auth.reset_sent",
        "If that email exists, a reset link has been sent. Check your inbox."
      );
      resetMsg.classList.remove("hidden");
    }
    if (btn) btn.disabled = false;
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// FORMULAIRE REGISTER
// ─────────────────────────────────────────────────────────────────────────────

function setupRegisterForm() {
  const form = document.getElementById("registerForm");
  const error = document.getElementById("registerError");
  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAuthError(error);

    const email = document.getElementById("registerEmail")?.value.trim() ?? "";
    const pseudo = document.getElementById("registerPseudo")?.value.trim() ?? "";
    const password = document.getElementById("registerPassword")?.value ?? "";
    const confirm = document.getElementById("registerPasswordConfirm")?.value ?? "";

    // Validation côté client (doublée côté serveur)
    if (password !== confirm) {
      showAuthError(error, _t("auth.error_passwords_mismatch", "Passwords do not match."));
      return;
    }
    if (password.length < 8) {
      showAuthError(
        error,
        _t("auth.error_password_length", "Password must be at least 8 characters.")
      );
      return;
    }

    const btn = form.querySelector('button[type="submit"]');
    if (btn) btn.disabled = true;

    // Récupérer la langue active pour la transmettre au compte
    const lang = localStorage.getItem("lang") || "en";

    try {
      const { user } = await api.auth.register({ email, pseudo, password, lang });
      updateAuthUI(user);
      closeModal("registerModal");

      // Si un JSON a été sélectionné, l'injecter dans localStorage avant la migration
      const fileInput = document.getElementById("registerImportJson");
      if (fileInput?.files?.length) {
        await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = (ev) => {
            try {
              const imported = JSON.parse(ev.target.result);
              if (imported && typeof imported === "object") {
                // Retirer _accountId pour que la migration ne soit pas bloquée
                delete imported._accountId;
                localStorage.setItem("personaUserProfile", JSON.stringify(imported));
                localStorage.removeItem("migratedToCloud");
              }
            } catch {
              /* JSON invalide — on ignore */
            }
            resolve();
          };
          reader.onerror = resolve;
          reader.readAsText(fileInput.files[0]);
        });
      }

      // Migration immédiate du localStorage vers le compte qui vient d'être créé
      await migrateLocalStorageToCloud();
      localStorage.removeItem("_crInitDone");
      window.dispatchEvent(new CustomEvent("personadle:auth-login", { detail: { user } }));
    } catch (err) {
      // Voir commentaire équivalent dans setupLoginForm() plus haut.
      showAuthError(
        error,
        err instanceof ApiError
          ? resolveRegisterError(err.message)
          : _t("auth.error_generic", "Registration failed")
      );
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// BOUTONS NAVIGATION ENTRE MODALES
// ─────────────────────────────────────────────────────────────────────────────

function setupModalNavigation() {
  // Fermeture
  document
    .getElementById("closeLoginModal")
    ?.addEventListener("click", () => closeModal("loginModal"));
  document
    .getElementById("closeRegisterModal")
    ?.addEventListener("click", () => closeModal("registerModal"));

  // Basculer login ↔ register
  document.getElementById("switchToRegister")?.addEventListener("click", () => {
    closeModal("loginModal");
    openModal("registerModal");
  });
  document.getElementById("switchToLogin")?.addEventListener("click", () => {
    closeModal("registerModal");
    openModal("loginModal");
  });

  // Arrivée avec #register (relance des invités, js/gameCore.js maybeNudgeGuest) :
  // ouvrir l'inscription directement, et retirer l'ancre pour qu'un F5 ne la rouvre pas.
  if (window.location.hash === "#register" && document.getElementById("registerModal")) {
    openModal("registerModal");
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + window.location.search
    );
  }

  // Boutons d'ouverture (data-open-modal="loginModal" etc.)
  document.querySelectorAll("[data-open-modal]").forEach((btn) => {
    btn.addEventListener("click", () => openModal(btn.getAttribute("data-open-modal")));
  });

  // Fermer en cliquant en dehors de la modale.
  // Guard mousedown : si le drag a commencé dans le contenu de la modale
  // (sélection de texte par ex.), on n'interprète pas le mouseup sur le backdrop
  // comme un click intentionnel de fermeture.
  ["loginModal", "registerModal"].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("mousedown", (e) => {
      el._dragStartedInside = e.target.id !== id;
    });
    el.addEventListener("click", (e) => {
      if (e.target.id === id && !el._dragStartedInside) closeModal(id);
      el._dragStartedInside = false;
    });
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// DÉCONNEXION
// ─────────────────────────────────────────────────────────────────────────────

function setupLogoutButton() {
  document.querySelectorAll('[data-action="logout"]').forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await api.auth.logout();
      } catch {
        // Même en cas d'erreur réseau, on nettoie l'UI locale
      }
      // Vider le profil local : le prochain utilisateur qui se connecte
      // sur ce navigateur repart d'un profil vierge et récupère le sien depuis le cloud.
      localStorage.removeItem("personaUserProfile");
      localStorage.removeItem("personaSettings");
      // …et tout ce qui appartient à CE compte et piégerait le suivant : trace
      // Jack Frost, défis en cours (filtres de l'expéditeur rendus). Les files
      // hors ligne restent, marquées par propriétaire — voir clearAccountLocalState().
      clearAccountLocalState();
      updateAuthUI(null);
      window.dispatchEvent(new CustomEvent("personadle:auth-logout"));
    });
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// SYNC PROFIL localStorage → cloud (toutes pages)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Une valeur locale vaut-elle la peine d'être proposée au serveur ?
 *
 * Une chaîne vide, un tableau vide, `null` : ce n'est pas un choix du joueur,
 * c'est l'absence de choix. La pousser écraserait ce que le serveur sait.
 */
function _valeurUtile(v) {
  if (v === null || v === undefined || v === "") return false;
  if (Array.isArray(v)) return v.length > 0;
  return true;
}

/**
 * Migre un profil local vers le compte — SANS JAMAIS écraser ce que le serveur
 * a déjà.
 *
 * ── Ce que faisait la version précédente ────────────────────────────────────
 * Elle poussait les champs de présentation (avatar, bordure, wallpaper, musique,
 * badges épinglés, titre) à CHAQUE chargement de page, sur toutes les pages, et
 * avant tout pull. Sur un appareil dont le profil local est vide — un second
 * appareil, un navigateur neuf, un cache vidé, une fenêtre privée — elle envoyait
 * donc `selected_badges: []`, `avatar_border_color: '#ffffff'` et le reste par
 * défaut, et le serveur perdait les choix du joueur.
 *
 * Reproduit le 2026-09-24 : badges épinglés côté serveur, ouverture de la page
 * profil sur un navigateur neuf, badges effacés en base en moins de trois
 * secondes, sans la moindre action du joueur. Silencieux, et contraire à la règle
 * qui gouverne tout le reste de la synchronisation — le backend est la vérité
 * (CLAUDE.md, js/cloud-sync.js).
 *
 * ── Ce qu'elle fait maintenant ──────────────────────────────────────────────
 * Elle lit d'abord le profil du serveur, puis ne propose QUE les champs que le
 * serveur n'a pas encore, et seulement s'ils ont une vraie valeur en local. Le
 * cas qui justifiait cette fonction reste couvert : un joueur qui a personnalisé
 * son profil avant de créer son compte retrouve ses choix à la connexion. Le cas
 * qui cassait ne peut plus se produire : sur un serveur déjà renseigné, il n'y a
 * rien à proposer, et l'appel n'est même pas émis.
 *
 * Fire-and-forget — les erreurs réseau sont silencieuses, le pull fera foi.
 */
async function _syncLocalProfileToCloud(userId) {
  const api = window._personadleApi;
  if (!api || !userId) return;

  let profile = null;
  try {
    const raw = localStorage.getItem("personaUserProfile");
    if (!raw) return;
    profile = JSON.parse(raw);
  } catch {
    return;
  }

  // Le serveur d'abord. Sans cette lecture, impossible de savoir ce qu'on
  // écraserait — c'est exactement ce qui manquait.
  let distant = null;
  try {
    distant = (await api.user.get(userId))?.profile ?? null;
  } catch {
    return; // serveur injoignable : on ne pousse rien à l'aveugle
  }
  if (!distant) return;

  const candidats = {
    avatar_border_color:
      profile.avatarBorderColor && profile.avatarBorderColor !== "#ffffff"
        ? profile.avatarBorderColor
        : null,
    wallpaper_id:
      profile.profileTheme === "custom"
        ? `custom:${profile.profileCustomColor || "#e63946"}`
        : profile.profileTheme || null,
    profile_music_id: profile.profileSong?.fichier || profile.profileMusicId || null,
    selected_badges: Array.isArray(profile.selectedBadges) ? profile.selectedBadges : [],
    equipped_title_id: profile.equippedTitleId ?? null,
    // Un ancien chemin v1 (./img/…, stocké depuis la racine) est ramené à la
    // forme que le serveur accepte (cf. personadle_validate_avatar).
    avatar_data: profile.avatar ? profile.avatar.replace(/^\.\/img\//, "../img/") : null,
  };

  // Le serveur gagne toujours : on ne comble que les trous.
  const fields = {};
  for (const [cle, valeur] of Object.entries(candidats)) {
    if (!_valeurUtile(valeur)) continue;
    if (_valeurUtile(distant[cle])) continue;
    fields[cle] = valeur;
  }
  // `#ffffff` est la valeur par défaut du serveur, pas un choix : un joueur qui a
  // vraiment choisi une couleur en local doit pouvoir la migrer.
  if (
    candidats.avatar_border_color &&
    (!distant.avatar_border_color || distant.avatar_border_color === "#ffffff")
  ) {
    fields.avatar_border_color = candidats.avatar_border_color;
  }

  if (Object.keys(fields).length === 0) return;

  try {
    await api.user.update(userId, fields);
  } catch {
    // Silencieux — le sync se retente au prochain chargement de page
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// POINT D'ENTRÉE — initAuth()
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Vrai si l'erreur signifie « je n'ai pas pu poser la question au serveur », par
 * opposition à « le serveur a répondu que tu n'es pas connecté ».
 *
 * La distinction est le cœur du bug de déconnexion en boucle (signalé le
 * 2026-08-15) : `apiCall()` lève sur TOUTE réponse non-ok, et le service worker
 * transforme n'importe quelle panne réseau sur /api/* en 503 JSON synthétique.
 * Traiter ce 503 comme un 401 revenait à afficher « Connectez-vous » à un joueur
 * dont le cookie de session était parfaitement valide.
 *
 * - 401 / 403 → réponse autoritaire, l'utilisateur n'est pas (ou plus) connecté
 * - 429, 5xx, status absent, TypeError de fetch → transport, on ne sait rien
 *
 * 429 compte comme transport : c'est le rate limit maison (api/bootstrap.php), qui
 * ne dit rien de la validité de la session. Le classer « autoritaire » déconnectait
 * visuellement un joueur parfaitement connecté — le bug même que cette fonction vise.
 */
export function isTransportError(err) {
  const status = err?.status;
  return !status || status === 429 || status >= 500;
}

/** Pause utilitaire pour le backoff. */
const _wait = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * `GET /api/auth/me` avec réessais sur erreur de transport uniquement.
 *
 * Trois tentatives espacées de 300 puis 900 ms : assez pour absorber un cold start
 * PHP ou un blip réseau, assez court pour ne pas figer le chargement de la page.
 * Un 401 n'est jamais réessayé — c'est une réponse, pas une panne.
 *
 * @returns {Promise<{user: object|null, reachable: boolean}>}
 */
async function _fetchMeWithRetry(attempts = 3) {
  for (let i = 0; i < attempts; i++) {
    try {
      const me = await api.auth.me();
      return { user: me.user, pusher: me.pusher, reachable: true, me };
    } catch (err) {
      if (!isTransportError(err)) return { user: null, pusher: null, reachable: true, me: null };
      if (i < attempts - 1) await _wait(300 * 3 ** i);
    }
  }
  return { user: null, pusher: null, reachable: false, me: null };
}

/**
 * Initialise le système d'auth pour la page courante.
 *
 * À appeler une fois au chargement :
 *   import { initAuth } from '../js/auth.js';
 *   await initAuth();
 *
 * Séquence :
 *   1. GET /api/auth/me → restaure la session si cookie valide
 *   2. Met à jour l'UI (zones connecté / anonyme)
 *   3. Si connecté, synchronise les sessions en attente
 *   4. Si connecté, pousse le profil local vers le cloud (_syncLocalProfileToCloud)
 *   5. Branche les formulaires et boutons
 */
export async function initAuth() {
  // 1. Restaurer la session — avec réessais sur panne de transport.
  const { user, pusher, reachable, me } = await _fetchMeWithRetry();

  // `reachable: false` = serveur injoignable, PAS « déconnecté ». On affiche l'UI
  // anonyme faute de mieux, mais sans purger le seed du joueur, et on le signale
  // via window._authUnavailable pour que les pages qui en dépendent (Amis) disent
  // « connexion impossible » au lieu de « connectez-vous ».
  window._authUnavailable = !reachable;

  // `_fetchMeWithRetry()` ne lève jamais, mais updateAuthUI() touche au DOM et
  // peut lever sur une page au markup partiel. Sans finally, `_authResolved`
  // restait false et TOUTES les pages qui l'attendent bloquaient 2 s puis
  // dégradaient en anonyme — pour une exception d'affichage.
  try {
    updateAuthUI(user, reachable, pusher);

    // Maintenance, annonces, messages de l'équipe, reset ciblé (migration 042) —
    // tout vient avec /me, une seule fois par page. Ne doit jamais casser l'auth.
    try {
      applySiteNotices(me);
    } catch {
      /* affichage seulement */
    }

    // 2. Si connecté, sync des sessions offline accumulées (fire-and-forget)
    // On ne bloque pas initAuth() sur une opération réseau non critique.
    if (user) {
      api.stats.syncPending().catch(() => {});
      _syncLocalProfileToCloud(user.id).catch(() => {});
    }
  } finally {
    // Signal que la résolution d'auth est terminée (connecté, anonyme, ou
    // serveur injoignable).
    window._authResolved = true;
    window.dispatchEvent(
      new CustomEvent("personadle:auth-ready", { detail: { user: window._currentUser } })
    );
  }

  // 3. Brancher formulaires + navigation modales + logout
  setupLoginForm();
  setupRegisterForm();
  setupModalNavigation();
  setupLogoutButton();
}
