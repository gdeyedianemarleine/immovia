# Audit Initial — Architecture Réelle de LOGIS PRO AFRICA V3.0 (ImmoVia)

> **Date de l'audit** : Décembre 2026  
> **Dépôt analysé** : `c:\Users\LebestAchi\Desktop\gestlocatif`  
> **Paquet NPM** : `immovia-ci@0.5.0`  
> **Suite de tests automatisés** : **142 tests / 4 suites — 142 réussis, 0 échec** (`npm test` exécuté en ~8,2 s sous Node.js `v24.20.0`).

---

## 1. Synthèse de l'architecture réelle

Contrairement au cahier des charges initial qui envisageait une stack Python / Streamlit (ou un ERP client lourd traditionnel), l'application réellement construite et en production/développement actif repose sur une **architecture web/PWA 100 % JavaScript / Node.js sans étape de build ni dépendance CDN externe** :

| Couche | Technologie réelle vérifiée | Détails factuels |
|---|---|---|
| **Runtime serveur** | **Node.js 24+** (`v24.20.0`, `"engines": { "node": ">=24" }`) | ESM natif (`.mjs`), serveur HTTP natif `node:http` (`server.mjs`), zéro framework Express/Fastify. |
| **Base de données** | **SQLite embarqué via `node:sqlite` (`DatabaseSync`)** | Mode WAL, `foreign_keys=ON`, `synchronous=FULL`, isolation multi-agences par fichiers séparés (`agency.sqlite`, `agency.sqlite.auth.sqlite`, `agency.sqlite.agency-{id}.sqlite`). |
| **Frontend** | **Vanilla JS / CSS / HTML5 PWA** (`public/`) | Aucun bundler (pas de Vite/Webpack), aucun framework React/Vue, **0 dépendance CDN externe** (polices `.woff`, icônes SVG `icons.js` et carte géographique SVG 100 % auto-hébergées). |
| **Dépendances NPM** | **1 seule dépendance de production** | `@vercel/blob@2.9.0` (uniquement utilisée par l'adaptateur serverless `api/index.mjs`). |
| **Mode Bureau** | **Serveur local autonome** (`desktop.mjs`) | Lance `application(DB_PATH, false)` sur `127.0.0.1:5173`. |
| **Mode Cloud / Serverless** | **Vercel Functions + Vercel Blob chiffré** (`api/index.mjs`, `vercel.json`) | Archive gzip + AES-256-GCM des bases SQLite avec verrouillage optimiste par ETag (`ifMatch`). |
| **Tests automatisés** | **Runner natif `node:test`** | 8 fichiers `*.test.mjs`, **142 tests unitaires et d'intégration** tous passants. |

---

## 2. Écart factuel par rapport au Cahier des Charges (Python/Streamlit)

| Critère | Cahier des charges (spécification initiale) | Implémentation réelle dans le dépôt | Constat |
|---|---|---|---|
| **Langage / Backend** | Python (Streamlit / FastAPI) | **Node.js 24 ESM** (`server.mjs` + 15 modules `.mjs`) | Choix architectural assumé, plus adapté au PWA, temps réel SSE et déploiement léger. |
| **Interface utilisateur** | Streamlit (rendu serveur Python) | **SPA / PWA Vanilla JS + CSS** (`public/index.html`, 29 scripts JS, 23 feuilles CSS) | UI nettement plus réactive, responsive mobile, thème sombre/clair et offline IndexedDB. |
| **Base de données** | PostgreSQL / SQLite | **SQLite exclusivement** (`node:sqlite`) | Adapté aux PME/agences et au mode desktop ; pas encore d'adaptateur PostgreSQL multi-nœuds. |
| **Packaging natif** | Installateur Windows / APK Android | **Mode serveur local (`desktop.mjs`) + PWA installable** | Pas encore d'installateur Inno Setup ni de wrapper Capacitor compilé dans le dépôt. |
| **Paiements Mobile Money** | APIs directes Orange Money / MTN / Moov / Wave | **Saisie manuelle + vérification serveur Paystack (XOF)** | `paystack.mjs` vérifie les références XOF ; pas de connecteurs directs Orange/MTN/Wave/Moov. |
| **OCR Pièces d'identité** | OCR local complet | **Parseur MRZ ICAO 9303 + Regex CNI locaux + Gemini Vision optionnel** | Local pur sans clé API pour MRZ/texte ; OCR image IA conditionné à `GEMINI_API_KEY`. |

---

## 3. Inventaire complet des modules Backend (`.mjs`)

### Modules cœur et domaine métier
| Fichier | Taille | Rôle exact |
|---|---|---|
| `server.mjs` | 53 Ko | Serveur HTTP principal, routage API (`/api/*`), fichiers statiques, sécurité (headers, CSP, CSRF/Origin, RBAC 9 rôles), validation des 21+ entités, SSE `/api/events`, webhooks Paystack, endpoints scanner/OCR, backup, RGPD, conformité. |
| `auth.mjs` | 23 Ko | Authentification multi-agences, hachage `scrypt` (`N=32768, r=8, p=3`), sessions SQLite 8h, cookies `HttpOnly; SameSite=Strict`, MFA TOTP RFC 6238 chiffré AES-256-GCM, codes de récupération, rate limiting IP/compte, journal des événements de sécurité. |
| `backup.mjs` | 26 Ko | Snapshots JSON complets avec checksum SHA-256, chiffrement optionnel `scrypt` + gzip + AES-256-GCM (`immovia-encrypted-backup-v1`), restauration `dry-run` / `replace`, import CSV en masse (`contacts`, `properties`). |
| `accounting.mjs` | 20 Ko | Moteur comptable opérationnel connecté à l'API `/api/accounting` : schéma des dépenses (`expenses`), génération du journal, grand livre, balance et compte de résultat sur période. |
| `accountancy.mjs` | 12 Ko | Bibliothèque SYSCOHADA & paie ivoirienne : plan comptable, TVA (18 % / réduite), cotisations sociales CNPS/IS, calcul de paie et validations fiscales. |
| `scanner-service.mjs` | 17 Ko | Parseur MRZ ICAO 9303 (TD1 CNI ivoirienne/CEDEAO & TD3 passeport), parseur texte libre CNI, appel optionnel Gemini Vision (`gemini-2.5-flash`), gestionnaire de sessions temporaires d'appairage smartphone (token + PIN). |
| `rgpd.mjs` | 13 Ko | Registre des traitements, gestion des consentements, demandes d'exercice des droits (accès, rectification, effacement, portabilité) et export structuré. |
| `seed.mjs` | 9,7 Ko | Jeu de données de démonstration réaliste (Abidjan / Côte d'Ivoire : biens, propriétaires, locataires, baux, paiements, lots). |
| `platform-store.mjs` | 7,9 Ko | Gestion Super Admin SaaS : plans tarifaires (`essentiel`, `pro`, `entreprise`), abonnements des agences, activation/suspension. |
| `logis-domain.mjs` | 7,9 Ko | Schémas et validations des modules LOGIS PRO V3 : tickets de maintenance (`tickets`), caisses quotidiennes verrouillables (`cashboxes`), dossiers de recouvrement (`recoveries`). |
| `logis-engine.mjs` | 7,5 Ko | Schéma CRM (`prospects`), génération d'échéancier annuel avec prorata temporis (incluant années bissextiles), génération de codes de vérification documentaire (hash 12 caractères hex sans données personnelles). |
| `conformite.mjs` | 3,7 Ko | Suivi des obligations réglementaires, justificatifs et échéances de conformité de l'agence. |
| `paystack.mjs` | 3,6 Ko | Vérification serveur-à-serveur des transactions Paystack (`api.paystack.co/transaction/verify`), contrôle strict devise XOF, montant entier ×100, environnement `test`/`live` et timeout 8 s. |
| `finance.mjs` | 2,4 Ko | Schémas et règles de rapprochement bancaire (`reconciliations`) et reversements propriétaires (`payouts`). |
| `tarifs.mjs` | 0,9 Ko | Validation de la grille tarifaire agence (honoraires, frais de dossier, commissions). |
| `desktop.mjs` | 1,1 Ko | Point d'entrée autonome en mode bureau local (`127.0.0.1:5173`). |
| `api/index.mjs` | 4,8 Ko | Adaptateur serverless Vercel : déchiffrement/rechiffrement AES-256-GCM des bases SQLite sur Vercel Blob avec contrôle de concurrence optimiste ETag. |

### Suite de tests automatisés (`*.test.mjs`)
- `accountancy.test.mjs` — Plan SYSCOHADA, TVA, CNPS, paie, balance, validations.
- `auth.test.mjs` — Comptes, sessions, cookies, MFA, protections mode production.
- `backup.test.mjs` — Checksums SHA-256, chiffrement/déchiffrement AES-256-GCM, restauration.
- `finance.test.mjs` — Rapprochements, reversements, commissions, références uniques.
- `integration.test.mjs` — Intégration API bout-en-bout (santé, RBAC, Paystack, FIFO, Loi 2019-576, maintenance, caisse, recouvrement, RGPD, SaaS).
- `logis-domain.test.mjs` — Schémas et règles métier LOGIS PRO.
- `logis-engine.test.mjs` — Prospects, échéancier prorata, codes de vérification.
- `scanner-service.test.mjs` — Parseurs MRZ TD1/TD3, texte CNI, masquage clé API, appairage smartphone.
- `server.test.mjs` — Schémas, headers sécurité, matrice RBAC 9 rôles.

---

## 4. Inventaire complet des modules Frontend (`public/`)

### Pages HTML
- **Application principale** : `index.html` (SPA PWA), `scanner.html` (terminal mobile dédié Android/iOS).
- **Vitrine & légal** : `tarifs_saas.html`, `inscription.html`, `contact.html`, `cgu.html`, `mentions_legales.html`, `politique_confidentialite.html`.

### Modules JavaScript (`public/*.js` — IIFE / globaux, 0 CDN)
| Catégorie | Fichiers | Rôle |
|---|---|---|
| **Noyau & UI** | `app.js`, `icons.js`, `install.js`, `login.js`, `sw.js` | Routeur hash, helpers globaux, API client, PWA, authentification & MFA, thème clair/sombre. |
| **Gestion locative cœur** | `dashboard.js`, `gestion.js`, `loyers.js`, `contracts.js`, `proprietaires.js`, `tarifs.js` | Tableau de bord, biens/contacts/baux/mandats/lotissements/lots, encaissements & quittances, relevés propriétaires. |
| **Opérations terrain** | `field.js`, `visits.js`, `inspections.js`, `quotes.js`, `deposits.js` | Visites, états des lieux avec photos JPEG (max 120 Ko), devis travaux, cautions/dépôts et restitutions. |
| **Finance, Compta & Admin** | `finance.js`, `accounting.js`, `admin.js`, `audit.js`, `platform.js`, `backup.js`, `conformite.js`, `rgpd.js`, `advanced.js` | Rapprochements, reversements, comptabilité SYSCOHADA, utilisateurs & rôles, journal d'audit, Super Admin SaaS, sauvegardes chiffrées, RGPD & conformité. |
| **Suite LOGIS PRO V3** | `logis-modules.js`, `logis-patrimoine.js`, `logis-crm.js`, `logis-portals.js`, `logis-offline.js`, `logis-reports.js`, `logis-scanner.js` | Maintenance, caisse verrouillée, recouvrement FIFO, LOGIS AI (prévisions & simulateurs), patrimoine & carte SVG Abidjan/CI, CRM & wizard locataire 6 étapes, portails Propriétaire/Locataire, cache offline IndexedDB & Outbox, centre de rapports A4/A5 & exports, centre scanner & OCR. |

### Ressources statiques locales
- Polices embarquées : `Regular.woff`, `Semibold.woff`, `Bold.woff` (0 requête Google Fonts).
- Graphismes & icônes PWA : `manifest.webmanifest`, `icon192.png`, `icon512.png`, `mark.svg`, `maskable.svg`, `tower.svg`, `abidjan.webp`.
- 23 feuilles CSS dédiées (`main.css`, `app.css`, `logis-theme.css`, etc.).
