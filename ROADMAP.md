<div align="center">

# 🗺️ ROADMAP — PersonaDLE

<img src="https://img.shields.io/github/v/release/CodeByHaamza/personadle?style=for-the-badge&label=en%20ligne&color=brightgreen" alt="Version en ligne">
<img src="https://img.shields.io/badge/prochaine-2.5-orange?style=for-the-badge" alt="Prochaine version : 2.5">

> **Ce qui vient ensuite, et les idées.** L'opérationnel (release, serveurs, dette) est dans
> [`TODO.md`](TODO.md) ; ce qui est livré, dans les changelogs de chaque version.

</div>

---

## 🎯 v2.5 — le périmètre pressenti

- [ ] **Connexion Discord** (OAuth). **Lier d'abord, inscrire ensuite** : lier est additif, alors que
      s'inscrire par Discord crée des comptes sans mot de passe (réinitialisation, RGPD, perte d'accès).
  - Liaison depuis le profil, en étant déjà connecté. Jamais de fusion automatique par e-mail : c'est une
    porte ouverte à la prise de compte.
  - `discord_id` (unique) et `discord_username` sur `users`, sans table séparée tant qu'il n'y a qu'un
    fournisseur. Donnée personnelle : à intégrer à la suppression et à l'export.
- [ ] **Vérification d'e-mail à l'inscription**, avec le lot ci-dessus : même code.
- [ ] **Ce que la liaison ouvre sur Discord** : `/lien @ami` (rang, points, action du jour), et un message
      privé opt-in « ta série va geler ».
- [ ] **Les requêtes d'Elizabeth, chaque semaine** : la suite des soirées de pleine lune.
- [ ] **Cémantix et Pédantix version Persona**, dans une salle à part et non en 7ᵉ et 8ᵉ mode.

## 🟢 Idées, sans version

- [ ] **Archives des jours passés** : `getDailyTarget(date)` est déterministe, un sélecteur de date suffit
      (hors série et classement).
- [ ] **Historique de profil** : courbe de la série et calendrier des jours joués.
- [ ] **Bonus de Social Link selon la performance en défi** : selon le nombre d'essais, jamais le temps
      (déclaré par le client), et davantage pour un défi Expert.
- [ ] **Saisons** : un classement qui repart de zéro, avec des récompenses.
- [ ] **Groupes d'amis** : une petite table du Velvet Room, avec son classement privé.
- [ ] **Notifications push** : le rappel quotidien, par la PWA.
- [ ] **Mode Versus en temps réel** : gros chantier, écarté pour l'instant.
- [ ] **Nouveaux personnages**, surtout des anciens opus. Liste à préciser par Hamza.
- [ ] **Créer un badge depuis l'admin** : ne tient sa promesse que si la table `badges` devient la source
      unique. Aujourd'hui un badge vit aussi dans `profile/badges/badgesData.js` et `lang/*.json`.
- [ ] Les idées par page et par mode de l'audit du 2026-09-13
      ([`docs/archive/audits_2026.md`](docs/archive/audits_2026.md) §8), à relire avant d'en faire un lot.

## 🔐 Technique

- [ ] **Anti-triche, rejet strict** : aujourd'hui un écart entre la cible annoncée et la cible attendue est
      seulement signalé dans l'admin. Avant de refuser la partie : mesurer les faux positifs, et recalculer
      depuis des filtres **stockés sur le compte** plutôt que ceux envoyés par le client (voir l'en-tête de
      `api/lib/daily_target.php`).
- [ ] **`index.html` à 200 Ko** : la fenêtre « Nouveautés » embarque toutes les versions en six langues. Ne
      charger les anciennes qu'à l'ouverture.

**Écarté** : Git LFS, et des animations servies seulement par le CDN. Un simple `git clone` doit suffire
pour jouer en local.

## ❓ Décisions de design

- [ ] **Un abandon casse-t-il la série ?** Aujourd'hui non : elle compte les jours joués.

## 📆 À venir — contenu conditionné à une sortie de jeu

