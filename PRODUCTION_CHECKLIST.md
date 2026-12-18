# ImmoVia - Prêt pour la Production

Ce document liste toutes les vérifications et configurations nécessaires avant le déploiement en production pour la commercialisation d'ImmoVia.

## 📋 Vue d'ensemble

**Technologie** : Node.js 24+ (ES Modules), SQLite, Vercel Blob Storage
**Type d'application** : SaaS de gestion locative (Côte d'Ivoire)
**Données sensibles** : Informations personnelles, financières, documents de location

---

## 🔐 Sécurité

### 1. Authentification & Sécurité des comptes

- [ ] **Changer les mots de passe par défaut**
  - ✅ `auth.mjs:l86` : Vérifie que `ADMIN_PASSWORD !== 'ImmoVia!2026'`
  - ✅ `auth.mjs:l91` : Mot de passe admin par défaut à changer

- [ ] **Configurer les secrets d'administrateur**
  ```bash
  export ADMIN_LOGIN="admin@votre-agence.com"
  export ADMIN_PASSWORD="MotDePasseUltraSecurise123!"
  export ADMIN_CODE="CODE-ADMIN-UNIQUE-2026"
  ```

- [ ] **Configurer la clé MFA** (Double authentification)
  ```bash
  export MFA_KEY="64_caracteres_hexadecimaux"  # Générer avec: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```

- [ ] **Configurer la clé de chiffrement des données**
  ```bash
  export VAULT_KEY="64_caracteres_hexadecimaux"  # Générer avec: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```

### 2. Sécurité des données

- [ ] **Vérifier les headers de sécurité** (`vercel.json:l7-l12`)
  - ✅ CSP configurée
  - ✅ X-Content-Type-Options: nosniff
  - ✅ Referrer-Policy: same-origin
  - ✅ Permissions-Policy désactive géolocalisation

- [ ] **Chiffrement des données** (`api/index.mjs:l13-l26`)
  - ✅ Base64 + AES-256-GCM + gzip pour le stockage Vercel Blob
  - ✅ Clé VAULT_KEY requise pour le chiffrement

- [ ] **Session utilisateur** (`auth.mjs:l106-l114`)
  - ✅ Cookie avec HttpOnly et SameSite=Strict
  - ✅ Durée de session : 8 heures

### 3. Validation & Input Sanitization

- [ ] **Vérifier les validations existantes**
  - ✅ Emails valides (`auth.mjs:l161`)
  - ✅ Dates au format ISO (`server.mjs:l158-l160`)
  - ✅ Dates futures rejetées
  - ✅ Nombres positifs pour les montants
  - ✅ Rôle utilisateur : manager, agent, viewer

---

## 🗄️ Base de données & Stockage

### 1. Architecture de stockage

- [ ] **Base SQLite**
  - ✅ WAL mode activé (`server.mjs:l61`)
  - ✅ Busy timeout de 5s (`server.mjs:l60`)
  - ✅ Synchronous FULL (`server.mjs:l62`)

- [ ] **Vercel Blob Storage** (`api/index.mjs`)
  - ✅ Fichier: `immovia/v1.bin`
  - ✅ Format: Base64 encodé, chiffré, gzip
  - ✅ Max 32MB par fichier

### 2. Migration des données

- [ ] **Importer les données existantes**
  - Exporter de l'ancienne base
  - Format JSON/CSV compatible avec le schéma

- [ ] **Schéma de base de données**
  - `agency` : Informations de l'agence (1 enregistrement)
  - `contacts` : Clients, propriétaires, locataires
  - `properties` : Biens immobiliers
  - `leases` : Baux
  - `payments` : Paiements et reçus
  - `inspections` : États des lieux
  - `deposits` : Dépôts
  - `settlements` : Décomptes
  - `quotes` : Devis travaux
  - `visits` : Visites
  - `finance` : Rapprochements, reversements

---

## 💳 Paiements & Intégrations

### 1. Paystack (Paiements en Côte d'Ivoire)

- [ ] **Configurer les clés Paystack**
  ```bash
  export PAYSTACK_SECRET_KEY="sk_live_..."  # Production
  # Ou par agence:
  export PAYSTACK_SECRET_KEY_1="clé_agence_1"
  export PAYSTACK_SECRET_KEY_2="clé_agence_2"
  ```

