# Matrice des Fonctionnalités — LOGIS PRO AFRICA V3.0 (ImmoVia)

> **Légende de classification honnête** :
> - **Opérationnel** : Implémenté bout-en-bout (UI + API + persistance SQLite + validations), couvert par des tests ou vérifié dans le code source.
> - **Partiel** : Fonctionnel dans un périmètre défini, mais avec des limitations connues (dépendance externe optionnelle, mode manuel, mode simulation/vue agence, ou couverture partielle).
> - **À développer** : Non implémenté dans le dépôt actuel (spécifié au cahier des charges ou prévu en roadmap).

---

## 1. Gestion Locative & Patrimoine

| Module / Fonctionnalité | Statut | Fichiers principaux | Notes factuelles |
|---|---|---|---|
| Gestion des biens, lots, lotissements & mandats | **Opérationnel** | `server.mjs`, `public/gestion.js`, `public/logis-patrimoine.js` | CRUD complet, validations croisées propriétaire/bien, vues Grille, Tableau et fiche bien 5 onglets. |
| Carte géographique interactive (Abidjan & Côte d'Ivoire) | **Opérationnel** | `public/logis-patrimoine.js` | Carte vectorielle SVG 100 % locale (10 communes d'Abidjan + Bouaké, Yamoussoukro, San-Pedro), sans dépendance Google Maps/Leaflet. |
| Contrats de bail & conformité Loi ivoirienne n° 2019-576 | **Opérationnel** | `server.mjs`, `public/contracts.js`, `logis-engine.mjs` | Contrôle non-chevauchement des baux, plafond caution+avance ≤ 2× loyer (hors commercial), échéancier prorata. |
| CRM & Prospection + Assistant Locataire 6 étapes | **Opérationnel** | `logis-engine.mjs`, `public/logis-crm.js` | Pipeline 6 étapes (`prospects`), détection doublons temps réel, conversion 1-clic en locataire. |
| Gestion des propriétaires & relevés mensuels | **Opérationnel** | `public/proprietaires.js`, `public/loyers.js` | Relevés propriétaires imprimables, calcul des commissions de mandat. |

---

## 2. Exploitation, Terrain & Maintenance

| Module / Fonctionnalité | Statut | Fichiers principaux | Notes factuelles |
|---|---|---|---|
| Visites, Devis travaux & Dépôts de garantie / Restitutions | **Opérationnel** | `server.mjs`, `public/visits.js`, `public/quotes.js`, `public/deposits.js` | Workflow complet persistant en SQLite. |
| États des lieux d'entrée / sortie avec photos | **Opérationnel** | `server.mjs`, `public/inspections.js` | Validation signature magique JPEG (`FF D8 FF ... FF D9`), limite 120 Ko/photo, chargement allégé `?photos=0`. |
| Maintenance & Tickets d'incidents | **Opérationnel** | `logis-domain.mjs`, `public/logis-modules.js` | Déclaration, priorités, assignation technicien, suivi coûts et statuts. |
| Scanner Smartphone (Android/iOS) & OCR Pièces d'identité | **Partiel** | `scanner-service.mjs`, `public/logis-scanner.js`, `public/scanner.html` | Appairage QR/PIN + parseurs MRZ ICAO 9303 (TD1/TD3) et texte CNI **opérationnels en local** ; l'extraction IA Vision directe depuis une photo exige une clé `GEMINI_API_KEY` fournie par l'utilisateur. |

---

## 3. Finances, Recouvrement & Comptabilité

