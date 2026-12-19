# Rapport final — La Veillée Engine v0.1.0

Date : 19/12/2026 · Dossier : `Bureau\La Veillee Engine` · **Publié** : https://github.com/crypteck59-fr/la-veillee-engine

## 1. Fonctionnalités qui marchent (testées)

| Module | Ce qui marche |
|---|---|
| Engine Core | Serveur HTTP + WebSocket, fichiers statiques protégés, contrôle d'origine, `/healthz`, fichier `.env` |
| Multiplayer | Protocole JSON, jetons de session signés (impossible de prendre la place d'un autre), limite de débit, battements de cœur, messages de 16 Ko maximum |
| Room Manager | Salons publics (liste en direct) et privés (code à 4 lettres), noms en double renommés, commandes de l'hôte, exclusion, changement d'hôte |
| Reconnexion | Siège gardé (30 s au salon, 2 min en partie), retour automatique dans la partie, rechargement de page sans perte |
| Game State Manager | Salle d'attente → partie → fin, phases avec chrono, pause/reprise par l'hôte, temps réel (jusqu'à 60 Hz), réglages vérifiés |
| Bot System | Bots qui voient exactement ce que voit un joueur et passent par les mêmes règles |
| Voice System | Vocal pair-à-pair entre navigateurs (testé dans Edge), jetons LiveKit (testés unitairement) |
| Renderer 3D | Three.js, qualité adaptative (haute/moyenne/basse), pause quand l'onglet est caché |
| Avatar System | Avatars fabriqués par le code, nom, émoticônes, déplacements lissés, antenne pour les bots |
| Animation System | Interpolations, courbes, amortissement, marche/repos/salut/saut |
| Developer Tools | `/_dev` protégé par jeton : salons, joueurs, état du jeu, ajout/retrait de bots, fermeture |
| Game SDK | `defineGame()` avec messages d'erreur clairs |
| Kit d'interface | Accueil, liste des salons, salle d'attente, chat, panneau vocal, liens d'invitation |

**Démos** : Lounge (feu de camp 3D, chat, vocal), Plaza (balade 3D temps réel), Four in a Row (plateau 3D contre un ami
ou un bot), Night Quiz (quiz chronométré, 20 questions écrites pour le projet). **Exemple** : Coin Flip.
**Identité** : logo original (flamme + réseau + trois places autour du feu), bleu nuit et or, signature La Veillée Production.

## 2. Incomplet ou non testé

- Vocal via un vrai serveur LiveKit : le code existe, mais je n'avais pas de serveur LiveKit pour ce projet → **non testé**.
- Vocal pair-à-pair entre deux réseaux différents (seulement testé sur le même PC) ; pas de serveur TURN fourni.
- Téléphones et tablettes : seulement **simulés** dans Edge (écran 390×844 tactile), pas essayés sur de vrais appareils.
- Firefox, Safari, macOS : non testés. Linux : testé par GitHub Actions (tout passe).
- Pas de spectateurs, pas d'équipes, pas de sauvegarde des parties (tout est en mémoire), pas de mode télé.
- Pas publié sur npm (installation depuis GitHub).

## 3. Résultats réels des tests

- `npm test` : **34/34** réussis (15 unitaires, 19 d'intégration avec de vraies connexions).
- `npm run test:e2e` (Edge, vraie 3D) : **8/8** réussis, dont une partie de quiz complète à 2 joueurs + bot, une partie
  de Four in a Row contre le bot, les avatars qui bougent, le vocal qui se connecte entre deux navigateurs, la
  reconnexion après rechargement, l'affichage mobile.
- Copie vierge (`git clone` + `npm ci`) : 34/34 tests, serveur OK, tests navigateur 7/7.
- Secrets : rien trouvé (fichiers + historique). Licences : 19 paquets, tous permissifs.
- Détails : `docs/test-results.md`.

## 4. Bugs trouvés et corrigés

1. Tests réseau : la vue arrivait parfois avant que le test l'attende → l'aide de test regarde d'abord la dernière vue.
2. Lien d'invitation : le nom tapé n'était pas retenu → il est maintenant gardé dès la saisie.
3. Test instable : il cherchait « 42 » dans une vue qui contient aussi l'heure → valeur secrète unique.
4. Test de charge : Windows refusait quelques connexions simultanées → nouvel essai automatique, comme le fait le vrai client.
5. Vérificateur de licences : il ne comprenait pas « Apache-2.0 AND BSD-3-Clause » → corrigé.
6. Plateau 3D trop sombre, chrono vide au premier affichage, « 0 fps » au démarrage → corrigés.

**Bugs connus restants** : si une connexion vocale pair-à-pair échoue, elle n'est pas relancée toute seule (il faut
quitter et rejoindre le vocal) ; un bot dont l'action est refusée pendant une pause ne réessaie pas (le chrono du tour
joue alors à sa place dans Four in a Row).

## 5. Performances mesurées (sur ton PC)

| | 400 joueurs simulés | 1 000 joueurs simulés |
|---|---|---|
| Temps de réponse médian / 95 % | 3,8 / 10,1 ms | 15,4 / 25,0 ms |
| Messages envoyés par seconde | 3 813 | 9 383 |
| Reconnexion de 25 % des joueurs | 0,08 s | 0,25 s |
| Mémoire / processeur (serveur + faux joueurs) | 227 Mo / 21 % d'un cœur | 418 Mo / 49 % d'un cœur |

3D de la démo Plaza : 144 images par seconde dans Edge sur ton PC (non représentatif d'un téléphone).

## 6. Fichiers créés

```
La Veillee Engine/
├─ AGENTS.md, CLAUDE.md            règles communes pour Codex et Claude Code
├─ SUIVI_DEVELOPPEMENT.md          journal de bord (décisions, tests, reste à faire)
├─ RAPPORT_PUBLICATION.md          rapport sécurité / licences / contenu à valider
├─ RAPPORT_FINAL.md                ce rapport
├─ README.md, README.fr.md, LICENSE (MIT), CHANGELOG.md, ROADMAP.md, CONTRIBUTING.md, SECURITY.md, .env.example
├─ src/                            le moteur côté serveur (core, multiplayer, rooms, state, bots, voice, devtools, sdk)
├─ client/                         le moteur côté navigateur (client, renderer, avatars, animation, voice, ui)
├─ demos/                          serveur des démos, 4 jeux, 4 pages, page d'accueil
├─ examples/coin-flip/             le plus petit jeu complet
├─ test/                           unit, integration, e2e (navigateur), perf (charge)
├─ scripts/                        check-secrets, check-licenses, screenshots
├─ docs/                           installation, first-game, api, architecture, test-results, openai-application, screenshots/
├─ assets/                         logo.svg, logo-wordmark.svg, favicon.svg, CREDITS.md
└─ .github/workflows/ci.yml        tests automatiques GitHub (Node 20, 22, 24 + navigateur)
```

## 7. Lancer le moteur

```
(ouvrir un terminal dans le dossier « La Veillee Engine » du Bureau)
npm install      (une seule fois)
npm start
```
Puis ouvrir http://127.0.0.1:3000 . Pour jouer seul : ouvrir la démo dans deux onglets, ou ajouter un bot.
Outils développeur : mettre `DEV_TOOLS_TOKEN=un-mot-de-passe-long` dans un fichier `.env`, relancer, ouvrir
http://127.0.0.1:3000/_dev?token=un-mot-de-passe-long .

## 8. État de la publication GitHub

**Publié le 19/12/2026 après ta validation** : dépôt public https://github.com/crypteck59-fr/la-veillee-engine, release v0.1.0
(https://github.com/crypteck59-fr/la-veillee-engine/releases/tag/v0.1.0). GitHub Actions passe sous Linux (Node 20, 22, 24 + Chrome)
après une correction (délai trop court pour la 3D sans carte graphique).

## 9. Candidature OpenAI

Dossier en anglais prêt : `docs/openai-application.md`. Il dit honnêtement que Codex n'a pas encore été utilisé
(le projet est prêt pour lui grâce à `AGENTS.md`) et qu'il n'y a pas encore d'utilisateurs. Les liens GitHub seront
ajoutés après publication.

## 10. Prochaines étapes proposées

1. Envoyer le dossier OpenAI (`docs/openai-application.md`, liens remplis) quand tu veux.
2. Partager le lien du dépôt.
3. Essayer les démos sur ton téléphone et ta tablette (avec HTTPS pour le vocal).
4. Tester le vocal avec ton serveur LiveKit existant (celui de La Veillée), dans un salon séparé, si tu le souhaites.
5. Version 0.2 : spectateurs, messages temps réel plus légers, relance automatique du vocal (voir `ROADMAP.md`).
