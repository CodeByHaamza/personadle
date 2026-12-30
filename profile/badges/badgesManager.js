// ═══════════════════════════════════════════════════════════════════════════
// 🎖️ PERSONADLE - GESTIONNAIRE DE BADGES
// ═══════════════════════════════════════════════════════════════════════════

import {
  badgesList,
  BADGE_CATEGORIES,
  getBadgeById,
  SAME_ENERGY_AVATARS,
  wearsAvatar,
} from "./badgesData.js";
import { initBadgeReorder } from "./badges_reorder.js";
import { initBadgeInspect, ouvrirFiche } from "./badge_inspect.js";
import { normalizeModeKey } from "../../js/gameCore.js";
import { statsForUnlocks } from "../profile-format.js";
import { openAtelier } from "../atelier.js";
// Référence au saveProfile courant pour les click handlers (mis à jour à chaque renderBadgesModal)
let _lastSaveProfile = () => {};

// ───────────────────────────────────────────────────────────────────────────
// 🔧 CONSTANTES
// ───────────────────────────────────────────────────────────────────────────
const MAX_SELECTED_BADGES = 4;
const NOTIFICATION_DURATION = 4000;
const MESSAGE_DISPLAY_DURATION = 3000;

// ───────────────────────────────────────────────────────────────────────────
// 🔔 FILE DE NOTIFICATIONS (sequential queue)
// ───────────────────────────────────────────────────────────────────────────
const _notifQueue = [];
let _notifBusy = false;

/** Ajoute un badge à la file et démarre la lecture si elle est libre. */
function queueNotification(badge) {
  _notifQueue.push(badge);
  if (!_notifBusy) _drainNotifQueue();
}

/** Lit la file une notification à la fois. */
function _drainNotifQueue() {
  if (_notifQueue.length === 0) {
    _notifBusy = false;
    return;
  }
  _notifBusy = true;
  const badge = _notifQueue.shift();
  _showBadgeNotificationImmediate(badge, () => _drainNotifQueue());
}

// ───────────────────────────────────────────────────────────────────────────
// 🌐 HELPERS I18N
// ───────────────────────────────────────────────────────────────────────────

/**
 * Retourne le nom traduit d'un badge selon la langue active.
 * Priorité : lang JSON → fallback sur badge.name (EN hardcodé).
 */
function getBadgeName(badge) {
  const t = window.i18n?.t;
  if (t) {
    const translated = t(`badges.${badge.id}.name`);
    // t() retourne la clé brute si introuvable — on vérifie
    if (translated && !translated.startsWith("badges.")) return translated;
  }
  return badge.name;
}

/**
 * Retourne la description traduite d'un badge.
 */
function getBadgeDescription(badge) {
  const t = window.i18n?.t;
  if (t) {
    const translated = t(`badges.${badge.id}.description`);
    if (translated && !translated.startsWith("badges.")) return translated;
  }
  return badge.description || "";
}

/**
 * Retourne la condition traduite d'un badge.
 * Si secret et verrouillé, retourne "???".
 */
function getBadgeCondition(badge, isUnlocked) {
  if (badge.secret && !isUnlocked) return "???";
  const t = window.i18n?.t;
  if (t) {
    const translated = t(`badges.${badge.id}.condition`);
    if (translated && !translated.startsWith("badges.")) return translated;
  }
  return badge.condition;
}

// Labels des catégories (traduits dynamiquement)
const CATEGORY_LABELS = {
  [BADGE_CATEGORIES.ACHIEVEMENT]: {
    icon: "🏆",
    key: "badges.category_achievement",
    fallback: "Achievements",
  },
  [BADGE_CATEGORIES.STREAK]: { icon: "🔥", key: "badges.category_streak", fallback: "Streaks" },
  [BADGE_CATEGORIES.EVENT]: { icon: "🎟️", key: "badges.category_event", fallback: "Events" },
  [BADGE_CATEGORIES.SECRET]: { icon: "🔒", key: "badges.category_secret", fallback: "Secrets" },
  [BADGE_CATEGORIES.SOCIAL]: { icon: "👥", key: "badges.category_social", fallback: "Social" },
};

function getCategoryLabel(category) {
  const meta = CATEGORY_LABELS[category];
  if (!meta) return category;
  const t = window.i18n?.t;
  const label = t ? t(meta.key) : null;
  const name = label && !label.startsWith("badges.") ? label : meta.fallback;
  return `${meta.icon} ${name}`;
}

// ───────────────────────────────────────────────────────────────────────────
// 🎯 INITIALISATION DU SYSTÈME
// ───────────────────────────────────────────────────────────────────────────

/**
 * Initialise le système de badges complet
 * @param {Object} profile - Le profil utilisateur
 * @param {Function} saveProfile - Fonction de sauvegarde du profil
 */
export function initBadgesSystem(profile, saveProfile) {
  console.log("🎖️ Initializing badges system...");

  initializeProfileBadgesData(profile);

  // 🎊 VÉRIFIER LES ÉVÉNEMENTS DU JOUR EN PREMIER
  checkEventBadges(profile, saveProfile);

  // Vérifier et débloquer les badges
  checkAndUnlockBadges(profile, saveProfile);

  // 🔔 VÉRIFIER LES NOTIFICATIONS EN DERNIER (après que les badges soient ajoutés)
  checkPendingBadgeNotifications(profile, saveProfile);

  // Sync backend (fire-and-forget)
  syncBadgesWithBackend(profile, saveProfile);
  checkSocialBadges(profile, saveProfile);

  // Rendre l'interface
  renderBadgesPreview(profile);
  renderBadgePicker(profile, saveProfile);
  renderBadgesModal(profile, saveProfile);

  // Configurer le système de codes
  setupEventCodeRedeem(profile, saveProfile);

  console.log("✅ Badges system initialized!");
}

// ───────────────────────────────────────────────────────────────────────────
// 🔁 SYNC BACKEND
// ───────────────────────────────────────────────────────────────────────────

/**
 * Réconcilie les badges local ↔ backend.
 * - Badges backend absents du local → ajoutés + notification
 * - Badges local absents du backend → push via api.badges.unlock()
 */
export async function syncBadgesWithBackend(profile, saveProfile) {
  const user = window._currentUser;
  const api = window._personadleApi;
  if (!user || !api) return;

  // Sécurité anti-import : si le profil local appartient à un autre compte,
  // on ne pousse rien vers le backend (seul le pull cloud est autorisé).
  const ownProfile = !profile._accountId || String(profile._accountId) === String(user.id);

  try {
    const catalog = await api.badges.catalog();
    const backendIds = catalog.filter((b) => Number(b.is_unlocked) === 1).map((b) => b.slug);
    const localIds = profile.badges || [];

    // Backend → local (badges débloqués sur un autre appareil ou directement en BDD)
    const toAddLocally = backendIds.filter((id) => !localIds.includes(id));
    if (toAddLocally.length) {
      profile.badges = [...localIds, ...toAddLocally];
      saveProfile();

      // Animer uniquement les badges jamais montrés sur cet appareil
      // (_seenBadgeAnimIds persiste en dehors du profil, résiste aux resets de profil)
      let seenAnims = [];
      try {
        seenAnims = JSON.parse(localStorage.getItem("_seenBadgeAnimIds") || "[]");
      } catch {}
      const toAnimate = toAddLocally.filter((id) => !seenAnims.includes(id));
      if (toAnimate.length) {
        seenAnims.push(...toAnimate);
        localStorage.setItem("_seenBadgeAnimIds", JSON.stringify(seenAnims));
        toAnimate.forEach((id) => {
          const badge = getBadgeById(id);
          if (badge) queueNotification(badge);
        });
      }

      // Re-render : renderBadgesModal était déjà appelé avant la fin de ce fetch async
      renderBadgesPreview(profile);
      renderBadgePicker(profile, saveProfile);
      renderBadgesModal(profile, saveProfile);
    }

    // Local → backend (bloqué si le profil vient d'un autre compte)
    if (ownProfile) {
      const toSyncUp = localIds.filter((id) => !backendIds.includes(id));
      const refused = [];
      for (const id of toSyncUp) {
        try {
          await api.badges.unlock(id);
        } catch (err) {
          // 403 « Condition not met » : le serveur a recalculé la condition et dit
          // non — le badge n'est débloqué que dans la tête de cet appareil (compteur
          // local en avance, vécu avec Velvet Regular). Le garder affiché « débloqué »
          // faisait échouer chaque épinglage en boucle. Le serveur est la vérité :
          // on le retire du local, il reviendra quand la condition sera vraiment
          // remplie. Tout autre échec (réseau, 5xx, code événement) laisse le local
          // tel quel : on ne sait pas.
          if (err?.status === 403 && /condition not met/i.test(err?.message || ""))
            refused.push(id);
        }
      }
      if (refused.length) {
        profile.badges = (profile.badges || []).filter((id) => !refused.includes(id));
        if (Array.isArray(profile.selectedBadges)) {
          profile.selectedBadges = profile.selectedBadges.filter((id) => !refused.includes(id));
        }
        saveProfile();
        console.warn(
          `[badges] refusés par le serveur (condition non remplie) : ${refused.join(", ")}`
        );
        renderBadgesPreview(profile);
        renderBadgePicker(profile, saveProfile);
        renderBadgesModal(profile, saveProfile);
      }
    } else {
      console.warn("[badges] sync local→backend bloqué : profil importé depuis un autre compte");
    }
  } catch (e) {
    console.warn("⚠️ Badge sync failed (offline?):", e.message);
  }
}