- [ ] **Vérifier la vérification des paiements** (`server.mjs:l537`)
  - ✅ Vérification Paystack avant confirmation

### 2. Mobile Money

- [ ] **Modes supportés** (`server.mjs:l125`)
  - Wave, Orange Money, MTN Mobile Money, Moov Money
  - Paystack

---

## 📊 Gestion & Administration

### 1. Abonnements

- [ ] **Configuration des formules tarifaires** (`platform-store.mjs`)
  ```javascript
  // Plans disponibles (exemple)
  - Essentiel: 25000 FCFA/mois
  - Pro: 45000 FCFA/mois
  - Entreprise: sur demande
  ```

- [ ] **Gestion des abonnements**
  - ✅ Mode essai configurable
  - ✅ Renouvellement automatique
  - ✅ Statuts : Actif, Essai, Résilié

### 2. Audit & Journalisation

- [ ] **Journal des actions** (`server.mjs:l70-l72`)
  - ✅ Toutes les modifications enregistrées
  - ✅ Consultable par les managers

- [ ] **Journal des connexions**
  - ✅ Tentatives de connexion échouées
  - ✅ Sécurité contre les attaques par force brute

---

## 📱 Progressive Web App (PWA)

### 1. Fonctionnalités PWA

- [ ] **Manifest** (`public/manifest.webmanifest`)
  - ✅ Icônes 192x192 et 512x512
  - ✅ Affichage standalone
  - ✅ Couleurs thème cohérentes

- [ ] **Service Worker** (`public/sw.js`)
  - ✅ Fallback hors ligne
  - ✅ Pas de cache des données sensibles

- [ ] **Installation**
  - ✅ Bouton d'installation
  - ✅ Guide pour Android/iOS/Windows

### 2. Compatibilité

- [ ] **Navigateurs supportés**
  - Chrome, Edge, Firefox (déploiement PWA)
  - Safari iOS (PWA partielle)
  - Android Chrome (PWA complète)

---

## 🧪 Tests & Qualité

### 1. Tests automatisés

- [x] **Tests unitaires et d'intégration implémentés (`npm test`)**
  - ✅ `auth.test.mjs`, `finance.test.mjs`, `accountancy.test.mjs`, `backup.test.mjs`, `server.test.mjs`, `integration.test.mjs` (121 tests passants)

- [x] **Tests de sécurité & validation**
  - ✅ Injection SQL (requêtes préparées SQLite)
  - ✅ XSS (CSP stricte en Edge & serveur local + échappement `esc()`)
  - ✅ CSRF (cookies `SameSite=Strict`, contrôle `Origin` / `Sec-Fetch-Site`)
  - ✅ Contrôle RBAC sur les 9 rôles et endpoints protégés (`/api/accounting`, `/api/backup/*`, `/api/rgpd/*`, `/api/admin/*`)
  - ✅ Vérification Paystack, validation dates/montants/références dupliquées

---

## 📈 Performance & Scalabilité

### 1. Optimisation

- [ ] **Analyser les performances**
  - Temps de réponse API
  - Taille des réponses
  - Temps de chargement frontend

- [ ] **Indexation SQLite**
  - Les index sont créés automatiquement
  - Vérifier les requêtes lentes avec EXPLAIN QUERY PLAN

### 2. Limitation Vercel

- [ ] **Timeout fonction serverless**: 30s (`vercel.json:l5`)
- [ ] **Taille max réponse**: 32MB (`api/index.mjs:l12`)

---

## 🛡️ Sauvegardes & Récupération

### 1. Backup automatique

- [ ] **Export des données**
  ```bash
  # Via l'API admin
  GET /api/admin/overview
  ```

- [ ] **Export par agence**
  ```bash
  # Via l'API
  GET /api/admin/agencies/{id}/history
  ```

### 2. Plan de reprise après sinistre

- [ ] **Documentation de restauration**
  - Procédure pour recréer une base
  - Clés à conserver en lieu sûr
  - Contact du développeur

---

## 📋 Conformité Juridique

