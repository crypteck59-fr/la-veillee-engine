# Rapport avant publication — La Veillée Engine v0.1.0

**À valider par le propriétaire avant toute mise en ligne.** Rien n'a été envoyé sur GitHub.
Date : 19/12/2026.

## 1. Ce qui serait publié

- Dépôt public `crypteck59-fr/la-veillee-engine` (le compte GitHub connecté sur ce PC est bien `crypteck59-fr`).
- Description : *An open-source modular multiplayer game engine for immersive social and party games.*
- Environ 95 fichiers suivis par git (environ 2 Mo) : code (`src/`, `client/`, `demos/`, `examples/`), tests, scripts,
  documentation, logo, 7 captures d'écran. **Pas** `node_modules/`, **pas** `.env`, **pas** `test-results/`.
- Historique git : 7 commits au moment de ce rapport.
- Release `v0.1.0` avec les notes de `docs/releases/v0.1.0.md` (étiquette git `v0.1.0` déjà créée en local).

## 2. Sécurité

| Vérification | Résultat |
|---|---|
| Recherche de secrets (clés d'API, jetons, clés privées, mots de passe) dans les fichiers | ✅ rien trouvé |
| La même recherche dans **tout l'historique git** | ✅ rien trouvé |
| Adresses e-mail personnelles | ✅ aucune. Les commits sont signés « La Veillée Production » avec l'adresse anonyme GitHub `crypteck59-fr@users.noreply.github.com` (ton e-mail personnel n'apparaît nulle part) |
| Chemins de ton PC (`C:\Users\…`), adresse du NAS, IP privées | ✅ aucun |
| Fichier `.env` | ✅ absent ; seul `.env.example` (valeurs vides) est publié |
| Le scanner fonctionne vraiment ? | ✅ testé avec 4 faux secrets cachés exprès : il les a tous trouvés |
| Protections du moteur | jetons signés, limite de débit, taille des messages, contrôle d'origine, outils développeur protégés (détails dans `SECURITY.md`) |

À savoir : les messages de commit contiennent une ligne « Co-Authored-By: Claude » et un lien de session Claude Code.
C'est la transparence habituelle (le code a été écrit avec Claude Code). Si tu préfères les retirer avant publication,
je peux réécrire l'historique local (rien n'est encore en ligne, donc sans risque).

## 3. Licences

| Élément | Licence | Redistribuable ? |
|---|---|---|
| Code du moteur, démos, exemples, tests, docs | MIT, © 2026 La Veillée Production | ✅ (écrit pour toi) |
| Logo et wordmark | MIT, créés pour ce projet | ✅ |
| Modèles 3D (avatars, feu, arbres, plateau) | fabriqués par le code, MIT | ✅ |
| Questions du quiz de démo | écrites pour ce projet, MIT | ✅ |
| Captures d'écran | vraies captures des démos | ✅ |
| `ws` 8.18.0 | MIT | ✅ (installé par npm, pas copié dans le dépôt) |
| `three` 0.160.0 | MIT | ✅ (idem) |
| `livekit-client` 2.26.3 + 11 sous-dépendances (facultatif) | Apache-2.0, MIT, BSD-3-Clause, 0BSD | ✅ (idem) |
| `playwright-core` 1.56.1 (tests seulement) | Apache-2.0 | ✅ (idem) |

`npm run check:licenses` : 19 paquets, tous sous licence permissive.

## 4. Contenu : ce qui vient de La Veillée, ce qui n'en vient pas

- **Repris comme idées puis réécrit** (ton code, donc tu peux le libérer en MIT) : salons à code, siège gardé,
  chrono avec pause, vue par joueur, bots qui jouent comme des humains, jeton LiveKit, relais WebRTC, qualité 3D adaptative.
- **Rien de copié tel quel** depuis le site : aucun fichier de La Veillée n'est dans le dépôt.
- **Exclu volontairement** : comptes, mode canapé, jeux du site (loup-garou, Quiz, Grand Quiz, Dernière braise…),
  Braise et toutes ses voix (ElevenLabs/Qwen), images, sons, musiques, modèles 3D du site, textes du site, banque de
  questions du site, intégrations d'IA, configurations, données des joueurs, noms de tes amis.
- Aucun nom ni contenu d'un jeu existant ou d'une marque (« Four in a Row » est le nom générique du jeu de société,
  pas une marque). Le projet La Veillée n'a pas été modifié (ni le site, ni la bêta, ni la production).

## 5. Ce qui est honnêtement « pas encore testé »

- Linux/macOS et Node 20/22/24 : configurés dans GitHub Actions, mais ça ne tournera qu'après publication.
- Le vocal par un vrai serveur LiveKit ; le vocal pair-à-pair entre deux maisons différentes.
- De vrais téléphones et tablettes (seulement simulés dans Edge), Firefox et Safari.

## 6. Ce que je ferai après ta validation

1. Créer le dépôt public `crypteck59-fr/la-veillee-engine` avec la description ci-dessus.
2. Envoyer la branche `main`.
3. Vérifier que GitHub Actions passe (et corriger si besoin, avec ton accord pour republier).
4. Envoyer l'étiquette `v0.1.0` et créer la release avec `docs/releases/v0.1.0.md`.
5. Ajouter les liens dans `docs/openai-application.md`.

**Question :** tu valides la création du dépôt public crypteck59-fr/la-veillee-engine et la publication de la release v0.1.0 ?