| Module / Fonctionnalité | Statut | Fichiers principaux | Notes factuelles |
|---|---|---|---|
| Encaissements loyers, quittances & suivi des échéances | **Opérationnel** | `server.mjs`, `public/loyers.js`, `public/logis-reports.js` | Numérotation séquentielle, impression unitaire et par lot, codes de vérification anti-falsification. |
| Caisse quotidienne & clôture verrouillée | **Opérationnel** | `logis-domain.mjs`, `public/logis-modules.js` | Ouverture, suivi encaissements du jour, détection d'écarts et clôture. |
| Recouvrement & Ventilation FIFO des impayés | **Opérationnel** | `logis-domain.mjs`, `public/logis-modules.js` | Calcul par ancienneté, ventilation FIFO sur les échéances les plus anciennes, gestion du trop-perçu et promesses. |
| Rapprochement bancaire & Reversements propriétaires | **Opérationnel** | `finance.mjs`, `public/finance.js` | Contrôle d'unicité des références, reversement conditionné au rapprochement, snapshots figés. |
| Comptabilité SYSCOHADA, Dépenses & Rapports | **Opérationnel** | `accounting.mjs`, `accountancy.mjs`, `public/accounting.js`, `public/logis-reports.js` | Journal, grand livre, balance, compte de résultat, exports CSV/Excel et impressions A4/A5. |
| Paiements Mobile Money (Orange, MTN, Moov, Wave) | **Partiel** | `paystack.mjs`, `server.mjs` | Saisie manuelle des références + vérification serveur Paystack (XOF) et webhook HMAC-SHA256. **Pas d'intégration API directe** Orange Money / MTN MoMo / Wave / Moov. |
| LOGIS AI (Prévisions, Rentabilité & Simulateurs) | **Partiel** | `public/logis-modules.js` | Calculs déterministes locaux (prévisions trésorerie, rentabilité nette, simulateur frais d'entrée Loi 2019-576, simulateur reversement). Pas de moteur LLM conversationnel autonome connecté aux données. |

---

## 4. Portails, Offline, Sécurité & Administration SaaS

| Module / Fonctionnalité | Statut | Fichiers principaux | Notes factuelles |
|---|---|---|---|
| Authentification, MFA TOTP & RBAC (9 rôles) | **Opérationnel** | `auth.mjs`, `server.mjs`, `public/admin.js`, `public/login.js` | `scrypt`, cookies `HttpOnly; SameSite=Strict`, MFA RFC 6238, 9 rôles vérifiés côté serveur. |
| Multi-agences & Super Admin SaaS | **Opérationnel** | `platform-store.mjs`, `server.mjs`, `public/platform.js` | Bases SQLite isolées par agence, gestion plans (`essentiel`, `pro`, `entreprise`), abonnements et leads publics (`/api/signup`, `/api/contact`). |
| Sauvegardes chiffrées AES-256-GCM & Import CSV | **Opérationnel** | `backup.mjs`, `public/backup.js` | Export/restore `dry-run` et `replace`, intégrité SHA-256, chiffrement `scrypt` + AES-256-GCM, import CSV contacts/biens. |
| RGPD, Conformité & Journal d'audit | **Opérationnel** | `rgpd.mjs`, `conformite.mjs`, `public/rgpd.js`, `public/conformite.js`, `public/audit.js` | Registre traitements, droits personnes, suivi obligations, journalisation actions sensibles. |
| Portails Client (LOGIS Owner & LOGIS Tenant) | **Partiel** | `public/logis-portals.js` | Vues dédiées Propriétaire et Locataire accessibles **au sein de l'espace agence authentifié** (sélection d'un propriétaire/locataire). Pas encore de comptes de connexion externes autonomes pour propriétaires/locataires finaux. |
| Mode Offline PWA & Synchronisation Outbox | **Partiel** | `public/logis-offline.js`, `public/sw.js`, `public/manifest.webmanifest` | Cache snapshot IndexedDB + file d'attente Outbox idempotente implémentés côté client ; le Service Worker (`sw.js`) ne met volontairement pas l'app en cache complet (fallback page hors-ligne si rechargement total sans réseau). |
| Notifications automatiques SMS / WhatsApp / Email | **À développer** | — | Aucun connecteur SMTP, Twilio, Meta WhatsApp Business API ou passerelle SMS locale configuré côté serveur. |
| Adaptateur PostgreSQL multi-nœuds | **À développer** | — | L'ensemble du stockage repose exclusivement sur `node:sqlite`. |
| Installateur Windows (Inno Setup) & Packaging APK Android (Capacitor) | **À développer** | `desktop.mjs` (runner Node uniquement) | Aucun script `.iss`, `Dockerfile` ou projet `capacitor.config.*` / `android/` présent dans le dépôt. |
