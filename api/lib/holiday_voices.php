<?php
/**
 * api/lib/holiday_voices.php — ce que dit l'annonce quotidienne pendant les fêtes.
 *
 * Les jours de fête et les soirs de pleine lune, une réplique écrite pour la date remplace la voix tirée par la
 * rotation de api/cron/discord-daily.php. Le personnage est l'une des voix déjà
 * déclarées là-bas (même nom, même avatar) : rien d'autre à héberger.
 *
 * `recap` donne l'année du bilan « Ton année » à mettre en lien, ou null.
 */

declare(strict_types=1);

require_once __DIR__ . '/condition_check.php'; // personadle_easter_sunday()
require_once __DIR__ . '/full_moon.php';

/** Nouvel An lunaire : aucune formule simple, la table se prolonge à la main. */
const PERSONADLE_LUNAR_NEW_YEAR = [2027 => '02-06', 2028 => '01-26', 2029 => '02-13', 2030 => '02-03'];

/**
 * @return array{nom:string, titre:string, fr:string, en:string, relance:string, recap:?int}|null
 */
function personadle_holiday_line(DateTimeInterface $day): ?array
{
    $year = (int) $day->format('Y');
    $mmdd = $day->format('m-d');

    // Les deux fêtes mobiles d'abord : une date fixe ne doit pas les masquer
    if ($mmdd === (PERSONADLE_LUNAR_NEW_YEAR[$year] ?? null)) {
        return [
            'nom'     => 'Chie Satonaka',
            'titre'   => '🏮 Nouvel An lunaire',
            'fr'      => "Des lanternes, des pétards, et surtout des raviolis. Je peux tenir toute la journée ! Enfin, après le puzzle.",
            'en'      => "Lanterns, firecrackers, and most of all dumplings. I can go all day! Well, after the puzzle.",
            'relance' => "Quel est ton signe ? / What's your zodiac animal?",
            'recap'   => null,
        ];
    }
    if ($day->format('Y-m-d') === personadle_easter_sunday($year)) {
        return [
            'nom'     => 'Teddie',
            'titre'   => '🐣 Chasse aux œufs',
            'fr'      => "J'ai caché des œufs partout dans la télé, et j'ai oublié où. La cible du jour, elle, tu peux la trouver !",
            'en'      => "I hid eggs all over the TV world, and I forgot where. Today's target, though, you can find that one!",
            'relance' => "Chocolat noir ou au lait ? / Dark or milk chocolate?",
            'recap'   => null,
        ];
    }

    return match ($mmdd) {
        '02-14' => [
            'nom'     => 'Rise Kujikawa',
            'titre'   => '💝 Du chocolat pour tout le monde',
            'fr'      => "Risette pense à toi ! J'ai fait les chocolats moi-même, alors mange-les doucement. Et joue aujourd'hui, il y a un petit quelque chose à gagner.",
            'en'      => "Risette is thinking of you! I made the chocolates myself, so take it slow. And play today, there's a little something to win.",
            'relance' => "À quel personnage en offrirais-tu ? / Which character would you give some to?",
            'recap'   => null,
        ],
        '03-14' => [
            'nom'     => 'Akihiko Sanada',
            'titre'   => '🎀 Le triple, c\'est la règle',
            'fr'      => "On m'a offert des chocolats le mois dernier. Shinji dit qu'il faut rendre le triple. Le triple de protéines, donc ? Trouve la cible pendant que je fais les courses.",
            'en'      => "I got chocolates last month. Shinji says you give back three times as much. So, triple the protein? Find the target while I go shopping.",
            'relance' => "Tu offres quoi, toi ? / What are you giving back?",
            'recap'   => null,
        ],
        '04-29' => [
            'nom'     => 'Ryuji Sakamoto',
            'titre'   => '🎏 Golden Week, mec !',
            'fr'      => "Une semaine de vacances ! Au programme : ramen, salle d'arcade, et le puzzle entre les deux. Pas d'excuse.",
            'en'      => "A whole week off! The plan: ramen, arcade, and the puzzle in between. No excuses.",
            'relance' => "Tu fais quoi de ta semaine ? / What are you doing with your week?",
            'recap'   => null,
        ],
        '07-07' => [
            'nom'     => 'Yukari Takeba',
            'titre'   => '🎋 Un vœu pour Tanabata',
            'fr'      => "On écrit son vœu sur un papier et on l'accroche au bambou. Le mien reste secret. Et le tien ?",
            'en'      => "You write your wish on a slip of paper and hang it on the bamboo. Mine stays secret. What about yours?",
            'relance' => "Écris ton vœu ici. / Write your wish here.",
            'recap'   => null,
        ],
        '10-31' => [
            'nom'     => 'Futaba Sakura',
            'titre'   => '🎃 Déguisement : moi-même',
            'fr'      => "Je sors en robot, comme ça personne ne me parle. Plan parfait. Toi, tu as une cible à démasquer.",
            'en'      => "I'm going out as a robot so nobody talks to me. Perfect plan. You've got a target to unmask.",
            'relance' => "Tu te déguises en qui ? / Who are you dressing up as?",
            'recap'   => null,
        ],
        '12-24' => [
            'nom'     => 'Teddie',
            'titre'   => '🎄 Un réveillon beary spécial',
            'fr'      => "J'ai mis mon plus beau nœud papillon ! Trouve la cible du jour avant que le Père Noël ne passe, sinon c'est moi qui mange les biscuits.",
            'en'      => "I put on my best bow tie! Find today's target before Santa comes, or I'm eating the cookies. It's un-bear-able, all this waiting!",
            'relance' => "Tu as demandé quoi au Père Noël ? / What did you ask Santa for?",
            'recap'   => null,
        ],
        '12-25' => [
            'nom'     => 'Nanako Dojima',
            'titre'   => '🎁 Joyeux Noël !',
            'fr'      => "On a mis le sapin dans le salon, et le puzzle dessous. Tu l'ouvres avec moi ?",
            'en'      => "We put the tree in the living room, and the puzzle under it. Will you open it with me?",
            'relance' => "C'était quoi, ton plus beau cadeau ? / What was your best present?",
            'recap'   => null,
        ],
        '12-28' => [
            'nom'     => 'Lavenza',
            'titre'   => '📖 Votre année est consignée',
            'fr'      => "Chaque jour joué, chaque nom deviné : j'ai tout inscrit. Votre bilan vous attend sur votre profil, une page par jeu. Un badge s'y cache. Montrez-le ici.",
            'en'      => "Every day played, every name guessed: I wrote it all down. Your year awaits on your profile, one page per game. A badge hides inside. Show it here.",
            'relance' => "Qui est votre personnage de l'année ? / Who is your character of the year?",
            'recap'   => $year,
        ],
        '12-31' => [
            'nom'     => 'Aigis',
            'titre'   => '🌙 Le dernier jour',
            'fr'      => "Le 31 décembre, nous avions un choix à faire. Aujourd'hui, le mien est simple : jouer une dernière fois cette année, avec vous.",
            'en'      => "On December 31st, we had a choice to make. Today mine is simple: one last game this year, with you.",
            'relance' => "Quel souvenir gardez-vous de l'année ? / Which memory will you keep from this year?",
            'recap'   => $year,
        ],
        '01-01' => [
            'nom'     => 'Elizabeth',
            'titre'   => '⛩️ La première visite de l\'année',
            'fr'      => "On m'a expliqué la coutume : il faut lancer une pièce au sanctuaire. J'y ai jeté un million de yens, par prudence. Bonne année ! La première cible vous attend.",
            'en'      => "I was told of the custom: one throws a coin at the shrine. I threw in a million yen, to be safe. Happy New Year! The first target awaits.",
            'relance' => "Votre vœu pour cette année ? / Your wish for this year?",
            'recap'   => $year - 1,
        ],
        default => personadle_full_moon_line($day),
    };
}

