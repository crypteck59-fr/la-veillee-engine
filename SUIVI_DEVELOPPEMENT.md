# Suivi du développement — La Veillée Engine

Journal de bord pour reprendre le travail (propriétaire, Claude Code, OpenAI Codex).
Le plus récent en haut. Chaque entrée : ce qui a été fait, les décisions, les tests réellement lancés, ce qui reste.

---

## 19/12/2026 — Étape 6 : publication (validée par le propriétaire)

- Dépôt public créé : https://github.com/crypteck59-fr/la-veillee-engine (branche `main` + étiquette `v0.1.0`).
- Premier passage de GitHub Actions : tests Node 20, 22 et 24 sous Linux ✅ ; tests navigateur Chrome 6/7 :
  la démo Lounge dépassait un délai de 5 s (Linux sans carte graphique, 3D logicielle à 10 images/s).
  Correction : délais d'attente des tests navigateur portés à 20 s ; actions GitHub passées en v5 (fin de Node 20 sur les serveurs GitHub).
- Deuxième passage : tout au vert. Release v0.1.0 publiée (sur l'étiquette déjà envoyée ; la correction suivante ne touche que les tests).
- Liens GitHub ajoutés dans le dossier OpenAI, les résultats de tests et le rapport final.

## 19/12/2026 — Étape 5 : vérification point par point de la mission

**Fait** (comparaison de la mission avec le livré, puis compléments)
- `docs/analysis.md` : analyse écrite des 11 composants demandés (où ils sont dans La Veillée, repris / réécrit / exclu, et pourquoi).
  Exclus faute de licence établie : modèles glTF du site (`static/3d/modeles/`, licence non notée), sons du site.
- `docs/releases/v0.1.0.md` : notes de la release, prêtes pour GitHub. Étiquette git **locale** `v0.1.0` (rien d'envoyé).
- Dossier OpenAI : captures d'écran intégrées, lien vers l'analyse.

**Tests** : `npm test` et `npm run check:secrets` relancés après ces changements (voir le commit).

**Reste à faire** : la validation du propriétaire pour publier (inchangé).

## 19/12/2026 — Étapes 2 à 4 : client, démos, tests, documentation, rapports

**Fait**
- Client navigateur : Renderer 3D (Three.js 0.160, qualité adaptative, pause onglet caché), scene-kit (lumières de nuit,
  sol, étoiles, feu de camp, caméra orbitale), Avatar System (avatars procéduraux, étiquettes, émoticônes, lissage),
  Animation System (interpolations, courbes, amortissement, mouvements), client vocal (WebRTC pair-à-pair + LiveKit),
  kit d'interface (accueil, liste des salons, salle d'attente, chat, vocal, invitation).
- 4 pages de démo (Lounge, Plaza, Four in a Row, Night Quiz), page d'accueil, logo original bleu nuit et or.
- Exemple minimal `examples/coin-flip` (repris dans le guide et testé automatiquement).
- Scripts : `check-secrets` (fichiers + historique git), `check-licenses`, `screenshots` ; GitHub Actions (`ci.yml`).
- Documentation : README anglais/français, installation, premier jeu, API, architecture, résultats de tests,
  CONTRIBUTING, SECURITY, CHANGELOG, ROADMAP, CREDITS, dossier OpenAI (anglais).
- `RAPPORT_PUBLICATION.md` (à valider) et `RAPPORT_FINAL.md`.

**Décisions techniques**
- Pages de démo : une identité par onglet (`sessionStorage`) pour pouvoir jouer seul avec deux onglets.
- Le kit d'interface ne réécrit le HTML que s'il a changé (Plaza envoie 15 vues par seconde ; sinon les clics se perdaient).
- Tests navigateur avec `playwright-core` et l'Edge installé (aucun navigateur téléchargé) ; vraie carte graphique
  sous Windows, WebGL logiciel ailleurs (CI).
- Pas de Dockerfile : non testable ici, donc pas livré (feuille de route).

**Tests réellement lancés** (détails : `docs/test-results.md`)
- `npm test` : 34/34. Tests navigateur : 8/8. Copie vierge : 34/34 + 7/7. Charge : 400 et 1 000 clients.
- Secrets : rien trouvé ; le scanner a été vérifié avec 4 faux secrets. Licences : 19 paquets permissifs.

**Bugs corrigés** : voir `RAPPORT_FINAL.md` §4 (6 corrections).

**Reste à faire**
- Attendre la validation du propriétaire avant de publier sur GitHub (`RAPPORT_PUBLICATION.md`).
- Après publication : vérifier GitHub Actions (Linux, Node 20/22/24, Chrome), compléter les liens du dossier OpenAI.
- Non testé : vrai serveur LiveKit, vocal entre deux réseaux, vrais téléphones/tablettes, Firefox/Safari.
- Bugs connus : connexion vocale P2P échouée non relancée ; bot qui ne réessaie pas une action refusée pendant une pause.

## 19/12/2026 — Étape 1 : cœur du moteur (serveur)

**Fait**
- Dossier indépendant `Bureau\La Veillee Engine`, dépôt git local (aucun envoi sur GitHub).
- Serveur : Engine Core, Multiplayer (protocole JSON sur WebSocket, jetons de session signés, limite de débit),
  Room Manager (salons publics/privés à code, sièges gardés, reconnexion, changement d'hôte, liste des salons en direct),
  Game State Manager (statuts, phases, minuteurs avec pause, mode temps réel `tickRate`, vues par joueur),
  Bot System (bots internes passant par le même protocole), Voice (jetons LiveKit + relais WebRTC pair-à-pair),
  Developer Tools (`/_dev`, protégé par jeton), Game SDK (`defineGame`).
- 4 jeux de démonstration côté serveur : Lounge (salon social), Plaza (avatars 3D temps réel), Four in a Row (plateau), Night Quiz.
- Client navigateur : `client/engine-client.js` (connexion, reconnexion, jeton, horloge serveur).
- `AGENTS.md` (Codex) et `CLAUDE.md` (Claude Code) avec les mêmes règles.

**Décisions techniques**
- Repris de La Veillée (code écrit pour le propriétaire, donc redistribuable) : les *idées* de `lib/salle.js`
  (codes à 4 lettres, siège gardé, minuteur avec pause, vue par joueur, bots qui jouent comme des humains),
  `lib/livekit.js` (jeton JWT HS256) et le relais WebRTC. Le code a été **réécrit** proprement, en anglais, sans rien de propre au site
  (pas de comptes, pas de mode canapé, pas de Braise, pas de textes ni de sons du site).
- Identité : La Veillée utilisait un identifiant choisi par le navigateur ; le moteur utilise un **jeton signé par le serveur** (HMAC),
  pour qu'on ne puisse pas prendre la place d'un autre joueur.
- Une seule connexion active par joueur (la plus récente gagne) : plus simple que le « changement d'appareil » de La Veillée.
- Bots en mémoire (pas de vraie socket) mais par le même `protocol.handle` que les humains : mêmes règles, même limite de débit.
- Dépendances limitées : `ws` (MIT), `three` (MIT) ; `livekit-client` (Apache-2.0) facultatif ; `playwright-core` (Apache-2.0) seulement pour les tests navigateur.
- Identité git du dépôt : « La Veillée Production » + adresse *noreply* GitHub, pour ne pas publier l'e-mail personnel.

**Tests réellement lancés**
- `node --test test/unit/` : 11/11 réussis.
- `node --test test/integration/` : 18/18 réussis (vrais clients WebSocket : salons publics/privés, chat, droits de l'hôte,
  déconnexion/reconnexion, siège libéré, hôte remplacé, double connexion, partie de quiz complète avec bots,
  Four in a Row contre un bot, Plaza temps réel, signalisation vocale, JSON invalide, message trop gros, origine étrangère,
  limite de débit, outils développeur, fichiers statiques, fermeture des salons vides).
- Correction trouvée par les tests : course dans l'aide de test (la vue arrivait avant l'attente) → `waitView` regarde d'abord la dernière vue.

**Reste à faire**
- Client : rendu 3D, avatars, animations, voix, kit d'interface ; pages des démos ; identité visuelle.
- Tests navigateur (Edge), mesures de performance, installation depuis une copie vierge.
- Documentation complète, GitHub Actions, contrôle des secrets et des licences, rapport avant publication.
