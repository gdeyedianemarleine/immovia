# Audit de Sécurité Factuel (`SECURITY_AUDIT`)

> **Date de l'audit** : Décembre 2026  
> **Périmètre analysé** : `server.mjs`, `auth.mjs`, `backup.mjs`, `paystack.mjs`, `scanner-service.mjs`, `api/index.mjs`, `vercel.json`, `public/sw.js`.

---

## 1. Contrôles de sécurité vérifiés dans le code source

| Domaine | Contrôle implémenté | Preuve dans le code | État |
|---|---|---|---|
| **Hachage mots de passe** | KDF **`scrypt`** (`N=32768, r=8, p=3, maxmem=64 Mo`), sel aléatoire 16 octets, longueur imposée 12–256 caractères, comparaison en temps constant (`timingSafeEqual`). | `auth.mjs` (`hashPassword`, `same`) | **Conforme** |
| **Sessions & Cookies** | Jetons hachés SHA-256 en SQLite, expiration stricte 8 h, cookie **`HttpOnly; SameSite=Strict`**, préfixe **`__Host-immovia`** + flag **`Secure`** en production. | `auth.mjs` (`cookieName`, `cookie`, `lifetime`) | **Conforme** |
| **MFA (2FA)** | **TOTP RFC 6238** (fenêtre 30 s, protection anti-replay par mémorisation du pas utilisé), secrets chiffrés **AES-256-GCM** avec `MFA_KEY`, codes de récupération. | `auth.mjs` | **Conforme** |
| **RBAC serveur** | Matrice de **9 rôles** (`superadmin`, `manager`, `agent`, `viewer`, `comptable`, `caisse`, `juriste`, `foncier`, `inspecteur`) vérifiée côté serveur sur chaque route (`can(kind, perm, user)`), plus vérification de cohérence `X-User-Id`. | `server.mjs` (`rolePermissions`, `can`) | **Conforme** |
| **Protection CSRF & Origin** | Sur toute requête non-GET : vérification stricte de `Origin` (`host` identique), rejet de `Sec-Fetch-Site: cross-site / same-site` et exigence `Content-Type: application/json`. | `server.mjs` (lignes 652–657) | **Conforme** |
| **Headers HTTP de sécurité** | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin`, `Cache-Control: no-store`, `Permissions-Policy: camera=(self), geolocation=(), microphone=()`. | `server.mjs` (lignes 596–601) et `vercel.json` | **Conforme** |
| **Content-Security-Policy (CSP)** | `default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'` — **aucun domaine CDN externe autorisé**. | `server.mjs` (ligne 601), `vercel.json` | **Partiel** (`'unsafe-inline'` encore présent) |
| **Chiffrement des sauvegardes** | Archives exportées chiffrables par **`scrypt` + gzip + AES-256-GCM** (`immovia-encrypted-backup-v1`) avec tag d'authentification 16 octets, checksum SHA-256 et plafond anti-zip-bomb (64 Mo). | `backup.mjs` (`sealEncrypted`, `openEncrypted`) | **Conforme** |
| **Chiffrement Cloud (Vercel Blob)** | Bases SQLite scellées en **AES-256-GCM** avec `VAULT_KEY`, droits fichiers temporaires `0600` et nettoyage garanti dans `finally`. | `api/index.mjs` (`seal`, `open`) | **Conforme** |
| **Protection contre les secrets démo en prod** | En mode `NODE_ENV=production`, le démarrage **refuse** les identifiants de démonstration (`ImmoVia!2026`, `IMMO-DEMO-2026`) et impose que `ADMIN_PASSWORD !== ADMIN_CODE`. | `auth.mjs` (lignes 86–89) | **Conforme** |
| **Webhooks Paystack** | Vérification de signature **HMAC-SHA256** (`x-paystack-signature`) sur le corps brut avec `timingSafeEqual`. | `server.mjs` (lignes 618–627) | **Conforme** |
| **Anti-injection SQL & Traversal** | Requêtes SQL paramétrées (`db.prepare(...).get/run/all`) ; filtrage strict regex + rejet `..` + liste blanche d'extensions sur `serveFile`. | `server.mjs` (ligne 56), `auth.mjs` | **Conforme** |
| **Permissions système & uploads** | `process.umask(0o077)` au démarrage ; plafonds de taille HTTP (128 Ko standard, 6 Mo inspections/scanner, 8 Mo backup) ; validation format image/JPEG. | `server.mjs` (lignes 26, 33, 723) | **Conforme** |