/**
 * Vérifie les badges sociaux nécessitant des données backend.
 * Appelée depuis initBadgesSystem si l'utilisateur est connecté.
 */
export async function checkSocialBadges(profile, saveProfile) {
  const user = window._currentUser;
  if (!user) return;

  // Les drapeaux posés ici (hasTwoFriends, leblanc3FriendsDay, sameEnergyWith) sont
  // lus par les check() des badges — mais checkAndUnlockBadges() a déjà tourné,
  // AVANT cette réponse réseau. Sans repasse, le badge n'apparaissait qu'à la
  // visite SUIVANTE du profil, et n'était poussé au serveur qu'à celle d'après :
  // Gyotre, 12 amis acceptés, sans Best Bro (2026-09-19). Si un drapeau change,
  // on revérifie les conditions et on synchronise tout de suite.
  let changed = false;
  try {
    const api = window._personadleApi;
    const friendsRes = api ? await api.friends.list() : null;
    const friends = friendsRes?.friends || [];
    const friendCount = friends.length;

    // Best Bro : 2+ amis
    if (friendCount >= 2 && !profile.hasTwoFriends) {
      profile.hasTwoFriends = true;
      changed = true;
      saveProfile();
    }

    // Leblanc Meeting : 3+ amis vus aujourd'hui
    const today = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris" })
      .format(new Date())
      .split("/")
      .reverse()
      .join("-");
    const onlineToday = friends.filter((f) => f.last_seen_at?.startsWith(today));
    if (onlineToday.length >= 3 && !profile.leblanc3FriendsDay) {
      profile.leblanc3FriendsDay = today;
      changed = true;
      saveProfile();
    }
    // Same Energy : un ami de rang ≥ 5 porte Arai quand je porte Chie (ou l'inverse).
    // Retour immédiat seulement — le serveur revérifie la paire à l'unlock et
    // accorde le badge aux deux (api/badges/index.php).
    if (!profile.sameEnergyWith) {
      // Portrait d'ORIGINE d'abord : une fois recadré, avatar n'est plus qu'un PNG.
      const mine = profile.avatarSrc || profile.avatar;
      const partner = friends.find((f) => {
        if ((f.social_link_rank ?? 1) < 5) return false;
        const theirs = f.avatar_src || f.avatar_data;
        return (
          (wearsAvatar(mine, SAME_ENERGY_AVATARS.arai) &&
            wearsAvatar(theirs, SAME_ENERGY_AVATARS.chie)) ||
          (wearsAvatar(mine, SAME_ENERGY_AVATARS.chie) &&
            wearsAvatar(theirs, SAME_ENERGY_AVATARS.arai))
        );
      });
      if (partner) {
        profile.sameEnergyWith = partner.user_id ?? partner.id ?? true;
        changed = true;
        saveProfile();
      }
    }
  } catch (e) {
    console.warn("⚠️ Social badge check failed:", e.message);
  }

  if (changed) {
    initializeProfileBadgesData(profile); // tableaux garantis, même sur un profil minimal
    checkAndUnlockBadges(profile, saveProfile);
    await syncBadgesWithBackend(profile, saveProfile);
    renderBadgesPreview(profile);
    renderBadgePicker(profile, saveProfile);
    renderBadgesModal(profile, saveProfile);
  }
}

/**
 * Incrémente uniqueDaysPlayed si aujourd'hui n'a pas encore été compté.
 */
export function trackUniqueDay(profile, saveProfile) {
  const today = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris" })
    .format(new Date())
    .split("/")
    .reverse()
    .join("-");
  if (!profile.uniqueDaysSet) profile.uniqueDaysSet = [];
  if (!profile.uniqueDaysSet.includes(today)) {
    profile.uniqueDaysSet.push(today);
    // Connecté : le compte vient du serveur (pullProfileFromCloud le pose depuis
    // game_sessions) et on n'ajoute qu'aujourd'hui — le prochain pull réaligne.
    // Reprendre la taille du set local ici remettait le compte par appareil (jours
    // d'avant le compte inclus) au-dessus de celui du serveur : Velvet Regular se
    // débloquait chez le joueur, le serveur le refusait (2026-09-19).
    // Anonyme : le set local reste la seule vérité.
    profile.uniqueDaysPlayed = window._currentUser?.id
      ? (profile.uniqueDaysPlayed || 0) + 1
      : profile.uniqueDaysSet.length;
    saveProfile();
  }
  trackP4ConsecutiveDays(profile, saveProfile, today);
}

/**
 * Jours consécutifs joués avec un filtre Persona 4 actif (wallpaper Yukiko's Dungeons).
 * Lit les filtres d'opus actifs dans le localStorage de chaque mode ; si au moins un
 * filtre P4* est actif, incrémente le compteur de jours consécutifs (frontière Paris).
 */
function trackP4ConsecutiveDays(profile, saveProfile, today) {
  const FILTER_KEYS = [
    "filters_Classic",
    "filters_Emoji",
    "silhouetteActiveFilters",
    "filters_AllOutAttack",
    "personaeActiveFilters",
    "musicActiveFilters",
  ];
  let p4Active = false;
  for (const k of FILTER_KEYS) {
    try {
      const v = JSON.parse(localStorage.getItem(k) || "[]");
      if (Array.isArray(v) && v.some((f) => typeof f === "string" && f.startsWith("P4"))) {
        p4Active = true;
        break;
      }
    } catch (_) {
      /* clé absente ou JSON invalide → ignorer */
    }
  }
  if (!p4Active) return;
  if (profile.p4LastDate === today) return; // déjà compté aujourd'hui

  const y = new Date(today + "T12:00:00Z");
  y.setUTCDate(y.getUTCDate() - 1);
  const yesterday = y.toISOString().slice(0, 10);

  profile.p4ConsecutiveDays =
    profile.p4LastDate === yesterday ? (profile.p4ConsecutiveDays || 0) + 1 : 1;
  profile.p4LastDate = today;
  saveProfile();
}

/**
 * Enregistre le mode joué aujourd'hui dans une fenêtre glissante de 7 jours et
 * recalcule profile.weeklyCleanWinModes (titre akechi_pancakes, condition_type
 * 'weekly_clean_modes' — auparavant ce champ n'était jamais écrit, le titre ne
 * pouvait donc jamais se débloquer, cf. DEV_CHANGELOG.md).
 *
 * Miroir de la logique serveur (api/lib/condition_check.php::weekly_clean_modes) :
 * compte les modes DISTINCTS joués sur les 7 derniers jours, peu importe le
 * résultat (win OU give-up). Volontairement PAS restreint aux victoires seules
 * malgré le nom du champ et le texte affiché au joueur ("Win all modes...") —
 * le serveur ne vérifie pas non plus l'absence de give-up (son propre docblock
 * le documente comme une approximation). Un check client plus strict que le
 * serveur bloquerait des déblocages que le serveur accorderait pourtant.
 */
