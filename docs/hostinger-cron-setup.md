# Configuration cron Hostinger

## Prérequis

1. `CRON_SECRET` défini dans `api/config.php` sur le serveur Hostinger
2. Scripts déployés dans `https://personadle.net/api/cron/`

## Authentification

Les endpoints cron partagent le même secret, envoyé dans le header
`X-Cron-Key` (et non en query string `?key=` — une query string finit en
clair dans les logs d'accès HTTP du serveur/proxy, pas un header).

## hPanel → Avancé → Tâches Cron

Créer une tâche par script ci-dessous.

### 1. Leaderboard cache — toutes les heures

Fréquence : **Every Hour** (minute=0, hour=_, day=_, month=_, weekday=_)

```bash
curl -s -H "X-Cron-Key: VOTRE_CRON_SECRET" "https://personadle.net/api/cron/leaderboard.php" > /dev/null 2>&1
```

### 2. RGPD hard delete — une fois par jour

Fréquence : **Daily at 03:00** (heure de Paris)

```bash
curl -s -H "X-Cron-Key: VOTRE_CRON_SECRET" "https://personadle.net/api/cron/hard-delete.php" > /dev/null 2>&1
```

### 3. Purge rate limits — une fois par jour

Fréquence : **Daily at 04:00** (heure de Paris)

```bash
curl -s -H "X-Cron-Key: VOTRE_CRON_SECRET" "https://personadle.net/api/cron/purge-rate-limits.php" > /dev/null 2>&1
```

### 4. Annonce Discord du daily — une fois par jour

Fréquence : **`0 6 * * *`** (le serveur est en UTC : 8 h à Paris l'été, 7 h l'hiver). Le matin et non à
minuit : personne ne joue à cette heure-là, et la mention 🔔 Daily réveillait les gens.

```bash
curl -s -H "X-Cron-Key: VOTRE_CRON_SECRET" "https://personadle.net/api/cron/discord-daily.php" > /dev/null 2>&1
```

Prérequis : `DISCORD_DAILY_WEBHOOK` dans `api/config.php`. C'est aussi ce message qui porte la voix des
fêtes, la requête de pleine lune (veille et jour même) et son podium (lendemain).

### 5. Top 3 de la semaine sur Discord

Fréquence : **`0 20 * * 0`** (dimanche, 20 h UTC).

```bash
curl -s -H "X-Cron-Key: VOTRE_CRON_SECRET" "https://personadle.net/api/cron/discord_weekly.php" > /dev/null 2>&1
```

Prérequis : `DISCORD_WEEKLY_WEBHOOK` ; à défaut, il poste sur le webhook du quotidien.

⚠️ Tous ces crons se créent à la main dans hPanel → Avancé → Tâches Cron : `crontab` n'existe pas sur cet
hébergement, et une liste vide en SSH ne prouve rien. Pour savoir si l'un tourne, lire ses traces dans la
table `error_log`.

Remplacer `VOTRE_CRON_SECRET` par la valeur de `CRON_SECRET` dans `api/config.php`.

## Test après déploiement

```bash
curl -H "X-Cron-Key: VOTRE_CRON_SECRET" "https://personadle.net/api/cron/leaderboard.php"
```

Expected : `{"success":true,"data":{"processed":140,"errors":[],...}}`

## Surveillance

Les logs d'erreur PHP sont dans cPanel → "Error Logs".
Si `errors` est non vide dans la réponse JSON, consulter les logs.
