/**
 * gameCore.js — Shared utilities for all Personadle game modes.
 *
 * Every game mode (Classique, Emoji, Silhouette, AllOutAttack, Personae, Music)
 * imports from this file to avoid code duplication.
 *
 * Exported API (kept in sync with `export` statements below — update both
 * when adding/removing an export):
 *   parisDateKey(d?)             → "YYYY-MM-DD" in Europe/Paris (DST-safe)
 *   msUntilNextParisMidnight()   → ms until next Paris midnight
 *   normalize(str)               → lowercase, accent-stripped, trimmed
 *   MODES                        → canonical mode list (id, key, label…)
 *   normalizeModeKey(input)      → maps any mode graphy to its canonical key
 *   modeLabel(input)             → display label for a mode key
 *   showConfettiExplosion(opts)  → victory confetti burst + victory sound
 *   revealNextLink(opts)         → shows the mode-navigation bar
 *   setupRulesModal()            → wires the "?" button and modal close
 *   setupDailyReset(onReset)     → schedules an auto-reset at Paris midnight
 *   checkResetOnLoad(...)        → resets the game if a new day has started
 *   setupFilterButtons(...)      → wires opus filter-button click events
 *   showWrongMini(...)           → appends a shaking wrong-guess portrait
 *   buildGameSession(opts)       → builds a standardised session object for the backend
 *   savePendingSession(session)  → stores a session in localStorage for later sync
 *   getPlayerSeedId()            → stable per-player seed ID (user_id or anon UUID)
 *   getDailyTarget(pool, mode)   → deterministic per-player daily pick via FNV-1a seeded RNG
 *   showCommunityStats(mode, t)  → injects "X% of players found this today" in victory box
 *   FILTER_STORAGE_KEYS          → localStorage key map for per-mode opus filters
 *   showChallengeButton(mode, s) → shows the "Challenge a friend" share button
 *   applyDarkModeOverrides(list) → applies inline style overrides when darkmode is active
 *   enableGiveUpButton(id?)      → re-enables the #giveUpButton after the attempts threshold
 *   characterMatchesActiveOpus(character, activeOpus) → opus-intersection test used by filterCharacterPool()
 *   updateCounterElement(id, attempts, threshold) → updates a single hint/give-up counter's text + .activated class
 *   getPendingActiveChallenge()  → today's still-unfinished accepted challenge (any mode), or null
 *   readActiveChallenge(isExpert)→ raw active-challenge box for a dimension, or null if stale
 *   resolveChallengeTarget(m,p)  → challenge target resolved against the page's playable pool
 *   releaseActiveChallenge(c)    → undoes a challenge's local state (filters, mode state, box)
 *   MODE_STATE_KEYS              → per-mode localStorage keys wiped when a challenge starts/ends
 *
 * Everything about challenges lives in challenge_core.js and is re-exported here.
 */

import {
  activeChallengeKey,
  MODE_STATE_KEYS,
  MODE_STATE_KEYS_EXPERT,
  releaseActiveChallenge,
  siteRootPrefix,
} from "./challenge_core.js";

export * from "./challenge_core.js";

// ─────────────────────────────────────────────────────────────────────────────
// DATE UTILITIES (Paris / Europe timezone, DST-safe)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns today's date as "YYYY-MM-DD" using the Europe/Paris timezone.
 * Handles Daylight Saving Time automatically via Intl.DateTimeFormat.
 *
 * @param {Date} [d=new Date()] - Optional date to format (default: now)
 * @returns {string} e.g. "2025-03-26"
 */
export function parisDateKey(d = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/**
 * Décale une clé "YYYY-MM-DD" d'un nombre de jours CALENDAIRES, en arithmétique
 * pure sur la date (aucun fuseau, aucune heure) : shiftDateKey("2026-03-01", -1)
 * → "2026-02-28", shiftDateKey("2026-12-31", 1) → "2027-01-01".
 *
 * C'est la seule façon correcte de dire « hier » ou « demain » côté client. Le
 * calcul par `now − 86 400 000 ms` puis parisDateKey() se trompe le lendemain
 * du passage à l'heure d'été : la journée n'a fait que 23 h, donc entre 00:00 et
 * 00:59 Paris on retombe DEUX jours en arrière. La série d'un joueur qui avait
 * joué la veille était cassée, et celle d'un joueur qui avait sauté ce dimanche
 * était prolongée — une fois par an, une heure durant, sans aucun signal.
 *
 * @param {string} key   clé "YYYY-MM-DD" (parisDateKey())
 * @param {number} days  entier, négatif pour reculer
 * @returns {string} clé décalée ; `key` inchangée si elle n'est pas au bon format
 */
export function shiftDateKey(key, days) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key ?? ""));
  if (!m || !Number.isInteger(days)) return key;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days);
  return new Date(t).toISOString().slice(0, 10);
}

/**
 * Instant (ms UTC) du minuit Paris qui OUVRE la journée `key` ("YYYY-MM-DD").
 *
 * Paris est à UTC+1 ou UTC+2 : ce minuit tombe 1 h ou 2 h avant le minuit UTC
 * du même jour. On essaie les deux et on garde celui qu'Intl lit comme
 * « 00 h, ce jour-là » à Paris — aucun calcul ne passe par le fuseau de la
 * machine.
 *
 * @param {string} key clé "YYYY-MM-DD" (parisDateKey())
 * @returns {number} timestamp ms
 */
export function parisMidnightUtc(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key ?? ""));
  if (!m) return NaN;
  const utcMidnight = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const hourFmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    hourCycle: "h23",
  });
  for (const offsetH of [1, 2]) {
    const t = utcMidnight - offsetH * 3_600_000;
    if (parisDateKey(new Date(t)) === key && hourFmt.format(new Date(t)) === "00") return t;
  }
  return utcMidnight - 3_600_000; // repli théorique : CET
}

/**
 * Returns the number of milliseconds remaining until the next Paris midnight.
 * Used to schedule the automatic daily reset (setupDailyReset).
 *
 * Calculé depuis la clé de date Paris (parisDateKey → lendemain → instant de
 * son minuit via parisMidnightUtc), JAMAIS en re-parsant une chaîne
 * `toLocaleString` dans le fuseau de la machine. L'ancienne version le faisait
 * et, pour tout appareil hors Europe (États-Unis, Japon, Australie, UTC…), se
 * trompait de 60 min les deux jours de changement d'heure de Paris : reset une
 * heure trop TARD au printemps (le puzzle de la veille restait jouable jusqu'à
 * 01 h et une victoire partait datée du jour → mismatch anti-triche), une
 * heure trop TÔT à l'automne (partie en cours effacée à 23 h). Idem le jour du
 * changement d'heure LOCAL d'un joueur américain.
 *
 * @param {Date} [now=new Date()]
 * @returns {number} Milliseconds until 00:00:00 Paris time
 */
export function msUntilNextParisMidnight(now = new Date()) {
  const tomorrow = shiftDateKey(parisDateKey(now), 1);
  return parisMidnightUtc(tomorrow) - now.getTime();
}

// ─────────────────────────────────────────────────────────────────────────────
// STRING UTILITY
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Normalizes a string for case-insensitive, accent-insensitive comparison.
 * Used in Music mode to compare song titles, but available to all modes.
 *
 * @param {string} str
 * @returns {string} Lowercase, accent-stripped, trimmed string
 *
 * @example
 * normalize("Brûle, ma Peine !") // "brule, ma peine !"
 */