export function trackWeeklyModePlay(profile, saveProfile, mode) {
  const key = normalizeModeKey(mode) ?? mode;
  if (!key) return;

  const today = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris" })
    .format(new Date())
    .split("/")
    .reverse()
    .join("-");

  if (!profile.weeklyModeLog || typeof profile.weeklyModeLog !== "object") {
    profile.weeklyModeLog = {};
  }
  if (!profile.weeklyModeLog[today]) profile.weeklyModeLog[today] = [];
  if (!profile.weeklyModeLog[today].includes(key)) {
    profile.weeklyModeLog[today].push(key);
  }

  // Fenêtre glissante de 7 jours (aujourd'hui inclus) — purge le reste pour ne
  // pas laisser grossir le journal indéfiniment.
  const cutoff = new Date(today + "T12:00:00Z");
  cutoff.setUTCDate(cutoff.getUTCDate() - 6);
  const cutoffKey = cutoff.toISOString().slice(0, 10);
  for (const day of Object.keys(profile.weeklyModeLog)) {
    if (day < cutoffKey) delete profile.weeklyModeLog[day];
  }

  const distinctModes = new Set();
  for (const modes of Object.values(profile.weeklyModeLog)) {
    modes.forEach((m) => distinctModes.add(m));
  }
  profile.weeklyCleanWinModes = distinctModes.size;

  saveProfile();
}

/**
 * Initialise les propriétés du profil liées aux badges
 * @param {Object} profile - Le profil utilisateur
 */
function initializeProfileBadgesData(profile) {
  if (!profile.badges) {
    profile.badges = [];
    console.log("📦 Created profile.badges array");
  }

  if (!profile.selectedBadges) {
    profile.selectedBadges = [];
    console.log("📦 Created profile.selectedBadges array");
  }

  if (!profile.eventCodes) {
    profile.eventCodes = [];
    console.log("📦 Created profile.eventCodes array");
  }

  if (!profile.foundBurnMyDread) {
    profile.foundBurnMyDread = false;
  }

  if (!profile.hasSharedProfile) {
    profile.hasSharedProfile = false;
  }

  if (!profile.foundCrow) {
    profile.foundCrow = false;
  }

  if (!profile.foundBlackMask) {
    profile.foundBlackMask = false;
  }

  if (!profile.pendingBadgeNotifications) {
    profile.pendingBadgeNotifications = [];
  }

  // 🎊 Badges événementiels
  if (!profile.eventBadges) {
    profile.eventBadges = {};
    console.log("📦 Created profile.eventBadges object");
  }

  // ── Nouveaux flags v2.1 ──────────────────────────────────────────────────
  if (profile.classicHintsUsed === undefined) profile.classicHintsUsed = 0;
  if (profile.uniqueDaysPlayed === undefined) profile.uniqueDaysPlayed = 0;
  if (!profile.uniqueDaysSet) profile.uniqueDaysSet = [];
  if (!profile.characterModeMap) profile.characterModeMap = {};

  // Strega
  if (profile.foundHypnos === undefined) profile.foundHypnos = false;
  if (profile.foundMoros === undefined) profile.foundMoros = false;
  if (profile.foundMedea === undefined) profile.foundMedea = false;

  // Twin Fist
  if (profile.foundMakotoNijima === undefined) profile.foundMakotoNijima = false;
  if (profile.foundMakotoNijimaAOA === undefined) profile.foundMakotoNijimaAOA = false;
  if (profile.foundAkihiko === undefined) profile.foundAkihiko = false;
  if (profile.foundAkihikoAOA === undefined) profile.foundAkihikoAOA = false;

  // Twin Spear
  if (profile.foundKotone === undefined) profile.foundKotone = false;
  if (profile.foundKotoneAOA === undefined) profile.foundKotoneAOA = false;
  if (profile.foundKen === undefined) profile.foundKen = false;
  if (profile.foundKenAOA === undefined) profile.foundKenAOA = false;

  // Tradition & Modernité
  if (profile.foundNaotoPersona === undefined) profile.foundNaotoPersona = false;
  if (profile.foundFutabaPersona === undefined) profile.foundFutabaPersona = false;
  if (profile.foundSecretBase === undefined) profile.foundSecretBase = false;
  if (profile.foundWhenMotherWasThere === undefined) profile.foundWhenMotherWasThere = false;

  // Music
  if (profile.gaveUpOnOurLight === undefined) profile.gaveUpOnOurLight = false;
  if (profile.gaveUpOnMemoriesOfYou === undefined) profile.gaveUpOnMemoriesOfYou = false;

  // For Real (Ryuji)
  if (profile.foundRyujiAOA === undefined) profile.foundRyujiAOA = false;
  if (profile.foundRyujiPersona === undefined) profile.foundRyujiPersona = false;

  // Sociaux
  if (!profile.visitedProfileIds) profile.visitedProfileIds = [];
  if (profile.leblanc3FriendsDay === undefined) profile.leblanc3FriendsDay = null;
  if (profile.hasTwoFriends === undefined) profile.hasTwoFriends = false;

  // Événements
  if (profile.playedDec31 === undefined) profile.playedDec31 = false;
  if (profile.playedJan1 === undefined) profile.playedJan1 = false;

  // Gameplay
  if (profile.hasWonFirstTry === undefined) profile.hasWonFirstTry = false;
  if (profile.hasWonAOAFirstTry === undefined) profile.hasWonAOAFirstTry = false;
  if (profile.playedAtNight === undefined) profile.playedAtNight = false;
  if (profile.playedAtNyxHour === undefined) profile.playedAtNyxHour = false;

  // Secrets
  if (profile.hifumiArchivesRead === undefined) profile.hifumiArchivesRead = false;
  if (profile.reportSubmitted === undefined) profile.reportSubmitted = false;

  // Streak restore
  if (profile.streakRestorationUsed === undefined) profile.streakRestorationUsed = false;
}

// ───────────────────────────────────────────────────────────────────────────
// 🔓 VÉRIFICATION ET DÉBLOCAGE DES BADGES
// ───────────────────────────────────────────────────────────────────────────

/**
 * Vérifie tous les badges et débloque ceux qui sont obtenus
 * @param {Object} profile - Le profil utilisateur
 * @param {Function} saveProfile - Fonction de sauvegarde
 */
/**
 * Le serveur accorde-t-il ce badge ?
 *
 * ── Pourquoi on lui demande AVANT d'annoncer quoi que ce soit ───────────────
 * `badge.check()` décide depuis `profile.characterModeMap`, un objet qui ne vit
 * que dans le localStorage du joueur : écrit en ajout seul à chaque victoire,
 * jamais synchronisé, il n'existe dans aucune colonne de `profiles`. Le serveur,
 * lui, décide depuis `game_sessions`. Les deux dérivent dès qu'une session
 * n'arrive pas — 409, hors ligne, autre appareil — et rien ne les recale.
 *
 * L'ancienne version poussait le badge dans le profil, jouait l'animation, PUIS
 * appelait le serveur en `.catch(() => {})`. Le refus partait à la poubelle :
 * le joueur voyait une fête pour un badge qu'il n'aurait jamais, qui disparaissait
 * au `pullProfileFromCloud` suivant et qu'il ne pouvait pas équiper. Signalé en
 * production le 2026-09-25 (Memento Vivere / Déjà Vu).
 *
 * ── Refus ≠ silence ─────────────────────────────────────────────────────────
 * Un 4xx veut dire que le serveur a REGARDÉ et dit non. Une panne réseau ou un
 * 5xx veut dire qu'on n'a pas pu lui demander : on ne conclut alors rien contre
 * le joueur, sans quoi une connexion instable lui coûterait des badges gagnés.
 * La réconciliation serveur (`api/lib/unlock_reconcile.php`) rattrapera de toute
 * façon ce qui lui est dû au prochain `GET /api/badges`.
 *
 * Hors ligne ou non connecté, il n'y a pas de vérité serveur à opposer : le
 * badge reste local, comme avant.
 *
 * @param {string} badgeId
 * @returns {Promise<boolean>} false UNIQUEMENT si le serveur a refusé
 */
async function serveurAccordeBadge(badgeId) {
  const unlock = window._personadleApi?.badges?.unlock;
  if (typeof unlock !== "function") return true;
  try {
    await unlock(badgeId);
    return true;
  } catch (error) {
    const code = Number(error?.status);
    // 401 = pas connecté. Ce n'est pas un refus mais une absence d'interlocuteur :
    // le badge reste local, comme pour un invité, et la réconciliation tranchera
    // à la connexion.
    if (code === 401) return true;
    const refus = code >= 400 && code < 500;
    if (refus) console.warn(`⛔ Badge refusé par le serveur : ${badgeId} (HTTP ${code})`);
    return !refus;
  }
}

