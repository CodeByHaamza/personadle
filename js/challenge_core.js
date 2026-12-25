/**
 * challenge_core.js — les défis entre amis : bouton, modale, défi en cours et
 * relance de son statut. Extrait de gameCore.js, qui ré-exporte tout : les pages
 * continuent d'importer depuis gameCore.js.
 *
 * Les deux fichiers s'importent l'un l'autre. C'est sans danger tant que rien de
 * gameCore.js n'est lu au chargement du module, seulement dans les fonctions.
 */

import {
  FILTER_STORAGE_KEYS,
  _getActiveFilters,
  _t,
  currentAccountId,
  isExpertPage,
  normalizeModeKey,
  openFriendsGamesModal,
  ownsQueuedEntry,
  parisDateKey,
} from "./gameCore.js";

// ─────────────────────────────────────────────────────────────────────────────
// CHALLENGE BUTTON — "Challenge a friend" post-victoire
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Page de chaque mode, RELATIVE à la racine du site (pas de « / » initial).
 * Clés de normalizeModeKey() : toute autre graphie doit être normalisée avant.
 */
export const MODE_PAGE_PATH = {
  classic: "classiqueMode/classiqueMode.html",
  emoji: "emojiMode/emojiMode.html",
  silhouette: "silhouetteMode/silhouette.html",
  alloutattack: "allOutAttackMode/allOutAttack.html",
  personae: "personaeMode/personae.html",
  music: "musicsMode/musics.html",
};

/** Dossiers à deux niveaux sous la racine du site. */
const _DEEP_SUBPATHS = ["/profile/friends/", "/profile/leaderboard/", "/profile/compendium/"];

/** Dossiers à un niveau sous la racine du site. */
const _SUBPATHS = [
  "/profile/",
  "/pages/",
  "/admin/",
  ...Object.values(MODE_PAGE_PATH).map((page) => `/${page.split("/")[0]}/`),
];

/**
 * Préfixe relatif menant à la racine du site depuis la page courante ("./",
 * "../" ou "../../").
 *
 * Pourquoi relatif : les liens de défi étaient construits en ABSOLU, avec un cas
 * particulier codé en dur (`pathname.startsWith("/personadle/")` → "/personadle",
 * sinon ""). Le site n'est à la racine du domaine qu'en prod : partout ailleurs —
 * installation en sous-dossier, préproduction, `…/personadle` SANS slash final,
 * qui ne déclenche pas le test — accepter un défi menait droit sur une 404, avec
 * un défi déjà passé `accepted` côté serveur. Donc bloqué, et sans page où aller.
 *
 * La bottomNav (js/bottomNav.js) calculait déjà ses liens exactement ainsi, et
 * ne rencontrait pas le problème ; elle consomme désormais ce helper, pour que
 * les deux ne puissent plus diverger.
 */
export function siteRootPrefix(pathname = window.location.pathname) {
  if (_DEEP_SUBPATHS.some((dir) => pathname.includes(dir))) return "../../";
  if (_SUBPATHS.some((dir) => pathname.includes(dir))) return "../";
  return "./";
}

/**
 * URL de la page d'un mode depuis la page courante, ou null si le mode est
 * inconnu (l'appelant doit alors refuser AVANT toute écriture — un défi accepté
 * sans destination est un défi bloqué).
 *
 * @param {string} mode  n'importe quelle graphie acceptée par normalizeModeKey()
 * @param {boolean} [isExpert] ajoute `?expert=1` — sans lui, un défi Expert fait
 *   atterrir le joueur en mode normal, où sa partie ne le résoudra jamais.
 */
export function modePageHref(mode, isExpert = false) {
  const key = normalizeModeKey(mode) ?? String(mode ?? "").toLowerCase();
  const page = MODE_PAGE_PATH[key];
  if (!page) return null;
  return `${siteRootPrefix()}${page}${isExpert ? "?expert=1" : ""}`;
}

/**
 * Clé localStorage du défi en cours, CLOISONNÉE par dimension.
 *
 * Normal et Expert ont chacun leur case. C'est ce qui a rendu possible les défis
 * en Expert (migration 037) : avec une case unique, accepter un défi Expert
 * écrasait silencieusement le défi normal en cours — et une victoire en Expert
 * validait le défi normal, dont le barème n'a rien à voir (l'Expert ne donne
 * qu'un indice, ses essais ne se comparent pas). D'où les gardes qui
 * neutralisaient purement et simplement les défis en Expert jusqu'ici.
 *
 * Même convention de préfixe que `expertContext().key()`, qui cloisonne déjà
 * l'état de partie des 6 modes.
 *
 * @param {boolean} [isExpert] défaut : la dimension de la page courante
 */
export function activeChallengeKey(isExpert = isExpertPage()) {
  return isExpert ? "activeChallengeExpert" : "activeChallenge";
}

/**
 * État de partie à purger quand un défi commence ou se termine — une entrée par
 * mode, préfixée par `expertContext().key()` à l'usage.
 *
 * Source unique : `js/challenge-notif.js` la ré-exporte et `profile/friends/friends.js`
 * l'importe d'ici. Les deux en gardaient une copie manuscrite ; elles ont divergé
 * (le point d'entrée « page Amis » ne purgeait pas les mêmes clés que le point
 * d'entrée « notification »), ce qui laissait selon le chemin d'acceptation une
 * partie à moitié restaurée par-dessus le défi.
 */
export const MODE_STATE_KEYS = {
  classic: ["target", "attempts", "guessHistory"],
  emoji: ["targetEmoji", "attemptsEmoji", "emojiGameOver", "emojiForceReveal", "emojiWin"],
  silhouette: [
    "silhouetteTarget",
    "silhouetteAttempts",
    "silhouetteGameOver",
    "silhouetteForceReveal",
  ],
  alloutattack: ["aoaTarget", "aoaAttempts", "aoaGameOver", "aoaForceReveal"],
  personae: [
    "personaeTarget",
    "personaeAttempts",
    "personaeGameOver",
    "personaeForceReveal",
    "personaeAnswer",
  ],
  music: ["musicTarget", "musicAttempts", "musicGameOver", "musicTriedTitles", "musicForceReveal"],
};