---

## 2. Points d'attention & Risques résiduels identifiés

1. **`'unsafe-inline'` dans la CSP (`script-src` / `style-src`)** :
   - Les vues frontend utilisent des attributs HTML `onclick="..."`. En cas d'oubli d'échappement `esc()` dans une vue, la CSP ne bloquera pas l'exécution d'un script injecté.
2. **Stockage de la clé API Gemini personnalisée (`customApiKey`)** :
   - Dans `scanner-service.mjs`, la clé API éventuellement saisie par un responsable d'agence est masquée dans les réponses GET (`publicScannerConfig`), mais stockée dans la configuration SQLite de l'agence sans chiffrement applicatif dédié (contrairement aux secrets TOTP chiffrés avec `MFA_KEY`).
3. **Rate limiting en mémoire sur les endpoints publics (`/api/contact`, `/api/signup`)** :
   - La limitation `publicHits` (15 req/min/IP) est stockée dans une `Map` en mémoire vive : elle est réinitialisée à chaque redémarrage serveur et non partagée entre instances serverless.
4. **Absence d'en-tête `Strict-Transport-Security` (HSTS) dans `server.mjs` / `vercel.json`** :
   - En auto-hébergement (VPS / Docker), HSTS devra être configuré au niveau du reverse proxy TLS ou ajouté lorsque HTTPS est actif.
5. **Appairage mobile scanner (`/api/scanner/pair/:code/upload`)** :
   - L'endpoint est volontairement accessible sans cookie de session (authentifié par token aléatoire / PIN temporaire à durée de vie limitée 3–60 min). Il convient d'ajouter un rate limiting spécifique sur la résolution par PIN court pour prévenir toute tentative de devinette sur réseau local/public.

---

## 3. Recommandations de durcissement avant lancement commercial

### Priorité Haute (avant mise en production commerciale)
- [ ] **Supprimer `'unsafe-inline'` de `script-src`** en migrant les handlers `onclick="..."` vers une délégation d'événements JS (`addEventListener` + attributs `data-action`).
- [ ] **Chiffrer `customApiKey` (scanner)** au repos avec la même mécanique AES-256-GCM (`MFA_KEY` / `VAULT_KEY`) que les secrets TOTP.
- [ ] **Ajouter un rate limiting dédié** sur `/api/scanner/pair/*` et persister le rate limiting des routes publiques (`/api/signup`, `/api/contact`) en SQLite (comme `limits` dans `auth.mjs`).
- [ ] **Forcer HTTPS + HSTS** (`Strict-Transport-Security: max-age=31536000; includeSubDomains`) sur le reverse proxy de production et sur `vercel.json`.
- [ ] **Vérifier l'absence de données/artefacts locaux** (`data.sqlite*`, `server.log`, `nul`) dans les builds de distribution.

### Priorité Moyenne (post-lancement / montée en charge)
- [ ] **Automatiser la rotation et l'archivage hors-site** des sauvegardes chiffrées avec tests de restauration périodiques.
- [ ] **Définir une politique de rétention des données (RGPD)** avec purge/anonymisation automatique des anciens journaux et dossiers clos.
- [ ] **Réaliser un test d'intrusion applicatif (OWASP ASVS Niveau 2)** couvrant notamment l'isolation multi-agences, le flux MFA et l'upload de pièces d'identité.