async function checkAndUnlockBadges(profile, saveProfile) {
  // Normal + Expert : une victoire Expert est une victoire (2026-09-19) — le serveur
  // compte pareil (condition_check.php), on tente donc l'unlock au même moment que lui.
  const stats = statsForUnlocks(profile.stats);
  const candidats = [];

  badgesList.forEach((badge) => {
    // Si déjà débloqué, on passe
    if (profile.badges.includes(badge.id)) {
      return;
    }

    try {
      // La condition locale ne fait que PROPOSER : elle n'accorde plus rien.
      if (badge.check(stats, profile)) candidats.push(badge);
    } catch (error) {
      console.error(`❌ Error checking badge ${badge.id}:`, error);
    }
  });

  if (candidats.length === 0) return;

  // Un par un : un badge refusé ne doit pas emporter avec lui ceux de la même
  // fournée qui sont réellement gagnés.
  const accordes = [];
  for (const badge of candidats) {
    if (await serveurAccordeBadge(badge.id)) {
      console.log(`🎉 Badge unlocked: ${badge.name} (${badge.id})`);
      // La synchro du profil a pu l'ajouter pendant la réponse
      profile.badges = [...new Set([...(profile.badges ?? []), badge.id])];
      accordes.push(badge);
    }
  }

  // Sauvegarder et notifier — uniquement ce que le serveur a laissé passer.
  if (accordes.length > 0) {
    saveProfile();
    console.log(`✅ ${accordes.length} new badge(s) unlocked!`);

    // Afficher les notifications uniquement pour les badges jamais montrés
    let seenAnims = [];
    try {
      seenAnims = JSON.parse(localStorage.getItem("_seenBadgeAnimIds") || "[]");
    } catch {}
    let delay = 0;
    accordes.forEach((badge) => {
      if (!seenAnims.includes(badge.id)) {
        seenAnims.push(badge.id);
        const d = delay;
        setTimeout(() => showBadgeNotification(badge), d);
        delay += 500;
      }
    });
    localStorage.setItem("_seenBadgeAnimIds", JSON.stringify(seenAnims));
  }
}

/**
 * Vérifie et affiche les notifications de badges en attente
 * @param {Object} profile - Le profil utilisateur
 * @param {Function} saveProfile - Fonction de sauvegarde
 */
function checkPendingBadgeNotifications(profile, saveProfile) {
  if (!profile.pendingBadgeNotifications || profile.pendingBadgeNotifications.length === 0) {
    return;
  }

  // Filtrer les badges dont l'animation a déjà été montrée (clé indépendante du profil)
  let seenAnims = [];
  try {
    seenAnims = JSON.parse(localStorage.getItem("_seenBadgeAnimIds") || "[]");
  } catch {}

  const toNotify = profile.pendingBadgeNotifications.filter((id) => !seenAnims.includes(id));
  console.log(
    "🔔 Pending badge notifications:",
    profile.pendingBadgeNotifications,
    "→ to show:",
    toNotify
  );

  let delay = 0;
  toNotify.forEach((badgeId) => {
    const badge = getBadgeById(badgeId);
    if (badge) {
      seenAnims.push(badgeId);
      const d = delay;
      setTimeout(() => showBadgeNotification(badge), d);
      delay += 500;
    }
  });

  if (toNotify.length) localStorage.setItem("_seenBadgeAnimIds", JSON.stringify(seenAnims));

  // Vider la liste des notifications en attente
  profile.pendingBadgeNotifications = [];
  saveProfile();
}

/**
 * Débloque manuellement un badge (pour les codes événements)
 * @param {Object} profile - Le profil utilisateur
 * @param {Function} saveProfile - Fonction de sauvegarde
 * @param {string} badgeId - L'ID du badge à débloquer
 * @returns {boolean} - True si le badge a été débloqué
 */
export function unlockBadge(profile, saveProfile, badgeId) {
  if (profile.badges.includes(badgeId)) {
    console.log(`⚠️ Badge ${badgeId} already unlocked`);
    return false;
  }

  const badge = getBadgeById(badgeId);
  if (!badge) {
    console.error(`❌ Badge ${badgeId} not found`);
    return false;
  }

  console.log(`🔓 Manually unlocking badge: ${badge.name}`);
  profile.badges.push(badgeId);
  saveProfile();
  showBadgeNotification(badge);
  window._personadleApi?.badges?.unlock(badgeId).catch(() => {});

  return true;
}

// ───────────────────────────────────────────────────────────────────────────
// 🎉 NOTIFICATIONS DE BADGES
// ───────────────────────────────────────────────────────────────────────────

/**
 * Affiche une notification de déblocage de badge (via la file — ne se superpose pas).
 * @param {Object} badge - Le badge débloqué
 */
function showBadgeNotification(badge) {
  queueNotification(badge);
}

/**
 * Affiche immédiatement une notification ; appelle `onDone` une fois terminée.
 * Appelée exclusivement par _drainNotifQueue().
 */
function _showBadgeNotificationImmediate(badge, onDone) {
  const notif = document.createElement("div");
  notif.className = "badge-notification";
  notif.style.cursor = "pointer";
  const _k = "badges.notification_title";
  const _r = window.i18n?.t?.(_k);
  const notifTitle = _r && _r !== _k ? _r : "🎖️ Badge Unlocked!";
  const name = getBadgeName(badge);
  const desc = getBadgeDescription(badge);

  notif.innerHTML = `
    <div class="badge-notif-content">
      <img src="${badge.img}" alt="${name}" onerror="this.src=new URL('./images/default.png',import.meta.url).href">
      <div>
        <h4>${notifTitle}</h4>
        <p><strong>${name}</strong></p>
        <small>${desc}</small>
      </div>
    </div>
  `;

  document.body.appendChild(notif);

  // Click : ferme immédiatement et passe à la suivante
  notif.onclick = () => {
    notif.remove();
    showBadgeZoom(badge);
    onDone();
  };

  // Animation d'entrée
  setTimeout(() => notif.classList.add("show"), 100);

  // Animation de sortie → puis callback pour la suivante
  setTimeout(() => {
    notif.classList.remove("show");
    setTimeout(() => {
      notif.remove();
      onDone();
    }, 300);
  }, NOTIFICATION_DURATION);
}

/**
 * Affiche le zoom du badge avec tous les détails.
 *
 * Délègue à `ouvrirFiche()` : la modale `.badge-zoom-modal` était écrite ici ET
 * dans `badge_inspect.js`, avec deux habillages différents selon par où le
 * joueur arrivait. Une seule implémentation désormais — celle de la prod.
 *
 * `debloque: true` est correct par construction, et évite d'avoir à passer le
 * profil : on n'arrive ici que depuis la notification de déblocage d'un badge
 * qu'on vient d'obtenir.
 *
 * @param {Object} badge - Le badge à afficher
 */
function showBadgeZoom(badge) {
  ouvrirFiche(
    badge,
    {
      name: getBadgeName(badge),
      condition: getBadgeCondition(badge, true),
      description: getBadgeDescription(badge),
    },
    true
  );
}

// ───────────────────────────────────────────────────────────────────────────
// 🏅 BADGES ÉPINGLÉS (4 emplacements sur la carte d'identité)
// ───────────────────────────────────────────────────────────────────────────

/** t(key) renvoie la clé si absente — cf. CLAUDE.md §5. */
function _tr(key, fallback) {
  const r = window.i18n?.t?.(key);
  return r != null && r !== key ? r : fallback;
}

/**
 * Les textes de la fiche d'un badge, dans la langue courante.
 *
 * Partagé par la grille de l'atelier et la rangée épinglée du profil : les deux
 * ouvrent la MÊME fiche, et dupliquer la construction, c'était se garantir deux
 * comportements divergents au premier ajout de champ.
 *
 * @returns {{badge:object, debloque:boolean, textes:object}|null}
 */
function ficheBadge(profile, id) {
  // Les id viennent du DOM (dataset), donc en chaîne, alors que badgesList les
  // porte en nombre — comparer sans convertir ne trouve jamais rien.
  const badge = badgesList.find((b) => String(b.id) === String(id));
  if (!badge) return null;
  const debloque = (profile.badges || []).includes(badge.id);
  return {
    badge,
    debloque,
    textes: {
      name: getBadgeName(badge),
      condition: getBadgeCondition(badge, debloque),
      description: getBadgeDescription(badge),
    },
  };
}
/**
 * Rend les 4 emplacements de badges épinglés sur la carte d'identité (2.2).
 * Un emplacement rempli montre le badge (clic = zoom, cf. share-card.js) avec
 * une croix pour le désépingler ; un emplacement vide est un « + » qui ouvre
 * l'onglet Badges de l'atelier. Toujours 4 cases : le joueur voit d'un coup
 * d'œil ce qu'il lui reste à remplir, sans texte à lire.
 * @param {Object} profile - Le profil utilisateur
 */