> ⚠️ **Ce n'est pas une liste de tâches à faire maintenant.** Rien à faire tant qu'aucun des
> jeux ci-dessous n'a de date/contenu officiel confirmé — c'est la procédure de référence
> pour **le jour où** ça arrive (nouveau perso ajouté, ou remaster d'un jeu déjà supporté),
> pour ne pas avoir à la refaire de mémoire à ce moment-là.

Deux cas différents, qui touchent des fichiers différents :

**A. Nouveau jeu de la licence (roster inédit)** — ex. Persona 6, Metaphor: ReFantazio, SMT.
Le jour où un personnage doit être ajouté, toucher dans cet ordre :

1. `database/characters_clean.js` — fiche perso (nom, genre, âge, persona, arcane, opus…)
2. Déposer les assets bruts (portrait, animation AOA, musique) dans `incoming/<type>/<persona-snake_case>.<ext>`
   (`type` ∈ `portrait`/`aoa`/`music`/`misc`) puis `npm run ingest:check`
   (`scripts/validate_incoming.js`) — valide le nommage snake_case et l'extension avant
   d'intégrer quoi que ce soit dans `database/`/`<mode>/database/`. Le script valide
   uniquement (pas de renommage/optimisation automatique) — à faire à la main avant dépôt.
3. `database/personas.js` — ajouter le nom à la liste d'autocomplétion (Classic)
4. `database/quotes.js` — citation(s) du perso
5. `database/portraits/*.webp` + `database/portraitsMap.js` — portrait + mapping nom→fichier
6. `allOutAttackMode/database/aoaCharacters.js` + `personas_allOut.js` + `portraitsMap.js` + animations `.webp` — équivalent AOA
7. `silhouetteMode/database/`, `personaeMode/database/`, `musicsMode/database/` — mêmes ajouts côté silhouette/personae/musique si le perso a un thème musical propre
8. `emojiMode` — séquence d'emojis pour le nouveau perso
9. `profile/avatars_data.js` + `img/avatar/` — nouveaux avatars de profil (PDP) groupés par jeu
10. `musicsMode/database/songs.js` + fichiers audio — OST du nouveau jeu
11. **Filtres opus** — ajouter le nouveau code opus (ex. `"P6"`) au tableau `ALL_OPUS` de **chaque** mode (`classiqueMode`, `emojiMode`, `silhouetteMode`, `personaeMode`, `musicsMode`, `allOutAttackMode`) pour qu'il apparaisse dans le panneau de filtres
12. `npm run data:check` (`scripts/validate_characters.js`) — doit passer sans erreur sur le nouveau roster
13. `npm run pools:build`, et les animations AOA **téléversées sur R2** avant la release : en prod, le mode lit le CDN

**B. Remaster/Revival d'un jeu déjà supporté (assets seulement)** — ex. Persona 4 Revival
(remplace P4/P4G comme Persona 3 Reload a remplacé les artworks P3 d'origine).

1. Mêmes assets bruts déposés dans `incoming/<type>/...` + `npm run ingest:check` avant remplacement (voir cas A, étape 2)
2. Remplacer les portraits (`database/portraits/*.webp`) par le nouvel artwork officiel
3. Remplacer les animations AOA correspondantes si Atlus republie des animations
4. Vérifier si le nouvel opus doit être **distinct** dans les filtres (`P4R` séparé de `P4`/`P4G`)
   ou **fusionné** (même roster, juste un artwork mis à jour) — décision à prendre au cas par cas
5. Pas de changement sur `personas.js`/`quotes.js` si les personnages restent les mêmes

→ Le jour où ça devient récurrent, envisager un script `scripts/add_character.js` qui
scaffolde les entrées dans tous les fichiers concernés plutôt que de suivre cette liste à la main.

**Jeux à surveiller** (aucune action tant que rien n'est officiellement annoncé) :

<table>
<tr>
<td width="50%" align="center">

<img src="docs/roadmap/persona-4-revival.jpg" width="280" alt="Persona 4 Revival"><br>
<b>Persona 4 Revival</b><br>
Remaster — cas B (remplacement d'assets P4/P4G)

</td>
<td width="50%" align="center">

<img src="docs/roadmap/persona-6.jpg" width="280" alt="Persona 6"><br>
<b>Persona 6</b><br>
Nouveau jeu — cas A (roster inédit)

</td>
</tr>
</table>

---

> **Depuis** : [2.1](PersonaDLE_Update_Documentation/PersonaDLE%202.1/DEV_CHANGELOG.md) (Mode Expert, classements
> refaits) · [2.2](PersonaDLE_Update_Documentation/PersonaDLE%202.2/DEV_CHANGELOG.md) (Compendium, vitrine du
> profil) · [2.3](PersonaDLE_Update_Documentation/PersonaDLE%202.3/DEV_CHANGELOG.md) (Kotone, classement des
> amitiés, fêtes, « Ton année ») · [2.4](PersonaDLE_Update_Documentation/PersonaDLE%202.4/DEV_CHANGELOG.md)
> (Persona 3, pleine lune, téléphone, partage).

<details>
<summary><b>✅ Déjà livré — le socle, v1 → v2.0 — cliquer pour déplier</b></summary>

> Synthèse : backend PHP/MariaDB complet (auth, sessions, social, leaderboard, admin, RGPD),
> profil personnalisable (avatars groupés, musique, couleurs, badges, titres, wallpapers),
> Social Link, défis, streak globale + Jack Frost, FAQ, i18n 6 langues,
> **1870 tests JS · 478 PHPUnit · 368 E2E · PHPStan niveau 5 · CI/CD GitHub Actions**.

### Backend & Infrastructure

| #   | Fonctionnalité                                 | Notes                                                                             |
| --- | ---------------------------------------------- | --------------------------------------------------------------------------------- |
| B1  | Schéma BDD (32 tables, MySQL/MariaDB)          | `sql/bdd_mysql.sql` = source de vérité + migrations `sql/migrations/`            |
| B2  | API auth — register / login / logout / me      | Sessions PHP httpOnly, remember-me hashé, **reset mot de passe** (email)          |
| B3  | API sessions + streak par-mode & **globale**   | Calcul serveur (`api/lib/streak.php`), frontière Paris, contrat de schéma testé   |
| B4  | API user — GET/PATCH/DELETE + stats + migrate  | Migration localStorage→BDD idempotente                                            |
| B5  | Sync offline-first (`savePendingSession`)      | Fallback localStorage si offline                                                  |
| B6  | RGPD — soft delete + anonymisation + hard J+30 | `is_deleted`, `deletion_requests`, cron `hard-delete.php`                         |
| B7  | API amis / leaderboard / social-links          | `api/friends`, `api/leaderboard`, `api/social-links` (XP, anti-spam, mutuel)      |
| B8  | Cloud sync source-of-truth (`cloud-sync.js`)   | `pullProfileFromCloud()` — backend écrase le localStorage                         |
| B9  | Rate-limiting SQL + validation serveur         | Table `rate_limits`, conditions wallpapers/badges validées (anti-triche)          |
| B10 | API Admin (comptes, badges, codes, modération) | `api/admin/` — ban enforcé sur tous les endpoints authentifiés                    |
| B11 | CI/CD GitHub Actions                           | CI (lint, data, i18n, coverage, PHPUnit DB, PHPStan) + **déploiement auto**  |

### Système d'Amis & Social Link

| #   | Fonctionnalité                                        | Notes                                                                                                     |
| --- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| S1  | Demandes d'ami (code/pseudo), liste, statut online    | Anti-self, anti-doublon, recherche paginée                                                                |
| S2  | Social Link rangs 1-10, XP, mutuel ×2, anti-spam      | Logique en PHP pur (`api/lib/social_link.php`, testable sans BDD), **tooltip** d'explication (ex-boutons) |
| S3  | Effet rang 10 — True Confidant                        | Halo doré + burst + typewriter (`css/rank10-effect.css`)                                                  |
| S4  | Comparaison de stats + phrases Persona i18n           | Overlay radar (`database/compare-phrases.js`)                                                             |
| S5  | Défis quotidiens entre amis (6 modes)                 | Bandeau + post-victoire, give-up = défaite                                                                |
| S6  | Animations de demande (Calling Card / P4 TV / Evoker) | Choix dans les paramètres                                                                                 |
| S7  | Streak recovery — Jack Frost                          | Cooldown 60j **enforced serveur** (verrou FOR UPDATE), anti-revert                                        |
| S8  | Rank-up notifié aux **2** joueurs                     | `social_link_rankup_notifs` + polling                                                                     |

### Profil & Personnalisation

| #   | Fonctionnalité                                | Notes                                                                     |
| --- | --------------------------------------------- | ------------------------------------------------------------------------- |
| P1  | Page profil + vue publique (`?view=`/`?uid=`) | Consultable sans login                                                    |
| P2  | Avatars **groupés par jeu** + tags thème      | en-têtes stylisés (`avatars_data.js`)                        |
| P3  | Musique de profil — **modal visuel** (covers) | Recherchable, groupé par jeu, fallback cover                              |
| P4  | Couleurs **unifiées** + aperçu live           | Bordure avatar + thème en pastilles, preview en direct                    |
| P5  | Badges (60+), titres, wallpapers → backend    | Unlock validé serveur (stats), sélection épinglée persistée + bouton Save |
| P6  | Carte de profil exportable (PNG)              | `html2canvas`, 8 thèmes, partage X / Discord / Email                      |
| P7  | Cadeaux admin (divine gift), Settings ⚙       | Déduplication des annonces                                                |

### Leaderboard · Admin · UX

| #   | Fonctionnalité                                  | Notes                                                   |
| --- | ----------------------------------------------- | ------------------------------------------------------- |
| L1  | Classement mode × période × métrique × scope    | `my_rank` inclus, cron cache, amis-only                 |
| AD1 | Dashboard admin, modération, codes événement    | Accès `is_admin`, attribution badges/titres/wallpapers  |
| U1  | News in-game, page Confidentialité (RGPD)       | i18n 6 langues                                          |
| U2  | **FAQ enrichie** (32 questions) + bouton report | Report → **GitHub issues** (templates), streak expliqué |

### Qualité & DevEx

| #   | Élément                                       | Notes                                             |
| --- | --------------------------------------------- | ------------------------------------------------- |
| Q1  | Tests : 1870 Vitest · 478 PHPUnit · 368 E2E   | `npm test` · `make test-php` · `npm run test:e2e` |
| Q2  | i18n EN/FR/ES/DE/IT/PT (1625 clés)            | `npm run i18n:check`                              |
| Q3  | PHPStan niveau 5 + ESLint + Prettier          | Dans la CI                                        |
| Q4  | Seuils de couverture en CI                    | `npm run test:coverage` (~77 %)                   |
| Q5  | Docker Compose (DB + PHP + phpMyAdmin + seed) | `make up` — 19 faux joueurs                       |
| Q6  | Service Worker offline-first, BASE_URL auto   | network-first JS/CSS                              |
| Q7  | CI sur push/PR · **CD auto sur merge main**   | `git pull` automatique de Hostinger               |

</details>
