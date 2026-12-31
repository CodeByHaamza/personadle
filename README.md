<div align="center">

<a href="https://personadle.net"><img src="./.github/readme/hero.svg" width="100%" alt="PersonaDLE — guess today's Persona character. Six modes, a new target every day, from Persona 1 to Persona 5X."></a>

<br>

[![Play](https://img.shields.io/badge/▶%20play-personadle.net-E60012?style=for-the-badge&labelColor=0D0D0D)](https://personadle.net)
[![Release](https://img.shields.io/github/v/release/CodeByHaamza/personadle?style=for-the-badge&label=release&color=E60012&labelColor=0D0D0D)](https://github.com/CodeByHaamza/personadle/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/CodeByHaamza/personadle/ci.yml?branch=develop&style=for-the-badge&label=CI&labelColor=0D0D0D)](https://github.com/CodeByHaamza/personadle/actions/workflows/ci.yml)
[![Tests](https://img.shields.io/badge/Tests-1905%20passing-FFFFFF?style=for-the-badge&logo=vitest&logoColor=white&labelColor=0D0D0D)](tests/README.md)
[![Discord](https://img.shields.io/badge/Discord-the%20Velvet%20Room-5865F2?style=for-the-badge&logo=discord&logoColor=white&labelColor=0D0D0D)](https://discord.gg/wpMdGGDp3y)
[![License](https://img.shields.io/badge/code-MIT-FFFFFF?style=for-the-badge&labelColor=0D0D0D)](LICENSE.txt)

![Vanilla JS](https://img.shields.io/badge/Vanilla%20JS-no%20framework-F7DF1E?style=flat-square&logo=javascript&logoColor=black&labelColor=0D0D0D)
![PHP](https://img.shields.io/badge/PHP%208.2-PDO-8892BF?style=flat-square&logo=php&logoColor=white&labelColor=0D0D0D)
![MariaDB](https://img.shields.io/badge/MariaDB-32%20tables-003545?style=flat-square&logo=mariadb&logoColor=white&labelColor=0D0D0D)
![i18n](https://img.shields.io/badge/i18n-EN%20FR%20ES%20DE%20IT%20PT-E60012?style=flat-square&labelColor=0D0D0D)

[**▶ Play**](#play) &nbsp;·&nbsp;
[**🎯 Modes**](#modes) &nbsp;·&nbsp;
[**✨ Features**](#features) &nbsp;·&nbsp;
[**🆕 What's new**](#news) &nbsp;·&nbsp;
[**🛠️ Under the hood**](#hood) &nbsp;·&nbsp;
[**🧑‍💻 Run it locally**](#local) &nbsp;·&nbsp;
[**💬 Community**](#community)

</div>

<br>

<a id="play"></a>

<img src="./.github/readme/head_play.svg" width="100%" alt="Play — new targets every day at midnight">

Every day at midnight (Paris time), each mode draws a new target. Guess it with the clues you're given,
compare with your friends, keep your streak alive.

1. Open **[personadle.net](https://personadle.net)** — no install, no account required.
2. Pick a mode. Type a name; the autocomplete shows portraits.
3. Every guess reveals something. Find the answer, or **give up** to see it.
4. **Replay** as many times as you like — every game counts toward your stats.
5. Create a free account to sync across devices, add friends, climb the leaderboard and unlock badges.

> 🇫🇷 🇪🇸 🇩🇪 🇮🇹 🇵🇹 The whole game is available in six languages, auto-detected from your browser.

<br>

<a id="modes"></a>

<img src="./.github/readme/head_modes.svg" width="100%" alt="Six modes, each one with an Expert twin">

Real games, recorded on the site and dressed in the colours of each Persona.

<table>
  <tr>
    <td width="50%" valign="top"><img src="./.github/readme/mode_classic.webp" width="100%" alt="Classic mode: four guesses to find Yu Narukami"><br><b>Classic</b><br>Name a character and compare: Arcana, gender, age, game, Persona.<br>Green is right, yellow is close, red is wrong.</td>
    <td width="50%" valign="top"><img src="./.github/readme/mode_emoji.webp" width="100%" alt="Emoji mode: three emojis to find Kotone Shiomi"><br><b>Emoji</b><br>A few emojis describe a character.<br>Every wrong guess adds one.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="./.github/readme/mode_aoa.webp" width="100%" alt="All-Out Attack mode: Joker's finisher, blurred then revealed"><br><b>All-Out Attack</b><br>A finisher plays, blurred.<br>It gets sharper with every guess.</td>
    <td width="50%" valign="top"><img src="./.github/readme/mode_silhouette.webp" width="100%" alt="Silhouette mode: a black shape turns out to be Makoto Yuki"><br><b>Silhouette</b><br>A black shape, seen from too close.<br>It zooms out with every guess.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="./.github/readme/mode_personae.webp" width="100%" alt="Personae mode: Apollo belongs to Tatsuya Suou"><br><b>Personae</b><br>Here is the Persona. Who wields it?<br>From Orpheus to the Kanzato brothers.</td>
    <td width="50%" valign="top"><img src="./.github/readme/mode_music.webp" width="100%" alt="Music mode: a few seconds of Dream of Butterfly"><br><b>Music</b><br>Press play, name the track.<br>100 songs, from Persona 1 to 5X, Q and Q2 included.</td>
  </tr>
</table>

**Expert mode.** Every mode has a harder twin, earned by playing: a single quote instead of traits,
one _lying_ emoji, a flash you trigger yourself, a frozen black-and-white blur, lyrics without audio,
the Persona's real myth with its name masked. Expert keeps its own targets, stats and leaderboard.

<br>

<a id="features"></a>

<img src="./.github/readme/head_features.svg" width="100%" alt="Features">

<table>
  <tr>
    <td width="32%" rowspan="2" valign="top" align="center"><img src="./.github/readme/recap.webp" width="100%" alt="Your year: an animated recap that goes through the look of every Persona game"><br><b>Your year</b><br><sub>An animated recap, each page in the style of a Persona game. Save it as an image or a video.</sub></td>
    <td width="68%" valign="top"><img src="./.github/readme/screen_profile.webp" width="100%" alt="Profile page with statistics, title and badges"><br><b>Profile</b><br><sub>92 badges, titles, animated avatar frames, 39 wallpapers and a profile song.</sub></td>
  </tr>
  <tr>
    <td valign="top"><img src="./.github/readme/screen_leaderboard.webp" width="100%" alt="Leaderboard with its podium"><br><b>Leaderboard</b><br><sub>By mode, by period, in Normal or Expert, among everyone or only your friends.</sub></td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%" valign="top"><img src="./.github/readme/screen_friends.webp" width="100%" alt="Friends list"><br><b>Friends and Social Links</b><br><sub>Add friends with a code, send them your daily game as a challenge, raise your bond past rank 10.</sub></td>
    <td width="50%" valign="top"><img src="./.github/readme/screen_compendium.webp" width="100%" alt="The Compendium, an open book listing unlocked badges"><br><b>Compendium</b><br><sub>Everything you unlocked, with its date, in a Velvet Room book.</sub></td>
  </tr>
</table>

Also: progress synced across devices, dark mode, a colour-blind palette, and an app you can install on your phone.

<br>

<a id="news"></a>

<img src="./.github/readme/head_news.svg" width="100%" alt="What's new — 2.4, the Persona 3 update">

**2.4, December 2026.** The Persona 3 update.

- **Three new All-Out Attacks**: Elizabeth leaves the Velvet Room, Wonder puts on the S.E.E.S. uniform, Anri comes in her Lumina outfit. With them, three badges and two titles.
- **Full moon nights**: on the day of the real full moon, the site slips into the Dark Hour. Elizabeth has a request, the reward strengthens a Social Link of your choice, and the night has its own ranking. First one: January 22, 2027.
- **Leaderboard**: only your first game of the day counts by default, your own rank stays in sight, and arrows show who moved since your last visit.
- **Sharing**: your result or your whole day as emojis, without spoiling the answer.
- **On your profile**: _Almost there_ lists the rewards you are closest to.
- **On phones**: every mode fits without scrolling, and the site installs as an app.

<details>
<summary>2.3.5 and 2.3.6 — the holidays, and a lighter site</summary>

- 2.3.6: badges, wallpapers and title banners weigh 13 MB instead of 301 MB. In Personae Expert, the picture follows your answer. Futaba joins the Persona Q portraits, and the profile no longer scrolls sideways on phones.
- 2.3.5: _Your year_, an animated recap to share as an image or a video; 15 badges, 9 titles and 25 animated avatar frames for the holidays, with seasonal decorations, a community goal and gifts between friends.

</details>

<details>
<summary>2.3 — the Kotone Shiomi update</summary>

- **Kotone Shiomi** joins All-Out Attack with her _Persona 5: The Phantom X_ animation, and her P5X portrait replaces the old one everywhere.
- **Friendship ranking**: a Social Link dimension that ranks bonds rather than players, with its own podium. Social Link XP no longer stops at rank 10.
- **Badges**: reorder your pinned ones by drag, click one to read its details, and an eye on every badge in the workshop. Five new badges and the _Déjà Vu_ title.
- **146 new profile pictures** (204 → 350), an _Animated_ tab, and _Sun_ from Persona 3 Portable in Music mode.
- **Lighter**: opening your profile went from 125.6 MB to 13.5 MB, and the heaviest All-Out Attack round from 80.2 MB to 3.2 MB.

</details>

<details>
<summary>2.3.1 to 2.3.4 — fixes</summary>

- 2.3.4: the Expert quest tooltip shows your current streak and your record (it looked stuck), a game restarted by a filter change in All-Out Attack is recorded again, each device keeps its own login instead of logging the others out, and the profile shows "First played" again with a statistics grid free of half-empty slots.
- 2.3.3: the Replay button is back at the end of a Classic round — it had vanished in 2.3.2, in both normal and Expert, leaving no way to start over without reloading the page.
- 2.3.2: on phones, Hint and Give Up sit side by side again in Classic — the answer field moved 170 px up — the duplicate "Delete my account" button left the profile page, and the empty notification dot left the Friends icon. On Discord, the daily is announced by 39 voices instead of 8 and the Sunday recap shows the podium's portraits.
- 2.3.1: badge and title unlocks are decided by the server, an Expert friend challenge no longer wins itself, Kotone's animated pictures stay animated, and the Classic page starts as high as the other modes on mobile.

</details>

<details>
<summary>2.2 — Profile showcase &amp; Compendium</summary>

- **Profile showcase**: badges in large, wallpaper collection, share card; everything editable lives in one **Atelier**.
- **Compendium** of titles, **Expert leaderboard** dimension, opus filters in a window.
- **Wonder Shujin** in All-Out Attack, five new badges, the _Go Beyond_ title, seven titles, three songs.
- Persona Q / Q2 portraits, Persona 4 Revival wallpaper, Portuguese titles.
- 2.2.x: Expert stats editable, badge _Same Energy_ fixed, weekly Discord top 3, "Copy for Discord" repaired.

</details>

📦 **[All releases with notes →](https://github.com/CodeByHaamza/personadle/releases)** ·
📖 Player changelogs: [2.4](./PersonaDLE_Update_Documentation/PersonaDLE%202.4/PersonaDLE_Update.html) · [2.3](./PersonaDLE_Update_Documentation/PersonaDLE%202.3/PersonaDLE_Update.html) · [2.2](./PersonaDLE_Update_Documentation/PersonaDLE%202.2/PersonaDLE_Update.html) · [2.1](./PersonaDLE_Update_Documentation/PersonaDLE%202.1/PersonaDLE_Update.html) ·
🔧 Dev changelogs: [2.4](./PersonaDLE_Update_Documentation/PersonaDLE%202.4/DEV_CHANGELOG.md) · [2.3](./PersonaDLE_Update_Documentation/PersonaDLE%202.3/DEV_CHANGELOG.md) · [2.2](./PersonaDLE_Update_Documentation/PersonaDLE%202.2/DEV_CHANGELOG.md) · [2.1](./PersonaDLE_Update_Documentation/PersonaDLE%202.1/DEV_CHANGELOG.md) · [2.0](./PersonaDLE_Update_Documentation/PersonaDLE%202.0/DEV_CHANGELOG.md)

<br>

<a id="hood"></a>

<img src="./.github/readme/head_hood.svg" width="100%" alt="Under the hood — no framework, no bundler, no build step">

The front end is plain ES modules; the back end is PHP with
prepared statements only; the database is the source of truth.

```
Browser ── ES modules ──► /api (PHP 8.2, PDO) ──► MariaDB 10.6+ → 32-table relational schema
   │                          │
   │  localStorage            │  sessions httpOnly · bcrypt · CSRF · rate limiting
   │  (offline-first)         │  CSP · HSTS · exact-origin CORS · Psalm taint analysis
   ▼                          ▼
Service worker              Cron: leaderboard cache, Discord daily & weekly posts, GDPR purge
```

| Layer         | What                                                                                              |
| ------------- | ------------------------------------------------------------------------------------------------- |
| **Front end** | HTML5 · CSS3 (one file per component, dark mode) · Vanilla JavaScript ES6+                        |
| **Back end**  | PHP 8.2 REST API — `GET/POST/PATCH/DELETE /api/{resource}`, JSON, proper status codes             |
| **Database**  | MariaDB 10.6+ / MySQL 8.0 — 32-table relational schema, 1905+ unit tests keep the contract honest |
| **i18n**      | EN · FR · ES · DE · IT · PT (1626 keys each), `en.json` is the source of truth                    |
| **Hosting**   | Hostinger, auto-deploy on push to `main`; SQL migrations applied by hand _before_ the merge       |

### Quality gates

Every pull request runs the whole thing; `main` only receives releases from `develop`.

```
Vitest + jsdom → 1905 tests unitaires (logique de jeu, backend, streak, i18n, validation données)
PHPUnit        → tests de logique pure + intégration DB (contrat de schéma)
Playwright     → 385 E2E sur la stack Docker complète (smoke, API, Social Link)
PHPStan        → analyse statique PHP niveau 5 · Psalm → taint analysis
ESLint+Prettier→ lint + format · i18n / data / daily-pool consistency checks
```

Supported browsers: Chrome 90+, Firefox 88+, Safari 14+ (iOS 14+), Edge 90+.

<br>

<a id="local"></a>

<img src="./.github/readme/head_local.svg" width="100%" alt="Run it locally">

```bash
git clone https://github.com/CodeByHaamza/personadle.git && cd personadle
npm install

make up          # MariaDB + PHP + phpMyAdmin in Docker, schema and seed loaded → http://localhost:8080
npm test         # 1905 unit tests
make test-php    # PHPUnit, inside the container
npm run test:e2e # Playwright against the Docker stack
make check       # lint + data + i18n + doc numbers + daily pools
```

Where to read next: **[CONTRIBUTING.md](CONTRIBUTING.md)** (branches, conventions, review checklist) ·
**[DEPLOY.md](DEPLOY.md)** (release procedure, migrations) · **[ROADMAP.md](ROADMAP.md)** (what's next) ·
**[tests/README.md](tests/README.md)** and **[tests-e2e/README.md](tests-e2e/README.md)** (the test pyramid).

<br>

<a id="community"></a>

<img src="./.github/readme/head_community.svg" width="100%" alt="The Velvet Room — come and talk on Discord">

- **Discord — PersonaDLE** · [discord.gg/wpMdGGDp3y](https://discord.gg/wpMdGGDp3y): daily puzzle announcements, weekly top 3, the Velvet Room Arcana test, profile gallery, bug reports and ideas (one thread each — every thread gets a status).
- **Discord — Le Grimoire du Cœur** · [discord.gg/CfR8UHXTAE](https://discord.gg/CfR8UHXTAE): our French partner server, the most active.
- **Bugs & ideas** · [GitHub issues](https://github.com/CodeByHaamza/personadle/issues) work too.

<br>

<a id="team"></a>

<img src="./.github/readme/head_team.svg" width="100%" alt="Who makes it">

<a href="https://github.com/CodeByHaamza"><img src="./.github/readme/hamza.svg" width="100%" alt="Hamza — founder and lead developer, sole maintainer since mid-2025. Game design, front end, back end, content, interface, servers."></a>

### Thanks

- **[Léo](https://github.com/L2GENDAIRE)** for the original character database and design (2025), **[Damien](https://github.com/Corbover)** for part of the CSS (2026), **Dzulian** for Persona 1 & 2 accuracy.
- **[Smashdle](https://smashdle.net/)** (Pimeko) for the concept, **[Pokedle](https://github.com/maxm33/pokedle)** for the early codebase reference.
- <img src="img/credits/arati_youtube.jpg" width="22" height="22" alt="" align="absmiddle"> **[Arati](https://www.youtube.com/@Arati_Persona)** for featuring PersonaDLE, and <img src="img/credits/faz_youtube.jpg" width="22" height="22" alt="" align="absmiddle"> **[Faz](https://www.youtube.com/@FazPersona)** for the All-Out Attack footage.
- The **[Megami Tensei Wiki](https://megamitensei.fandom.com/)** for character data, r/persona4golden and both Discord servers for testing and endless feedback.
- **Atlus / SEGA** for the universe, **Shoji Meguro** for the music.

<br>

## License & disclaimer

The **source code** is released under the [MIT License](LICENSE.txt). The **game assets** — character
names, portraits, artwork, music, logos, quotes and any other Persona / Shin Megami Tensei content —
are **not** covered by it: they remain the property of their rights holders (© ATLUS · © SEGA) and may
not be redistributed. Reuse the code, bring your own assets.

PersonaDLE is a **fan-made, non-commercial project**, not affiliated with, endorsed by or connected to
Atlus or SEGA. Rights holders may request the removal of their material at any time; such requests are
honoured.

<sub>Some badges and wallpapers were made with AI assistance. As students working on this project for
free, we didn't have the budget to commission artists; we deeply respect them and would prioritise
working with human artists if PersonaDLE ever received support.</sub>

<br>

<p align="center">
  <strong>"I am thou, thou art I… And together, we'll reach the truth."</strong><br>
  <sub>Made with ❤️ by fans, for fans. If you enjoy PersonaDLE, support the official games.</sub>
</p>
