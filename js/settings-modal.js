/**
 * js/settings-modal.js — Modal paramètres joueur
 * ─────────────────────────────────────────────────────────
 * Usage :
 *   import { initSettingsModal } from './settings-modal.js';
 *   initSettingsModal(userId);  // appeler après auth
 *
 * Settings sauvegardés : cloud (profiles.settings) + cache localStorage.
 * Structure : { sound_enabled, sound_volume, anim_victory, anim_friend_request,
 *               anim_friend_request_style, anim_seasonal, profile_autoplay_own, profile_autoplay_others }
 *
 * Monté sur profile.html, index.html et les 6 pages de mode (retour joueur 2.2 :
 * « pas de bouton Settings sur la page de mode »). Le bouton ⚙ vit dans
 * .darkmode-toggle et la modale est créée à la demande, donc aucune page n'a de
 * markup à porter au-delà du bouton.
 */

import { openModal, closeModal } from "./modal.js";

const DEFAULTS = {
  sound_enabled: true,
  sound_volume: 1.0,
  anim_victory: true,
  anim_friend_request: true,
  anim_friend_request_style: "calling_card",
  // Décor des fêtes sur l'accueil et le profil (js/season.js)
  anim_seasonal: true,
  // Deux réglages distincts, demandés tels quels : couper l'autoplay de SA
  // musique de profil n'a rien à voir avec couper celle des autres joueurs.
  profile_autoplay_own: true,
  profile_autoplay_others: true,
};

let _userId = null;

/** Ouvre le modal settings (appelé par le bouton ⚙ sur profile.html). */
export function openSettingsModal() {
  _ensureModal();
  const modal = document.getElementById("settingsModal");
  _loadIntoForm(_readSettings());
  requestAnimationFrame(() => modal.classList.add("sm--visible"));
  // Trap clavier (Tab/Escape) + restauration du focus — la visibilité elle-même
  // reste pilotée par la classe sm--visible (transition d'opacité existante).
  openModal("settingsModal", { onClose: _close });
}

/**
 * Lecture des réglages effectifs (défauts + cache local), pour les modules qui
 * n'ouvrent pas la modale — le lecteur de musique de profil, notamment.
 */
export function readPlayerSettings() {
  return _readSettings();
}

/**
 * L'autoplay de la musique de profil est-il autorisé ?
 * @param {"own"|"others"} whose  "own" = mon profil, "others" = profil visité
 */
export function profileAutoplayAllowed(whose) {
  const s = _readSettings();
  return whose === "own" ? s.profile_autoplay_own !== false : s.profile_autoplay_others !== false;
}

export function initSettingsModal(userId = null) {
  _userId = userId;
  const btn = document.getElementById("settingsBtn");
  if (btn && !btn._settingsListenerBound) {
    btn.addEventListener("click", openSettingsModal);
    btn._settingsListenerBound = true;
  }
}

// ─────────────────────────────────────────────────────────
// Interne
// ─────────────────────────────────────────────────────────

