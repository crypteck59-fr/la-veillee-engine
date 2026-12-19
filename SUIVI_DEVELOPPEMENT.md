# Suivi du développement — La Veillée Engine

Journal de bord pour reprendre le travail (propriétaire, Claude Code, OpenAI Codex).
Le plus récent en haut. Chaque entrée : ce qui a été fait, les décisions, les tests réellement lancés, ce qui reste.

---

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
