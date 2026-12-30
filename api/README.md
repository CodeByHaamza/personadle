<div align="center">

# ⚙️ API REST

<img src="https://img.shields.io/badge/PHP-8.2-777BB4?style=for-the-badge&logo=php&logoColor=white" alt="PHP 8.2">
<img src="https://img.shields.io/badge/MariaDB-10.6%2B-003545?style=for-the-badge&logo=mariadb&logoColor=white" alt="MariaDB">
<img src="https://img.shields.io/badge/Auth-bcrypt%20%2B%20sessions-success?style=for-the-badge" alt="Auth">
<img src="https://img.shields.io/badge/PDO-prepared%20only-blue?style=for-the-badge" alt="PDO">

> **Backend REST PHP 8.2 — authentification, sessions, social, classements.**
> Pas de JWT : sessions PHP `httpOnly`. Zéro concaténation SQL : PDO partout.

</div>

---

## 🔄 Flux d'une requête

```
  Navigateur                Apache (.htaccess)            Endpoint PHP
  ──────────                ──────────────────            ────────────
  fetch('/api/…',     ──▶   RewriteRule → fichier   ──▶   require bootstrap.php
   credentials:                                              │ CORS (origines exactes)
   'include')                                                │ PDO singleton
                                                             │ session_start (httpOnly)
                                                             │ requireAuth() → 401/403
                                                             ▼
                                                          requête PDO préparée
                                                             │
       JSON  ◀──────────────────────────────────────  jsonSuccess() / jsonError()
     {data}|{error}                                       + bon code HTTP
```

---

## Structure

