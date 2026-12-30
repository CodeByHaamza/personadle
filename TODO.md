# TODO — l'opérationnel

> Ce qui bloque une release, ce qui reste à faire sur les serveurs, et la dette connue. Les idées
> produit sont dans [`ROADMAP.md`](ROADMAP.md), le détail des lots dans le `DEV_CHANGELOG.md` de la
> version en cours. Une ligne cochée disparaît à la release suivante : l'historique git la garde.
>
> Vérifié le 2026-12-30 : 1904 tests Vitest (111 suites), 482 méthodes PHPUnit, 385 tests E2E,
> lint et data/i18n/pools propres.

---

## ✅ Release v2.4 — en ligne le 2026-12-30

Procédure complète, retour arrière compris : [`DEPLOY.md`](DEPLOY.md) § « Release majeure ». Le
merge `develop → main` déploie le code tout seul, **jamais la base** : les migrations passent avant.

- [x] Sauvegarde de la base, rapatriée en local.
- [x] **`057_event_code_titles.sql`**, avant le merge. Sans elle, `POST /api/badges/redeem` et
      `GET /api/admin/event_codes` tombent en 500 (`Unknown column 'title_slug'`).
- [x] **`058_game_sessions_is_daily.sql`**, avant le merge. Sans elle, **chaque enregistrement de
      partie** tombe en 500 (`Unknown column 'is_daily'`).
- [x] **`061_persona_3_badges_titles.sql`** : trois badges et deux titres. Avant ou après, sans risque.
- [x] Les trois inscrites dans `schema_migrations` (DEPLOY.md § 4bis).
- [x] `npm run assets:stamp` sur `develop`, committé.
- [x] Merge `develop → main`, puis, une fois le nouveau code en ligne, **`058` rejouée** : l'ancien code
      enregistrait encore des parties sans `is_daily` entre la migration et le déploiement.
- [x] Le cron du classement lancé une fois : le cache passe aux « parties du jour ».
- [x] Animations `Elizabeth.webp`, `Wonder_SEES.webp` et `Anri_Lumina.webp` sur R2 (2026-12-29).
- [x] Migrations rejouées sur le schéma réel de la prod, en préprod (2026-12-29).

`FULL_MOON_TODAY` ne se définit **jamais** en prod.

## 🔧 Serveurs et comptes — côté Hamza

- [ ] **Codes déjà publics** : les codes encore actifs écrits dans le dépôt (`sql/bdd_mysql.sql`,
      migration 054) sont lisibles par tous. Les désactiver dans l'admin et en créer de nouveaux là,
      jamais dans un fichier.
- [ ] _(optionnel)_ **Alerte Discord des erreurs JS** : un salon privé, un webhook, et
      `DISCORD_ERRORS_WEBHOOK` dans le `config.php` de prod. Sans lui, les erreurs arrivent quand même
      dans l'admin.
- [ ] **Après la purge de l'historique git** : prévenir Léo, Damien et Picsou06 de re-cloner,
      demander au Support GitHub d'effacer les `refs/pull/*`, garder la sauvegarde jusqu'au 2027-01-25.

## 🧰 Outillage

- [ ] **CI : rejouer les migrations sur une base vierge.** La CI charge `bdd_mysql.sql`, qui contient
      déjà le schéma d'arrivée. Seule la préprod les rejoue, sur une copie de la prod.
- [ ] **strix** (pentest autonome) : exploration ponctuelle, jamais contre `personadle.net`, seulement
      contre la pile locale. Ses sorties sont des hypothèses, pas une porte de CI.
- [ ] **Specs E2E qui devinent des noms en dur** : si l'un d'eux est la cible du jour, la partie se gagne
      et le test échoue pour rien. Un helper « N mauvaises réponses » réglerait la classe entière.
- [ ] **E2E sensibles à la charge en local** : lancer avec `--workers=2`. En CI, `retries: 2` l'absorbe.

## 🩹 Dette connue

- [ ] **`target_name` n'est pas validé hors de la première partie du jour** (`api/sessions.php`) : un
      rejeu tire une cible au hasard côté client, l'écart y est normal. Correctif peu coûteux : exiger
      un nom présent dans le pool du mode (`api/data/daily_pools.json`).
- [ ] **Stats qui reculent après une coupure réseau** : les parties en file (`pendingSessions`) ne sont
      pas décomptées à l'affichage, et `pullProfileFromCloud()` écrase le local.
- [ ] **Personae et Musique ré-arment la partie du jour après un défi** : le défi efface la cible, le
      chargement suivant redonne celle du jour, déjà jouée, avec un nouvel identifiant. Elle compte une
      seconde fois dans « toutes les parties » (jamais dans celles du jour).
- [ ] **L'import à l'inscription croit le navigateur** (`api/user/migrate.php`) : un visiteur peut avoir des
      semaines de parties en file, on ne peut donc pas refuser les dates passées comme `api/sessions.php`.
      Un profil fabriqué (parties, badges, record de série) entrerait au classement ; le panneau « comptes hors norme » de l'admin le montre.
- [ ] **`personadle_expert_stats_by_mode()` fait du N+1** : un recalcul de série par mode. À
      matérialiser si la page profil ralentit.
- [ ] **Page Classique défilée de ~215 px au chargement en CI** (1280×720), jamais reproduit en local.
      Contourné dans `challenge_flow.spec.js`.
- [ ] **Latence du classement jour / semaine / mois** : cache horaire. Seul « depuis toujours » est
      immédiat.
- [ ] **Variantes cosmétiques sans fiche de lore** : 14 entrées (`* Picaro`, `Orpheus Telos`…) exclues du
      pool Personae Expert. Choix assumé.

## ❓ À trancher par Hamza

- [ ] **4 dessins de personas P1 non détourés** (`Houri`, `Bres`, `Mot`, `Verdandi`) : fond blanc visible
      en jeu.
- [ ] **`Orpheus ( Male )` porte la fiche de toute la famille Orpheus** : à confirmer.
- [ ] **AOA Expert et les tenues recolorées** : 10 familles partagent silhouette et pose, donc presque
      indiscernables en noir et blanc. Gardé, à revoir si des joueurs le remontent.

## Bugs tranchés — ne pas rouvrir sans élément nouveau

- **« 50 victoires non sauvegardées »** : une seule partie par jour en base (levé par la 032, puis la
  050 en prod) et un rate limit de 15 parties par quart d'heure (porté à 90). 50 victoires le même jour
  donnent bien 50.
- **Le classement compte des parties, pas des jours.** Depuis la 2.4, la vue par défaut ne compte que la
  première partie du jour de chaque mode ; « toutes les parties » reste au choix.