/**
 * Les mêmes clés, dans la dimension EXPERT.
 *
 * ── Pourquoi cette table existe ─────────────────────────────────────────────
 * Accepter un défi efface l'état du mode pour que le joueur reparte de zéro sur
 * la cible dédiée. Seule la dimension NORMALE était effacée : accepter un défi
 * Expert laissait donc intacte la partie Expert du jour, et la page — qui
 * restaure `…GameOver` au chargement — affichait la victoire précédente
 * immédiatement. Le joueur « réussissait » le défi sans jouer.
 *
 * Signalé en production le 2026-09-25 sur le mode Musique ; le défaut touchait
 * les six modes.
 *
 * ── Pourquoi elles sont écrites en toutes lettres ───────────────────────────
 * Cinq modes dérivent leur clé Expert par `expertContext().key()`, qui rend
 * `prefixExpert_nom`. **Le mode Musique, lui, ne passe pas par là** : il
 * construit `${KEY_PREFIX}Target` avec `KEY_PREFIX = "musicExpert"`, donc SANS
 * underscore et sans répéter « music ». Aucune règle unique ne couvre les six,
 * et une dérivation « astucieuse » produirait `musicExpertmusicTarget` — une
 * clé qui n'existe pas, donc un effacement silencieusement inopérant.
 *
 * `tests/challengeExpertState.test.js` relit les fichiers de mode et vérifie que
 * chaque clé listée ici y est réellement construite : c'est ce test, et non la
 * vigilance, qui empêche cette table de dériver.
 */
export const MODE_STATE_KEYS_EXPERT = {
  classic: ["classicExpert_target", "classicExpert_attempts", "classicExpert_guessHistory"],
  emoji: [
    "emojiExpert_targetEmoji",
    "emojiExpert_attemptsEmoji",
    "emojiExpert_emojiGameOver",
    "emojiExpert_emojiForceReveal",
    "emojiExpert_emojiWin",
  ],
  silhouette: [
    "silhouetteExpert_silhouetteTarget",
    "silhouetteExpert_silhouetteAttempts",
    "silhouetteExpert_silhouetteGameOver",
    "silhouetteExpert_silhouetteForceReveal",
  ],
  alloutattack: [
    "aoaExpert_aoaTarget",
    "aoaExpert_aoaAttempts",
    "aoaExpert_aoaGameOver",
    "aoaExpert_aoaForceReveal",
  ],
  personae: [
    "personaeExpert_personaeTarget",
    "personaeExpert_personaeAttempts",
    "personaeExpert_personaeGameOver",
    "personaeExpert_personaeForceReveal",
    "personaeExpert_personaeAnswer",
  ],
  music: [
    "musicExpertTarget",
    "musicExpertAttempts",
    "musicExpertGameOver",
    "musicExpertTriedTitles",
    "musicExpertForceReveal",
  ],
};

/**
 * Les clés d'état d'un mode dans la dimension demandée.
 *
 * @param {string} modeKey   clé canonique ("classic", "music"…)
 * @param {boolean} isExpert
 * @returns {string[]}
 */
export function modeStateKeys(modeKey, isExpert) {
  const table = isExpert ? MODE_STATE_KEYS_EXPERT : MODE_STATE_KEYS;
  return table[modeKey] ?? [];
}

/**
 * Lit la case de défi d'une dimension et renvoie son contenu s'il est encore
 * valable AUJOURD'HUI (heure Paris), sinon null.
 *
 * ⚠️ `date` est le jour où le défi doit se JOUER (posé à l'acceptation), pas le
 * jour où l'expéditeur l'a créé (`challengeDate`, purement informatif). Les deux
 * ont longtemps été confondus : un défi envoyé la veille au soir et accepté le
 * lendemain matin naissait donc périmé — ni bannière, ni cible dédiée, et un
 * statut `accepted` que plus rien ne pouvait résoudre côté serveur.
 *
 * @param {boolean} [isExpert] défaut : la dimension de la page courante
 */
export function readActiveChallenge(isExpert = isExpertPage()) {
  try {
    const c = JSON.parse(localStorage.getItem(activeChallengeKey(isExpert)) || "null");
    if (!c) return null;
    if (c.date && c.date !== parisDateKey()) return null;
    return c;
  } catch {
    return null;
  }
}

/**
 * La valeur actuelle de cette clé de filtres est-elle celle qu'un défi ACTIF
 * (aujourd'hui, l'une ou l'autre dimension) a installée ?
 *
 * filterMenu.js s'en sert pour ne pas retoucher une liste qui n'appartient pas
 * au joueur. Sans ça, sur un appareil où le mode n'avait jamais été ouvert
 * (pas de `<clé>_seeded`), le seeding d'un opus récent (PTS) s'ajoutait aux
 * filtres du défi et les PERSISTAIT ; releaseActiveChallenge() lisait alors
 * « la clé ne vaut plus ce que le défi a écrit → le joueur a rechoisi » et ne
 * rendait rien : le joueur gardait « filtres de l'expéditeur + PTS » pour
 * toujours, sans avoir rien choisi. Sorti par tests/filters_usecases.test.js.
 *
 * @param {string} storageKey clé localStorage du mode (FILTER_STORAGE_KEYS)
 * @returns {boolean}
 */