function _ensureModal() {
  if (document.getElementById("settingsModal")) return;

  const t = (key, fallback) => window.i18n?.t?.(key) || fallback;

  const el = document.createElement("div");
  el.id = "settingsModal";
  // role="dialog"/aria-modal sont posés par openModal() (js/modal.js) sur cet élément
  // englobant — ne pas les dupliquer sur .sm-panel (dialog imbriqué, screen readers
  // l'annoncent deux fois). aria-labelledby reste ici puisque c'est l'élément dialog réel.
  el.setAttribute("aria-labelledby", "smTitle");
  el.innerHTML = `
    <div class="sm-backdrop" id="smBackdrop"></div>
    <div class="sm-panel">
      <div class="sm-header">
        <h2 class="sm-title" id="smTitle">${t("settings.title", "Settings")}</h2>
        <button class="sm-close" id="smClose" aria-label="Close">✕</button>
      </div>

      <!-- SON -->
      <div>
        <p class="sm-section-title">${t("settings.sound", "Sound")}</p>
        <div class="sm-row">
          <span class="sm-label">${t("settings.sound_enabled", "Enable sound")}</span>
          <label class="switch sm-toggle">
            <input type="checkbox" id="smSoundEnabled">
            <span class="slider round"></span>
          </label>
        </div>
        <div class="sm-row">
          <span class="sm-label">${t("settings.sound_volume", "Volume")}</span>
          <div class="sm-volume-row">
            <input type="range" id="smSoundVolume" min="0" max="1" step="0.05">
            <span class="sm-volume-val" id="smVolumeVal">100%</span>
          </div>
        </div>
      </div>

      <!-- ANIMATIONS -->
      <div>
        <p class="sm-section-title">${t("settings.animations", "Animations")}</p>
        <div class="sm-row">
          <span class="sm-label">${t("settings.anim_victory", "Victory animations")}</span>
          <label class="switch sm-toggle">
            <input type="checkbox" id="smAnimVictory">
            <span class="slider round"></span>
          </label>
        </div>
        <div class="sm-row">
          <span class="sm-label">${t("settings.anim_seasonal", "Holiday decorations")}</span>
          <label class="switch sm-toggle">
            <input type="checkbox" id="smAnimSeasonal">
            <span class="slider round"></span>
          </label>
        </div>
        <div class="sm-row">
          <span class="sm-label">${t("settings.anim_friend_request", "Friend request animation")}</span>
          <label class="switch sm-toggle">
            <input type="checkbox" id="smAnimFriendRequest">
            <span class="slider round"></span>
          </label>
        </div>
        <div class="sm-row sm-style-row" id="smStyleRow">
          <span class="sm-label sm-label-sub">${t("settings.anim_fr_style", "Style")}</span>
          <div class="sm-style-btns">
            <button type="button" class="sm-style-btn" data-style="calling_card" id="smStyleCC">
              🃏 ${t("settings.anim_style_cc", "Calling Card")}
            </button>
            <button type="button" class="sm-style-btn" data-style="persona4_tv" id="smStyleTV">
              📺 ${t("settings.anim_style_tv", "P4 TV")}
            </button>
            <button type="button" class="sm-style-btn" data-style="persona3_evoker" id="smStyleP3">
              🔫 ${t("settings.anim_style_p3", "P3 Evoker")}
            </button>
          </div>
        </div>
      </div>

      <!-- MUSIQUE DE PROFIL -->
      <div>
        <p class="sm-section-title">${t("settings.profile_music", "Profile music")}</p>
        <div class="sm-row">
          <span class="sm-label">${t("settings.profile_autoplay_own", "Autoplay on my profile")}</span>
          <label class="switch sm-toggle">
            <input type="checkbox" id="smProfileAutoplayOwn">
            <span class="slider round"></span>
          </label>
        </div>
        <div class="sm-row">
          <span class="sm-label">${t("settings.profile_autoplay_others", "Autoplay on other players' profiles")}</span>
          <label class="switch sm-toggle">
            <input type="checkbox" id="smProfileAutoplayOthers">
            <span class="slider round"></span>
          </label>
        </div>
      </div>

      <!-- DONNÉES -->
      <div>
        <p class="sm-section-title">${t("settings.data", "Data")}</p>
        <div class="sm-row sm-row--stack">
          <span class="sm-label sm-label-sub">${t(
            "settings.export_desc",
            "Download your profile as a file: stats, badges, titles, everything."
          )}</span>
          <button type="button" class="sm-data-btn" id="smExport">
            📤 ${t("profile.export", "Export my profile")}
          </button>
        </div>
      </div>

      <!-- ZONE DE DANGER (uniquement là où la page sait ouvrir les
           confirmations — window._personadleDanger, soit la page profil) -->
      <div id="smDangerSection" class="sm-danger hidden">
        <p class="sm-section-title sm-section-title--danger">${t(
          "settings.danger_zone",
          "Danger zone"
        )}</p>
        <p class="sm-danger-intro">${t(
          "settings.danger_intro",
          "These two are irreversible. Export your profile first if you are unsure."
        )}</p>
        <button type="button" class="sm-danger-btn" id="smResetProfile">
          🔄 ${t("profile.reset_btn", "Reset Profile")}
        </button>
        <button type="button" class="sm-danger-btn sm-danger-btn--hard" id="smDeleteAccount">
          🗑️ ${t("profile.delete_account_btn", "Delete my account")}
        </button>
      </div>

      <!-- Pied COLLANT (cf. css/settings-modal.css). Le panneau défile, et sur la
           page profil la zone de danger ci-dessus l'allonge assez pour pousser
           « Sauvegarder » sous la ligne de flottaison — signalé par Gypotre.
           Le pied reste donc à l'écran ; il doit rester le DERNIER enfant de
           .sm-panel, sinon il recouvrirait la zone de danger au lieu de flotter
           au-dessus du contenu qui défile. -->
      <div class="sm-footer">
        <button class="sm-save" id="smSave">${t("settings.save", "Save")}</button>
        <p class="sm-save-status hidden" id="smStatus"></p>
      </div>
    </div>
  `;
  document.body.appendChild(el);

  // Volume display
  el.querySelector("#smSoundVolume").addEventListener("input", (e) => {
    el.querySelector("#smVolumeVal").textContent = `${Math.round(e.target.value * 100)}%`;
  });

  // Style selector buttons
  el.querySelectorAll(".sm-style-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      el.querySelectorAll(".sm-style-btn").forEach((b) =>
        b.classList.remove("sm-style-btn--active")
      );
      btn.classList.add("sm-style-btn--active");
    });
  });

  // Afficher/masquer le sélecteur de style selon l'état du toggle
  el.querySelector("#smAnimFriendRequest").addEventListener("change", (e) => {
    el.querySelector("#smStyleRow").style.display = e.target.checked ? "" : "none";
  });

  // Fermer
  el.querySelector("#smClose").addEventListener("click", _closeSettings);
  el.querySelector("#smBackdrop").addEventListener("click", _closeSettings);

  // Sauvegarder
  el.querySelector("#smSave").addEventListener("click", _save);

  // Zone de danger — les boutons ne sont montés que si la page sait ouvrir les
  // modales de confirmation (page profil). Ailleurs, la section reste masquée :
  // proposer « supprimer mon compte » sans confirmation possible serait pire que
  // de ne pas le proposer.
  const danger = el.querySelector("#smDangerSection");
  if (window._personadleDanger) {
    danger.classList.remove("hidden");
    el.querySelector("#smResetProfile").addEventListener("click", () => {
      _closeSettings();
      window._personadleDanger.reset?.();
    });
    el.querySelector("#smDeleteAccount").addEventListener("click", () => {
      _closeSettings();
      window._personadleDanger.deleteAccount?.();
    });
  }

  // Export du profil — déplacé de la page profil vers les paramètres
  // (retour Hamza, 2026-09-16 : c'est de la maintenance de données, ça n'a rien
  // à faire à côté du partage). Agit tout de suite, sans passer par « Save ».
  el.querySelector("#smExport").addEventListener("click", exportProfileFile);
}

