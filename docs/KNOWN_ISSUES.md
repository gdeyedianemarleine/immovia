# Limites Connues & Dettes Techniques (`KNOWN_ISSUES`)

> Inventaire honnête et factuel des limitations actuelles constatées dans le code source de **LOGIS PRO AFRICA V3.0 (ImmoVia)** avant mise en production commerciale à grande échelle.

---

## 1. Base de données & Scalabilité

### 1.1 Pas d'adaptateur PostgreSQL multi-nœuds
- **Constat** : Toute la persistance (`server.mjs`, `auth.mjs`, `platform-store.mjs`, `rgpd.mjs`, `conformite.mjs`) utilise directement `DatabaseSync` de `node:sqlite`.
- **Impact** : Parfait pour une agence en mode bureau ou un serveur VPS unique (jusqu'à plusieurs dizaines d'agences), mais **ne permet pas le déploiement horizontal multi-nœuds** (cluster haute disponibilité sans état partagé).
- **Évolution requise** : Introduire une couche d'abstraction de stockage (Repository/Adapter) pour supporter PostgreSQL en SaaS haute charge.

### 1.2 Contention et limite de taille du mode Serverless Vercel Blob (`api/index.mjs`)
- **Constat** : En mode Vercel, l'ensemble des fichiers SQLite est regroupé, compressé (gzip) et chiffré (AES-256-GCM) dans un **unique blob** `immovia/v1.bin` plafonné à **32 Mo** (`const max = 32 * 1024 * 1024`). Les écritures concurrentes sont arbitrées par verrouillage optimiste ETag (`409 Modification simultanée`).
- **Impact** : Ce mode est adapté à un pilote ou à de faibles volumes, mais inadapté à un SaaS multi-agences à fort trafic ou contenant de nombreuses photos d'états des lieux / scans. De plus, SSE (`/api/events`) est désactivé sur Vercel (repli en mode polling `X-ImmoVia-Sync: poll`).

---

## 2. Intégrations Paiements & Services Externes

### 2.1 Mobile Money en mode manuel / Paystack uniquement
- **Constat** : Seule la vérification serveur-à-serveur **Paystack** (`paystack.mjs`) et le webhook `charge.success` (`/api/webhook/paystack`) sont implémentés.
- **Impact** : Les paiements **Orange Money, MTN MoMo, Moov Money et Wave** sans passerelle Paystack restent en **saisie manuelle de référence** (sans initiation push USSD ni réconciliation API directe opérateur).

### 2.2 OCR Vision IA dépendant d'une clé externe (`GEMINI_API_KEY`)
- **Constat** : Dans `scanner-service.mjs`, le parseur MRZ ICAO 9303 et le parseur texte CNI fonctionnent 100 % hors-ligne/localement, mais l'extraction IA depuis une photo brute requiert une clé API Gemini (`process.env.GEMINI_API_KEY` ou clé saisie dans la configuration agence).
- **Impact** : Sans clé API configurée et sans saisie/lecture MRZ, le scan d'une image seule ne peut pas extraire automatiquement les champs d'identité par vision IA.

### 2.3 Absence d'envoi réel Email / SMS / WhatsApp
- **Constat** : Les formulaires `/api/contact` et `/api/signup` enregistrent les demandes dans la table SQLite `public_leads` mais n'envoient pas d'e-mail de confirmation. De même, les relances de recouvrement et quittances ne sont pas expédiées automatiquement par SMTP/SMS/WhatsApp API depuis le serveur.

---

## 3. Architecture Frontend, Portails & Offline

### 3.1 Portails Propriétaire & Locataire non autonomes
- **Constat** : `public/logis-portals.js` propose des vues riches « LOGIS Owner » et « LOGIS Tenant », mais elles s'exécutent à l'intérieur de la session authentifiée de l'agence (avec sélecteur de propriétaire/locataire).
- **Impact** : Il n'existe pas encore de rôles/comptes externes dédiés permettant à un locataire ou un propriétaire de se connecter avec ses propres identifiants en isolation stricte sur ses seuls biens/baux.

### 3.2 Mode Offline PWA partiel lors d'un rechargement à froid
- **Constat** : `public/logis-offline.js` gère un cache IndexedDB (`logis_pro_offline_v1`) et une file d'attente Outbox idempotente, mais `public/sw.js` ne met volontairement pas en cache les assets statiques (`/index.html`, `*.js`, `*.css`) et renvoie une page `503 Connexion indisponible` en cas de navigation hors-ligne.
- **Impact** : Le mode offline fonctionne tant que l'onglet PWA reste ouvert en mémoire ; un rafraîchissement complet sans connexion réseau bloque l'accès à l'interface jusqu'au retour du réseau.

### 3.3 CSP autorisant `'unsafe-inline'`
- **Constat** : La politique CSP (`server.mjs` et `vercel.json`) inclut `script-src 'self' 'unsafe-inline'` et `style-src 'self' 'unsafe-inline'` en raison des gestionnaires d'événements inline (`onclick="..."`) présents dans le HTML généré par les vues Vanilla JS.
- **Impact** : Réduit la défense en profondeur contre une éventuelle faille XSS stockée (malgré l'échappement `esc()`).

---

## 4. Packaging & Distribution

### 4.1 Installateurs natifs non encore générés
- **Constat** : Aucun script Inno Setup (`.iss`), aucun projet Capacitor Android (`capacitor.config.*`, `android/`) et aucun `Dockerfile` ne sont présents dans le dépôt.
- **Impact** : La génération d'un APK Android nécessite un runner équipé du JDK 17 + Android SDK + Capacitor CLI ; la génération d'un `.exe` Windows nécessite Inno Setup 6 (`iscc`).

### 4.2 Fichiers de travail / artefacts locaux dans le répertoire racine
- **Constat** : Le répertoire racine contient des fichiers temporaires ou d'exécution locale (`data.sqlite*`, `server.log`, `find_curly.js`, un fichier `nul` de 52 octets sous Windows).
- **Impact** : Risque d'embarquer des artefacts inutiles ou des données locales lors d'un archivage manuel si le packaging ne filtre pas strictement les fichiers source.