export function isFilterKeyHeldByChallenge(storageKey) {
  if (!storageKey) return false;
  const current = localStorage.getItem(storageKey);
  if (current == null) return false;
  for (const isExpert of [false, true]) {
    const c = readActiveChallenge(isExpert);
    if (
      c?.filterKey === storageKey &&
      c.installedFilters != null &&
      c.installedFilters === current
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Cible dédiée du défi actif pour un mode (décision produit 2026-07-17 :
 * « le défi doit défier » — cible aléatoire, pas celle du jour).
 * Retourne le nom de la cible, ou null si pas de défi actif pour ce mode ou
 * défi ancien format (sans cible propre → comportement historique, cible du jour).
 */
export function getActiveChallengeTarget(mode) {
  // Périmé après sa journée — même règle que getPendingActiveChallenge() et
  // initChallengeBanner(), qui l'appliquaient déjà. Son absence ICI gelait la
  // progression des joueurs : `isChallengePlay()` en dérive, et les 6 modes
  // s'en servent pour décider s'ils enregistrent la partie. Un défi accepté et
  // jamais terminé rendait donc `isChallengePlay()` vrai indéfiniment, et plus
  // AUCUNE partie de ce mode n'était enregistrée — sans le moindre signal, ni
  // message ni erreur en console, puisque rien n'était même envoyé.
  // Constaté en prod le 2026-09-02 sur un joueur bloqué depuis des jours.
  const c = readActiveChallenge();
  if (!c) return null;
  const key = normalizeModeKey(mode) ?? String(mode).toLowerCase();
  if ((c.mode || "").toLowerCase() !== key) return null;
  return c.target ?? null;
}

/**
 * Défait l'état local d'un défi : filtres rendus au joueur, état de mode purgé
 * si la partie tournait sur une cible dédiée, case libérée.
 *
 * Geste unique partagé par la fin de partie (`checkChallengeCompletion`),
 * l'abandon (`abandonActiveChallenge`) et la purge d'un défi injouable
 * (`dropUnplayableChallenge`) : les trois laissaient le mode dans des états
 * légèrement différents selon la porte de sortie empruntée.
 *
 * @param {object} challenge contenu de la case de défi
 * @returns {boolean} true si l'état du mode a été purgé (donc rechargement utile)
 */
export function releaseActiveChallenge(challenge) {
  if (!challenge) return false;

  // Remettre EXACTEMENT ce qu'il y avait avant le défi — mais seulement si le
  // joueur n'a pas rechoisi ses filtres entre-temps.
  //
  // `originalFilters === null` veut dire « la clé était ABSENTE à l'acceptation »
  // (le joueur n'avait jamais touché ses filtres = tout est actif) : il faut alors
  // la RETIRER, pas seulement s'abstenir d'écrire. installActiveChallenge() y a mis
  // ceux de l'expéditeur, et ne rien faire ici les lui laissait pour de bon —
  // accepter un défi « P5 uniquement » restreignait son mode Classique pour
  // toujours, sans qu'il ait rien choisi (bug sorti par filters_usecases.spec.js).
  // Surtout pas "[]" en repli : filterMenu.js le lit comme « tout désélectionné »,
  // un état que le joueur n'a jamais choisi et qui vide son pool.
  //
  // `installedFilters` est ce que le défi avait écrit : si la clé ne vaut plus ça,
  // c'est que le joueur a ouvert les filtres PENDANT le défi — son choix est plus
  // récent que le nôtre, on n'y touche pas.
  if (challenge.filterKey) {
    const current = localStorage.getItem(challenge.filterKey);
    const untouched = challenge.installedFilters == null || current === challenge.installedFilters;
    if (untouched) {
      if (challenge.originalFilters != null) {
        localStorage.setItem(challenge.filterKey, challenge.originalFilters);
      } else {
        localStorage.removeItem(challenge.filterKey);
      }
    }
  }

  // Défi à cible dédiée : la partie chargée n'est pas celle du jour. On efface
  // l'état du mode pour que le prochain chargement retombe sur la cible
  // quotidienne (seedée, donc parfaitement restaurable).
  const wiped = Boolean(challenge.target);
  if (wiped) {
    const modeKey = normalizeModeKey(challenge.mode) ?? String(challenge.mode ?? "").toLowerCase();
    (MODE_STATE_KEYS[modeKey] ?? []).forEach((k) => localStorage.removeItem(k));
  }

  localStorage.removeItem(activeChallengeKey(Boolean(challenge.isExpert)));
  return wiped;
}

/**
 * Résout la cible d'un défi actif contre le pool RÉELLEMENT jouable de la page.
 *
 * Les 6 modes faisaient `pool.find(...)` et, quand la cible restait introuvable,
 * retombaient en SILENCE sur la cible du jour — alors que `isChallengePlay()`
 * restait vrai. Le joueur jouait donc une partie qui ne comptait ni comme défi
 * (mauvaise cible) ni comme partie quotidienne (jamais enregistrée), et le défi
 * restait `accepted` côté serveur : « on joue sans rien », et bloqué ensuite.
 *
 * Cas réels d'échec : dimension Expert dont le pool est plus étroit (fiches de
 * lore, paroles), dataset amputé depuis l'envoi, défi d'un ancien format, ou
 * clé de désambiguïsation inconnue du client. Aucun n'est rattrapable — mieux
 * vaut rendre sa liberté au joueur que le laisser jouer pour rien.
 *
 * @param {string}   mode  clé de mode ('classic', 'music'…)
 * @param {Array}    pool  entrées jouables SUR CETTE PAGE (pool Expert inclus)
 * @param {Function} [keyOf] extrait d'une entrée la clé comparée à la cible
 * @returns {*} l'entrée du pool, ou null (pas de défi, ou défi purgé)
 */
export function resolveChallengeTarget(mode, pool, keyOf = (entry) => entry?.nom) {
  const wanted = getActiveChallengeTarget(mode);
  if (!wanted) return null;

  const found = (pool ?? []).find((entry) => keyOf(entry) === wanted);
  if (found) return found;

  dropUnplayableChallenge(mode, wanted);
  return null;
}

/**
 * Rend sa liberté au joueur quand la cible d'un défi accepté est introuvable.
 *
 * L'état local part TOUT DE SUITE : le garder ne rendrait pas le défi jouable,
 * mais continuerait d'occuper la case (« Finish your current challenge first »)
 * et de faire passer chaque partie du mode pour un défi, donc non enregistrée.
 * Le statut serveur repasse à `read` au mieux — `read` et non `expired` : le
 * joueur n'a pas tenté et manqué, il n'a jamais pu jouer. Si l'appel échoue
 * (hors ligne), le défi reste `accepted` côté base ; la page Amis expose depuis
 * ce lot un bouton « Abandonner » sur les défis en cours, qui est la reprise
 * manuelle de ce même geste.
 */
export function dropUnplayableChallenge(mode, wanted) {
  const isExpert = isExpertPage();
  let challenge = null;
  try {
    challenge = JSON.parse(localStorage.getItem(activeChallengeKey(isExpert)) || "null");
  } catch {
    /* case illisible : la suppression ci-dessous suffit */
  }

  console.error(
    `[challenge] cible « ${wanted} » introuvable dans le pool ${mode}${isExpert ? " (Expert)" : ""} → défi abandonné`
  );

  releaseActiveChallenge(challenge ?? { mode, isExpert });

  const msgId = challenge?.msgId;
  if (msgId) {
    window._personadleApi?.messages?.updateStatus?.(msgId, "read")?.catch?.(() => {});
  }

  if (typeof window.showToast === "function") {
    window.showToast(
      _t(
        "challenge.target_unavailable",
        undefined,
        "This challenge can't be played on this mode anymore — it has been cancelled."
      )
    );
  }
}

/** True si la partie en cours est un défi à cible dédiée (stats quotidiennes à NE PAS logger). */
export function isChallengePlay(mode) {
  return getActiveChallengeTarget(mode) !== null;
}

/**
 * Libère une case de défi PÉRIMÉE (jour de jeu ≠ aujourd'hui) qui traînerait
 * encore dans la dimension demandée, et rend ses filtres au joueur.
 *
 * Seule la page du mode nettoyait les cases périmées (initChallengeBanner) : un
 * joueur qui acceptait un défi la veille, ne retournait jamais sur le mode, puis
 * en acceptait un autre depuis l'accueil ou la page Amis, gardait les filtres du
 * défi de la veille installés — et le nouveau défi les sauvegardait comme
 * « filtres d'origine ». À sa fin, on lui rendait les filtres du défi périmé,
 * pas les siens. Appelée avant toute installation (installActiveChallenge).
 *
 * @param {boolean} isExpert dimension de la case
 * @returns {boolean} true si une case périmée a été libérée
 */
export function releaseStaleChallenge(isExpert) {
  let raw = null;
  try {
    raw = JSON.parse(localStorage.getItem(activeChallengeKey(isExpert)) || "null");
  } catch {
    localStorage.removeItem(activeChallengeKey(isExpert));
    return false;
  }
  if (!raw) return false;
  if (raw.date && raw.date === parisDateKey()) return false;
  releaseActiveChallenge({ ...raw, isExpert: Boolean(isExpert) });
  return true;
}

/**
 * Installe un défi comme « en cours » sur CET appareil : case périmée libérée,
 * état du mode purgé, filtres de l'expéditeur appliqués (les tiens sauvegardés),
 * case `activeChallenge` écrite pour AUJOURD'HUI.
 *
 * Geste unique des trois entrées d'un défi — Accepter depuis la notification
 * (js/challenge-notif.js), Accepter et Reprendre depuis la page Amis
 * (profile/friends/friends.js). Les deux premiers dupliquaient ce bloc à
 * l'identique ; chaque correctif (le jour de JEU plutôt que le jour d'envoi,
 * `originalFilters` à null quand la clé est absente…) a dû être porté deux fois.
 *
 * N'appelle PAS le serveur : l'appelant a déjà fait passer le message en
 * `accepted` (Accepter) ou sait qu'il l'est déjà (Reprendre).
 *
 * @param {{ msgId:number, mode:string, score:number, senderId:number|null,
 *           challengeDate?:string|null, challengeFilters?:string|null,
 *           challengeTarget?:string|null, isExpert?:boolean }} c
 * @returns {object} le contenu écrit dans la case
 */
export function installActiveChallenge(c) {
  const isExpert = Boolean(c.isExpert);
  const modeKey = normalizeModeKey(c.mode) ?? String(c.mode ?? "").toLowerCase();

  releaseStaleChallenge(isExpert);

  // Le joueur repart de zéro sur ce mode : la cible dédiée remplace celle du jour.
  // DANS SA DIMENSION — un défi Expert doit effacer l'état Expert, sans quoi la
  // page restaure la partie Expert déjà gagnée du jour et annonce la victoire
  // avant que le joueur ait joué une note.
  modeStateKeys(modeKey, isExpert).forEach((k) => localStorage.removeItem(k));

  // Pas de repli "[]" : filterMenu.js lit un tableau vide comme « tout
  // désélectionné » (état volontaire), différent de l'absence de clé (« tout
  // actif » par défaut). Si le joueur n'a jamais touché ses filtres, la clé est
  // absente — on garde null pour que releaseActiveChallenge() la laisse absente
  // au lieu d'écrire un "[]" qu'il n'a jamais choisi.
  const filterKey = FILTER_STORAGE_KEYS[modeKey] ?? null;
  const originalFilters = filterKey ? localStorage.getItem(filterKey) : null;
  const filters =
    c.challengeFilters && c.challengeFilters !== "[]" ? String(c.challengeFilters) : null;
  if (filterKey && filters) localStorage.setItem(filterKey, filters);

  const entry = {
    msgId: c.msgId,
    mode: modeKey,
    // Ce que CE défi a écrit dans les filtres : releaseActiveChallenge() ne rend
    // les filtres d'origine que si la clé vaut encore ça (sinon le joueur a
    // rechoisi pendant le défi, et c'est son choix qui prime).
    installedFilters: filterKey && filters ? filters : null,
    // ⚠️ Jour où le défi se JOUE, pas le jour où l'expéditeur l'a créé
    // (`challengeDate`, informatif). Toutes les lectures de la case comparent
    // `date` à parisDateKey() : un défi envoyé la veille au soir et accepté le
    // lendemain naissait périmé — ni bannière, ni cible dédiée, et un `accepted`
    // que plus rien ne résolvait côté serveur.
    date: parisDateKey(),
    challengeDate: c.challengeDate ?? null,
    score: c.score,
    senderId: c.senderId ?? null,
    filterKey,
    originalFilters,
    isExpert,
    // Cible dédiée (2026-07-17) : le mode la joue à la place de la cible du jour
    // et n'enregistre PAS la partie en session quotidienne. Null (ancien défi) =
    // comportement historique, cible du jour.
    target: c.challengeTarget ?? null,
  };
  localStorage.setItem(activeChallengeKey(isExpert), JSON.stringify(entry));
  return entry;
}

// ─────────────────────────────────────────────────────────────────────────────
// FILE DE RELANCE DES STATUTS DE DÉFI
//
// La fin de partie (js/challenge-result.js) prévient le serveur que le défi est
// `beaten` ou `expired`. Si cet appel échoue (réseau coupé, 500, onglet fermé
// pendant la requête), le défi reste `accepted` en base pour toujours : le joueur
// a joué, sa case locale est libérée, mais l'expéditeur ne verra jamais le
// résultat et le défi apparaît « en cours » sur la page Amis. Rejouer la partie
// n'est pas possible — on garde l'intention et on la relance au prochain
// sondage (js/notifications.js), comme les sessions avec `pendingSessions`.
// ─────────────────────────────────────────────────────────────────────────────

const PENDING_CHALLENGE_STATUS_KEY = "pendingChallengeStatus";

/** Relances en attente : [{ msgId, status, at }]. */
export function readPendingChallengeStatus() {
  try {
    const list = JSON.parse(localStorage.getItem(PENDING_CHALLENGE_STATUS_KEY) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

/**
 * Note qu'un changement de statut n'a pas pu être transmis. Un même message ne
 * garde qu'une entrée : la dernière intention l'emporte.
 */
export function queueChallengeStatusUpdate(msgId, status) {
  if (!msgId || !status) return;
  const list = readPendingChallengeStatus().filter((e) => e.msgId !== msgId);
  list.push({ msgId, status, at: Date.now(), _owner: currentAccountId() });
  localStorage.setItem(PENDING_CHALLENGE_STATUS_KEY, JSON.stringify(list.slice(-20)));
}

/**
 * Rejoue les relances en attente. Une réponse 4xx est DÉFINITIVE (message
 * supprimé, transition refusée parce que l'admin ou le joueur a déjà tranché
 * autrement) : l'entrée est jetée. Tout le reste (réseau, 5xx) est retenté au
 * prochain passage.
 *
 * @param {{ messages: { updateStatus: (id:number, status:string) => Promise<*> } }} api
 * @returns {Promise<number>} nombre de relances abouties
 */
export async function flushPendingChallengeStatus(api) {
  const list = readPendingChallengeStatus();
  if (!list.length || !api?.messages?.updateStatus) return 0;
  // Les relances d'un autre compte de cet appareil attendent son retour : envoyées
  // avec le cookie du compte courant, elles partiraient en 403 et seraient jetées.
  const remaining = list.filter((e) => !ownsQueuedEntry(e));
  let done = 0;
  for (const entry of list.filter((e) => ownsQueuedEntry(e))) {
    try {
      await api.messages.updateStatus(entry.msgId, entry.status);
      done++;
    } catch (err) {
      const status = Number(err?.status ?? 0);
      if (!(status >= 400 && status < 500)) remaining.push(entry);
    }
  }
  if (remaining.length) {
    localStorage.setItem(PENDING_CHALLENGE_STATUS_KEY, JSON.stringify(remaining));
  } else {
    localStorage.removeItem(PENDING_CHALLENGE_STATUS_KEY);
  }
  return done;
}

/**
 * Défi en attente (accepté mais pas encore joué jusqu'au bout), tous modes
 * confondus, s'il est encore valide pour AUJOURD'HUI (heure Paris) — sinon
 * null (absent, JSON invalide, ou défi d'un jour précédent qu'on considère
 * périmé, même logique que initChallengeBanner()).
 *
 * localStorage 'activeChallenge' est une case UNIQUE (pas une file) : accepter
 * un nouveau défi l'écrase silencieusement, ce qui abandonne le défi en cours
 * sans que le message associé ne se résolve jamais (reste bloqué en statut
 * 'accepted' côté serveur — cf. DEV_CHANGELOG.md). Les points d'acceptation
 * (js/challenge-notif.js, profile/friends/friends.js) appellent cette fonction
 * avant d'écraser 'activeChallenge' pour empêcher ça.
 *
 * Ne modifie PAS localStorage (contrairement à initChallengeBanner() qui
 * nettoie les entrées périmées au passage) — l'appelant décide de la suite.
 */
export function getPendingActiveChallenge(isExpert = isExpertPage()) {
  return readActiveChallenge(isExpert);
}

/**
 * Un défi porte TOUJOURS le vrai score du jour de l'expéditeur : le bouton est
 * verrouillé tant que la partie n'est pas finie (décision Hamza, 2026-09-13 —
 * « bats mon score » n'a pas de sens sans score). Le « par » par mode qui a
 * servi de score de référence avant la fin de partie (2026-09-12) a été retiré
 * le lendemain : un défi est réussi si le destinataire gagne en
 * `attempts <= score` (js/challenge-result.js), un seuil n'a donc de sens que
 * s'il est le score réel de quelqu'un.
 */
export function challengeScoreFor(score) {
  return Number.isFinite(score) && score > 0 ? score : null;
}

/** Le bouton est verrouillé tant qu'il n'a pas de score (partie du jour non finie). */
export function isChallengeLocked(score) {
  return challengeScoreFor(score) === null;
}

/**
 * Affiche (ou met à jour) le bouton "Challenge a Friend". Ne fait rien si
 * l'utilisateur n'est pas connecté.
 *
 * Historique : le bouton n'était injecté qu'à la victoire, dans le
 * modeNavigationContainer, et `return` si déjà présent — donc absent avant la
 * fin de partie, absent après un Give Up, absent après un rechargement (la
 * victoire n'est pas « fraîche »). Retour joueur 2.2 : « toujours disponible »
 * et « disparaît parfois ». Désormais :
 *   - tant que la navigation de fin de partie est cachée, le bouton vit dans
 *     .expert-toggle-zone (sous le logo, toujours visible) ;
 *   - une fois la navigation révélée (revealNextLink), il y est déplacé, entre
 *     « mode précédent » et « mode suivant », là où le joueur regarde ;
 *   - rappeler la fonction MET À JOUR score et pool au lieu de ne rien faire —
 *     c'est ce qui permet le montage précoce, verrouillé, puis le déverrouillage
 *     avec le vrai score à la fin (initChallengeButton ci-dessous).
 *   - **verrouillé tant que la partie du jour n'est pas finie** (score null) :
 *     visible, grisé, un message au survol / au tap explique quoi faire. Un
 *     défi se lance sur un score réel, jamais sur un score de référence.
 *
 * @param {string}   mode       - Mode lowercase ('classic', 'emoji', etc.)
 * @param {number|null} score   - Score à battre (tentatives). null = partie non
 *                                finie → bouton verrouillé.
 * @param {string[]|(() => string[])} targetPool - Noms candidats pour la cible du
 *                                défi (pool filtré, cible du jour exclue par
 *                                l'appelant), ou une fonction qui le calcule au
 *                                clic — les filtres peuvent changer entre-temps.
 *                                Null/vide = défi ancien format (cible du jour).
 */
export function showChallengeButton(mode, score, targetPool = null) {
  if (!window._currentUser) return;

  const nav = document.getElementById("modeNavigationContainer");
  const zone = document.querySelector(".expert-toggle-zone");
  // Le conteneur de navigation naît en `display: none` inline et passe en flex
  // dans revealNextLink() : c'est ce style inline qui dit si la partie est finie.
  const navVisible = !!nav && nav.style.display !== "none";

  let btn = document.getElementById("challengeFriendBtn");
  if (!btn) {
    const host = navVisible ? nav : (zone ?? nav);
    if (!host) return;

    // L'Expert émet ses propres défis (migration 037). La dimension est portée
    // jusqu'au serveur : elle décide de la page d'arrivée du destinataire et
    // du barème appliqué. `targetPool` est déjà le pool de la page courante,
    // donc celui de l'Expert quand on y est.
    const isExpert = isExpertPage();
    const t = (key, fb) => window.i18n?.t?.(key) ?? fb;

    btn = document.createElement("button");
    btn.id = "challengeFriendBtn";
    btn.className = "btn-challenge";
    btn.innerHTML = `<span>⚔</span><span>${t("challenge.challenge_friend", "Challenge a Friend")}</span>`;
    btn.addEventListener("click", () => {
      // Tout est lu au clic, pas au montage : score et pool changent en fin de
      // partie, les filtres à tout moment, et la date à minuit.
      const st = btn._challenge ?? {};
      if (isChallengeLocked(st.score)) {
        _showChallengeLockHint(btn);
        return;
      }
      const pool = typeof st.targetPool === "function" ? st.targetPool() : st.targetPool;
      _showChallengeModal(
        st.mode ?? mode,
        challengeScoreFor(st.score),
        parisDateKey(),
        _getActiveFilters(st.mode ?? mode),
        pool ?? null,
        isExpert
      );
    });
    _placeChallengeButton(btn, host, nav);
  } else if (navVisible && btn.parentElement !== nav) {
    _placeChallengeButton(btn, nav, nav);
  }

  btn._challenge = {
    mode,
    score: challengeScoreFor(score),
    targetPool,
  };
  _applyChallengeLock(btn);
  _ensureFriendsGamesButton(btn);

  // Arrivé depuis la page Amis avec un ami présélectionné alors que la partie
  // n'était pas finie : la modale s'ouvre d'elle-même au déverrouillage.
  if (_challengePreselectId && !isChallengeLocked(btn._challenge.score) && !_preselectConsumed) {
    _preselectConsumed = true;
    btn.click();
  }
}

/**
 * Bouton 👥 « Parties des amis », jumeau de ⚔ Défier : toujours juste après lui
 * (il suit ses déplacements zone → navigation), même verrou (partie du jour
 * finie — le serveur refuse de toute façon avant), ouvre openFriendsGamesModal().
 */
function _ensureFriendsGamesButton(challengeBtn) {
  const t = (key, fb) => {
    const r = window.i18n?.t?.(key);
    return r != null && r !== key ? r : fb;
  };
  let fb = document.getElementById("friendsGamesBtn");
  if (!fb) {
    fb = document.createElement("button");
    fb.id = "friendsGamesBtn";
    fb.className = "btn-challenge btn-friends";
    fb.innerHTML = `<span>👥</span><span>${t("friends_today.button", "Friends' games")}</span>`;
    fb.addEventListener("click", () => {
      const st = challengeBtn._challenge ?? {};
      if (isChallengeLocked(st.score)) {
        _showChallengeLockHint(
          fb,
          t("friends_today.locked_hint", "Finish today's game to see your friends' games")
        );
        return;
      }
      openFriendsGamesModal(st.mode);
    });
  }
  if (fb.previousElementSibling !== challengeBtn)
    challengeBtn.insertAdjacentElement("afterend", fb);
  const locked = isChallengeLocked(challengeBtn._challenge?.score);
  fb.classList.toggle("btn-challenge--locked", locked);
  fb.setAttribute("aria-disabled", locked ? "true" : "false");
  if (locked)
    fb.title = t("friends_today.locked_hint", "Finish today's game to see your friends' games");
  else fb.removeAttribute("title");
}

/** Grise le bouton et pose le message d'explication tant qu'il n'y a pas de score. */
function _applyChallengeLock(btn) {
  const locked = isChallengeLocked(btn._challenge?.score);
  const t = (key, fb) => {
    const r = window.i18n?.t?.(key);
    return r != null && r !== key ? r : fb;
  };
  btn.classList.toggle("btn-challenge--locked", locked);
  btn.setAttribute("aria-disabled", locked ? "true" : "false");
  if (locked) {
    btn.title = t("challenge.locked_hint", "Finish today's game to challenge a friend");
  } else {
    btn.removeAttribute("title");
  }
}

/** Bulle « finis ta partie » sous le bouton, au clic ou au tap (le survol a le title). */
function _showChallengeLockHint(btn, text = null) {
  const t = (key, fb) => {
    const r = window.i18n?.t?.(key);
    return r != null && r !== key ? r : fb;
  };
  let hint = btn.querySelector(".btn-challenge__hint");
  if (!hint) {
    hint = document.createElement("span");
    hint.className = "btn-challenge__hint";
    hint.setAttribute("role", "status");
    btn.appendChild(hint);
  }
  hint.textContent =
    text ?? t("challenge.locked_hint", "Finish today's game to challenge a friend");
  hint.classList.add("btn-challenge__hint--show");
  clearTimeout(btn._hintTimer);
  btn._hintTimer = setTimeout(() => hint.classList.remove("btn-challenge__hint--show"), 2600);
}

/** La présélection d'ami (?challenge=) ne doit ouvrir la modale qu'une fois. */
let _preselectConsumed = false;

/** Insère le bouton dans son hôte — entre prev/next quand l'hôte est la navigation. */
function _placeChallengeButton(btn, host, nav) {
  if (host === nav) {
    const nextBtn = document.getElementById("nextModeButton");
    if (nextBtn && nextBtn.parentElement === nav) nav.insertBefore(btn, nextBtn);
    else nav.appendChild(btn);
  } else {
    host.appendChild(btn);
  }
}

/**
 * Montage précoce du bouton, à l'arrivée sur la page de mode : attend la
 * résolution de l'auth (window._authReady, posé par initAuth) puisque sans
 * compte il n'y a pas de bouton, puis délègue à showChallengeButton().
 *
 * @param {string} mode
 * @param {string[]|(() => string[])} targetPool  voir showChallengeButton()
 * @param {number|null} [score]  score déjà acquis si la partie du jour est
 *                               finie (état restauré), sinon null = par
 */
export async function initChallengeButton(mode, targetPool, score = null) {
  if (window._authReady) {
    try {
      await window._authReady;
    } catch {
      /* le mode fonctionne sans backend — pas de bouton, simplement */
    }
  }
  showChallengeButton(mode, score, targetPool);

  // Arrivée depuis l'onglet Amis (profile/friends/friends.js) : `?challenge=<id>`
  // ouvre la modale directement, sur cet ami. Le paramètre est retiré de l'URL
  // aussitôt, sinon un F5 rouvrirait la modale à chaque fois.
  const params = new URLSearchParams(window.location.search);
  const preselect = params.get("challenge");
  const btn = document.getElementById("challengeFriendBtn");
  if (preselect && btn) {
    params.delete("challenge");
    const qs = params.toString();
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`
    );
    _challengePreselectId = String(preselect);
    if (isChallengeLocked(btn._challenge?.score)) {
      // Partie du jour pas encore jouée : on le dit, et la modale s'ouvrira
      // toute seule sur cet ami à la fin (showChallengeButton).
      _showChallengeLockHint(btn);
    } else {
      _preselectConsumed = true;
      btn.click();
    }
  }
}

/** Ami à mettre en avant à la prochaine ouverture de la modale (une seule fois). */
let _challengePreselectId = null;

function _showChallengeModal(
  mode,
  score,
  date,
  activeFilters = [],
  targetPool = null,
  isExpert = false
) {
  const api = window._personadleApi;
  if (!api || !window._currentUser) return;

  document.getElementById("challengeModal")?.remove();

  const t = (key, fb) => window.i18n?.t?.(key) ?? fb;
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
    );

  const modal = document.createElement("div");
  modal.id = "challengeModal";
  modal.className = `challenge-overlay${isExpert ? " challenge-overlay--expert" : ""}`;
  // En Expert, la carte prend un habillage sombre (css/global.css) : le défi n'y
  // est pas le même jeu, et l'écart visuel évite de croire qu'on lance un défi
  // ordinaire depuis une page qui, elle, ne l'est pas.
  modal.innerHTML = `
    <div class="challenge-card${isExpert ? " challenge-card--expert" : ""}">
      ${
        isExpert
          ? `<p class="challenge-card__note">${t(
              "challenge.expert_note",
              "Expert challenge — only friends who have unlocked this mode's Expert can receive it."
            )}</p>`
          : ""
      }
      <p class="challenge-card__score">🎯 ${t("challenge.score_to_beat", "Score to beat: {{score}} attempt(s)").replace("{{score}}", String(score))}</p>
      <div id="challengeFriendList" class="challenge-card__list">
        <p class="challenge-card__empty">${t("ui.loading", "Loading…")}</p>
      </div>
      <div class="challenge-card__footer">
        <span class="challenge-card__footer-label">${isExpert ? "⚡" : "⚔"} ${t(
          isExpert ? "challenge.select_friend_expert" : "challenge.select_friend",
          isExpert ? "Challenge a friend — Expert" : "Challenge a friend"
        )}</span>
        <button id="challengeModalClose" class="challenge-card__footer-close" aria-label="Close">✕</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.remove();
  });
  modal.querySelector("#challengeModalClose").addEventListener("click", () => modal.remove());

  // Charger la liste d'amis
  // En Expert, on demande au serveur l'état de déblocage de chaque ami pour ce
  // mode (`?expert_mode=`), et on ne propose que les éligibles. Défier quelqu'un
  // qui n'a pas le mode l'enverrait dans une impasse : il accepterait, la porte
  // Expert le renverrait en normal, et le défi resterait bloqué des deux côtés.
  const modeKeyForApi = normalizeModeKey(mode) ?? mode;
  const friendsPromise = isExpert
    ? api.friends.list({ expert_mode: modeKeyForApi })
    : api.friends.list();

  friendsPromise
    .then((data) => {
      const all = data.friends ?? [];
      const listEl = document.getElementById("challengeFriendList");
      if (!listEl) return;

      if (!all.length) {
        listEl.innerHTML = `<p class="challenge-card__empty">${t("friends.no_friends", "No friends yet.")}</p>`;
        return;
      }

      // `expert_unlocked` absent = backend antérieur : on ne filtre pas plutôt
      // que de vider la liste. Le serveur refusera l'envoi de toute façon.
      const friends = isExpert ? all.filter((f) => f.expert_unlocked !== false) : all;

      if (!friends.length) {
        listEl.innerHTML = `<p class="challenge-card__empty">${t(
          "challenge.no_expert_friend",
          "None of your friends has unlocked this mode's Expert yet."
        )}</p>`;
        return;
      }

      listEl.innerHTML = friends
        .map(
          (f) => `
      <div class="challenge-friend-row">
        <img class="challenge-friend-row__avatar"
             src="${esc(f.avatar_data) || "../img/default_avatar.png"}"
             onerror="this.src='../img/default_avatar.png'"
             alt="${esc(f.pseudo)}">
        <div class="challenge-friend-row__info">
          <div class="challenge-friend-row__pseudo">${esc(f.pseudo)}</div>
          <div class="challenge-friend-row__code">${esc(f.friend_code)}</div>
        </div>
        <button data-fid="${f.friend_id}" class="challenge-friend-row__send js-send-challenge">
          ${t("challenge.send", "Send")}
        </button>
      </div>
    `
        )
        .join("");

      // Ami présélectionné (arrivée depuis l'onglet Amis) : sa ligne est mise
      // en avant et amenée à l'écran ; le clic « Envoyer » reste au joueur.
      if (_challengePreselectId) {
        // L'id est numérique ; on ne dépend pas de CSS.escape (absent de jsdom).
        const wanted = String(_challengePreselectId);
        _challengePreselectId = null;
        const row = [...listEl.querySelectorAll(".js-send-challenge")]
          .find((b) => b.dataset.fid === wanted)
          ?.closest(".challenge-friend-row");
        if (row) {
          row.classList.add("challenge-friend-row--preselected");
          row.scrollIntoView?.({ block: "nearest" });
          row.querySelector(".js-send-challenge")?.focus({ preventScroll: true });
        }
      }

      listEl.querySelectorAll(".js-send-challenge").forEach((sendBtn) => {
        sendBtn.addEventListener("click", async () => {
          sendBtn.disabled = true;
          const friendId = parseInt(sendBtn.dataset.fid);
          try {
            // Cible aléatoire dédiée au défi (« un autre guest à deviner ») —
            // tirée dans le pool filtré du mode, cible du jour déjà exclue par
            // l'appelant. Null si pool indisponible → défi ancien format.
            const challengeTarget =
              Array.isArray(targetPool) && targetPool.length
                ? targetPool[Math.floor(Math.random() * targetPool.length)]
                : null;
            await api.messages.send({
              receiver_id: friendId,
              type: "challenge",
              challenge_mode: normalizeModeKey(mode) ?? mode,
              challenge_score: score,
              challenge_date: date,
              challenge_filters: JSON.stringify(activeFilters),
              ...(challengeTarget ? { challenge_target: challengeTarget } : {}),
              // Porté jusqu'au serveur : décide de la page d'arrivée du
              // destinataire (`?expert=1`) et du barème à l'arrivée.
              challenge_is_expert: isExpert,
            });
            sendBtn.textContent = "✓ Sent!";
            sendBtn.classList.add("sent");

            // XP Social Link. Un défi Expert vaut plus (25/50 au lieu de 15/35) :
            // les deux joueurs ont dû débloquer le mode pour qu'il puisse exister.
            if (api.socialLink) {
              api.socialLink
                .interactByFriend(friendId, isExpert ? "challenge_expert" : "challenge")
                .catch(() => {});
            }
          } catch (err) {
            sendBtn.disabled = false;
            sendBtn.textContent =
              err?.status === 409 ? t("challenge.already_sent", "Already sent today") : "✕ Error";
          }
        });
      });
    })
    .catch(() => {
      const listEl = document.getElementById("challengeFriendList");
      if (listEl) listEl.innerHTML = `<p class="challenge-card__empty">Could not load friends.</p>`;
    });
}