function _loadIntoForm(s) {
  document.getElementById("smSoundEnabled").checked = s.sound_enabled ?? true;
  document.getElementById("smSoundVolume").value = s.sound_volume ?? 1.0;
  document.getElementById("smAnimVictory").checked = s.anim_victory ?? true;
  document.getElementById("smAnimSeasonal").checked = s.anim_seasonal ?? true;
  document.getElementById("smProfileAutoplayOwn").checked = s.profile_autoplay_own ?? true;
  document.getElementById("smProfileAutoplayOthers").checked = s.profile_autoplay_others ?? true;
  document.getElementById("smVolumeVal").textContent =
    `${Math.round((s.sound_volume ?? 1.0) * 100)}%`;

  const animOn = s.anim_friend_request ?? true;
  document.getElementById("smAnimFriendRequest").checked = animOn;
  document.getElementById("smStyleRow").style.display = animOn ? "" : "none";

  const style = s.anim_friend_request_style ?? "calling_card";
  document.querySelectorAll(".sm-style-btn").forEach((b) => {
    b.classList.toggle("sm-style-btn--active", b.dataset.style === style);
  });
}

/**
 * Télécharge le profil local en JSON. Lu depuis localStorage : marche sur toutes
 * les pages qui montent la modale, connecté ou non.
 */
export function exportProfileFile() {
  let profile = {};
  try {
    profile = JSON.parse(localStorage.getItem("personaUserProfile") || "{}");
  } catch {
    profile = {};
  }
  const exportData = {
    ...profile,
    // Jeton de liaison au compte — empêche l'import du JSON sur un autre compte
    _accountId: window._currentUser?.id ?? profile._accountId ?? null,
    _exportedAt: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "personadle_profile.json";
  a.click();
  URL.revokeObjectURL(a.href);
}

function _readSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem("personaSettings") || "{}") };
  } catch {
    return { ...DEFAULTS };
  }
}

async function _save() {
  const btn = document.getElementById("smSave");
  const status = document.getElementById("smStatus");

  const activeStyleBtn = document.querySelector(".sm-style-btn--active");
  const newSettings = {
    // Garder ce que cette modale n'affiche pas (contour d'avatar…) : elle remplace
    // l'objet entier, ici comme en base.
    ..._readSettings(),
    sound_enabled: document.getElementById("smSoundEnabled").checked,
    sound_volume: parseFloat(document.getElementById("smSoundVolume").value),
    anim_victory: document.getElementById("smAnimVictory").checked,
    anim_seasonal: document.getElementById("smAnimSeasonal").checked,
    anim_friend_request: document.getElementById("smAnimFriendRequest").checked,
    anim_friend_request_style: activeStyleBtn?.dataset.style ?? "calling_card",
    profile_autoplay_own: document.getElementById("smProfileAutoplayOwn").checked,
    profile_autoplay_others: document.getElementById("smProfileAutoplayOthers").checked,
  };

  btn.disabled = true;
  status.classList.add("hidden");

  try {
    // Sauvegarder en cloud. L'id est résolu ICI et non à l'init : sur les pages
    // de mode, le bouton est monté avant que initAuth() ait posé _currentUser.
    const userId = _userId ?? window._currentUser?.id ?? null;
    if (userId && window._personadleApi) {
      await window._personadleApi.user.update(userId, { settings: newSettings });
    }
    // Cache local
    localStorage.setItem("personaSettings", JSON.stringify(newSettings));
    window.dispatchEvent(new CustomEvent("personadle:settings-saved"));

    const t = (key, fallback) => window.i18n?.t?.(key) || fallback;
    status.textContent = t("settings.saved", "✓ Saved!");
    status.classList.remove("hidden");
    setTimeout(() => status.classList.add("hidden"), 2000);
  } catch (err) {
    status.textContent = err.message || "Save failed";
    status.classList.remove("hidden");
  } finally {
    btn.disabled = false;
  }
}

function _close() {
  const modal = document.getElementById("settingsModal");
  modal?.classList.remove("sm--visible");
}

/** Fermeture via le bouton ✕ ou le clic sur le fond — passe aussi par le trap de modal.js. */
function _closeSettings() {
  closeModal("settingsModal");
  _close();
}
