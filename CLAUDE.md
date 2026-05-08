# CBL Live Tracker — Notes pour Claude

## Vue d'ensemble

Application React + Firebase pour suivre des battles CrossFit en live (2 à 5 athlètes). Trois vues distinctes :
- **Setup** (`/`) — création de session, saisie du circuit, QR codes juge/écran
- **Juge** (`?mode=judge&session=ID&athlete=NOM`) — 2 boutons : + (valide une rep) et 🚩 (no-rep)
- **Écran principal** (`?mode=screen&session=ID`) — affichage temps réel pour le public

## Stack

- **Vite 5 + React 18** (JSX, hooks)
- **Firebase Realtime Database** (SDK v10 modulaire)
- **qrcode.react** pour les QR codes
- Pas de TypeScript, pas de tests, pas de linter

## Commandes

```bash
npm install   # Installer les dépendances
npm run dev   # Lancer en développement (localhost:5173)
npm run build # Build production (dossier dist/)
```

**Attention réseau Enedis** : le `.npmrc` pointe vers l'Artifactory interne. Ce fichier est dans `.gitignore` — ne jamais le commiter. Voir `.npmrc.example` pour le modèle.

## Structure

```
src/
  main.jsx          # Entry point — routing par URL params
  firebase.js       # Config Firebase (clés publiques, safe à commiter)
  theme.js          # Couleurs (G.bg, G.text, G.muted, G.border, G.surface)
  utils.js          # fmt(ms) pour l'affichage du temps, genId() pour les IDs de session
  audio.js          # Sons Web Audio API (noRep, victory)
  index.css         # Styles globaux + animations CSS
  components/
    Loader.jsx        # Écran de chargement "CONNEXION…"
    CircleProgress.jsx # Anneau SVG de progression
    QRBlock.jsx       # Wrapper <QRCodeCanvas>
    QRCard.jsx        # Carte QR code + bouton copier lien
  screens/
    SetupScreen.jsx   # Formulaire setup + parser circuit + création session Firebase
    JudgeScreen.jsx   # Vue juge : header / 10% compteur / 40% NO-REP / 50% +
    MainScreen.jsx    # Vue écran public : grille athlètes + timer RAF
    ResultsScreen.jsx # Podium + classement + export PDF
```

## Modèle de données Firebase

```
sessions/{sessionId}
  started: boolean
  startTime: number (timestamp ms)
  timeCap: number (secondes) | null
  phase: string
  athletes/{nom}
    color: string (hex)
    currentExercise: number (index)
    finishTime: number (ms depuis startTime) | null
    noReps: number (total session)
    exercises/[i]
      name: string
      targetReps: number   ← reps réelles affichées sur l'écran public
      judgeTarget: number  ← presses juge nécessaires (2 pour unbroken, = targetReps sinon)
      isUnbroken: boolean
      completedReps: number (compteur juge, 0 → judgeTarget)
      done: boolean
      noReps: number
```

## Logique unbroken

`isUnbroken: true` → `judgeTarget = 2` (sécurité anti-appui accidentel).

- **Juge** : voit `completedReps / judgeTarget` et le badge `⚡ UB`. Doit appuyer 2 fois pour valider.
- **Écran public** : affiche `0` (pas `completedReps`) pendant l'exercice, puis `targetReps` quand `done`.

## Parser de circuit (SetupScreen)

Format accepté en textarea :
```
3 Pull ups
10 Push ups
15 Air squats unbroken
1 min Plank
```

Le mot-clé `unbroken` en fin de ligne active le mode unbroken.  
`X min` ou `Xs` → exercice chronométré, `targetReps = 1`.

## Routing

`main.jsx` lit `?mode` et `?session` et `?athlete` dans l'URL pour choisir le screen à afficher. Pas de React Router.
