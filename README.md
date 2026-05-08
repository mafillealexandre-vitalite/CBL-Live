# CBL Live Tracker

Suivi en temps réel de battles de Callisthénie. Plusieurs juges sur leur téléphone, un grand écran pour le public.

---

## Prérequis

- **Node.js** version 18 ou plus récente — [télécharger ici](https://nodejs.org/fr) (choisir la version "LTS")
- Une connexion internet

---

## Installation

### 1. Ouvrir un terminal dans le dossier du projet

Faire un clic droit sur le dossier `cbl-tracker` → **Ouvrir dans le Terminal** (ou PowerShell).

### 2. Configurer le registry npm (réseau Enedis uniquement)

Si vous êtes sur le réseau Enedis, créez un fichier `.npmrc` à la racine du projet avec ce contenu :

```
registry=https://artifactory-zci.enedis.fr/artifactory/api/npm/proxy-npm-npmjs/
strict-ssl=false
```

> Sur un réseau public (chez vous, partage de connexion), ce fichier n'est pas nécessaire.

### 3. Installer les dépendances

```bash
npm install
```

Cette commande télécharge tout ce dont l'application a besoin. Elle peut prendre 1 à 2 minutes.

### 4. Lancer l'application

```bash
npm run dev
```

Le terminal affiche quelque chose comme :

```
  VITE v5.x.x  ready in 300 ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: http://192.168.x.x:5173/
```

Ouvrez **http://localhost:5173/** dans votre navigateur. L'application est prête.

> L'adresse **Network** (ex. `http://192.168.x.x:5173/`) est celle que les téléphones des juges doivent utiliser, à condition qu'ils soient sur le même réseau Wi-Fi que l'ordinateur.

---

## Utilisation

### Créer un battle

1. Ouvrez l'application sur l'ordinateur
2. Entrez les noms des athlètes, choisissez leurs couleurs
3. Saisissez le circuit (un exercice par ligne, ex: `15 Pull ups`)
4. Optionnel : entrez un time cap en minutes
5. Cliquez sur **CRÉER LA SESSION**

### Connecter les juges

Après la création, des QR codes apparaissent — un par athlète. Chaque juge scanne le QR code de son athlète avec son téléphone. Il arrive directement sur la vue juge.

> Les téléphones doivent être connectés au même Wi-Fi que l'ordinateur, ou l'application doit être hébergée en ligne.

### Démarrer le battle

N'importe quel juge peut appuyer sur **▶ DÉMARRER LE BATTLE** pour lancer le chrono simultanément pour tout le monde.

### Vue juge

- **Bouton +** (bas, 50% de l'écran) — valide une répétition
- **Bouton 🚩 NO-REP** (haut, 40% de l'écran) — signale un no-rep

Pour les exercices **UNBROKEN**, le juge doit appuyer 2 fois pour valider (protection contre les appuis accidentels).

### Affichage public (grand écran)

Ouvrez `?mode=screen&session=ID` sur l'écran de diffusion — l'ID de session est visible dans l'URL après création. Ou scannez le QR code "Écran" depuis le setup.

---

## Arrêter l'application

Dans le terminal, appuyez sur **Ctrl + C**.

---

## Problèmes fréquents

**`npm install` échoue avec une erreur de réseau**
→ Vérifiez que le fichier `.npmrc` est bien configuré si vous êtes sur le réseau Enedis.

**L'application ne charge pas sur le téléphone**
→ Vérifiez que le téléphone et l'ordinateur sont sur le même réseau Wi-Fi. Utilisez l'adresse **Network** affichée dans le terminal, pas `localhost`.

**La page reste bloquée sur "CONNEXION…"**
→ Vérifiez votre connexion internet — l'application se connecte à Firebase (base de données en ligne).