export function renderBadgesPreview(profile) {
  const preview = document.getElementById("previewBadges");
  if (!preview) return;

  const ids = (profile.selectedBadges || []).slice(0, MAX_SELECTED_BADGES);
  preview.innerHTML = "";

  ids.forEach((id) => {
    const strId = String(id);
    const badge = badgesList.find((b) => b.id === id);
    if (!badge) return;
    const name = getBadgeName(badge);
    const slot = document.createElement("div");
    slot.className = "pin-slot pin-slot--filled";
    slot.dataset.badgeId = strId;

    const img = document.createElement("img");
    img.src = badge.img;
    img.alt = name;
    img.title = name;
    img.className = "badge-preview-img";
    img.dataset.badgeId = strId;
    img.onerror = () => {
      img.src = new URL("./images/default.png", import.meta.url).href;
    };
    slot.appendChild(img);

    const unpin = document.createElement("button");
    unpin.type = "button";
    unpin.className = "pin-unpin";
    unpin.dataset.unpin = strId;
    unpin.setAttribute("aria-label", `${_tr("profile.unpin_badge", "Unpin")} — ${name}`);
    unpin.title = _tr("profile.unpin_badge", "Unpin");
    unpin.textContent = "✕";
    unpin.onclick = (e) => {
      e.stopPropagation();
      toggleBadgeSelection(profile, _lastSaveProfile, strId);
    };
    slot.appendChild(unpin);
    preview.appendChild(slot);
  });

  // Une seule case « + », et seulement s'il reste de la place : quatre cadres en
  // pointillés côte à côte laissaient un grand vide dès qu'on n'avait qu'un ou
  // deux badges (retour Hamza du 2026-09-16). Le tout est centré, donc l'affichage
  // s'adapte au nombre.
  if (ids.length < MAX_SELECTED_BADGES) {
    const empty = document.createElement("button");
    empty.type = "button";
    empty.className = "pin-slot pin-slot--empty";
    empty.setAttribute("aria-label", _tr("profile.pin_badge", "Pin a badge"));
    empty.title = _tr("profile.pin_badge", "Pin a badge");
    empty.textContent = "+";
    empty.onclick = () => openAtelier("badges");
    preview.appendChild(empty);
  }

  // Réordonnancement : posé APRÈS le rendu, puisque la rangée est reconstruite à
  // chaque fois. Le nouvel ordre passe par le même chemin de sauvegarde que
  // l'épinglage — c'est le même champ.
  initBadgeReorder(
    preview,
    profile,
    (ordre) => {
      profile.selectedBadges = ordre;
      _lastSaveProfile?.();
      renderBadgesPreview(profile);
    },
    // Cliquer un badge déjà épinglé ouvre sa fiche. Jusqu'ici ce clic ne faisait
    // RIEN : la seule façon de relire la condition d'un de ses propres badges
    // était de retourner dans l'atelier et de le retrouver dans la grille
    // (retour Hamza du 2026-09-24). Le ✕ garde sa priorité, et le seuil de
    // glissement distingue déjà le clic du déplacement.
    (id) => {
      const f = ficheBadge(profile, id);
      if (f) ouvrirFiche(f.badge, f.textes, f.debloque);
    }
  );

  window.dispatchEvent(new CustomEvent("badgesRendered"));
}

/**
 * Rend l'onglet Badges de l'atelier : uniquement les badges débloqués, en
 * vignettes cliquables — épinglé = bordure accent + ✓. Le catalogue complet
 * (verrouillés, conditions) reste dans la modale « See All Badges ».
 * @param {Object} profile - Le profil utilisateur
 * @param {Function} saveProfile - Fonction de sauvegarde
 */
export function renderBadgePicker(profile, saveProfile) {
  const grid = document.getElementById("badgePickGrid");
  if (!grid) return;
  if (saveProfile) _lastSaveProfile = saveProfile;

  const unlocked = badgesList.filter((b) => (profile.badges || []).includes(b.id));
  const selected = profile.selectedBadges || [];
  const hint = document.getElementById("badgePickHint");
  if (hint) {
    hint.dataset.count = `${selected.length}/${MAX_SELECTED_BADGES}`;
  }

  if (!unlocked.length) {
    grid.innerHTML = `<p class="badge-pick-empty">${_tr(
      "profile.pick_empty",
      "No badge unlocked yet — play a few games, they will show up here."
    )}</p>`;
    return;
  }

  grid.innerHTML = unlocked
    .map((badge) => {
      const pinned = selected.includes(badge.id);
      const name = getBadgeName(badge);
      return `
        <button type="button" class="badge-pick${pinned ? " badge-pick--pinned" : ""}"
                data-id="${badge.id}" aria-pressed="${pinned}" title="${name}">
          <span class="badge-pick-thumb">
            <img src="${badge.img}" alt="" loading="lazy"
                 onerror="this.src=new URL('./images/default.png',import.meta.url).href">
            ${pinned ? '<span class="badge-pick-check" aria-hidden="true">✓</span>' : ""}
          </span>
          <span class="badge-pick-name">${name}</span>
        </button>`;
    })
    .join("");

  grid.onclick = (e) => {
    const btn = e.target.closest(".badge-pick");
    if (!btn) return;
    toggleBadgeSelection(profile, _lastSaveProfile, btn.dataset.id);
  };
}

// ───────────────────────────────────────────────────────────────────────────
// 📋 MODAL DE GESTION DES BADGES
// ───────────────────────────────────────────────────────────────────────────

/**
 * Affiche la modal complète avec tous les badges
 * @param {Object} profile - Le profil utilisateur
 * @param {Function} saveProfile - Fonction de sauvegarde
 */
export function renderBadgesModal(profile, saveProfile) {
  _lastSaveProfile = saveProfile;
  const grid = document.getElementById("badgesGrid");
  const counter = document.getElementById("badgesCounter");
  const openBtn = document.getElementById("openBadgesModal");
  const modal = document.getElementById("badgesModal");
  const closeBtn = document.getElementById("closeBadgesModal");

  if (!grid) {
    console.warn("⚠️ badgesGrid element not found");
    return;
  }

  // Regrouper les badges par catégorie (secrets non débloqués masqués)
  const categoryOrder = [
    BADGE_CATEGORIES.ACHIEVEMENT,
    BADGE_CATEGORIES.STREAK,
    BADGE_CATEGORIES.EVENT,
    BADGE_CATEGORIES.SOCIAL,
    BADGE_CATEGORIES.SECRET,
  ];

  const grouped = {};
  categoryOrder.forEach((cat) => {
    grouped[cat] = [];
  });

  badgesList.forEach((badge) => {
    // Masquer les secrets non débloqués
    if (badge.secret && !profile.badges.includes(badge.id)) return;
    const cat = badge.category || BADGE_CATEGORIES.ACHIEVEMENT;
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(badge);
  });

  // Générer le HTML par sections
  let html = "";
  categoryOrder.forEach((cat) => {
    const badges = grouped[cat];
    if (!badges || badges.length === 0) return;

    const unlockedInCat = badges.filter((b) => profile.badges.includes(b.id)).length;
    const catLabel = getCategoryLabel(cat);

    html += `
      <div class="badges-category-section" data-category="${cat}">
        <button class="badges-category-header" aria-expanded="true">
          <span class="badges-category-title">${catLabel}</span>
          <span class="badges-category-right">
            <span class="badges-category-count">${unlockedInCat}/${badges.length}</span>
            <span class="badges-category-chevron" aria-hidden="true">▼</span>
          </span>
        </button>
        <div class="badges-grid-wrap">
        <div class="badges-grid">
          ${badges
            .map((badge) => {
              const isUnlocked = profile.badges.includes(badge.id);
              const isSelected = profile.selectedBadges.includes(badge.id);
              const name = getBadgeName(badge);
              const desc = getBadgeDescription(badge);
              const cond = getBadgeCondition(badge, isUnlocked);

              return `
              <div
                class="badge-item ${!isUnlocked ? "locked" : ""} ${isSelected ? "selected" : ""}"
                data-id="${badge.id}"
                data-unlocked="${isUnlocked}"
              >
                <img
                  src="${badge.img}"
                  alt="${name}"
                  loading="lazy"
                  decoding="async"
                  onerror="this.src=new URL('./images/default.png',import.meta.url).href"
                >
                <p>${name}</p>
                ${isSelected ? '<span class="check-mark">✓</span>' : ""}
                <div class="badge-tooltip">
                  ${isUnlocked ? "🔓" : "🔒"} <strong>${name}</strong><br>
                  <span>${cond}</span><br>
                  <small style="opacity:0.8;">${desc}</small>
                </div>
              </div>
            `;
            })
            .join("")}
        </div>
        </div>
      </div>
    `;
  });

  grid.innerHTML = html;

  // Mettre à jour le compteur
  updateBadgeCounter(profile, counter);

  // Attacher les événements de clic
  attachBadgeClickEvents(profile, saveProfile, grid);

  // L'œil : consulter la fiche d'un badge SANS l'épingler. Posé après les clics
  // de carte, et il arrête leur propagation — sinon regarder un badge
  // reviendrait à le modifier.
  initBadgeInspect(grid, (id) => ficheBadge(profile, id));

  // Configurer l'ouverture/fermeture de la modal
  setupModalControls(openBtn, closeBtn, modal);

  // Catégories collapsibles
  setupCategoryCollapse(grid);

  // Recherche en temps réel
  setupBadgesSearch(grid);

  // Ajuster les tooltips après le rendu
  setTimeout(() => adjustTooltipPositions(), 100);

  console.log("✅ Badges modal rendered");
}