### 1. RGPD/CNIL / Loi n° 2013-450 (Côte d'Ivoire · ARTCI)

- [x] **Politique de confidentialité** (`public/politique_confidentialite.html`)
- [x] **Conditions Générales d'Utilisation & de Vente** (`public/cgu.html`)
- [x] **Mentions légales & licences** (`public/mentions_legales.html`)
- [x] **Portail commercial & essai** (`public/tarifs_saas.html`, `public/inscription.html`, `public/contact.html`)
- [x] **Politique de rétention, portabilité & anonymisation** (`rgpd.mjs`, `public/rgpd.js`, `/api/rgpd/*`)
  - Durées configurables (contacts 12-240 mois, journaux/comptabilité OHADA 36-240 mois, 120 mois par défaut)
  - Export JSON portable et anonymisation sécurisée des contacts inactifs
  - Double authentification TOTP disponible

### 2. Sécurité des données personnelles

- [ ] **Minimisation des données**
  - Collecter uniquement les nécessaires
  - Ne pas stocker les mots de passe en clair

- [ ] **Délai de suppression**
  - Données supprimées après désactivation
  - Conservation des logs pour audit

---

## 🚀 Déploiement

### 1. Variables d'environnement Vercel

| Variable | Valeur | Description |
|------------|--------|-------------|
| `NODE_ENV` | `production` | Mode production |
| `ADMIN_LOGIN` | email admin | Identifiant admin |
| `ADMIN_PASSWORD` | mot de passe | Mot de passe admin (12+ chars) |
| `ADMIN_CODE` | code secret | Code admin (8-256 chars) |
| `MFA_KEY` | 64 hex chars | Clé chiffrement MFA |
| `VAULT_KEY` | 64 hex chars | Clé chiffrement données |
| `PAYSTACK_SECRET_KEY` | clé API | Clé secrète Paystack |

### 2. Commandes de déploiement

```bash
# 1. Vérifier les builds
npm run build  # Si webpack configuré

# 2. Déployer sur Vercel
vercel --prod

# 3. Vérifier le déploiement
curl -I https://immovia-[votre-app].vercel.app
```

### 3. Vérifications post-déploiement

- [ ] Accès à l'application
- [ ] Page d'accueil chargée
- [ ] Page de connexion fonctionnelle
- [ ] Formulaire de connexion valide
- [ ] SSL/HTTPS activé
- [ ] Performance Lighthouse > 90

---

## 📞 Support & Maintenance

### 1. Contacts

- **Développeur principal** : À configurer
- **Support technique** : À configurer
- **SLA** : À définir

### 2. Mises à jour

- [ ] **Fréquence des mises à jour**
  - Correctifs de sécurité : immédiats
  - Fonctionnalités : mensuel
  - Maintenances : planifiées

- [ ] **Processus de mise à jour**
  1. Sauvegarder les données
  2. Déployer sur environnement de test
  3. Tests fonctionnels
  4. Déployer en production

---

## ✅ Checklist de Validation Finale

Avant le lancement commercial :

- [ ] Tous les éléments de cette checklist validés
- [ ] Cookies de test créés pour toutes les agences
- [ ] Plan de support client établi
- [ ] Documentation utilisateur prête
- [ ] Page de connexion administrateur testée
- [ ] Fonctionnalités critiques validées :
  - [ ] Création/éditation de biens
  - [ ] Création/édition de baux
  - [ ] Enregistrement de paiements
  - [ ] États des lieux
  - [ ] Devis travaux
  - [ ] Reversements comptes
- [ ] Sauvegarde complète effectuée
- [ ] Marketing/communication prête

---

## 📄 Documents associés

- [Guide Utilisateur](user_guide.md) - Pour les agences
- [Manuel Technique](technical_manual.md) - Pour les développeurs
- [Politique de Confidentialité](public/politique_confidentialite.html)
- [CGU / CGV](public/cgu.html)
- [Mentions Légales](public/mentions_legales.html)
- [Tarifs SaaS](public/tarifs_saas.html)
- [Plan de Sauvegarde](backup_plan.md)

---

*Document maintenu par l'équipe ImmoVia*
*Dernière mise à jour : Décembre 2026*