export function normalize(str) {
  return str
    .normalize("NFD") // decompose accented chars
    .replace(/[\u0300-\u036f]/g, "") // strip combining diacritics
    .replace(/[\u2018\u2019]/g, "'") // unify curly apostrophes → straight
    .replace(/"/g, "") // remove double quotes
    .trim()
    .toLowerCase();
}

// ─────────────────────────────────────────────────────────────────────────────
// MODE EXPERT — plomberie partagée par les modes
// ─────────────────────────────────────────────────────────────────────────────
//
// Chaque mode Expert vit dans la MÊME page que son mode normal, distingué par
// `?expert=1`. Dupliquer la page coûterait des centaines de lignes maintenues en
// double, avec la garantie qu'un correctif ne parte un jour que d'un seul côté.
//
// L'état vit dans l'URL et non en localStorage : le mode reste partageable et
// bookmarkable, un rechargement ne perd rien, et une même URL ne peut pas afficher
// deux jeux différents selon un état caché.

// ─────────────────────────────────────────────────────────────────────────────
// IDENTITÉ DE PARTIE — « une partie = un enregistrement »
// ─────────────────────────────────────────────────────────────────────────────
//
// Remplace l'ancienne garde `statsLogged_<Mode>_<date>` (une partie enregistrée
// par jour et par mode). Le design a changé le 2026-08-15 : 50 parties dans la
// soirée doivent compter 50 fois, seule la *streak* reste journalière — et elle
// est calculée ailleurs, sur les jours distincts (updateProfileStats côté client,
// GROUP BY played_date côté serveur).
//
// Retirer la garde sans rien mettre à la place rejouerait l'enregistrement à
// chaque F5 : la restauration de session appelle showVictory(), qui contient le
// bloc de log. La garde devient donc « CETTE partie a-t-elle déjà été
// enregistrée », scopée sur un identifiant régénéré à chaque tirage.
//
// Ce même identifiant part au serveur comme `client_session_id` (migration 032) :
// si le flag local est perdu (nettoyage du navigateur, autre onglet), le doublon
// est refusé côté base au lieu de dépendre du seul client.

const _gameIdKey = (scope) => `gameId_${scope}`;
const _gameLoggedKey = (scope) => `gameLogged_${scope}`;
/** Journée Paris pour laquelle la partie a été ARMÉE (tirage de la cible). */
const _gameDayKey = (scope) => `gameDay_${scope}`;

/**
 * Identifiant unique de partie.
 *
 * `crypto.randomUUID()` n'existe QUE en contexte sécurisé (https ou localhost) et
 * seulement depuis Safari 15.4 : sur http://<ip-du-LAN> — le cas de test mobile le
 * plus courant — ou sur un vieil iPhone, l'appel lève et `startGame()` casse au tout
 * début du chargement du mode, donc le mode entier.
 * Rien ici n'exige d'unicité cryptographique : la clé sert d'identité de partie et
 * de clé d'idempotence, un repli horodaté + aléatoire suffit largement.
 */
function newId() {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}-${Math.random().toString(16).slice(2, 10)}`;
  }
}

/**
 * Démarre une nouvelle partie : nouvel identifiant, enregistrement réarmé.
 * À appeler au tirage de la cible (nouveau jour, Replay, changement de filtres).
 *
 * @param {string} scope Clé de stats du mode, Expert compris ("Classic", "ClassicExpert"…)
 */
export function startGame(scope) {
  localStorage.setItem(_gameIdKey(scope), newId());
  localStorage.removeItem(_gameLoggedKey(scope));
  localStorage.setItem(_gameDayKey(scope), parisDateKey());
}

/**
 * Journée Paris à laquelle appartient la partie en cours de `scope` — celle où
 * sa cible a été tirée, pas celle où elle se termine.
 *
 * Les deux ne coïncident pas quand l'onglet reste ouvert après minuit sans que
 * le reset quotidien ait tourné (téléphone en veille : setTimeout est retardé).
 * Le joueur finit alors le puzzle d'HIER à 00 h 05. Daté du jour de fin, la
 * session partait avec la cible d'hier sous la date d'aujourd'hui : signalée
 * par l'anti-triche (qui recalcule la cible du jour), et la journée d'hier
 * jamais créditée — puis le puzzle d'aujourd'hui, une fois le reset passé,
 * donnait une seconde partie « du jour ». Le serveur accepte aujourd'hui OU
 * hier (api/sessions.php) : on lui envoie le vrai jour.
 *
 * Repli sur aujourd'hui si la partie n'a pas de journée (ancienne version
 * armée avant cette clé) ou si elle date d'avant-hier ou plus (le serveur la
 * refuserait ; mieux vaut une partie signalée qu'une partie perdue).
 *
 * @param {string} [scope=_currentScope]
 * @returns {string} clé "YYYY-MM-DD"
 */
export function currentGameDay(scope = _currentScope) {
  const today = parisDateKey();
  if (!scope) return today;
  const armed = localStorage.getItem(_gameDayKey(scope));
  if (armed === today || armed === shiftDateKey(today, -1)) return armed;
  return today;
}

/**
 * Identifiant de la partie en cours, créé à la volée s'il manque.
 *
 * Sert aussi de graine à ce qui doit être stable PENDANT une partie mais varier
 * d'une partie à l'autre — le leurre d'Émoji Expert, par exemple : seedé sur la
 * date il restait figé toute la journée, seedé sur la cible il ne bougeait plus
 * d'un Replay à l'autre pour un même personnage.
 */
export function currentGameId(scope) {
  let id = localStorage.getItem(_gameIdKey(scope));
  if (!id) {
    id = newId();
    localStorage.setItem(_gameIdKey(scope), id);
  }
  return id;
}

// ── Journal des essais de la partie en cours ────────────────────────────────
// « Comparer nos parties » (2.2) : la session envoyée au serveur porte la suite
// ordonnée des noms proposés (migration 041). Le journal est rattaché à
// l'identifiant de partie : un Replay (startGame) ou un nouveau jour le vide
// d'eux-mêmes, un rechargement le retrouve.

/** Portée (scope de stats) de la page courante, posée par checkResetOnLoad(). */
let _currentScope = null;
const _guessLogKey = (scope) => `guessLog_${scope}`;

/** Suite des essais de la partie en cours, ou [] si le journal date d'une autre partie. */
export function readGuessLog(scope = _currentScope) {
  if (!scope) return [];
  try {
    const raw = JSON.parse(localStorage.getItem(_guessLogKey(scope)) || "null");
    if (!raw || raw.id !== localStorage.getItem(_gameIdKey(scope))) return [];
    return Array.isArray(raw.guesses) ? raw.guesses : [];
  } catch {
    return [];
  }
}

/**
 * Ajoute un essai au journal de la partie en cours. Appelé par showWrongMini()
 * pour les mauvaises réponses de 5 modes ; le mode Music, qui a sa propre liste,
 * l'appelle directement. Le bon nom est ajouté par buildGameSession() à la victoire.
 */
export function logGuess(name, scope = _currentScope) {
  if (!scope || !name) return;
  const id = currentGameId(scope);
  const guesses = readGuessLog(scope);
  // Classique Expert journalise depuis son handler ET via showWrongMini() : un
  // même nom deux fois d'affilée est un doublon, pas un second essai.
  if (guesses.at(-1) === String(name)) return;
  guesses.push(String(name));
  localStorage.setItem(_guessLogKey(scope), JSON.stringify({ id, guesses: guesses.slice(0, 40) }));
}

/** Vrai si la partie EN COURS a déjà été enregistrée (survit à un rechargement). */
export function isGameLogged(scope) {
  const id = localStorage.getItem(_gameIdKey(scope));
  return !!id && localStorage.getItem(_gameLoggedKey(scope)) === id;
}

/**
 * Vrai si la partie DU JOUR de ce mode est déjà enregistrée, même si une autre a
 * été lancée depuis : sa cible est connue, un nouveau tirage doit en prendre une autre.
 */
export function isDailyDone(scope) {
  const today = parisDateKey();
  return (
    localStorage.getItem(`dailyDone_${scope}`) === today ||
    // Partie enregistrée avant la 2.4, qui n'a pas laissé cette trace
    (isGameLogged(scope) && currentGameDay(scope) === today)
  );
}

/**
 * Marque la partie en cours comme enregistrée et rend son identifiant, à passer
 * en `clientSessionId` à buildGameSession().
 *
 * @returns {string} l'identifiant de la partie
 */
export function markGameLogged(scope) {
  const id = currentGameId(scope);
  localStorage.setItem(_gameLoggedKey(scope), id);
  // Trace « mode joué aujourd'hui », lue par js/daily_status.js (pastilles ✓ de
  // l'accueil et de la feuille « Jouer »). Elle survit au Replay, contrairement
  // à gameLogged_* que startGame() efface. Datée du jour de JEU de la partie.
  localStorage.setItem(`dailyDone_${scope}`, currentGameDay(scope));
  // « storage » ne se déclenche que dans les AUTRES onglets : la pastille Jouer de cette
  // page a besoin de son propre signal (js/bottomNav.js).
  window.dispatchEvent(new Event("personadle:game-logged"));
  return id;
}

/** Vrai si la page courante tourne en Mode Expert. */
export function isExpertPage() {
  return new URLSearchParams(window.location.search).get("expert") === "1";
}

/**
 * Contexte Expert d'un mode : clés localStorage cloisonnées, clé de stats et clé
 * de hash du tirage quotidien.
 *
 * **Le tirage doit être indépendant du mode normal.** Avec la même clé de hash,
 * jouer le mode normal d'abord — où l'indice est bien plus généreux — donnerait la
 * réponse de l'Expert du jour. D'où `hashMode` suffixé, qui doit rester identique
 * à la chaîne attendue par `api/lib/daily_target.php`, sinon chaque partie Expert
 * est loguée en `anti_cheat`.
 *
 * @param {object} o
 * @param {string} o.prefix   préfixe des clés Expert, ex. "classicExpert"
 * @param {string} o.statsKey clé de stats du mode normal, ex. "Classic"
 * @param {string} o.hashMode clé de hash du mode normal, ex. "Classic"
 * @returns {{isExpert: boolean, statsKey: string, hashMode: string, key: (name: string) => string}}
 */
export function expertContext({ prefix, statsKey, hashMode }) {
  const isExpert = isExpertPage();
  return {
    isExpert,
    statsKey: isExpert ? `${statsKey}Expert` : statsKey,
    hashMode: isExpert ? `${hashMode}Expert` : hashMode,
    /**
     * Clé de mode canonique du backend ("classic", "music"…), toujours celle du mode
     * NORMAL. `statsKey`/`hashMode` sont des libellés capitalisés et suffixés en
     * Expert ("ClassicExpert") : les passer à l'API ne matcherait aucun mode.
     */
    modeKey: normalizeModeKey(hashMode),
    /**
     * Traduit une clé localStorage du mode normal vers sa variante Expert.
     * En mode normal la clé historique est rendue telle quelle — aucune partie en
     * cours ne doit être perdue par ce câblage.
     */
    key: (name) => (isExpert ? `${prefix}_${name}` : name),
  };
}

/**
 * Câble le lien de bascule Normal ⇄ Expert (`#expertToggle`) et affiche le bon
 * bloc de règles (`#rulesNormal` / `#rulesExpert`).
 *
 * C'est un `<a>` et non un `<button>` : le mode vit dans l'URL, donc le lien doit
 * être copiable, ouvrable dans un onglet, et suivre l'historique du navigateur.
 *
 * @param {{isExpert: boolean}} ctx  contexte rendu par expertContext()
 * @param {string} page             nom de fichier de la page, ex. "silhouette.html"
 */
export function setupExpertToggle(ctx, page) {
  document.body.classList.toggle("expert-mode", ctx.isExpert);

  const rules = (id, shown) =>
    document.getElementById(id)?.style.setProperty("display", shown ? "" : "none");
  rules("rulesNormal", !ctx.isExpert);
  rules("rulesExpert", ctx.isExpert);

  const toggle = document.getElementById("expertToggle");
  if (!toggle) return;

  const k = ctx.isExpert ? "ui.expert_leave" : "ui.expert_enter";
  const t = window.i18n?.t?.(k);
  toggle.setAttribute("data-i18n", k);
  toggle.textContent = t != null && t !== k ? t : ctx.isExpert ? "← Normal mode" : "⚡ Expert mode";
  toggle.classList.toggle("active", ctx.isExpert);
  toggle.href = ctx.isExpert ? page : `${page}?expert=1`;

  // Le verrou se pose ensuite, quand le backend a répondu (la fonction doit
  // rester synchrone pour ses appelants). Le bouton est donc rendu déverrouillé
  // puis dégradé — sur une page Expert, c'est une redirection à la place.
  applyExpertGate(ctx, page, toggle);
}

// Le déblocage de l'Expert est une propriété du COMPTE : il se gagne en jouant
// connecté, et suit alors le joueur sur n'importe quel appareil. Conséquence
// directe : sans compte, il n'y a rien à débloquer — le bouton reste verrouillé.
// Le défaut est donc fail-closed (verrouillé sauf réponse serveur contraire), et
// non l'inverse.
const EXPERT_STATUS_STORAGE_KEY = "expertUnlockStatus";

let _expertStatus = null; // { state: "ok"|"anonymous"|"unavailable", modes?: object }
let _expertStatusPromise = null; // dédoublonne les appels concurrents des 6 modes
let _newlyUnlocked = []; // modes passés de verrouillé à débloqué depuis la dernière visite

/**
 * Modes qui viennent de s'ouvrir, en comparant l'état connu au dernier reçu.
 *
 * Couvre les deux façons dont un mode s'ouvre — le joueur a franchi le seuil en
 * jouant, ou un admin lui a accordé l'accès (`expert_unlocks_granted`) : dans les
 * deux cas le serveur renvoie `unlocked: true` là où le cache disait `false`.
 *
 * Le garde-fou important est `prev == null` → aucune annonce. Sans compte connu
 * précédemment (première visite, cache vidé, navigation privée), TOUS les modes
 * débloqués paraîtraient neufs et le joueur se prendrait 6 animations d'affilée
 * pour des accès qu'il avait depuis longtemps. Dans le doute, on n'annonce rien :
 * rater une animation est bénin, en inventer une ne l'est pas.
 *
 * @param {Record<string, {unlocked: boolean}>|null} prev  dernier état connu
 * @param {Record<string, {unlocked: boolean}>} next       état reçu du serveur
 * @returns {string[]} clés de mode nouvellement débloquées
 */
export function diffNewlyUnlocked(prev, next) {
  if (!prev || !next) return [];
  return Object.keys(next).filter(
    (mode) => prev[mode]?.unlocked === false && next[mode]?.unlocked === true
  );
}

/**
 * Rend les modes fraîchement débloqués et vide la liste — l'animation ne doit
 * jouer qu'une fois par chargement, même si plusieurs modes appellent
 * `fetchExpertStatus()` (l'appel est dédoublonné, pas ses lecteurs).
 *
 * @returns {string[]}
 */
export function consumeNewlyUnlockedExpertModes() {
  const out = _newlyUnlocked;
  _newlyUnlocked = [];
  return out;
}

/**
 * État de déblocage des 6 Modes Expert.
 *
 * - `ok`          → réponse du serveur, fait autorité
 * - `anonymous`   → 401 : pas de compte, donc rien de débloquable
 * - `unavailable` → hors ligne / erreur : on retombe sur le dernier état connu
 *                   du joueur (localStorage), sinon rien
 *
 * @returns {Promise<{state: string, modes?: Record<string, object>|null}>}
 */
export async function fetchExpertStatus() {
  if (_expertStatus) return _expertStatus;
  if (_expertStatusPromise) return _expertStatusPromise;

  _expertStatusPromise = (async () => {
    // Le cache (readCachedExpertStatus / cacheExpertStatus) est rattaché au
    // compte : il lit window._currentUser.id, que pose initAuth(). La porte
    // Expert n'attendait pas l'auth — quand /expert-status répondait avant /me,
    // le cache n'était ni lu ni écrit sur cette page : l'animation « Mode Expert
    // débloqué » (diff ancien état → nouveau) était manquée, et le cache restait
    // périmé pour la fois suivante. Une course, donc « ça marche parfois ».
    if (window._authReady) {
      try {
        await window._authReady;
      } catch {
        /* sans backend, la porte reste fail-closed plus bas */
      }
    }

    const api = window._personadleApi;
    if (!api?.user?.expertStatus) {
      // Bridge absent : on ne peut rien affirmer → verrouillé par défaut.
      _expertStatus = { state: "unavailable", modes: readCachedExpertStatus() };
      return _expertStatus;
    }

    try {
      const modes = (await api.user.expertStatus())?.expert_status ?? null;
      if (modes) {
        // Comparer AVANT d'écraser le cache : c'est la seule trace de l'état
        // précédent, et c'est elle qui dit quels modes viennent de s'ouvrir.
        _newlyUnlocked = diffNewlyUnlocked(readCachedExpertStatus(), modes);
        cacheExpertStatus(modes);
        _expertStatus = { state: "ok", modes };
      } else {
        _expertStatus = { state: "unavailable", modes: readCachedExpertStatus() };
      }
    } catch (err) {
      _expertStatus =
        err?.status === 401
          ? { state: "anonymous" }
          : { state: "unavailable", modes: readCachedExpertStatus() };
    }
    return _expertStatus;
  })();

  return _expertStatusPromise;
}

/**
 * Mémorise le dernier état connu, pour que le joueur déjà débloqué qui passe
 * hors ligne ne retrouve pas ses 6 modes fermés. Rattaché à l'id du compte : sur
 * un appareil partagé, le cache d'un joueur ne doit pas déverrouiller l'autre.
 */
function cacheExpertStatus(modes) {
  const userId = window._currentUser?.id;
  if (userId == null) return;
  try {
    localStorage.setItem(EXPERT_STATUS_STORAGE_KEY, JSON.stringify({ userId, modes }));
  } catch {
    // Quota plein ou navigation privée : le cache est un confort, pas un prérequis.
  }
}

/** Dernier état connu pour le compte courant, ou null. */
function readCachedExpertStatus() {
  const userId = window._currentUser?.id;
  if (userId == null) return null;
  try {
    const raw = JSON.parse(localStorage.getItem(EXPERT_STATUS_STORAGE_KEY) || "null");
    return raw && raw.userId === userId ? raw.modes : null;
  } catch {
    return null;
  }
}

/** Réinitialise le cache mémoire — utilisé par les tests. */
export function resetExpertStatusCache() {
  _expertStatus = null;
  _expertStatusPromise = null;
  _newlyUnlocked = [];
}

/**
 * Redirection isolée derrière un objet : jsdom n'implémente pas la navigation,
 * les tests remplacent `go` pour vérifier qu'elle a bien lieu.
 */
export const expertNavigate = {
  go: (url) => window.location.replace(url),
};

/** Traduction avec repli, cf. CLAUDE.md §5 (t() renvoie la clé si absente). */
export function _t(key, vars, fallback) {
  const r = window.i18n?.t?.(key, vars);
  return r != null && r !== key ? r : fallback;
}

/**
 * Libellé de la condition, progression comprise (« 7/10 victoires… »).
 * Construit côté client : le serveur n'envoie que le type et les deux nombres,
 * sinon le texte serait en anglais dans les 6 langues.
 */
export function expertConditionLabel(progress) {
  const { condition_type: type, current, required } = progress;
  const vars = { current, required };

  // Phrase d'objectif seule : l'avancement chiffré est rendu à part, par la barre
  // de progression de l'infobulle. Le répéter ici donnerait « 7/10 … 7 / 10 ».
  const fallbacks = {
    mode_wins_under_attempts: `Win ${required} games in 4 attempts or fewer`,
    mode_wins_single_day: `Win ${required} games in a single day`,
    mode_consecutive_perfects: `Win ${required} games in a row on the first try`,
  };

  const suffix = String(type).replace(/^mode_/, "");
  return _t(`ui.expert_cond_${suffix}`, vars, fallbacks[type] ?? `${current} / ${required}`);
}

/** Identifiant unique de l'infobulle, référencé par aria-describedby. */
const EXPERT_TOOLTIP_ID = "expertLockTooltip";

/**
 * Carte d'infobulle : titre, objectif en clair, et barre de progression.
 * Construite en DOM plutôt qu'en innerHTML — `reason` vient de l'i18n, mais rien
 * ne justifie d'ouvrir une porte à l'injection pour trois nœuds.
 */
function buildExpertTooltip(reason, progress) {
  const tip = document.createElement("div");
  tip.className = "expert-tooltip";
  tip.id = EXPERT_TOOLTIP_ID;
  tip.setAttribute("role", "tooltip");

  const title = document.createElement("span");
  title.className = "expert-tooltip-title";
  title.textContent = _t("ui.expert_locked_title", undefined, "Expert mode locked");
  tip.append(title);

  const cond = document.createElement("span");
  cond.className = "expert-tooltip-cond";
  cond.textContent = reason;
  tip.append(cond);

  // Pas de barre quand il n'y a rien à mesurer (visiteur non connecté, hors ligne) :
  // une jauge à 0 laisserait croire à une progression réelle qui n'existe pas.
  const required = Number(progress?.required) || 0;
  if (required > 0) {
    const current = Math.max(0, Number(progress.current) || 0);
    const pct = Math.min(100, Math.round((current / required) * 100));

    const bar = document.createElement("span");
    bar.className = "expert-tooltip-bar";
    const fill = document.createElement("i");
    fill.style.width = `${pct}%`;
    bar.append(fill);

    const count = document.createElement("span");
    count.className = "expert-tooltip-count";
    count.textContent = `${current} / ${required}`;

    tip.append(bar, count);

    // Série d'affilée : `current` est la série EN COURS (elle retombe à 0 sur une
    // partie ratée), `best` le record, qui seul décide du déblocage. Afficher le
    // record à la place de la série en cours figeait le compteur après chaque
    // série cassée — « la quête n'avance plus » (signalement joueur 2026-11).
    if (progress.condition_type === "mode_consecutive_perfects") {
      const best = Math.max(0, Number(progress.best) || 0);
      if (best > current) {
        const bestLine = document.createElement("span");
        bestLine.className = "expert-tooltip-best";
        bestLine.textContent = _t("ui.expert_best_run", { best }, `Record: ${best}`);
        tip.append(bestLine);
      }

      const hint = document.createElement("span");
      hint.className = "expert-tooltip-hint";
      hint.textContent = _t(
        "ui.expert_cond_consecutive_hint",
        undefined,
        "Every game counts, Replay included: a win in 2 or more tries resets the streak."
      );
      tip.append(hint);
    }
  }

  return tip;
}

/** Grise le bouton et lui accroche l'infobulle expliquant le verrouillage. */
function lockExpertToggle(toggle, reason, progress) {
  toggle.classList.add("expert-locked");
  toggle.setAttribute("aria-disabled", "true");
  // Un <a> sans href n'est plus activable ni copiable ; tabindex le garde
  // atteignable au clavier — c'est aussi ce qui permet d'ouvrir l'infobulle au
  // doigt sur mobile, où le survol n'existe pas.
  toggle.removeAttribute("href");
  toggle.setAttribute("tabindex", "0");
  // L'infobulle maison remplace le title natif : les garder tous les deux
  // afficherait deux bulles superposées au survol.
  toggle.removeAttribute("title");

  const label = _t("ui.expert_locked", undefined, "🔒 Expert mode");
  toggle.setAttribute("data-i18n", "ui.expert_locked");
  toggle.textContent = label;
  toggle.setAttribute("aria-label", `${label} — ${reason}`);

  // Rejouable : un second appel ne doit pas empiler deux infobulles.
  document.getElementById(EXPERT_TOOLTIP_ID)?.remove();
  toggle.insertAdjacentElement("afterend", buildExpertTooltip(reason, progress));
  toggle.setAttribute("aria-describedby", EXPERT_TOOLTIP_ID);
}

/**
 * Applique la porte d'entrée : bouton grisé sur une page normale, redirection
 * vers le mode normal sur une page Expert non débloquée (le mode vit dans l'URL,
 * `?expert=1` se tape à la main).
 */
async function applyExpertGate(ctx, page, toggle) {
  if (!ctx.modeKey) return;

  const status = await fetchExpertStatus();

  // Un mode qui vient de s'ouvrir s'annonce, qu'il ait été gagné en jouant ou
  // accordé par un admin. Import dynamique : expert-unlock-anim.js lit modeLabel()
  // d'ici, un import statique fermerait le cycle (CLAUDE.md §4). Le module n'est
  // donc même pas téléchargé tant qu'il n'y a rien à annoncer.
  const justUnlocked = consumeNewlyUnlockedExpertModes();
  if (justUnlocked.length) {
    import("./expert-unlock-anim.js")
      .then((m) => m.showExpertUnlock(justUnlocked))
      // L'annonce est un bonus : si le module ne charge pas, la partie continue.
      .catch(() => {});
  }

  const progress = status.modes?.[ctx.modeKey] ?? null;

  let locked, reason;
  if (status.state === "anonymous") {
    locked = true;
    reason = _t("ui.expert_cond_signin", undefined, "Sign in to unlock Expert mode");
  } else if (progress) {
    locked = !progress.unlocked;
    reason = expertConditionLabel(progress);
  } else {
    // Aucune réponse et aucun état connu : verrouillé, jamais ouvert par défaut.
    locked = true;
    reason = _t("ui.expert_cond_unknown", undefined, "Reconnect to check your progress");
  }

  if (!locked) return;

  if (ctx.isExpert) {
    // Ne ressortir le joueur que sur une réponse FERME (serveur ou 401). Un
    // simple échec réseau ne doit pas éjecter de sa partie un joueur
    // légitimement débloqué — de toute façon `api/sessions.php` refuserait
    // d'enregistrer la session de quelqu'un qui ne l'est pas.
    if (status.state === "ok" || status.state === "anonymous") expertNavigate.go(page);
    return;
  }

  lockExpertToggle(toggle, reason, progress);
}

/**
 * Masque dans `text` toute occurrence des termes donnés — utilisé par les modes
 * Expert, où l'indice textuel cite souvent la réponse : les paroles d'une chanson
 * répètent son titre (« Burn my dread »), la fiche d'une persona commence par son
 * nom (« Hades, also known as… »).
 *
 * Le masquage est fait à l'affichage, jamais dans les données : révéler en fin de
 * partie (victoire ou abandon) consiste simplement à afficher le texte brut, sans
 * seconde copie du texte à maintenir en parallèle.
 *
 * Tolère la casse, les espaces multiples et la ponctuation interne du terme
 * (« Dance! » masque aussi « dance »), et ne coupe jamais au milieu d'un mot
 * (« Mask » ne masque pas « Masked »). Seuls les termes d'une seule lettre sont
 * ignorés : les termes sont des noms propres fournis explicitement, et la frontière
 * de mot suffit à éviter les faux positifs — « Io » (persona de Yukari) doit pouvoir
 * être masqué, sinon sa fiche donne la réponse dès la première ligne.
 *
 * Insensible aux diacritiques : la comparaison se fait sur une copie « repliée »
 * du texte (é → e, ö → o…), mais le remplacement s'applique au texte d'origine.
 * Sans ça, la traduction d'une fiche laissait passer la réponse dès qu'elle
 * accentuait le nom : « Minthé » (FR) n'était pas masqué par « Minthe », « morös »
 * (DE) pas par « Moros » — signalé par un joueur en 2.2 sur Mio Natsukawa.
 *
 * @param {string[]} terms  termes à masquer (nom, alias, titre…)
 * @param {string} text     texte brut
 * @param {string} [token]  remplacement affiché
 * @returns {string} texte masqué
 */
export function maskTerms(terms, text, token = "[?]") {
  // NFC d'abord : un « é » saisi en deux points de code (e + accent combinant)
  // devient un seul caractère, et foldText garde alors une longueur identique
  // au texte — condition pour reporter les positions trouvées sur l'original.
  let out = text.normalize("NFC");
  for (const term of terms) {
    const t = (term ?? "").trim();
    if (t.length < 2) continue;
    const pattern = foldText(t.normalize("NFC"))
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&") // échappe les métacaractères regex
      .replace(/\\?[!?.,]/g, "[!?.,]?") // ponctuation interne optionnelle
      .replace(/\s+/g, "\\s+"); // espaces variables
    // Frontière = tout ce qui n'est pas une lettre/chiffre. L'apostrophe en faisait
    // partie : « Io » n'était donc PAS masqué dans « Io's blessing », et la fiche
    // donnait la réponse dès la première ligne — le cas exact que le masquage vise.
    const re = new RegExp(`(^|[^\\w])(${pattern})(?=$|[^\\w])`, "gi");
    const folded = foldText(out);
    let result = "";
    let last = 0;
    let m;
    while ((m = re.exec(folded)) !== null) {
      const start = m.index + m[1].length; // début du terme, frontière conservée
      result += out.slice(last, start) + token;
      last = m.index + m[0].length;
    }
    out = result + out.slice(last);
  }
  return out;
}

/**
 * Replie un caractère NFC sur sa base sans diacritique (é → e, ö → o). Seul un
 * repli à longueur égale est appliqué : ce qui ne se décompose pas (ß, œ, emoji)
 * reste tel quel, pour que le texte replié garde exactement la longueur de
 * l'original — c'est ce qui permet à maskTerms() de reporter les positions.
 */
function foldChar(c) {
  const f = c.normalize("NFD").replace(/[̀-ͯ]/g, "");
  return f.length === c.length ? f : c;
}

/** Replie un texte NFC caractère par caractère — même longueur en sortie. */
function foldText(s) {
  return Array.from(s, foldChar).join("");
}

/**
 * Invitation du serveur Discord officiel PersonaDLE (n'expire jamais), pour la
 * feuille « Jouer » (bottomNav.js) ; le footer, la modale de l'accueil et la
 * fenêtre de partage du profil l'ont en dur dans le HTML.
 */
export const DISCORD_INVITE_URL = "https://discord.gg/wpMdGGDp3y";

// ─────────────────────────────────────────────────────────────────────────────
// MODES — source unique de vérité pour le vocabulaire des modes de jeu
// ─────────────────────────────────────────────────────────────────────────────
//
// Historiquement chaque couche avait sa propre table de modes : le backend parle
// `classic`, le profil affiche `Classic`, certaines pages passaient `classique`
// ou `All Out Attack` (non normalisé → entrée parasite dans modeCount). Tout doit
// désormais transiter par ces helpers.
//
//   - key   : identifiant canonique = clé backend/API (game_sessions.mode)
//   - label : libellé canonique côté profil / stats / UI

export const MODES = [
  { key: "classic", label: "Classic" },
  { key: "emoji", label: "Emoji" },
  { key: "silhouette", label: "Silhouette" },
  { key: "alloutattack", label: "AllOutAttack" },
  { key: "personae", label: "Personae" },
  { key: "music", label: "Music" },
];

// Table interne « graphie aplatie » → clé canonique.
// On aplatit l'entrée (minuscule, sans espace/_/-) pour absorber toutes les
// variantes ("All Out Attack", "all_out_attack", "AllOutAttack"…).
const _MODE_LOOKUP = (() => {
  const flat = (s) =>
    String(s ?? "")
      .toLowerCase()
      .replace(/[\s_-]+/g, "");
  const map = new Map();
  for (const { key, label } of MODES) {
    map.set(flat(key), key);
    map.set(flat(label), key);
  }
  // Alias historiques présents dans le code / les données.
  const aliases = {
    classique: "classic",
    classiquemode: "classic",
    allout: "alloutattack",
    aoa: "alloutattack",
    persona: "personae",
    musics: "music",
    musique: "music",
  };
  for (const [alias, key] of Object.entries(aliases)) map.set(flat(alias), key);
  return { map, flat };
})();

/**
 * Convertit n'importe quelle graphie de mode en sa clé canonique backend.
 * @param {string} input
 * @returns {string|null} ex. "classic", ou null si inconnu
 */
export function normalizeModeKey(input) {
  return _MODE_LOOKUP.map.get(_MODE_LOOKUP.flat(input)) ?? null;
}

/**
 * Convertit n'importe quelle graphie de mode en son libellé canonique d'affichage.
 * Retourne l'entrée brute si le mode est inconnu (non destructif).
 * @param {string} input
 * @returns {string} ex. "Classic"
 */
export function modeLabel(input) {
  const key = normalizeModeKey(input);
  const found = MODES.find((m) => m.key === key);
  return found ? found.label : input;
}

// ─────────────────────────────────────────────────────────────────────────────
// CONFETTI / VICTORY CELEBRATION
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Plays the victory sound and launches an animated confetti burst.
 *
 * Two spawn styles are supported:
 *   - "sides"  (default): emojis launch from the left and right edges —
 *              used by Classique, Emoji, Silhouette, AllOutAttack.
 *   - "bottom": emojis launch from random positions along the bottom edge —
 *              used by Personae and Music.
 *
 * NOTE: `new Audio(path)` resolves relative to the *document* URL, not this
 * module's URL. All mode pages sit one level deep (e.g. classiqueMode/),
 * so "../assets/…" always resolves to the project root.
 *
 * @param {Object}   [opts]
 * @param {string[]} [opts.emojiList=["🎉","🎊","✨","💥","🌟"]] - Emojis to use
 * @param {number}   [opts.count=40]   - Total number of emoji particles
 * @param {string}   [opts.spreadFrom="sides"] - "sides" | "bottom"
 */
export function showConfettiExplosion({
  emojiList = ["🎉", "🎊", "✨", "💥", "🌟"],
  count = 40,
  spreadFrom = "sides",
} = {}) {
  // Play victory sound (path resolved relative to the HTML page)
  new Audio("../assets/sound_effect/Victory_sound.mp3").play().catch(() => {});

  // Pendant une fête, les confettis sont les siens (js/season.js)
  emojiList = document.body.dataset.confetti?.split(" ") ?? emojiList;

  for (let i = 0; i < count; i++) {
    const emoji = document.createElement("span");
    emoji.textContent = emojiList[Math.floor(Math.random() * emojiList.length)];
    emoji.classList.add("confetti-emoji");
    emoji.style.bottom = "0vh";

    if (spreadFrom === "sides") {
      // Bilateral: first half from left, second half from right
      const isLeft = i < count / 2;
      emoji.style.left = isLeft ? "0vw" : "100vw";
      const xTarget = isLeft ? Math.random() * 50 + 25 : -(Math.random() * 50 + 25);
      emoji.style.setProperty("--x-move", xTarget + "vw");
    } else {
      // Bottom: random horizontal origin
      emoji.style.left = Math.random() * 100 + "vw";
      emoji.style.setProperty("--x-move", Math.random() * 100 - 50 + "vw");
    }

    emoji.style.setProperty("--y-move", -(Math.random() * 50 + 30) + "vh");
    emoji.style.setProperty("--rotate", Math.random() * 360 + "deg");

    document.body.appendChild(emoji);
    setTimeout(() => emoji.remove(), 1000);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// MODE NAVIGATION
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Reveals the between-modes navigation bar and wires prev/next links.
 * Called after a win or give-up in every game mode.
 *
 * The container (#modeNavigationContainer) must already exist in the HTML
 * with display:none. It is made visible here and scrolled into view.
 *
 * @param {Object} [opts]
 * @param {string} [opts.nextHref=""]   - URL for the "next mode" button
 * @param {string} [opts.prevHref=null] - URL for the "prev mode" button
 *                                        (null/empty = button stays hidden)
 */
export function revealNextLink({ nextHref = "", prevHref = null } = {}) {
  const nav = document.getElementById("modeNavigationContainer");
  const nextButton = document.getElementById("nextModeButton");
  const prevButton = document.getElementById("prevModeButton");

  if (nextButton && nextHref) {
    nextButton.onclick = () => (location.href = nextHref);
  }

  if (prevButton) {
    if (prevHref) {
      prevButton.style.visibility = "visible";
      prevButton.onclick = () => (location.href = prevHref);
    } else {
      prevButton.style.visibility = "hidden";
      prevButton.onclick = null;
    }
  }

  if (nav) {
    nav.style.display = "flex";
    // Bouton « Partager mon résultat » : la fin de partie des six modes passe ici,
    // rechargement compris. Import dynamique (cycle évité, voir buildGameSession).
    import("./share_result.js").then((m) => m.mountShareButton()).catch(() => {});
    // La pastille « N à jouer » de la barre du bas était calculée au chargement :
    // elle affichait encore 6 juste après la partie. Sans effet si la barre est
    // absente (updatePlayBadge ne trouve pas #navPlayBadge).
    import("./bottomNav.js").then((m) => m.updatePlayBadge()).catch(() => {});
    // Delay the scroll so the layout has time to update
    setTimeout(() => {
      nav.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 1500);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// RULES MODAL
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Wires the "How to Play" rules modal:
 *  - Clicking #rulesButton opens the modal and adds "modal-open" to <body>
 *  - Clicking the × button or the backdrop closes it
 *
 * Safe to call even if the elements are missing (no-op).
 */
export function setupRulesModal() {
  const modal = document.getElementById("rulesModal");
  const btn = document.getElementById("rulesButton");
  if (!modal || !btn) return;

  const closeBtn = modal.querySelector(".close");

  const open = () => {
    modal.style.display = "block";
    document.body.classList.add("modal-open");
  };

  const close = () => {
    modal.style.display = "none";
    document.body.classList.remove("modal-open");
  };

  btn.addEventListener("click", open);
  if (closeBtn) closeBtn.addEventListener("click", close);

  // Close when clicking the semi-transparent backdrop
  window.addEventListener("click", (e) => {
    if (e.target === modal) close();
  });

  // …et Escape, comme toutes les autres fenêtres du site.
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal.style.display !== "none") close();
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// DAILY RESET SCHEDULING
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Schedules a one-time callback at the next Paris midnight + 500 ms buffer.
 * Called once at page load; the callback is responsible for triggering
 * the mode-specific reset (e.g. clicking #resetButton or calling resetGame()).
 *
 * @param {Function} onReset - Called when midnight Paris is reached
 * @returns {number} The setTimeout timer ID (can be cleared if needed)
 */
export function setupDailyReset(onReset) {
  const ms = msUntilNextParisMidnight();
  console.log(`🕛 Next auto-reset in ~${Math.round(ms / 60000)} minutes (Paris)`);
  return setTimeout(onReset, ms + 500);
}

/**
 * Checks at page load whether a new Paris day has started since last visit.
 * If yes, arms a fresh game, saves today's date, and triggers the mode-specific
 * reset callback.
 *
 * ⚠️ `lastPlayedKey` DOIT être scopé par mode Expert (`EXPERT.key(...)`) : tout le
 * reste de l'état de partie l'est. Avec une clé partagée, ouvrir la variante Expert
 * un nouveau jour écrit la date du jour et ne reset que SES clés — la variante
 * normale se croit alors à jour et restitue la partie terminée de la veille, sans
 * jamais retirer la cible du jour.
 *
 * Le réarmement (`startGame`) vit ICI et non dans les callbacks : c'est le seul
 * point commun aux 6 modes. Laissé à chaque `onReset`, il avait déjà été oublié en
 * Émoji — dont la partie quotidienne n'était donc plus jamais enregistrée à partir
 * du 2e jour (`isGameLogged()` restait vrai avec l'identifiant de la veille).
 *
 * @param {string}   lastPlayedKey  - localStorage key storing the last-played date,
 *                                    scopée Expert (e.g. "lastPlayedDate_Classic")
 * @param {string}   statsScope     - Portée d'enregistrement du mode, Expert comprise
 *                                    (`EXPERT.statsKey` — "Classic", "ClassicExpert"…)
 * @param {Function} onReset        - Callback to run when a new day is detected
 */
export function checkResetOnLoad(lastPlayedKey, statsScope, onReset) {
  const storedDate = localStorage.getItem(lastPlayedKey);
  const today = parisDateKey();
  // La page a désormais une portée courante : le journal des essais (logGuess)
  // et la session enregistrée s'y rattachent sans que chaque mode le répète.
  _currentScope = statsScope;

  if (storedDate !== today) {
    console.log(`📅 New day detected → auto-reset (${statsScope})`);

    // Nouvelle journée = nouvelle partie : identifiant neuf, enregistrement réarmé.
    startGame(statsScope);

    localStorage.setItem(lastPlayedKey, today);
    onReset();
  } else {
    console.log(`📅 Same day, no reset needed (${statsScope})`);
    // Partie armée par une version antérieure à `gameDay_*` : elle est bien
    // d'aujourd'hui (la date du mode le dit), on le note pour currentGameDay().
    if (!localStorage.getItem(_gameDayKey(statsScope))) {
      localStorage.setItem(_gameDayKey(statsScope), today);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// OPUS FILTER BUTTONS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Wires click events for the opus filter buttons (.filter-btn).
 *
 * On each click:
 *  1. Toggles the "active" CSS class on the clicked button
 *  2. Collects the full list of currently active filter values
 *  3. Persists them to localStorage
 *  4. Calls `onFilterChange` with the new filter array so the mode can
 *     re-filter its character pool and pick a new target
 *
 * The initial visual state (which buttons are active) must be set BEFORE
 * calling this function (see each mode's DOMContentLoaded handler).
 *
 * @param {string}   storageKey     - localStorage key for this mode's filters
 *                                    (e.g. "filters_Classic")
 * @param {Function} onFilterChange - Called with (string[]) newActiveFilters
 */
export function setupFilterButtons(storageKey, onFilterChange) {
  document.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      btn.classList.toggle("active");

      const activeFilters = Array.from(document.querySelectorAll(".filter-btn.active")).map(
        (b) => b.dataset.opus
      );

      localStorage.setItem(storageKey, JSON.stringify(activeFilters));
      onFilterChange(activeFilters);
    });
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// WRONG GUESS MINI PORTRAIT
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Appends a small "wrong guess" portrait to the wrong-guesses list and
 * triggers the shake animation after a brief delay.
 *
 * Used by Classique, Emoji, Silhouette, AllOutAttack, and Personae.
 * (Music mode has its own variant that also shows the song title.)
 *
 * @param {string}      imageSrc      - Full src URL for the portrait image
 * @param {string}      altText       - Alt text / character name
 * @param {HTMLElement} wrongListEl   - The container element (#wrongGuessList)
 * @param {string}      [fallbackSrc] - Fallback image src on load error
 */
export function showWrongMini(
  imageSrc,
  altText,
  wrongListEl,
  fallbackSrc = "../img/Masque_joker.png"
) {
  if (!wrongListEl) return;
  logGuess(altText);

  const div = document.createElement("div");
  div.className = "wrong-mini";

  const img = document.createElement("img");
  img.src = imageSrc;
  img.alt = altText;
  // Une seule fois : si l'image de secours manque aussi, on s'arrête là.
  img.onerror = () => {
    img.onerror = null;
    img.src = fallbackSrc;
  };

  div.appendChild(img);
  wrongListEl.appendChild(div);

  // Small delay so the element is in the DOM before the class triggers CSS
  setTimeout(() => div.classList.add("shake"), 50);
}

// ─────────────────────────────────────────────────────────────────────────────
// GAME SESSION — Backend sync preparation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Relevé de la journée pour « Partager ma journée » (js/share_day.js, 2.4 lot 10) :
 * `{ day, modes: { classic: { result, attempts }, … } }`. Vit ici et non dans
 * share_day.js parce que buildGameSession() l'écrit, et que gameCore ne doit pas
 * importer un module qui l'importe (CLAUDE.md §7, imports circulaires).
 */
export const DAY_RESULTS_KEY = "dailyResults";

/**
 * Retient le résultat de la partie du jour d'un mode : la PREMIÈRE partie normale
 * par mode et par jour. Un Replay ou une partie Expert n'est pas « la partie du
 * jour » ; une partie armée la veille et finie après minuit appartient à la veille
 * et n'efface pas la journée déjà commencée.
 *
 * @param {{mode: string, result: string, attempts: number, isExpert?: boolean, day: string}} r
 * @returns {boolean} vrai si le résultat a été retenu
 */
export function recordDayResult(
  { mode, result, attempts, isExpert = false, day },
  storage = localStorage
) {
  const key = normalizeModeKey(mode);
  if (isExpert || !key || !day || (result !== "win" && result !== "giveup")) return false;
  let current = null;
  try {
    current = JSON.parse(storage.getItem(DAY_RESULTS_KEY) || "null");
  } catch {
    current = null;
  }
  if (
    !current ||
    typeof current.day !== "string" ||
    typeof current.modes !== "object" ||
    !current.modes
  ) {
    current = null;
  }
  if (current && current.day > day) return false;
  const data = current && current.day === day ? current : { day, modes: {} };
  if (data.modes[key]) return false;
  data.modes[key] = { result, attempts: Math.max(1, Number(attempts) || 1) };
  try {
    storage.setItem(DAY_RESULTS_KEY, JSON.stringify(data));
  } catch {
    return false;
  }
  return true;
}

/**
 * Builds a standardised game session object ready to be POST-ed to /api/sessions.
 * Call this at the end of each game (win or giveup).
 *
 * @param {object}   opts
 * @param {string}   opts.mode       - Mode name: 'Classic'|'Emoji'|'Silhouette'|'AllOutAttack'|'Personae'|'Music'
 * @param {string}   opts.targetName - The character/track that was to be guessed
 * @param {string}   opts.result     - 'win' | 'giveup'
 * @param {number}   opts.attempts   - Number of attempts made
 * @param {number}   opts.timeMs     - Time spent in milliseconds
 * @param {string[]} [opts.filters]  - Active opus filters at the time of the game
 * @param {boolean}  [opts.isExpert] - Partie jouée en Mode Expert (mécanique et cible
 *   propres). Le backend garde le même `mode` et distingue via game_sessions.is_expert
 *   (migration 031) : les stats et le classement du mode normal l'excluent.
 * @returns {{ mode, played_date, target_name, result, attempts, time_ms, active_filters, is_expert }}
 */
export function buildGameSession({
  mode,
  targetName,
  result,
  attempts,
  timeMs = 0,
  filters = [],
  isExpert = false,
  clientSessionId = "",
}) {
  const id = clientSessionId || newId();
  // « Partager mon résultat » (js/share_result.js, clé LAST_RESULT_KEY) : le
  // résultat de la partie qui se termine, rattaché à son identifiant. Écrit ici,
  // en synchrone, pour être là avant que revealNextLink() monte le bouton.
  if (_currentScope && clientSessionId) {
    try {
      localStorage.setItem(
        "lastGameResult",
        JSON.stringify({
          scope: _currentScope,
          id,
          mode,
          result,
          attempts,
          isExpert,
          day: currentGameDay(),
        })
      );
    } catch {
      /* stockage plein ou bloqué : pas de bouton de partage, rien de cassé */
    }
    // « Partager ma journée » : la partie du jour de ce mode (la première seulement).
    recordDayResult({ mode, result, attempts, isExpert, day: currentGameDay() });
  }
  return {
    // Clé backend canonique, quelle que soit la graphie passée par le mode
    // ("AllOutAttack", "All Out Attack", "Classic"…). Voir normalizeModeKey().
    mode: normalizeModeKey(mode) ?? mode,
    // Le jour où la partie a été ARMÉE, pas celui où elle se termine — voir
    // currentGameDay() : après minuit sans reset (veille), c'est encore hier.
    played_date: currentGameDay(),
    target_name: targetName,
    result,
    attempts,
    time_ms: Math.round(timeMs),
    active_filters: filters,
    is_expert: isExpert,
    // Clé d'idempotence (migration 032). savePendingSession() met les sessions en
    // file dans localStorage quand le réseau tombe puis les rejoue : sans elle, un
    // timeout sur une requête que le serveur avait pourtant traitée insérerait la
    // partie deux fois — l'ancienne contrainte d'unicité par jour l'empêchait
    // accidentellement, elle n'existe plus.
    //
    // Passer markGameLogged() ici plutôt que de laisser le défaut : l'identifiant
    // est alors stable pour toute la partie, donc un ré-enregistrement après perte
    // du flag local (autre onglet, nettoyage navigateur) est refusé côté base.
    client_session_id: id,
    // Suite ordonnée des essais, le bon en dernier si gagné (migration 041) —
    // c'est ce que « comparer nos parties » montre aux amis.
    guesses: _guessesForSession(result, targetName),
  };
}

function _guessesForSession(result, targetName) {
  const log = readGuessLog();
  const guesses = log.filter((g) => g !== targetName);
  if (result === "win" && targetName) guesses.push(String(targetName));
  return guesses.slice(0, 40);
}

/**
 * Saves a completed game session.
 *
 * The session always goes through the localStorage queue, then the queue is sent.
 * One sender at a time (api.stats.syncPending()): the server takes the first session
 * it RECEIVES for a mode as the daily one, so a slow request must not be overtaken.
 * Whatever could not be sent (offline, guest, server error) stays queued.
 *
 * After saving, shows community stats in the victory box (if the backend is reachable).
 *
 * @param {ReturnType<typeof buildGameSession>} session
 */
export async function savePendingSession(session) {
  const api = window._personadleApi;

  let queued = true;
  try {
    _queuePendingSession(session, { withItsDay: !!api });
  } catch {
    queued = false; // stockage plein ou bloqué : il reste l'envoi direct
  }
  try {
    if (api && queued) {
      // Un envoi déjà en cours a lu la file avant cette partie : un second passage la prend
      const wasSending = api.stats._syncLock;
      await api.stats.syncPending();
      if (wasSending) await api.stats.syncPending();
    } else if (api) {
      await api.stats.postSession(session);
    }
  } catch {
    // Hors ligne ou erreur serveur : la partie est en file, le prochain envoi la prendra
  }

  // Always try to show community stats (silent fail if offline).
  // Pas en Expert : la cible du jour y est différente de celle du mode normal, et
  // community-stats.php ne compte que les parties non-Expert — le « X % des joueurs
  // ont trouvé » afficherait donc 0 % en permanence.
  if (!session.is_expert) showCommunityStats(session.mode, session.target_name);

  // Invité avec une série qui compte : lui proposer de la sauvegarder.
  maybeNudgeGuest();
}

/**
 * Identifiant du compte connecté sur CETTE page, ou null (invité, ou page dont
 * l'auth n'est pas encore résolue). Sert à marquer le propriétaire de ce qui
 * attend en localStorage — voir ownsQueuedEntry().
 */
export function currentAccountId() {
  const id = window._currentUser?.id;
  return id == null ? null : String(id);
}

/**
 * Une entrée mise en file (partie hors ligne, statut de défi) appartient-elle au
 * compte courant ?
 *
 * Appareil partagé : A joue hors ligne (ou sa session expire), se déconnecte ; B
 * se connecte. La file était rejouée avec le cookie de B — les parties de A
 * finissaient dans les stats de B, et ses statuts de défi partaient en 403 puis
 * étaient jetés. Chaque entrée porte donc `_owner` (id du compte au moment de la
 * mise en file, null pour un invité) : on ne rejoue que les siennes et celles
 * d'un invité (un invité qui se connecte doit bien être crédité), les autres
 * attendent le retour de leur propriétaire.
 *
 * @param {{ _owner?: string|number|null }} entry
 * @param {string|null} [accountId=currentAccountId()]
 */
export function ownsQueuedEntry(entry, accountId = currentAccountId()) {
  const owner = entry?._owner;
  return owner == null || String(owner) === String(accountId ?? "");
}

/** Même mode, même jour, même dimension : l'ordre d'envoi décide de la partie du jour. */
const _sameDailySlot = (a, b) =>
  ownsQueuedEntry(a) &&
  a.mode === b.mode &&
  a.played_date === b.played_date &&
  !!a.is_expert === !!b.is_expert;

/**
 * @param {object} session
 * @param {{withItsDay?: boolean}} [o] true = la partie et celles de son mode ce jour-là
 *   passent en tête de file, dans leur ordre : syncPending() n'en envoie que 5 à la fois.
 */
function _queuePendingSession(session, { withItsDay = false } = {}) {
  const pending = JSON.parse(localStorage.getItem("pendingSessions") || "[]");
  pending.push({ ...session, _owner: currentAccountId() });
  const first = withItsDay ? pending.filter((s) => _sameDailySlot(s, session)) : [];
  localStorage.setItem(
    "pendingSessions",
    JSON.stringify([...first, ...pending.filter((s) => !first.includes(s))])
  );
}

/**
 * Efface de l'appareil tout ce qui appartient au compte qui se déconnecte et
 * qui, laissé là, se retrouverait dans les mains du prochain compte connecté
 * sur ce navigateur :
 *   - la trace Jack Frost (`streakRecovery`) — B se voyait proposer de restaurer
 *     la série perdue de A, et le serveur l'acceptait si B avait assez de jours
 *     de jeu ;
 *   - les cases de défi actives (normal et Expert), filtres de l'expéditeur
 *     rendus et état du mode purgé — B aurait joué la cible du défi de A, partie
 *     comptée ni comme défi (403 sur le message de A) ni comme partie du jour.
 * La journée de jeu, elle, attend de savoir qui se connecte : voir claimDayState().
 * Les files hors ligne (`pendingSessions`, `pendingChallengeStatus`) ne sont PAS
 * vidées : marquées par propriétaire (ownsQueuedEntry), elles attendent A.
 * Appelé par la déconnexion (js/auth.js). Ne touche ni au profil local ni aux
 * réglages : auth.js s'en charge déjà.
 */
export function clearAccountLocalState() {
  localStorage.removeItem("streakRecovery");
  for (const isExpert of [false, true]) {
    let raw = null;
    try {
      raw = JSON.parse(localStorage.getItem(activeChallengeKey(isExpert)) || "null");
    } catch {
      /* case illisible : releaseActiveChallenge la retire quand même */
    }
    releaseActiveChallenge(raw ? { ...raw, isExpert } : { isExpert });
  }
}

/**
 * La journée de jeu de cet appareil (résultats, modes faits, parties en cours ou finies)
 * passe au compte `userId`. Celle d'un AUTRE compte est effacée : B voyait les ✓ et les
 * réponses de A, et sa première partie, tirée au hasard, comptait pour celle du jour.
 *
 * Effacée ici et non à la déconnexion : sinon se déconnecter puis revenir rendait la
 * même cible avec zéro essai. Un visiteur garde sa journée en se connectant, sauf sur un
 * appareil où un autre compte s'est connecté avant : on ne sait pas laquelle est la sienne.
 * Ses parties en file, elles, partent toujours avec lui.
 */
export function claimDayState(userId) {
  const owner = localStorage.getItem("dayStateOwner");
  if (owner === String(userId)) return;
  if (owner !== null) _clearDayState();
  // En dernier : les autres onglets se rechargent à ce signal (js/auth.js)
  localStorage.setItem("dayStateOwner", String(userId));
}

function _clearDayState() {
  localStorage.removeItem(DAY_RESULTS_KEY);
  Object.keys(localStorage)
    .filter((k) => /^(dailyDone|gameId|gameLogged|gameDay|guessLog|flashed)_/.test(k))
    .forEach((k) => localStorage.removeItem(k));
  [MODE_STATE_KEYS, MODE_STATE_KEYS_EXPERT]
    .flatMap((table) => Object.values(table).flat())
    .forEach((k) => localStorage.removeItem(k));
}

/**
 * Relance des invités (2.2, décision Hamza) : un joueur SANS compte qui a
 * 3 jours de série ou plus voit, dans sa boîte de victoire, une carte
 * « sauvegarde ta série » avec un lien vers l'inscription — une fois par
 * semaine au plus (`guestNudgeShownAt`), jamais pour un joueur connecté.
 * La série lue est celle du profil local (profile/profileStats.js).
 *
 * @returns {boolean} true si la carte est affichée
 */
export function maybeNudgeGuest() {
  if (window._currentUser) return false;
  const box = document.getElementById("victoryBox");
  if (!box) return false;
  let streak = 0;
  try {
    streak = Number(
      JSON.parse(localStorage.getItem("personaUserProfile") || "{}")?.stats?.streak || 0
    );
  } catch {
    return false;
  }
  if (streak < 3) return false;
  if (document.getElementById("guestNudge")) return true;
  const shownAt = Number(localStorage.getItem("guestNudgeShownAt") || 0);
  if (Date.now() - shownAt < 7 * 86_400_000) return false;

  const t = (key, fb, vars) => {
    const r = window.i18n?.t?.(key, vars);
    return r != null && r !== key ? r : fb;
  };
  const card = document.createElement("div");
  card.id = "guestNudge";
  card.className = "guest-nudge";
  card.setAttribute("role", "status");
  card.innerHTML = `
    <p class="guest-nudge__title">${t("guest_nudge.title", "🔥 {{n}}-day streak!", { n: streak }).replace("{{n}}", String(streak))}</p>
    <p class="guest-nudge__text">${t("guest_nudge.text", "Create a free account to save it — and find it on any device.")}</p>
    <div class="guest-nudge__actions">
      <a class="guest-nudge__cta" href="${siteRootPrefix()}profile/profile.html#register">${t("guest_nudge.cta", "Create an account")}</a>
      <button type="button" class="guest-nudge__later">${t("guest_nudge.later", "Later")}</button>
    </div>`;
  card.querySelector(".guest-nudge__later").addEventListener("click", () => card.remove());
  box.appendChild(card);
  localStorage.setItem("guestNudgeShownAt", String(Date.now()));
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// DAILY TARGET — Deterministic seeded RNG (FNV-1a 32-bit)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Returns a stable player-specific seed ID used to personalise the daily target.
 *
 * Priority order:
 *   1. Logged-in user → their numeric user_id (set in localStorage by auth.js)
 *   2. Anonymous → a random UUID generated once and stored as 'anonPlayerId'
 *
 * This ensures:
 *   - Every player gets their own unique daily character (not the same as everyone else)
 *   - The pick is stable: reloading the page gives the same character
 *   - On login the player seamlessly switches to their account-based seed
 *
 * @returns {string}
 */
export function getPlayerSeedId() {
  // Le compte d'abord, s'il est déjà connu de la page : au tout premier
  // chargement d'un appareil, localStorage.playerUserId n'existe pas encore
  // quand le mode tire sa cible (auth.js le pose après /me) — le tirage partait
  // alors sur un identifiant anonyme, différent de celui que le serveur utilise.
  const uid =
    window._currentUser?.id != null
      ? String(window._currentUser.id)
      : localStorage.getItem("playerUserId");
  if (uid) return uid;

  let anonId = localStorage.getItem("anonPlayerId");
  if (!anonId) {
    // Generate a random UUID v4-like identifier (crypto.randomUUID when available)
    anonId =
      typeof crypto?.randomUUID === "function"
        ? crypto.randomUUID()
        : Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
    localStorage.setItem("anonPlayerId", anonId);
  }
  return anonId;
}

/**
 * Returns a deterministic daily target from a pool using a player+date+mode seed.
 * Each player gets their own unique character for a given day and mode.
 *
 * Algorithm: FNV-1a 32-bit hash of "${seedId}|${date}|${mode}" modulo pool.length.
 * Stable across reloads for the same player — changes only if seedId, date or mode changes.
 *
 * @param {Array}  pool            - Array of items to pick from (objects or strings)
 * @param {string} mode            - Mode identifier (e.g. 'Classic', 'Music')
 * @param {string} [date]          - YYYY-MM-DD date key (default: today Paris time)
 * @param {string} [seedId]        - Player seed ID (default: getPlayerSeedId())
 * @returns {*} The selected item, or null if pool is empty
 */
export function getDailyTarget(pool, mode, date = parisDateKey(), seedId = getPlayerSeedId()) {
  if (!pool || pool.length === 0) return null;
  // Debug override: debugTarget_<mode> in localStorage (set via debug panel)
  try {
    const override = localStorage.getItem(`debugTarget_${mode}`);
    if (override && pool.includes(override)) return override;
  } catch (_) {
    /* ignore */
  }
  const str = `${seedId}|${date}|${mode}`;
  let h = 2166136261 >>> 0; // FNV-1a offset basis (32-bit)
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return pool[h % pool.length];
}

/**
 * Cible du jour qui RESPECTE les filtres d'opus du joueur.
 *
 * Le tirage seedé se fait toujours sur le catalogue complet (`pool`, même ordre
 * que `api/data/daily_pools.json`) : c'est ce qui garantit une cible stable par
 * joueur et par jour. Mais si cette cible n'est pas dans `filteredPool` (le
 * joueur a décoché son opus), on re-tire avec la même graine DANS le pool
 * filtré — sinon la partie du jour est injouable pour lui : l'autocomplétion ne
 * proposera jamais la réponse, et l'aide des filtres promet pourtant que « seuls
 * les jeux gardés peuvent tomber ». AOA et Personae le faisaient chacun à la
 * main depuis la 2.1 ; les quatre autres modes tiraient hors filtres. Une seule
 * source désormais, miroir exact de personadle_pick_within_filters()
 * (api/lib/daily_target.php) — les deux doivent rester identiques, sinon chaque
 * partie d'un joueur qui filtre est signalée par l'anti-triche.
 *
 * `filteredPool` doit être un sous-ensemble de `pool` dans le MÊME ordre
 * (`pool.filter(...)`), le serveur filtrant de la même façon. Vide ou absent →
 * on garde la cible du catalogue complet (le mode affiche déjà « aucun
 * résultat » quand tout est décoché).
 *
 * @template T
 * @param {T[]}  pool          catalogue complet, ordre du fichier source
 * @param {T[]}  filteredPool  `pool` restreint aux opus actifs, même ordre
 * @param {string} mode        clé de hash (EXPERT.hashMode : "Classic", "MusicExpert"…)
 * @param {(entry: T) => *} [keyOf] identité d'une entrée (nom, titre, persona)
 * @param {string} [date]      cf. getDailyTarget
 * @param {string} [seedId]    cf. getDailyTarget
 * @returns {T|null}
 */
export function getDailyTargetWithin(
  pool,
  filteredPool,
  mode,
  keyOf = (entry) => entry,
  date = parisDateKey(),
  seedId = getPlayerSeedId()
) {
  const daily = getDailyTarget(pool, mode, date, seedId);
  if (daily == null) return null;
  if (!Array.isArray(filteredPool) || filteredPool.length === 0) return daily;
  const wanted = keyOf(daily);
  if (filteredPool.some((entry) => keyOf(entry) === wanted)) return daily;
  return getDailyTarget(filteredPool, mode, date, seedId);
}

// ─────────────────────────────────────────────────────────────────────────────
// COMMUNITY STATS — "X% of players found this today"
// ─────────────────────────────────────────────────────────────────────────────

/**
 * No-op depuis le 2026-07-17 (retour Hamza) : la stat « X% of N players found
 * this today! » encombrait/enlaidissait l'écran de victoire et a été retirée.
 *
 * L'export est conservé (les 6 modes l'importent + `savePendingSession` l'appelle)
 * pour ne rien casser, mais la fonction n'injecte plus rien et ne tape plus l'API.
 * L'endpoint backend `community_stats` reste inutilisé — à retirer complètement
 * dans un second temps si on confirme qu'on n'y revient pas.
 */
/**
 * Appelée par les 6 modes et savePendingSession() à la fin d'une partie. Vide
 * depuis le retrait du « X % des joueurs ont trouvé » ; « Tes amis aujourd'hui »
 * a d'abord vécu ici (dans la boîte de victoire), puis Hamza l'a voulu comme un
 * bouton à côté de ⚔ Défier — voir showChallengeButton() / openFriendsGamesModal().
 * Gardée exportée pour ne pas toucher aux six modes.
 */
export async function showCommunityStats(_mode, _targetName) {}

/**
 * « Tes amis aujourd'hui » (2.2) — la PREMIÈRE partie du jour de chaque ami sur
 * ce mode : résultat, essais, et la suite des noms proposés (le bon en vert).
 * Les amis qui n'ont pas encore joué sont listés aussi — c'est le moment de
 * les défier.
 *
 * ⚠️ La cible du jour est tirée PAR JOUEUR (getDailyTarget est seedé sur
 * l'identifiant) : deux amis n'ont pas le même personnage. On compare donc des
 * parcours, pas des réponses — le bon essai d'un ami est le dernier de sa
 * partie gagnée.
 *
 * Le serveur (api/sessions_today.php) ne répond qu'à qui a fini sa propre
 * partie ; avant, il dit `play_first` et le conteneur l'explique.
 *
 * @param {HTMLElement} container où rendre (la modale, ou n'importe quel bloc)
 * @param {string} mode           n'importe quelle graphie (normalizeModeKey)
 */
export async function renderFriendsToday(container, mode) {
  const api = window._personadleApi;
  if (!container || !api?.stats?.friendsToday || !window._currentUser) return;
  const t = (k, fb, vars) => {
    const r = window.i18n?.t?.(k, vars);
    return r != null && r !== k ? r : fb;
  };
  const esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
    );

  container.classList.add("friends-today");
  container.innerHTML = `<p class="friends-today__empty">${esc(t("ui.loading", "Loading…"))}</p>`;

  const key = normalizeModeKey(mode) ?? String(mode).toLowerCase();
  let data;
  try {
    data = await api.stats.friendsToday({ mode: key, expert: isExpertPage() });
  } catch (err) {
    container.innerHTML = `<p class="friends-today__empty">${esc(
      err?.status === 403
        ? t("friends_today.locked_hint", "Finish today's game to see your friends' games")
        : t("friends_today.unavailable", "Unavailable right now.")
    )}</p>`;
    return;
  }

  const avatar = (f) => {
    const a = f.avatar_data;
    if (!a) return "../img/default_avatar.png";
    if (a.startsWith("data:") || a.startsWith("http")) return a;
    return a.replace(/^(\.\.\/|\.\/)+/, "../");
  };
  const friends = data?.friends ?? [];
  const rows = friends.map((f) => {
    const sess = f.session;
    let status;
    let cls = "friends-today__row--pending";
    if (!sess) {
      status = `<span class="friends-today__status">${esc(t("friends_today.not_played", "hasn't played yet"))}</span>`;
    } else if (sess.result === "win") {
      cls = "friends-today__row--win";
      status = `<span class="friends-today__status">✓ ${esc(
        sess.attempts === 1
          ? t("compendium.tries_one", "1 try")
          : t("compendium.tries", `${sess.attempts} tries`, { n: sess.attempts })
      )}</span>`;
    } else {
      cls = "friends-today__row--giveup";
      status = `<span class="friends-today__status">✗ ${esc(t("friends_today.gave_up", "gave up"))}</span>`;
    }
    const guesses = sess?.guesses ?? [];
    const chips = guesses
      .map((g, i) => {
        const ok = sess?.result === "win" && i === guesses.length - 1;
        return `<span class="friends-today__chip${ok ? " friends-today__chip--ok" : ""}">${esc(g)}</span>`;
      })
      .join("");
    return `<li class="friends-today__row ${cls}">
      <img class="friends-today__avatar" src="${esc(avatar(f))}" alt="" loading="lazy" onerror="this.src='../img/default_avatar.png'" style="border-color:${esc(f.avatar_border_color || "#fff")}">
      <div class="friends-today__body">
        <div class="friends-today__head"><span class="friends-today__pseudo">${esc(f.pseudo)}</span>${status}</div>
        ${chips ? `<div class="friends-today__chips">${chips}</div>` : ""}
      </div>
    </li>`;
  });

  container.innerHTML = rows.length
    ? `<ul class="friends-today__list">${rows.join("")}</ul>
       <p class="friends-today__note">${esc(t("friends_today.first_game_note", "First game of the day only — everyone gets their own daily character."))}</p>`
    : `<p class="friends-today__empty">${esc(t("friends_today.empty", "Add friends to compare your games."))}</p>`;
}

/**
 * Fenêtre « Tes amis aujourd'hui », ouverte par le bouton 👥 à côté de ⚔ Défier.
 * Même habillage que la modale de défi (challenge-overlay / challenge-card).
 */
export function openFriendsGamesModal(mode) {
  if (!window._currentUser) return null;
  const t = (k, fb) => {
    const r = window.i18n?.t?.(k);
    return r != null && r !== k ? r : fb;
  };
  document.getElementById("friendsGamesModal")?.remove();
  const modal = document.createElement("div");
  modal.id = "friendsGamesModal";
  modal.className = "challenge-overlay";
  modal.innerHTML = `
    <div class="challenge-card friends-games-card" role="dialog" aria-modal="true" aria-labelledby="friendsGamesTitle">
      <p id="friendsGamesTitle" class="friends-games-card__title">👥 ${t("friends_today.title", "Your friends today")}</p>
      <div id="friendsGamesList" class="friends-games-card__body"></div>
      <div class="challenge-card__footer">
        <span class="challenge-card__footer-label">${t("friends_today.first_game_short", "First game of the day")}</span>
        <button id="friendsGamesClose" class="challenge-card__footer-close" aria-label="${t("ui.close", "Close")}">✕</button>
      </div>
    </div>`;
  const close = () => {
    modal.remove();
    document.removeEventListener("keydown", onKey);
  };
  const onKey = (e) => {
    if (e.key === "Escape") close();
  };
  modal.addEventListener("click", (e) => {
    if (e.target === modal) close();
  });
  modal.querySelector("#friendsGamesClose").addEventListener("click", close);
  document.addEventListener("keydown", onKey);
  document.body.appendChild(modal);
  renderFriendsToday(modal.querySelector("#friendsGamesList"), mode);
  return modal;
}

// ─────────────────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────
// Filter storage keys per mode — single source of truth (also exported for friends.js)
export const FILTER_STORAGE_KEYS = {
  classic: "filters_Classic",
  emoji: "filters_Emoji",
  silhouette: "silhouetteActiveFilters",
  alloutattack: "filters_AllOutAttack",
  personae: "personaeActiveFilters",
  music: "musicActiveFilters",
};
const _FILTER_STORAGE_KEY = FILTER_STORAGE_KEYS;

/**
 * Fournisseurs de la liste d'opus EFFECTIVEMENT active, par clé de stockage —
 * enregistrés par initFilterMenu() (js/filterMenu.js).
 *
 * Pourquoi : un joueur qui n'a jamais touché ses filtres n'a rien en localStorage
 * (« absent = tout actif », et c'est voulu : un opus ajouté plus tard doit lui
 * arriver actif). Lire localStorage donnait donc `[]` pour son défi, et le
 * destinataire gardait SES filtres — s'ils étaient restrictifs, la cible du défi
 * n'apparaissait pas dans son autocomplétion. La liste effective vit dans
 * filterMenu ; on la lui demande au lieu de la deviner.
 */
const _activeFilterProviders = new Map();

/** @param {string} storageKey clé localStorage du mode · @param {() => string[]} getter */
export function registerActiveFilters(storageKey, getter) {
  if (typeof getter === "function") _activeFilterProviders.set(storageKey, getter);
  else _activeFilterProviders.delete(storageKey);
}

/** Returns the currently active opus filters for a given mode (array of strings). */
export function _getActiveFilters(mode) {
  const key = _FILTER_STORAGE_KEY[mode?.toLowerCase()];
  if (!key) return [];
  const provider = _activeFilterProviders.get(key);
  if (provider) {
    try {
      const list = provider();
      if (Array.isArray(list)) return [...list];
    } catch {
      /* on retombe sur localStorage */
    }
  }
  try {
    return JSON.parse(localStorage.getItem(key) || "[]");
  } catch {
    return [];
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// DARK MODE / UI HELPERS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Applique une liste de surcharges de style inline quand le dark mode est actif.
 * Chaque mode de jeu cible des éléments et couleurs différents (pas de logique
 * commune à extraire au-delà de ce squelette guard + querySelector + null-check),
 * donc les données d'override restent locales à chaque mode — seul ce squelette
 * répété 6 fois est factorisé ici.
 *
 * @param {Array<{selector?: string, id?: string, styles: Record<string,string>}>} overrides
 */
export function applyDarkModeOverrides(overrides) {
  if (!document.body.classList.contains("darkmode")) return;
  for (const { selector, id, styles } of overrides) {
    const el = id ? document.getElementById(id) : document.querySelector(selector);
    if (el) Object.assign(el.style, styles);
  }
}

/**
 * True si l'utilisateur a activé la réduction de mouvement au niveau OS/navigateur.
 * À vérifier avant de démarrer une boucle `requestAnimationFrame` décorative
 * (confettis, bruit TV…) : contrairement aux animations CSS, une media query
 * `prefers-reduced-motion` (css/global.css) ne peut jamais arrêter une boucle JS.
 * @returns {boolean}
 */
export function prefersReducedMotion() {
  return !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Réactive le bouton "Give up" après le délai/seuil de tentatives requis.
 * Identique dans tous les modes qui ont un bouton #giveUpButton.
 *
 * @param {string} [buttonId="giveUpButton"]
 */
export function setGiveUpEnabled(enabled, buttonId = "giveUpButton") {
  const btn = document.getElementById(buttonId);
  if (!btn) return;

  // `disabled` n'existe que sur les contrôles de formulaire. Dans les 6 modes le
  // bouton Abandonner est un `<div class="link-wrapper">` : y écrire `.disabled`
  // ne bloque rien et ne se voit pas. Le verrou réel est dans le handler de chaque
  // mode (`if (attempts < GIVE_UP_THRESHOLD) return`) ; ce qui manquait, c'est le
  // signal — visuel et pour les lecteurs d'écran.
  btn.disabled = !enabled; // sans effet sur un div, utile si c'en devient un vrai
  btn.setAttribute("aria-disabled", String(!enabled));
  btn.style.cursor = enabled ? "pointer" : "not-allowed";
}

/**
 * Débloque le bouton Abandonner. Conservée parce qu'elle est appelée depuis
 * plusieurs modes ; délègue à setGiveUpEnabled().
 */
export function enableGiveUpButton(buttonId = "giveUpButton") {
  setGiveUpEnabled(true, buttonId);
}

/**
 * Vrai si un personnage appartient à au moins un des opus actifs.
 *
 * Extrait de la logique dupliquée de filterCharacterPool() (classiqueMode,
 * emojiMode) — chaque mode garde sa propre fonction wrapper car les deux
 * diffèrent réellement au-delà de ce test (mutation en place vs retour d'un
 * nouveau tableau, exclusion ou non des noms déjà devinés) ; seul ce test
 * d'intersection opus, identique partout, est factorisé ici.
 *
 * @param {{ opus?: string|string[] }} character
 * @param {string[]} activeOpus
 * @returns {boolean}
 */
export function characterMatchesActiveOpus(character, activeOpus) {
  if (!character || !character.opus) return false;
  const charOpus = Array.isArray(character.opus) ? character.opus : [character.opus];
  return charOpus.some((op) => activeOpus.includes(op));
}

/**
 * Met à jour le texte "(x / seuil)" et la classe .activated d'un compteur de
 * tentatives (hint/give-up). No-op si l'élément n'existe pas.
 *
 * Extrait de updateCounters() (classiqueMode, emojiMode) — chaque mode garde
 * sa propre fonction wrapper car ils n'affichent pas le même nombre de
 * compteurs (classique en a 2, emoji 1) ; seul ce fragment de mise à jour par
 * élément, identique partout, est factorisé ici.
 *
 * @param {string} elementId
 * @param {number} attempts
 * @param {number} threshold
 */
export function updateCounterElement(elementId, attempts, threshold) {
  const el = document.getElementById(elementId);
  if (!el) return;
  el.textContent = `(${attempts} / ${threshold})`;
  el.classList.toggle("activated", attempts >= threshold);
}
