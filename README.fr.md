<p align="center"><img src="assets/logo.svg" width="120" alt="Logo de La Veillée Engine"></p>

<h1 align="center">La Veillée Engine</h1>

<p align="center"><b>Un moteur open source et modulaire pour créer des jeux multijoueurs sociaux et des jeux d'ambiance.</b><br>
Serveur Node.js · client navigateur en modules ES · boîte à outils Three.js · sans étape de compilation · licence MIT</p>

<p align="center"><a href="README.md">Read in English</a></p>

---

La Veillée Engine est né de **La Veillée**, un site privé où une bande d'amis joue ensemble à des jeux d'ambiance
(loup-garou, quiz, jeux de cartes) avec un salon vocal. Ce dont chaque jeu avait besoin (salons à code, reconnexion,
phases de jeu avec chrono, bots, vocal, scène 3D) a été réécrit sous forme de moteur indépendant, pour que chacun puisse
créer ses propres jeux sans dépendre de ce site.

> **État : version 0.1.0, jeune.** Les fonctions listées ci-dessous existent et sont testées (voir [Tests](#tests)).
> L'interface de programmation peut encore changer avant la 1.0.

![Démo Plaza](docs/screenshots/plaza.png)

## Fonctions

| Module | Rôle |
|---|---|
| **Engine Core** (cœur) | Un seul serveur HTTP + WebSocket, fichiers statiques protégés, contrôle d'origine, point de santé |
| **Multiplayer** | Protocole JSON sur WebSocket, jetons de session signés, limite de débit par connexion, battements de cœur |
| **Room Manager** (salons) | Codes à 4 lettres, liste des salons publics en direct, salons privés, commandes de l'hôte, exclusion, changement d'hôte |
| **Reconnexion** | Un joueur qui perd la connexion garde sa place (délai réglable) et revient tout seul dans la partie |
| **Game State Manager** (état du jeu) | Cycle `lobby → playing → ended`, phases avec chrono mis en pause, pause/reprise, vue propre à chaque joueur (les informations cachées restent sur le serveur) |
| **Temps réel** | Boucle facultative (1 à 60 fois par seconde) qui n'envoie que ce qui a changé |
| **Bot System** (bots) | Joueurs ordinateur qui reçoivent exactement ce que voit un humain et jouent par le même protocole |
| **Voice System** (vocal) | Vocal WebRTC pair-à-pair sans rien configurer ; jetons LiveKit si un serveur LiveKit est configuré |
| **Renderer 3D** | Surcouche Three.js avec qualité adaptative (haute/moyenne/basse), pause quand l'onglet est caché, sélection à la souris |
| **Avatar System** | Avatars low-poly fabriqués par le code, étiquette du nom, émoticônes, déplacements lissés |
| **Animation System** | Interpolations, courbes d'accélération, amortissement indépendant de la fréquence d'image, mouvements marche/repos/salut/saut |
| **Developer Tools** (outils) | Tableau de bord `/_dev` protégé par jeton : salons, joueurs, état du jeu, ajout de bots, fermeture de salon |
| **Game SDK** | `defineGame()` avec vérifications, réglages, aides (hasard équitable, comparaison de textes) |
| **Kit d'interface** | Accueil, liste des salons, salle d'attente, chat et panneau vocal prêts à l'emploi (facultatif) |

## Démonstrations

- **Lounge** : salons publics/privés, chat, émoticônes, vocal autour d'un feu de camp en 3D.
- **Plaza** : se promener en 3D avec les autres joueurs, déplacements calculés par le serveur.
- **Four in a Row** : jeu de plateau en 3D, tours, chrono et adversaire bot.
- **Night Quiz** : quiz chronométré, réponses cachées jusqu'à la révélation, bots pour jouer seul.

Toutes les ressources des démos (modèles, logo, questions) sont originales et fabriquées par le code : aucune image, aucun son ni aucun modèle extérieur.

## Démarrage rapide

Il faut [Node.js](https://nodejs.org) 20 ou plus récent.

```bash
git clone https://github.com/crypteck59-fr/la-veillee-engine.git
cd la-veillee-engine
npm install
npm start
```

Ouvrir <http://127.0.0.1:3000>. Pour jouer seul contre soi-même, ouvrir une démo dans deux onglets : chaque onglet est un joueur.
Pour que les autres appareils de la maison puissent rejoindre : `HOST=0.0.0.0 npm start` (le vocal demande alors le HTTPS, voir [installation](docs/installation.md)).

## Premier jeu

Voir l'exemple [`examples/coin-flip`](examples/coin-flip) (pile ou face, avec page et bot) et le guide pas à pas
[docs/first-game.md](docs/first-game.md) (en anglais).

## Documentation

- [Installation](docs/installation.md) · [Premier jeu](docs/first-game.md) · [Référence de l'API](docs/api.md) · [Architecture](docs/architecture.md) · [Analyse des composants de La Veillée](docs/analysis.md)
- [Contribuer](CONTRIBUTING.md) · [Sécurité](SECURITY.md) · [Journal des versions](CHANGELOG.md) · [Feuille de route](ROADMAP.md)

## Tests

```bash
npm test               # tests unitaires + intégration (vrais clients WebSocket), sans navigateur
npm run test:e2e       # tests dans Edge ou Chrome
npm run perf           # test de charge
npm run check:secrets  # recherche de secrets dans les fichiers et l'historique git
npm run check:licenses # licences des dépendances
```

Les résultats mesurés sur le PC de développement sont dans [docs/test-results.md](docs/test-results.md).

## Licence

Code : [MIT](LICENSE) © 2026 La Veillée Production. Les dépendances gardent leur propre licence (MIT, Apache-2.0, BSD).

<p align="center"><sub>La Veillée Production</sub></p>