/**
 * Met à jour le compteur de badges
 * @param {Object} profile - Le profil utilisateur
 * @param {HTMLElement} counter - L'élément du compteur
 */
function updateBadgeCounter(profile, counter) {
  if (!counter) return;

  const totalBadges = badgesList.length;
  const unlockedBadges = profile.badges.length;
  const percentage = Math.round((unlockedBadges / totalBadges) * 100);

  const t = window.i18n?.t;
  const unlockedLabel =
    t && !t("profile.badges_unlocked").startsWith("profile.")
      ? t("profile.badges_unlocked")
      : "badges unlocked";

  counter.innerHTML = `
    🔓 <strong>${unlockedBadges} / ${totalBadges}</strong> ${unlockedLabel}
    <span style="opacity:0.7;">(${percentage}%)</span>
  `;
}

/**
 * Attache les événements de clic sur les badges
 * @param {Object} profile - Le profil utilisateur
 * @param {Function} saveProfile - Fonction de sauvegarde
 * @param {HTMLElement} grid - La grille de badges
 */
function attachBadgeClickEvents(profile, saveProfile, grid) {
  grid.querySelectorAll(".badge-item").forEach((element) => {
    element.onclick = () => {
      const badgeId = element.dataset.id;
      const isUnlocked = element.dataset.unlocked === "true";

      if (isUnlocked) {
        toggleBadgeSelection(profile, saveProfile, badgeId);
      } else {
        // Feedback visuel pour badge verrouillé
        element.style.animation = "shake 0.3s";
        setTimeout(() => {
          element.style.animation = "";
        }, 300);
      }
    };
  });
}

/**
 * Replie / déplie une catégorie. `overflow: hidden` n'est posé sur le bloc que
 * pendant l'animation (classe is-animating) et à l'état replié : à l'état ouvert
 * il coupait la bulle d'info de la première rangée (badges.css).
 */
function setCategoryCollapsed(section, collapsed) {
  const wrap = section.querySelector(".badges-grid-wrap");
  if (wrap && !collapsed && section.classList.contains("collapsed")) {
    wrap.classList.add("is-animating");
    const done = (e) => {
      if (e && e.target !== wrap) return;
      wrap.classList.remove("is-animating");
      wrap.removeEventListener("transitionend", done);
    };
    wrap.addEventListener("transitionend", done);
    // Filet si transitionend ne vient pas (onglet en arrière-plan, reduced motion).
    setTimeout(done, 600);
  }
  section.classList.toggle("collapsed", collapsed);
  section
    .querySelector(".badges-category-header")
    ?.setAttribute("aria-expanded", String(!collapsed));
}

function setupCategoryCollapse(grid) {
  grid.querySelectorAll(".badges-category-header").forEach((header) => {
    header.addEventListener("click", () => {
      const section = header.closest(".badges-category-section");
      setCategoryCollapsed(section, !section.classList.contains("collapsed"));
    });
  });
}

function setupBadgesSearch(grid) {
  const input = document.getElementById("badgesSearch");
  if (!input) return;
  input.value = "";
  input.oninput = () => {
    const q = input.value.toLowerCase().trim();
    grid.querySelectorAll(".badges-category-section").forEach((section) => {
      let anyVisible = false;
      section.querySelectorAll(".badge-item").forEach((item) => {
        const name = (item.querySelector("p")?.textContent || "").toLowerCase();
        const show = !q || name.includes(q);
        item.style.display = show ? "" : "none";
        if (show) anyVisible = true;
      });
      section.style.display = anyVisible ? "" : "none";
      // Auto-expand sections that have matching results
      if (q && anyVisible) setCategoryCollapsed(section, false);
    });
  };
}

/**
 * Configure les contrôles de la modal (ouverture/fermeture)
 * @param {HTMLElement} openBtn - Bouton d'ouverture
 * @param {HTMLElement} closeBtn - Bouton de fermeture
 * @param {HTMLElement} modal - La modal
 */
function setupModalControls(openBtn, closeBtn, modal) {
  if (openBtn && modal) {
    openBtn.onclick = () => {
      modal.classList.remove("hidden");
      console.log("📂 Badges modal opened");
    };
  }

  if (closeBtn && modal) {
    closeBtn.onclick = () => {
      modal.classList.add("hidden");
      console.log("📁 Badges modal closed");
    };
  }

  // Fermer en cliquant en dehors. La modale des badges n'a PAS de fond : c'est
  // une boîte centrée posée sur la page, donc « cliquer à côté » veut dire
  // cliquer n'importe où hors de la boîte (retour Hamza du 2026-09-16). Escape
  // ferme aussi.
  if (modal && !modal._outsideBound) {
    modal._outsideBound = true;
    document.addEventListener("click", (e) => {
      if (modal.classList.contains("hidden")) return;
      if (modal.contains(e.target)) return;
      if (openBtn && (e.target === openBtn || openBtn.contains(e.target))) return;
      modal.classList.add("hidden");
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modal.classList.contains("hidden")) {
        modal.classList.add("hidden");
      }
    });
  }

  // Plus de bouton « Sauvegarder » ici : depuis la 2.2 chaque clic épingle et
  // envoie tout de suite (voir profile/atelier.js), un bouton Save ne ferait que
  // laisser croire qu'il faut penser à l'utiliser.
}

/**
 * Ajuste dynamiquement la position des tooltips pour éviter les débordements
 */
function adjustTooltipPositions() {
  const modal = document.getElementById("badgesModal");
  if (!modal) return;

  document.querySelectorAll(".badge-item").forEach((item) => {
    const tooltip = item.querySelector(".badge-tooltip");
    if (!tooltip) return;

    item.addEventListener("mouseenter", function adjustOnHover() {
      const modalRect = modal.getBoundingClientRect();

      setTimeout(() => {
        // Tout se calcule depuis la géométrie du BADGE et la taille de la bulle,
        // jamais depuis la position courante de la bulle : celle-ci dépend des
        // styles inline du survol précédent et des règles nth-child de badges.css
        // (écrites pour 4 colonnes, fausses dès que la grille auto-fill en a 2
        // ou 3) — mesurer la bulle, c'était mesurer le résultat d'un calcul faux.
        const itemRect = item.getBoundingClientRect();
        const w = tooltip.offsetWidth;
        const h = tooltip.offsetHeight;
        const margin = 10;

        // Verticalement d'abord : la modale est le conteneur de défilement, tout
        // ce qui passe au-dessus de son bord haut est coupé. Première rangée d'une
        // catégorie collée en haut → la bulle bascule SOUS le badge (signalé par
        // un joueur, 2.2). `bottom: 110%` place la bulle à 10 % de la hauteur du
        // badge au-dessus de lui, plus les 10 px du survol.
        const topIfAbove = itemRect.top - itemRect.height * 0.1 - h - margin;
        const below = topIfAbove < modalRect.top + margin;
        tooltip.classList.toggle("badge-tooltip--below", below);
        const dy = below ? "10px" : "-10px";

        const centerX = itemRect.left + itemRect.width / 2;

        // Déborde à gauche
        if (centerX - w / 2 < modalRect.left + margin) {
          tooltip.style.left = "0";
          tooltip.style.right = "auto";
          tooltip.style.transform = `translateX(0) translateY(${dy})`;
        }
        // Déborde à droite
        else if (centerX + w / 2 > modalRect.right - margin) {
          tooltip.style.left = "auto";
          tooltip.style.right = "0";
          tooltip.style.transform = `translateX(0) translateY(${dy})`;
        }
        // Centré (position normale)
        else {
          tooltip.style.left = "50%";
          tooltip.style.right = "auto";
          tooltip.style.transform = `translate(-50%, ${dy})`;
        }
      }, 10);
    });
  });
}

