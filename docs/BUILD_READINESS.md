# Évaluation de Préparation au Build & Déploiement (`BUILD_READINESS`)

> **Date de vérification** : Décembre 2026  
> **Environnement local audité** : Windows (PowerShell), Node.js `v24.20.0`, npm `11.19.0`.

---

## 1. Synthèse de maturité par cible

| Cible de déploiement | Niveau de préparation | Artefacts présents dans le dépôt | Outils requis |
|---|---|---|---|
| **Web / PWA (Node.js serveur ou Vercel)** | **Prêt (Opérationnel)** | `server.mjs`, `api/index.mjs`, `vercel.json`, `public/manifest.webmanifest`, `public/sw.js` | Node.js ≥ 24, npm |
| **Windows Desktop (Runner local)** | **Partiel (Script prêt, installateur absent)** | `desktop.mjs` (`npm run desktop`) | Node.js ≥ 24 ; **Inno Setup 6 (`iscc`)** requis pour produire un `.exe` installable |
| **Android APK (Capacitor)** | **Non configuré (À packager)** | Interface PWA responsive (`public/`), terminal `scanner.html` | Node.js ≥ 24, **Capacitor CLI**, **JDK 17**, **Android SDK + Gradle** |
| **Linux Docker (Auto-hébergement / VPS)** | **Non configuré (À packager)** | `server.mjs`, `package.json` | **Docker Engine / Buildx** (image base `node:24-slim` ou `node:24-alpine`) |

---

## 2. État des toolchains sur le poste d'audit actuel

Vérification exécutée directement sur le poste :

| Outil | Statut sur ce poste | Chemin / Version détectée |
|---|---|---|
| **Node.js** | Installé | `v24.20.0` (`C:\Program Files\nodejs\node.exe`) |
| **npm** | Installé | `11.19.0` (`C:\Program Files\nodejs\npm.ps1`) |
| **JDK 17 (`java` / `javac`)** | Installé | Eclipse Adoptium `jdk-17.0.21.9-hotspot` |
| **Android SDK (`adb`)** | Installé (platform-tools) | `C:\Users\LebestAchi\AppData\Local\Android\Sdk\platform-tools\adb.exe` |
| **Inno Setup 6 (`iscc`)** | **Absent** | Non trouvé dans `PATH` |
| **Capacitor (`@capacitor/cli`)** | **Absent** | Non installé dans `package.json` ni globalement |
| **Docker (`docker`)** | **Absent** | Non trouvé dans `PATH` |

---

## 3. Détail par cible & Prérequis exacts

### 3.1 Web / PWA (Serveur Node.js & Vercel)
- **État** : **Opérationnel immédiatement**.
- **Démarrage serveur autonome** : `npm start` (`node server.mjs`, écoute sur `HOST:PORT`, par défaut `127.0.0.1:5173`).
- **Déploiement Vercel** : configuré via `vercel.json` (région `cdg1`, fonction `api/index.mjs` max 30 s, headers de sécurité appliqués sur `/(.*)`).
- **Variables d'environnement obligatoires en production** :
  - `NODE_ENV=production`
  - `ADMIN_LOGIN`, `ADMIN_PASSWORD` (≥ 12 car., différent du mot de passe démo), `ADMIN_CODE` (≥ 8 car., distinct du mot de passe)
  - `MFA_KEY` (clé hexadécimale 64 car. / 32 octets pour chiffrer les secrets TOTP)
  - Pour Vercel uniquement : `VAULT_KEY` (64 car. hex) et `BLOB_READ_WRITE_TOKEN`
  - Optionnels : `PAYSTACK_SECRET_KEY` (ou `PAYSTACK_SECRET_KEY_{agencyId}`), `GEMINI_API_KEY`.
- **Aucune étape de build frontend** n'est nécessaire (`public/` est servi tel quel).

### 3.2 Windows Desktop & Installateur Inno Setup
- **État actuel** : `desktop.mjs` permet déjà de lancer l'application localement (`npm run desktop`, base par défaut `agency.sqlite`). En revanche, aucun script Inno Setup (`.iss`), aucun lanceur Windows silencieux (tray/ouverture navigateur), ni aucun binaire Node.js embarqué (SEA ou runtime portable) n'est encore configuré dans le dépôt.
- **Toolchain requise pour générer un `Setup.exe`** :
  1. **Node.js 24.x (Windows x64)** — pour exécuter ou embarquer le runtime (Node 24 supporte `node:sqlite` sans compilation native C++).
  2. **Inno Setup 6** (`ISCC.exe`) — pour compiler le script d'installation Windows, créer les raccourcis Bureau / Menu Démarrer et gérer le répertoire de données `%LOCALAPPDATA%\LogisProAfrica\`.
  3. *(Optionnel)* **Certificat de signature de code (Authenticode)** pour éviter les alertes Windows SmartScreen en distribution commerciale.

### 3.3 Android APK (via Capacitor)
- **État actuel** : L'interface (`public/`) est déjà compatible mobile/PWA avec barre de navigation basse et caméra (`scanner.html`), mais le projet **n'a pas encore de configuration Capacitor** (`capacitor.config.json`, dossier `android/`, dépendances `@capacitor/core`, `@capacitor/cli`, `@capacitor/android`).
- **Point d'architecture critique** : L'application nécessite le backend API (`/api/*`). Un APK Capacitor doit donc soit :
  - pointer vers l'URL HTTPS du serveur cloud/agence (`server.url` ou base API configurable), soit
  - embarquer un serveur local (non trivial sur Android sans couche native dédiée).
- **Toolchain requise pour compiler un APK / AAB** :
  1. **Node.js 24+** et `@capacitor/cli` + `@capacitor/android`
  2. **JDK 17** (déjà présent sur le poste)
  3. **Android SDK** (`compileSdk` / `build-tools` / `platform-tools` + licence acceptée via `sdkmanager`) et **Gradle**
  4. **Keystore de signature** (`.jks`) pour les builds `release` Play Store / distribution directe.

### 3.4 Linux Docker (VPS / Cloud souverain / On-premise)
- **État actuel** : Aucun `Dockerfile`, `.dockerignore` ni `docker-compose.yml` n'est encore présent dans le dépôt.
- **Compatibilité** : Très élevée — `server.mjs` n'a aucune dépendance native externe (`node:sqlite` est intégré à Node 24) et n'a besoin que d'un volume persistant pour les fichiers `.sqlite` (`DB_PATH=/data/agency.sqlite`) et d'un reverse proxy TLS (Caddy / Nginx / Traefik).
- **Toolchain requise** :
  1. **Docker Engine ≥ 24** (avec `docker compose` v2) sur Linux ou Docker Desktop sur Windows/macOS.
  2. Image de base officielle **`node:24-slim`** (préférée à Alpine pour éviter tout souci glibc/SQLite).
  3. Montage d'un volume persistant (`/data`) avec permissions `0700` correspondant à `process.umask(0o077)` dans `server.mjs`.

---

## 4. Commandes de validation pré-build

Avant toute génération de livrable, les contrôles suivants doivent passer avec code de sortie `0` :

```bash
node --version          # Doit être >= v24.x
npm test                # 142 tests / 0 échec requis
```