```
api/
├── bootstrap.php           ← PDO singleton, CORS, helpers JSON, requireAuth(), requireCsrf(), requireCronSecret()
├── config.php              ← Identifiants BDD (gitignored)
├── config.example.php      ← Template à copier (local + Hostinger)
├── config.docker.php       ← Config pour Docker
├── sessions.php            ← POST /api/sessions
├── sessions_today.php      ← GET /api/sessions_today (première partie du jour de mes amis)
├── community-stats.php     ← GET /api/community-stats
├── client_errors.php       ← POST /api/client_errors (erreurs JavaScript des joueurs)
├── metrics.php             ← GET /api/metrics (totaux au format Prometheus, clé X-Metrics-Key)
├── .htaccess               ← Routing Apache
│
├── lib/                    ← Logique pure/testable sans BDD, extraite des endpoints
│   ├── Parties       : game_session.php, daily_target.php, streak.php, streak_recovery.php
│   ├── Déblocages    : condition_check.php, unlock_reconcile.php, expert_unlocks.php, next_unlocks.php,
│   │                   event_codes.php, worn_items.php
│   ├── Classements   : leaderboard_metrics.php, weekly_podium.php, year_recap.php
│   ├── Amis          : friends.php, social_link.php, social_link_interaction.php, social_link_xp_grant.php,
│   │                   friend_gifts.php, pusher_auth.php, pusher_trigger.php
│   ├── Fêtes, Discord : event_calendar.php, holiday_voices.php, full_moon.php, discord_webhook.php
│   ├── Comptes       : authz.php, remember_tokens.php, password_reset.php, deletion_requests.php
│   └── Exploitation  : error_log.php, client_errors.php, client_ip.php, moderation.php, outliers.php,
│                       admin_audit.php, admin_validation.php, validation.php, format.php
│
├── auth/                   ← Authentification
│   ├── register.php        ← POST /api/auth/register
│   ├── login.php           ← POST /api/auth/login
│   ├── logout.php          ← POST /api/auth/logout
│   ├── me.php               ← GET /api/auth/me
│   ├── request-reset.php   ← POST /api/auth/request-reset (rate-limité)
│   └── reset-password.php  ← POST /api/auth/reset-password (rate-limité)
│
├── user/                   ← Profil utilisateur
│   ├── index.php           ← GET / PATCH / DELETE /api/user/:id
│   ├── stats.php           ← GET /api/user/:id/stats
│   ├── migrate.php         ← POST /api/user/migrate
│   ├── compare.php         ← GET /api/user/compare?friend_id=
│   ├── recover-streak.php  ← POST /api/user/recover-streak
│   ├── list.php            ← GET /api/user/list (browse players)
│   ├── search.php          ← GET /api/user/search?q=
│   ├── holidays.php        ← GET /api/user/holidays
│   ├── full_moon.php       ← GET /api/user/full_moon
│   ├── year_recap.php      ← GET /api/user/year_recap
│   ├── next_unlocks.php    ← GET /api/user/next-unlocks
│   ├── expert_status.php   ← GET /api/user/expert-status
│   ├── compendium.php      ← GET /api/user/compendium
│   └── public.php          ← GET /api/user/public?code=|pseudo=|id=
│
├── friends/                ← Système d'amis
│   └── index.php           ← GET / POST / PATCH / DELETE /api/friends
│
├── messages/               ← Messages & défis quotidiens
│   └── index.php           ← GET / POST / PATCH / DELETE /api/messages
│
├── social-links/           ← Social Link XP & rangs
│   └── index.php           ← GET /api/social-links/:linkId, GET /by-friend/:id, GET /rankup-notifs, GET /gifts, POST /by-friend/:id/interact
│
├── leaderboard/            ← Classements
│   └── index.php           ← GET /api/leaderboard
│
├── badges/                 ← Catalogue badges
│   └── index.php           ← GET /api/badges + POST /api/badges/unlock + POST /api/badges/redeem
│
├── wallpapers/             ← Catalogue wallpapers
│   └── index.php           ← GET /api/wallpapers
│
├── titles/                 ← Titres joueur
│   └── index.php           ← GET /api/titles + POST /api/titles/unlock
│
├── notifications/          ← Notifications
│   └── index.php           ← GET / PATCH /api/notifications
│
├── notices/                ← Messages de l'équipe (modération)
│   └── index.php           ← GET /api/notices/ (non lus) · PATCH /api/notices/:id (accusé)
│
├── admin/                  ← Panneau d'administration (is_admin requis) — routes au PLURIEL
│   ├── users.php           ← GET /api/admin/users
│   ├── user.php            ← GET / PATCH / DELETE /api/admin/users/:id
│   ├── user_stats.php      ← PATCH /api/admin/users/:id/stats
│   ├── user_badges.php     ← POST / DELETE /api/admin/users/:id/badges
│   ├── user_titles.php     ← POST / PATCH / DELETE /api/admin/users/:id/titles
│   ├── user_wallpapers.php ← POST / DELETE /api/admin/users/:id/wallpapers
│   ├── user_friends.php    ← DELETE /api/admin/users/:id/friends
│   ├── social_links.php    ← GET / PATCH / DELETE /api/admin/social-links[/:id]
│   ├── event_codes.php     ← CRUD /api/admin/event_codes (underscore, pas de tiret)
│   ├── error_logs.php      ← GET /api/admin/error_logs
│   ├── audit_log.php       ← GET /api/admin/audit_log
│   ├── deletion_requests.php ← GET / POST /api/admin/deletion_requests (POST = déclenchement manuel du hard delete)
│   ├── rate_limits.php     ← GET / DELETE /api/admin/rate_limits
│   ├── activity.php        ← GET /api/admin/activity (tableau de bord)
│   ├── user_notes.php      ← GET / POST / DELETE /api/admin/users/:id/notes[/:nid]
│   ├── user_notices.php    ← GET / POST /api/admin/users/:id/notices
│   ├── announcements.php   ← CRUD /api/admin/announcements[/:id]
│   ├── settings.php        ← GET / PATCH /api/admin/settings (maintenance)
│   ├── user_expert.php     ← GET / POST / DELETE /api/admin/users/:id/expert[/:mode]
│   ├── user_streak.php     ← GET / PATCH /api/admin/users/:id/streak
│   ├── user_challenges.php ← GET / PATCH / DELETE /api/admin/users/:id/challenges[/:msgId]
│   ├── anticheat.php       ← GET /api/admin/anticheat (écarts de cible groupés)
│   └── outliers.php        ← GET /api/admin/outliers (comptes hors norme)
│
└── cron/                   ← Tâches planifiées (auth par header X-Cron-Key, pas en query string)
    ├── leaderboard.php     ← Recalcul périodique du leaderboard_cache
    ├── discord-daily.php   ← L'annonce du jour sur Discord
    ├── discord_weekly.php  ← Le top 3 de la semaine sur Discord
    ├── hard-delete.php     ← Suppression RGPD définitive (J+30)
    └── purge-rate-limits.php ← Purge des fenêtres de rate-limit expirées
```