// ───────────────────────────────────────────────────────────────────────────
// ✅ SÉLECTION DE BADGES (Maximum 4)
// ───────────────────────────────────────────────────────────────────────────

/**
 * Bascule la sélection d'un badge
 * @param {Object} profile - Le profil utilisateur
 * @param {Function} saveProfile - Fonction de sauvegarde
 * @param {string} badgeId - L'ID du badge
 */
export function toggleBadgeSelection(profile, saveProfile, badgeId) {
  const selectedBadges = profile.selectedBadges || [];
  const isCurrentlySelected = selectedBadges.includes(badgeId);

  if (isCurrentlySelected) {
    // Désélectionner
    profile.selectedBadges = selectedBadges.filter((id) => id !== badgeId);
    console.log(`➖ Badge deselected: ${badgeId}`);
  } else {
    // Vérifier la limite
    if (selectedBadges.length >= MAX_SELECTED_BADGES) {
      showSelectionLimitAlert();
      return;
    }

    // Sélectionner
    profile.selectedBadges.push(badgeId);
    console.log(`➕ Badge selected: ${badgeId}`);
  }

  // Sauvegarder et rafraîchir
  saveProfile();
  renderBadgesPreview(profile);
  renderBadgePicker(profile, saveProfile);
  renderBadgesModal(profile, saveProfile);
}

/**
 * Affiche une alerte quand la limite de sélection est atteinte
 */
function showSelectionLimitAlert() {
  const alertDiv = document.createElement("div");
  alertDiv.className = "badge-limit-alert";
  alertDiv.innerHTML = `
    <div class="alert-content">
      ⚠️ ${_tr("profile.pin_limit", `You can only pin <strong>${MAX_SELECTED_BADGES} badges</strong>!`)}<br>
      <small>${_tr("profile.pin_limit_hint", "Unpin one first.")}</small>
    </div>
  `;

  document.body.appendChild(alertDiv);

  setTimeout(() => alertDiv.classList.add("show"), 100);
  setTimeout(() => {
    alertDiv.classList.remove("show");
    setTimeout(() => alertDiv.remove(), 300);
  }, 2500);
}

// ───────────────────────────────────────────────────────────────────────────
// 🎟️ SYSTÈME DE CODES ÉVÉNEMENTIELS
// ───────────────────────────────────────────────────────────────────────────

/**
 * Configure le système de saisie de codes événementiels
 * @param {Object} profile - Le profil utilisateur
 * @param {Function} saveProfile - Fonction de sauvegarde
 */
function setupEventCodeRedeem(profile, saveProfile) {
  const input = document.getElementById("eventCodeInput");
  const btn = document.getElementById("redeemEventCodeBtn");
  const msg = document.getElementById("eventCodeMessage");

  if (!input || !btn) {
    console.warn("⚠️ Event code elements not found");
    return;
  }

  btn.onclick = () => handleEventCodeSubmit(profile, saveProfile, input, msg);

  // Permettre l'envoi avec Enter
  input.onkeypress = (e) => {
    if (e.key === "Enter") {
      handleEventCodeSubmit(profile, saveProfile, input, msg);
    }
  };

  console.log("✅ Event code system initialized");
}

/**
 * Gère la soumission d'un code événementiel
 * @param {Object} profile - Le profil utilisateur
 * @param {Function} saveProfile - Fonction de sauvegarde
 * @param {HTMLInputElement} input - Le champ de saisie
 * @param {HTMLElement} msg - L'élément de message
 */
/** Traduction avec repli — t() renvoie la clé si absente (CLAUDE.md §5). */
function tCode(key, fallback) {
  const r = window.i18n?.t?.(key);
  return r != null && r !== key ? r : fallback;
}

export async function handleEventCodeSubmit(profile, saveProfile, input, msg) {
  const code = input.value.trim().toUpperCase();

  // Vérifier que le code n'est pas vide
  if (!code) {
    showCodeMessage(
      msg,
      tCode("badges.event_code_empty", "⚠️ Please enter a code first!"),
      "warning"
    );
    return;
  }

  // Le catalogue de codes (event_codes) vit côté serveur — géré par l'admin
  // (api/admin/event_codes.php), jamais dupliqué en JS. Un code créé en admin
  // doit fonctionner immédiatement sans nouveau déploiement.
  const api = window._personadleApi;
  if (!api) {
    showCodeMessage(
      msg,
      tCode("badges.event_code_failed", "⚠️ Couldn't reach the server. Try again in a moment."),
      "error"
    );
    input.value = "";
    return;
  }

  try {
    const res = await api.badges.redeem(code);
    input.value = "";

    // Un profil enregistré avant l'ajout du champ n'a pas la clé : `initProfile()`
    // ne pose `eventCodes: []` que sur un profil NEUF. Sans ce garde-fou,
    // `.includes()` lève un TypeError APRÈS que le serveur a accordé le badge —
    // et le catch l'annonçait au joueur comme un code invalide.
    if (!Array.isArray(profile.eventCodes)) profile.eventCodes = [];
    if (!Array.isArray(profile.badges)) profile.badges = [];

    if (!profile.eventCodes.includes(code)) profile.eventCodes.push(code);

    // Depuis la 2.4 (migration 057), un code accorde un badge, un titre, ou les
    // deux : `badge_id` peut être null.
    const badge = res.badge_id ? getBadgeById(res.badge_id) : null;
    if (badge && !profile.badges.includes(badge.id)) {
      profile.badges.push(badge.id);
      showBadgeNotification(badge);
    }
    // Les titres viennent de GET /api/titles (le serveur est la liste) : la page
    // profil les recharge sur cet événement (profile-page.js).
    if (res.title_slug) window.dispatchEvent(new CustomEvent("personadle:titles-changed"));

    saveProfile();
    renderBadgesModal(profile, saveProfile);
    renderBadgesPreview(profile);
    renderBadgePicker(profile, saveProfile);
    showCodeMessage(
      msg,
      res.title_slug && res.badge_id
        ? tCode("badges.event_code_both_success", "🎉 Code redeemed! Badge and title unlocked.")
        : res.title_slug
          ? tCode("badges.event_code_title_success", "🎉 Code redeemed! A new title is waiting in your titles.")
          : tCode("badges.event_code_success", "🎉 Badge unlocked successfully!"),
      "success"
    );
  } catch (e) {
    input.value = "";

    // Chaque cause a son message. Auparavant tout ce qui n'était ni 409 ni 410
    // devenait « code invalide » : un joueur déconnecté (401) ou victime d'une
    // coupure réseau croyait s'être trompé et réessayait un code pourtant bon.
    switch (e?.status) {
      case 401:
        showCodeMessage(
          msg,
          tCode(
            "badges.event_code_signin",
            "🔒 Sign in to redeem a code — badges are saved to your account."
          ),
          "warning"
        );
        break;
      case 409:
        showCodeMessage(
          msg,
          tCode("badges.event_code_already", "✅ You already redeemed this code!"),
          "success"
        );
        break;
      case 410:
        showCodeMessage(
          msg,
          tCode("badges.event_code_expired", "⏰ This event is not active yet or has expired."),
          "error"
        );
        break;
      case 400:
      case 404:
        // Les deux seuls cas où le code est réellement en cause.
        showCodeMessage(
          msg,
          tCode("badges.event_code_error", "❌ Invalid code. Check your spelling!"),
          "error"
        );
        break;
      default:
        // 500, panne réseau, ou bug client : ne jamais accuser le code.
        showCodeMessage(
          msg,
          tCode("badges.event_code_failed", "⚠️ Couldn't reach the server. Try again in a moment."),
          "error"
        );
    }
  }
}