/** Elizabeth, la veille de la pleine lune et le jour même. La requête exacte est dans le champ 🌕 du message. */
function personadle_full_moon_line(DateTimeInterface $day): ?array
{
    $today = $day->format('Y-m-d');
    $moon  = personadle_full_moon_near($today)['date'];
    if ($today === $moon) {
        return [
            'nom'     => 'Elizabeth',
            'titre'   => '🌕 La lune est pleine',
            'fr'      => "J'ai une requête à vous confier. Elle se referme à minuit, et la récompense fera grandir un de vos liens d'un seul coup. Je vous attends sur l'accueil.",
            'en'      => "I have a request for you. It closes at midnight, and the reward will strengthen one of your bonds all at once. I await you on the home page.",
            'relance' => "Quel lien choisirez-vous ? / Which bond will you choose?",
            'recap'   => null,
        ];
    }
    if ($today !== (new DateTimeImmutable($moon))->modify('-1 day')->format('Y-m-d')) return null;
    return [
        'nom'     => 'Elizabeth',
        'titre'   => '🌔 Demain, la lune sera pleine',
        'fr'      => "Je préfère prévenir : on m'a dit que les gens dorment, la nuit. Demain, j'aurai une requête pour vous. Gardez un peu de temps, et choisissez déjà l'ami qui en profitera.",
        'en'      => "I thought it best to warn you: I am told people sleep at night. Tomorrow, I shall have a request for you. Set some time aside, and choose the friend who will benefit.",
        'relance' => "Serez-vous là ? / Will you be there?",
        'recap'   => null,
    ];
}

/** Lien direct vers le bilan d'une année, qui l'ouvre même hors saison. */
function personadle_recap_url(string $site, int $year): string
{
    return $site . 'profile/profile.html?recap=' . $year;
}