> Les migrations SQL incrémentales vivent dans `sql/migrations/` (pas `api/migrations/`, qui n'existe pas).

---

## Endpoints

### Auth

| Méthode | Endpoint             | Description                                          |
| ------- | -------------------- | ---------------------------------------------------- |
| `POST`  | `/api/auth/register` | Inscription — email + pseudo + mot de passe (bcrypt) |
| `POST`  | `/api/auth/login`    | Connexion — session PHP httpOnly. Compte banni : 403 `{ code: "banned", reason, until }` |
| `POST`  | `/api/auth/logout`   | Déconnexion — destruction session                    |
| `GET`   | `/api/auth/me`       | Profil courant (`user` null si invité) + état du site : `maintenance`, `announcements`, `reset_local_state_at`, `banned` |
| `POST`  | `/api/auth/request-reset` | Demande de reset mot de passe (rate-limité, anti-énumération) |
| `POST`  | `/api/auth/reset-password` | Applique le nouveau mot de passe via le token reçu (rate-limité) |

### Sessions & Stats communautaires

| Méthode | Endpoint               | Description                                                     |
| ------- | ---------------------- | --------------------------------------------------------------- |
| `POST`  | `/api/sessions`        | Enregistrer une partie — calcule streaks, incrémente user_stats ; `guesses[]` optionnel (migration 041) |
| `GET`   | `/api/sessions_today`  | `?mode=&expert=` — première partie du jour de chaque ami (résultat, essais, suite des essais) ; 403 `play_first` tant que la sienne n'est pas finie |
| `GET`   | `/api/community-stats` | % joueurs ayant trouvé le personnage du jour                    |
| `POST`  | `/api/client_errors`   | Une erreur JavaScript vue par un joueur, rangée dans le journal admin |
| `GET`   | `/api/metrics`         | Totaux du site (parties, joueurs, journal, crons) en texte Prometheus — header `X-Metrics-Key` ; 403 tant que `METRICS_KEY` est vide |

### Utilisateur

| Méthode  | Endpoint                       | Description                                           |
| -------- | ------------------------------ | ----------------------------------------------------- |
| `GET`    | `/api/user/:id`                | Profil complet (soi-même) ou public restreint (tiers) |
| `PATCH`  | `/api/user/:id`                | Modifier pseudo, avatar, wallpaper, musique, titre…   |
| `DELETE` | `/api/user/:id`                | Soft delete + anonymisation RGPD immédiate            |
| `GET`    | `/api/user/:id/stats`          | Stats par mode (wins, streak, perfect, games)         |
| `POST`   | `/api/user/migrate`            | Importer localStorage → BDD (idempotent)              |
| `GET`    | `/api/user/compare?friend_id=` | Comparaison stats + XP Social Link avec un ami (cooldown 72h) |
| `POST`   | `/api/user/recover-streak`     | Restaurer une streak perdue (cooldown 60 jours enforced serveur) |
| `GET`    | `/api/user/holidays`           | Fêtes en cours et à venir, avec l'avancement du joueur |
| `GET`    | `/api/user/full_moon`          | Soirée de pleine lune : requête, avancement (`me` null si invité), classement |
| `GET`    | `/api/user/year_recap?year=`   | Bilan annuel, le sien ou celui d'un autre (`&code=`)  |
| `GET`    | `/api/user/next-unlocks?lang=` | Les récompenses les plus proches                      |
| `GET`    | `/api/user/expert-status`      | État de déblocage des 6 Modes Expert                  |
| `GET`    | `/api/user/compendium?code=`   | Tout ce qu'un joueur a accompli, daté (public)        |
| `GET`    | `/api/user/list`               | Liste paginée de tous les joueurs                     |
| `GET`    | `/api/user/search?q=`          | Recherche par pseudo ou code ami                      |
| `GET`    | `/api/user/public?code=\|pseudo=\|id=` | Profil public (pseudo, avatar, border, badges, titre) |
| `GET`    | `/api/notices/`                | Mes messages de l'équipe non lus (slash final obligatoire) |
| `PATCH`  | `/api/notices/:id`             | Accuser réception d'un message                        |

### Amis

| Méthode  | Endpoint           | Description                     |
| -------- | ------------------ | ------------------------------- |
| `GET`    | `/api/friends`     | Liste d'amis avec statut online |
| `POST`   | `/api/friends`     | Envoyer une demande d'ami       |
| `PATCH`  | `/api/friends/:id` | Accepter ou refuser une demande |
| `DELETE` | `/api/friends/:id` | Supprimer un ami                |

### Messages & Défis

| Méthode  | Endpoint            | Description                                |
| -------- | ------------------- | ------------------------------------------ |
| `GET`    | `/api/messages`     | Liste des messages et défis reçus          |
| `POST`   | `/api/messages`     | Envoyer un défi quotidien (mode + filtres) |
| `PATCH`  | `/api/messages/:id` | Marquer comme lu / résolu                  |
| `DELETE` | `/api/messages/:id` | Supprimer un message                       |

### Social Link

| Méthode | Endpoint                              | Description                                    |
| ------- | -------------------------------------- | ---------------------------------------------- |
| `GET`   | `/api/social-links/:linkId`            | Détail d'un Social Link par son id (numérique)  |
| `GET`   | `/api/social-links/by-friend/:friendId`| Récupère (ou crée) le Social Link avec un ami   |
| `GET`   | `/api/social-links/rankup-notifs`      | Notifications de montée de rang en attente      |
| `GET`   | `/api/social-links/gifts`              | Cadeau ouvert aujourd'hui, amis déjà servis, amis qui m'en ont offert un |
| `POST`  | `/api/social-links/by-friend/:friendId/interact` | Gagner de l'XP (action type, mutuel ×2) — l'ancienne route `POST /:linkId/interact` a été retirée |

### Leaderboard

| Méthode | Endpoint           | Description                            |
| ------- | ------------------ | -------------------------------------- |
| `GET`   | `/api/leaderboard` | Classement filtré, ma position incluse |

Paramètres : `mode` · `period` (`day` / `week` / `month` / `ever`) · `metric` (`wins` / `winrate` / `streak` / `perfect` / `games`) · `expert` (0/1) · `scope` (`daily` par défaut, ou `all`) · `friends_only` (0/1) · `limit` · `offset`

Réponse : `{ mode, period, metric, expert, scope, entries: [...], my_rank, count, offset, limit }`

### Badges, Wallpapers, Titres

| Méthode | Endpoint             | Description                                            |
| ------- | -------------------- | ------------------------------------------------------ |
| `GET`   | `/api/badges`        | Catalogue complet + déblocages du joueur ; accorde au passage ce qui est dû |
| `POST`  | `/api/badges/unlock` | Persiste le déblocage d'un badge (condition vérifiée côté serveur, 403 sinon) |
| `POST`  | `/api/badges/redeem` | Echanger un code événement → débloquer un badge, un titre ou les deux |
| `GET`   | `/api/wallpapers`    | Catalogue wallpapers disponibles                       |
| `GET`   | `/api/titles`        | Catalogue titres                                       |
| `POST`  | `/api/titles/unlock` | Débloquer un titre (conditions vérifiées côté serveur) |

### Admin _(is_admin = 1 requis, routes au PLURIEL)_

| Méthode              | Endpoint                            | Description                                             |
| --------------------- | ------------------------------------ | ------------------------------------------------------- |
| `GET`                 | `/api/admin/users`                   | Liste paginée avec stats et statut — `?sort=`, `?export=csv` |
| `GET / PATCH / DELETE`| `/api/admin/users/:id`               | Voir (+ notes, notices) / modifier (ban motivé et daté, pseudo_locked, reset_local_state) / supprimer |
| `PATCH`               | `/api/admin/users/:id/stats`         | Écraser les stats par mode                              |
| `POST / DELETE`       | `/api/admin/users/:id/badges`        | Attribution / révocation de badges (pas de GET)         |
| `POST / PATCH / DELETE` | `/api/admin/users/:id/titles`      | Attribution / équipement / révocation de titres         |
| `POST / DELETE`       | `/api/admin/users/:id/wallpapers`    | Attribution / révocation de wallpapers (pas de GET)     |
| `DELETE`              | `/api/admin/users/:id/friends`       | Suppression forcée d'une amitié (uniquement)            |
| `GET / PATCH / DELETE`| `/api/admin/social-links[/:id]`      | Liste / détail / édition / suppression des Social Links |
| `GET/POST/PATCH/DELETE` | `/api/admin/event_codes`           | CRUD codes événement (underscore, pas de tiret)         |
| `GET`                 | `/api/admin/error_logs`              | Journal des erreurs applicatives (paginé)                |
| `GET`                 | `/api/admin/audit_log`               | Journal des actions admin (paginé)                       |
| `GET / POST`          | `/api/admin/deletion_requests`       | Suivi RGPD + déclenchement manuel du hard delete (POST)  |
| `GET / DELETE`        | `/api/admin/rate_limits`             | Consultation + purge manuelle des compteurs              |
| `GET`                 | `/api/admin/activity`                | `?days=7..180` — joueurs actifs, parties et comptes par jour, par mode, par heure |
| `GET / POST / DELETE` | `/api/admin/users/:id/notes[/:nid]`  | Carnet de notes interne sur un joueur                    |
| `GET / POST`          | `/api/admin/users/:id/notices`       | Messages de l'équipe envoyés à un joueur (+ lu / pas lu) |
| `GET/POST/PATCH/DELETE` | `/api/admin/announcements[/:id]`   | Bandeau global (FR/EN, niveau, fenêtre, actif)           |
| `GET / PATCH`         | `/api/admin/settings`                | Mode maintenance (`maintenance.enabled/message_fr/message_en/until`) |
| `GET / POST / DELETE` | `/api/admin/users/:id/expert[/:mode]` | Modes Expert d'un joueur : voir, accorder, retirer      |
| `GET / PATCH`         | `/api/admin/users/:id/streak`        | Voir ou corriger la série d'un joueur                    |
| `GET / PATCH / DELETE`| `/api/admin/users/:id/challenges[/:msgId]` | Défis d'un joueur, envoyés et reçus                |
| `GET`                 | `/api/admin/outliers`                | `?days=` — comptes hors norme : des signaux, jamais une sanction |
| `GET`                 | `/api/admin/anticheat`               | `?days=7..365` — écarts de cible du jour groupés par joueur |

---

## Bootstrap

`bootstrap.php` est inclus en tête de chaque endpoint. Il fournit :

```php
$pdo = pdo();             // PDO singleton — exception si connexion impossible

$uid = requireAuth();     // 401 si pas de session · 403 si compte banni (ban échu levé au passage) · retourne l'id
$uid = requireAdmin();    // idem + exige is_admin = 1

jsonSuccess($data, 201);  // {"data": ...}  + code HTTP
jsonError('message', 400);// {"error": "..."} + code HTTP
jsonErrorWith('message', 403, ['code' => 'banned']); // idem avec champs supplémentaires

getClientIp();                            // IP client (REMOTE_ADDR ; X-Forwarded-For ignoré, cf. lib/client_ip.php)
rateLimit('login:'.getClientIp(), 5, 900); // 429 au-delà du quota (table rate_limits)
```

Sécurité activée automatiquement :

- **CORS** : whitelist d'origines exactes (pas de wildcard quand `credentials: include`)
- **Headers** : `Content-Security-Policy`, `Strict-Transport-Security` (prod), `X-Frame-Options`, `X-Content-Type-Options`
- **Maintenance** : `personadle_maintenance_gate()` (lib/moderation.php, appelé en fin de bootstrap) répond **503 `{"error":"maintenance"}`** à tout endpoint quand `site_settings.maintenance_enabled = 1` — sauf `auth/(me|login|logout)`, `metrics`, `admin/`, `cron/`, CLI, et les admins connectés (flag mis en cache 60 s en session)
- **Rate limiting** : table SQL `rate_limits` (helper `rateLimit()`, partagé entre instances) — login 5/15 min (50 hors prod), register 5/15 min (50 hors prod), sessions 90/15 min, friends-add 10/15 min, social-link-interact 30/15 min, messages-send 20/15 min
  - La clé par IP vient de `getClientIp()` → `REMOTE_ADDR`. **`X-Forwarded-For` n'est jamais lu** tant que `REMOTE_ADDR` n'est pas listé dans `TRUSTED_PROXIES` (`api/config.php`, vide par défaut) : un header client validé sur sa forme ne prouve rien sur sa provenance, et le faire varier suffisait à repartir d'un compteur neuf (corrigé le 2026-09-09, cf. `api/lib/client_ip.php`)
- **Erreurs** : `display_errors` coupé en prod (`log_errors` seul) — pas de fuite de stack trace

---

## Configuration

Copier `config.example.php` → `config.php` et renseigner :

```php
define('DB_HOST',  'localhost');
define('DB_NAME',  'personadle');
define('DB_USER',  'personadle_user');
define('DB_PASS',  'your_password');
define('CRON_SECRET', 'your_cron_secret'); // vérifié via le header X-Cron-Key
define('METRICS_KEY', '');                 // vérifié via X-Metrics-Key ; vide = /api/metrics fermé
```

> `ALLOWED_ORIGINS` n'est **pas** une constante de config — la liste des origines CORS
> autorisées est codée en dur directement dans `bootstrap.php`.

---

## Migrations

> 📌 **Source de vérité** : `sql/bdd_mysql.sql` (schéma complet) + `sql/migrations/` (incrémentales).
> Il n'existe **pas** de dossier `api/migrations/` — les migrations SQL vivent uniquement
> dans `sql/migrations/`.

Les migrations sont des fichiers SQL numérotés. Elles sont **incrémentales**.

> ⚠️ Pour les procédures stockées MariaDB : ne pas utiliser phpMyAdmin. Utiliser le CLI :
>
> ```bash
> mysql -u user -p db --delimiter='$$' < migrations/xxx.sql
> ```
>
> phpMyAdmin ne gère pas `DELIMITER` et échoue silencieusement.

---

## Cron

| Script                        | Fréquence recommandée | Rôle                                                     |
| ------------------------------ | --------------------- | -------------------------------------------------------- |
| `cron/leaderboard.php`        | Toutes les heures     | Recalcul `leaderboard_cache` (mode × période × métrique) |
| `cron/discord-daily.php`      | Quotidien à 6h UTC    | L'annonce du jour, la voix des fêtes, la pleine lune     |
| `cron/discord_weekly.php`     | Dimanche à 20h UTC    | Le top 3 de la semaine                                   |
| `cron/hard-delete.php`        | Quotidien à 3h        | Suppression définitive comptes RGPD après J+30           |
| `cron/purge-rate-limits.php`  | Quotidien à 4h        | Purge des fenêtres de rate-limit expirées                 |

Appel sécurisé par le header `X-Cron-Key` (comparé à `CRON_SECRET`, `hash_equals` timing-safe) —
**pas** de paramètre en query string (finirait en clair dans les logs d'accès).

---

## Règles importantes

- **PDO obligatoire** — toutes les requêtes via prepared statements, jamais de concaténation SQL
- **Chaque nouveau fichier PHP** dans `api/admin/` ou `api/user/` nécessite une ligne `RewriteRule` dans le `.htaccess` du sous-dossier — sinon 404 immédiat
- **`:param` PDO répété** — MySQL PDO ne supporte pas le même paramètre nommé deux fois dans un `prepare()`. Utiliser `?` positionnels et `execute([$val, $val])`
- **`rank`** est un mot réservé MySQL 8 — toujours entourer de backticks : `` `rank` ``