/**
 * Affiche un message de retour pour les codes
 * @param {HTMLElement} element - L'élément du message
 * @param {string} text - Le texte à afficher
 * @param {string} type - Le type de message (success, error, warning)
 */
function showCodeMessage(element, text, type) {
  if (!element) return;

  const colors = {
    error: "#e74c3c",
    success: "#2ecc71",
    warning: "#f39c12",
  };

  element.textContent = text;
  element.style.color = colors[type] || colors.warning;
  element.style.opacity = "1";

  setTimeout(() => {
    element.style.opacity = "0";
    setTimeout(() => {
      element.textContent = "";
    }, 300);
  }, MESSAGE_DISPLAY_DURATION);
}

// ───────────────────────────────────────────────────────────────────────────
// 📤 FONCTIONS UTILITAIRES PUBLIQUES
// ───────────────────────────────────────────────────────────────────────────

/**
 * Récupère les badges sélectionnés pour le partage de profil
 * @param {Object} profile - Le profil utilisateur
 * @returns {Array} - Les badges sélectionnés (max 4)
 */
export function getBadgesForShare(profile) {
  const result = [];
  for (const id of profile.selectedBadges || []) {
    if (result.length >= MAX_SELECTED_BADGES) break;
    const badge = badgesList.find((b) => b.id === id);
    if (badge) result.push(badge);
  }
  return result;
}

/**
 * Marque le profil comme partagé (débloque le badge "Take The Pose")
 * @param {Object} profile - Le profil utilisateur
 * @param {Function} saveProfile - Fonction de sauvegarde
 */
export function markProfileAsShared(profile, saveProfile) {
  if (!profile.hasSharedProfile) {
    profile.hasSharedProfile = true;
    console.log("📸 Profile marked as shared!");
    saveProfile();

    // Vérifier et débloquer les badges
    checkAndUnlockBadges(profile, saveProfile);
  }
}

/**
 * Force la vérification de tous les badges (utile après une action spéciale)
 * @param {Object} profile - Le profil utilisateur
 * @param {Function} saveProfile - Fonction de sauvegarde
 */
export function forceCheckBadges(profile, saveProfile) {
  console.log("🔄 Forcing badge check...");
  checkAndUnlockBadges(profile, saveProfile);
  renderBadgesModal(profile, saveProfile);
  renderBadgesPreview(profile);
  renderBadgePicker(profile, saveProfile);
}

// ═══════════════════════════════════════════════════════════════════════════
// 🎊 PERSONADLE - GESTIONNAIRE DE BADGES ÉVÉNEMENTIELS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Vérifie et débloque automatiquement les badges événementiels selon la date
 */
export function checkEventBadges(inMemoryProfile) {
  // Quand appelée depuis initBadgesSystem, on reçoit le profil en mémoire et on le
  // modifie directement — sinon la sauvegarde ultérieure écraserait nos changements.
  // Quand appelée de manière autonome (intervalle horaire), on lit/écrit localStorage.
  const standalone = !inMemoryProfile || typeof inMemoryProfile !== "object";
  const profile = standalone
    ? JSON.parse(localStorage.getItem("personaUserProfile"))
    : inMemoryProfile;

  if (!profile) {
    console.warn("⚠️ No profile found, skipping event badges check");
    return;
  }

  // Initialiser les propriétés si nécessaire
  if (!profile.eventBadges) {
    profile.eventBadges = {};
  }

  if (!profile.pendingBadgeNotifications) {
    profile.pendingBadgeNotifications = [];
  }

  const today = new Date();
  const month = today.getMonth() + 1; // 1 = janvier, 4 = avril
  const day = today.getDate();

  // _seenBadgeAnimIds persiste indépendamment du profil — résiste aux re-logins
  let seenAnims = [];
  try {
    seenAnims = JSON.parse(localStorage.getItem("_seenBadgeAnimIds") || "[]");
  } catch {}

  // Helper : ajoute à pending uniquement si jamais montré
  const _queueEvent = (id) => {
    if (!seenAnims.includes(id) && !profile.pendingBadgeNotifications.includes(id)) {
      profile.pendingBadgeNotifications.push(id);
    }
  };

  let hasChanges = false;

  // ═══════════════════════════════════════════════════════════════════════
  // 🌸 BADGE RENTRÉE (1er avril - Rentrée scolaire japonaise)
  // ═══════════════════════════════════════════════════════════════════════
  if (month === 4 && day === 1 && !profile.eventBadges.rentree) {
    console.log("🌸 Event detected: Japanese School Year Start (April 1st)");
    profile.eventBadges.rentree = true;
    hasChanges = true;
    _queueEvent("rentree");
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 🌟 GOLDEN WEEK (29 avril – 5 mai)
  // ═══════════════════════════════════════════════════════════════════════
  if (!profile.eventBadges.golden_week) {
    const isGW = (month === 4 && day >= 29) || (month === 5 && day <= 5);
    if (isGW) {
      profile.eventBadges.golden_week = true;
      hasChanges = true;
      _queueEvent("golden_week");
    }
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 🎋 TANABATA (7 juillet)
  // ═══════════════════════════════════════════════════════════════════════
  if (!profile.eventBadges.tanabata && month === 7 && day === 7) {
    profile.eventBadges.tanabata = true;
    hasChanges = true;
    _queueEvent("tanabata");
  }

  // ═══════════════════════════════════════════════════════════════════════
  // 🌑 PROMISED DAY (31 déc + 1er jan, les deux requis)
  // ═══════════════════════════════════════════════════════════════════════
  if (!profile.eventBadges.promised_day) {
    if (month === 12 && day === 31) {
      profile.playedDec31 = true;
      hasChanges = true;
    }
    if (month === 1 && day === 1) {
      profile.playedJan1 = true;
      hasChanges = true;
    }
    if (profile.playedDec31 && profile.playedJan1) {
      profile.eventBadges.promised_day = true;
      _queueEvent("promised_day");
    }
  }

  // Sauvegarder si mode autonome (intervalle) — en mode inline, le caller sauvegarde
  if (hasChanges && standalone) {
    localStorage.setItem("personaUserProfile", JSON.stringify(profile));
    console.log("💾 Event badges saved to profile");
  }
}

/**
 * Initialise la vérification automatique des badges événementiels
 * À appeler au chargement de chaque page
 */
export function initEventBadgesCheck() {
  console.log("🎊 Initializing event badges check...");

  // Vérifier immédiatement au chargement
  checkEventBadges();

  // Vérifier toutes les heures (au cas où l'utilisateur reste longtemps sur la page)
  setInterval(checkEventBadges, 60 * 60 * 1000); // 1 heure = 3600000 ms

  console.log("✅ Event badges check initialized");
}

/**
 * Lightweight badge check for game mode pages.
 * Reads profile from localStorage, evaluates all badge conditions,
 * shows unlock notifications. Does NOT render the profile page UI.
 * Call this after setting badge flags in a game mode's win/giveup handler.
 */
export function checkBadgesAfterGame() {
  const p = JSON.parse(localStorage.getItem("personaUserProfile") || "{}");
  if (!p.badges) p.badges = [];

  // La sauvegarde RELIT le profil et n'y fusionne que les badges accordés, au
  // lieu de réécrire l'objet lu au départ.
  //
  // Depuis que le serveur est consulté avant d'accorder, il s'écoule un aller-
  // retour réseau entre la lecture et l'écriture. Réécrire `p` tel quel
  // effacerait tout ce qu'un autre bout de code (stats de fin de partie, streak)
  // aurait écrit entre-temps — un badge gagné coûterait une partie de stats.
  const save = () => {
    let frais;
    try {
      frais = JSON.parse(localStorage.getItem("personaUserProfile") || "{}");
    } catch {
      frais = {};
    }
    if (!Array.isArray(frais.badges)) frais.badges = [];
    for (const id of p.badges) if (!frais.badges.includes(id)) frais.badges.push(id);
    localStorage.setItem("personaUserProfile", JSON.stringify(frais));
  };

  // La promesse est RENDUE : les modes de jeu appellent sans attendre, ce qui ne
  // change rien pour eux, mais un appelant qui a besoin du verdict peut l'attendre.
  return checkAndUnlockBadges(p, save);
}

// Unlock reborn_phoenix when streak-recovery fires, regardless of which page is loaded
window.addEventListener("personadle:streak-recovered", () => checkBadgesAfterGame());
