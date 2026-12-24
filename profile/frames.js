/**
 * profile/frames.js — contours d'avatar illustrés, libres ou débloqués par un badge.
 *
 * Un contour est une image posée PAR-DESSUS l'avatar rond, transparente au centre. Il
 * complète la couleur de bordure sans la remplacer : « aucun contour » rend l'anneau
 * de couleur tel quel.
 *
 * Stocké dans les réglages (`personaSettings.avatar_frame` → `profiles.settings`, déjà
 * synchronisés) : pas de colonne ni de migration. Le serveur ne ressort la valeur dans
 * le profil public que si elle est connue ET que le joueur a le badge (api/lib/validation.php
 * → PERSONADLE_AVATAR_FRAMES, comparé à cette liste par tests/avatar_frames.test.js).
 */

/** Part du contour occupée par l'avatar : trou de 372 px dans une image de 512. */
export const FRAME_HOLE = 372 / 512;

/**
 * `badge` : le badge qui débloque le contour, null = libre. Aucune mécanique à part : une
 * date, une série ou un code événement donnent un badge, et le badge donne le contour.
 */
export const AVATAR_FRAMES = [
  { id: "holly_wreath", file: "holly_wreath.svg", badge: null },
  { id: "fairy_lights", file: "fairy_lights.svg", badge: null },
  { id: "fireworks", file: "fireworks.svg", badge: null },
  { id: "santa_hat", file: "santa_hat.svg", badge: "silent_night" },
  { id: "jack_frost", file: "jack_frost.svg", badge: "christmas_2026" },
  { id: "midnight_clock", file: "midnight_clock.svg", badge: "promised_day" },
  { id: "shimenawa", file: "shimenawa.svg", badge: "first_dawn" },
  { id: "daruma", file: "daruma.svg", badge: "new_year_2027" },
  { id: "lanterns", file: "lanterns.svg", badge: "lunar_new_year_2027" },
  { id: "valentine", file: "valentine.svg", badge: "valentine_2026" },
  { id: "white_ribbon", file: "white_ribbon.svg", badge: "white_day" },
  { id: "easter", file: "easter.svg", badge: "easter_2026" },
  { id: "sakura", file: "sakura.svg", badge: "golden_week" },
  { id: "tanabata", file: "tanabata.svg", badge: "tanabata" },
  { id: "pumpkins", file: "pumpkins.svg", badge: "halloween" },
  { id: "blue_flame", file: "blue_flame.svg", badge: "raphael" },
  { id: "velvet_wings", file: "velvet_wings.svg", badge: "velvet_regular" },
  { id: "full_moon", file: "full_moon.svg", badge: "shadow_slayer" },
  { id: "midnight_channel", file: "midnight_channel.svg", badge: "emoji_decoder" },
  { id: "arcana", file: "arcana.svg", badge: "velvet_master" },
  { id: "golden_seal", file: "golden_seal.svg", badge: "p1_p2_fan" },
  { id: "equalizer", file: "equalizer.svg", badge: "music_master" },
  { id: "phantom_stars", file: "phantom_stars.svg", badge: "starlight_festival" },
  { id: "shadow_eyes", file: "shadow_eyes.svg", badge: "denial_of_self" },
  { id: "bond_threads", file: "bond_threads.svg", badge: "power_of_bonds" },
];

/** Le joueur a-t-il ce contour ? Le serveur refait le contrôle avant de le montrer. */
export function frameUnlocked(id, badges = []) {
  const frame = AVATAR_FRAMES.find((f) => f.id === id);
  return !!frame && (frame.badge === null || badges.includes(frame.badge));
}

const tr = (key, fallback) => {
  const r = window.i18n?.t?.(key);
  return r != null && r !== key ? r : fallback;
};
export const frameName = (id) => tr(`frames.${id}`, id.replaceAll("_", " "));

/** URL du contour depuis une page de profile/, ou null si l'id est inconnu. */
export function frameSrc(id) {
  const frame = AVATAR_FRAMES.find((f) => f.id === id);
  return frame ? `./frames/${frame.file}` : null;
}

function _settings() {
  try {
    return JSON.parse(localStorage.getItem("personaSettings") || "{}") || {};
  } catch {
    return {};
  }
}

/** Contour choisi par le joueur, ou "none". */
export function currentFrame() {
  const id = _settings().avatar_frame;
  return frameSrc(id) ? id : "none";
}

/** Contour réellement porté : le choix, s'il est toujours débloqué. */
export function equippedFrame(badges = []) {
  const id = currentFrame();
  return frameUnlocked(id, badges) ? id : "none";
}

/**
 * Enregistre le choix en local et rend les réglages complets, à envoyer au serveur.
 * « none » est écrit en toutes lettres : cloud-sync fusionne les réglages, une clé
 * absente laisserait revenir l'ancien contour.
 */
export function saveFrame(id) {
  const settings = { ..._settings(), avatar_frame: frameSrc(id) ? id : "none" };
  localStorage.setItem("personaSettings", JSON.stringify(settings));
  return settings;
}

/** Pose (ou retire) le contour sur le conteneur `.avatar-wrap` d'un avatar. */
export function applyFrame(wrap, id) {
  if (!wrap) return;
  const src = frameSrc(id);
  let img = wrap.querySelector(".avatar-frame");
  wrap.classList.toggle("has-frame", !!src);
  if (!src) {
    img?.remove();
    return;
  }
  if (!img) {
    img = document.createElement("img");
    img.className = "avatar-frame";
    img.alt = "";
    img.setAttribute("aria-hidden", "true");
    wrap.appendChild(img);
  }
  img.src = src;
}

/**
 * Rangée de choix dans l'onglet Bordure de l'atelier. Un contour verrouillé reste visible,
 * et le clic dit comment l'obtenir : un cadenas muet n'apprend rien.
 */
export function renderFramePicker(container, avatarSrc, badges, onPick) {
  if (!container) return;
  const active = equippedFrame(badges);
  const hint = document.createElement("p");
  hint.className = "frame-lock-hint";
  hint.setAttribute("role", "status");
  const buttons = ["none", ...AVATAR_FRAMES.map((f) => f.id)].map((id) => {
    const open = id === "none" || frameUnlocked(id, badges);
    const label = id === "none" ? tr("profile.frame_none", "No frame") : frameName(id);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `frame-choice${id === active ? " active" : ""}${open ? "" : " locked"}`;
    btn.dataset.frame = id;
    btn.title = label;
    btn.setAttribute(
      "aria-label",
      open ? label : `${label} — ${tr("profile.frame_locked", "locked")}`
    );
    btn.setAttribute("aria-pressed", String(id === active));
    const face = document.createElement("img");
    face.className = "frame-choice-face";
    face.src = avatarSrc;
    face.alt = "";
    btn.appendChild(face);
    if (id !== "none") {
      const ring = document.createElement("img");
      ring.className = "frame-choice-ring";
      ring.src = frameSrc(id);
      ring.alt = "";
      btn.appendChild(ring);
    }
    btn.addEventListener("click", () => {
      if (open) {
        onPick(id);
        return;
      }
      const { badge } = AVATAR_FRAMES.find((f) => f.id === id);
      hint.textContent = `🔒 ${label} — ${tr(`badges.${badge}.name`, badge)} : ${tr(`badges.${badge}.condition`, "")}`;
    });
    return btn;
  });
  container.replaceChildren(...buttons, hint);
}
