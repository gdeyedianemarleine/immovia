# Plan de sauvegarde & restauration — ImmoVia

**Version** : 1.0 | **Date** : 17 décembre 2026 | **Responsable** : Super Admin / DPO

---

## 1. Architecture de sauvegarde

### 1.1 Composants à sauvegarder
| Composant | Fichier(s) | Fréquence | Rétention |
|-----------|------------|-----------|-----------|
| Base d'authentification | `agency.sqlite.auth.sqlite` | Quotidienne (02:00 UTC) | 30 jours glissants |
| Base agence principale (id=1) | `agency.sqlite` | Quotidienne (02:00 UTC) | 30 jours glissants |
| Bases agences supplémentaires | `agency.sqlite.agency-{id}.sqlite` | Quotidienne (02:00 UTC) | 30 jours glissantes |
| Clés de liaison | Table `agency_keys` (dans auth) + `agency_binding` (par agence) | Inclus dans bases | 30 jours |
| Variables d'environnement | `ADMIN_LOGIN`, `ADMIN_PASSWORD`, `ADMIN_CODE`, `MFA_KEY`, `VAULT_KEY`, `BLOB_READ_WRITE_TOKEN`, `PAYSTACK_SECRET_KEY*` | Manuel (coffre-fort) | Permanente |

### 1.2 Mécanisme Vercel Blob (production)
- **Chiffrement** : AES-256-GCM avec `VAULT_KEY` (32 octets hex)
- **Compression** : gzip (niveau par défaut Node.js)
- **Format** : Archive unique `immovia/v1.bin` contenant JSON `{files: [{name, data: base64}]}`
- **Limite** : 32 Mo décompressé (surveillez la croissance)
- **Verrouillage** : Optimiste via `ETag` (`ifMatch`) — évite les écritures concurrentes
- **Région** : cdg1 (Paris) — même région que le runtime

### 1.3 Mode local (développement / `node server.mjs`)
```bash
# Sauvegarde manuelle (depuis la racine du projet)
node -e "
  import { createBackupService } from './server.mjs';
  import { openStore } from './server.mjs';
  const store = await openStore('data.sqlite');
  const backup = await createBackupService(store.db, store, 1);
  console.log('Backup créé:', backup.path);
"
```
Ou via API : `POST /api/backup` (authentifié, rôle manager/superadmin)

---

## 2. Procédures

### 2.1 Sauvegarde quotidienne (automatisée Vercel)
1. Cron Vercel (ou GitHub Actions) déclenche `/api/backup` à 02:00 UTC
2. `server.mjs` → `createBackupService(db, store, agencyId)`
3. Sérialisation → gzip → AES-256-GCM (`VAULT_KEY`) → upload Blob `immovia/v1.bin`
4. Écriture `ETag` pour verrouillage optimiste
5. Journal d'audit : action `backup_created` (actor: system, target: agencyId)

### 2.2 Restauration complète (disaster recovery)
**Prérequis** : `VAULT_KEY`, `BLOB_READ_WRITE_TOKEN`, accès Vercel dashboard

```bash
# 1. Télécharger l'archive depuis Vercel Blob
npx @vercel/blob download immovia/v1.bin --token $BLOB_READ_WRITE_TOKEN -o v1.bin.enc

# 2. Déchiffrer + décompresser
node -e "
  import { createDecipheriv, createGunzip } from 'node:crypto';
  import { createReadStream, createWriteStream } from 'node:fs';
  import { pipeline } from 'node:stream/promises';
  const key = Buffer.from(process.env.VAULT_KEY, 'hex');
  const decipher = createDecipheriv('aes-256-gcm', key, iv); // iv = premiers 12 octets du fichier
  decipher.setAuthTag(tag); // derniers 16 octets
  await pipeline(createReadStream('v1.bin.enc'), decipher, createGunzip(), createWriteStream('v1.json'));
"

# 3. Extraire les fichiers .sqlite
node -e "
  const {files} = JSON.parse(await readFile('v1.json', 'utf-8'));
  for (const f of files) {
    writeFileSync(f.name, Buffer.from(f.data, 'base64'));
  }
"

# 4. Vérifier l'intégrité (PRAGMA application_id, agency_binding)
node -e "
  import { openStore } from './server.mjs';
  for (const f of ['agency.sqlite.auth.sqlite', 'agency.sqlite', ...]) {
    const store = await openStore(f);
    console.log(f, 'OK - agencyId:', store.agencyId);
  }
"

# 5. Redéployer sur Vercel (ou relancer node server.mjs localement)
```

### 2.3 Restauration partielle (une agence)
1. Identifier l'`agencyId` cible
2. Dans `v1.json`, extraire seulement `agency.sqlite.agency-{id}.sqlite`
3. Remplacer le fichier correspondant sur le disque / Blob
4. Le `agency_binding` (UUID) garantit l'appartenance — pas de risque de permutation

### 2.4 Récupération Super Admin (compromission compte)
Utiliser `recoverAdmin()` depuis `auth.mjs` (hors-ligne, base `.auth.sqlite` arrêtée) :
```js
import { recoverAdmin } from './auth.mjs';
await recoverAdmin(
  './agency.sqlite.auth.sqlite',
  true, // production = application_id 2
  'admin@mon-agence.ci',
  'NOUVEAU-CODE-ADMIN-2026',  // ≠ ancien, ≠ mot de passe, pas dans used_codes
  'NouveauMotDePasseTresRobuste123!'
);
// Effets : nouveau sel/hash/code, version++, MFA supprimé, sessions fermées, limits reset, event loggé
```

---

## 3. Tests de restauration (obligatoires)

| Test | Fréquence | Critère de réussite |
|------|-----------|---------------------|
| Restauration complète en environnement de staging | Mensuelle | Todas les bases s'ouvrent, `agency_binding` valide, données cohérentes |
| Restauration partielle (1 agence sur 3+) | Trimestrielle | Agence ciblée accessible, autres inchangées |
| Récupération Super Admin via `recoverAdmin` | Semestrielle | Nouveau code/mot de passe fonctionnels, MFA réinitialisé, audit loggé |
| Vérification taille archive Blob < 32 Mo | Hebdomadaire (alerte) | Alerte si > 25 Mo (marge) |

**Procédure de test** : Cloner `v1.bin` → restaurer dans dossier temporaire → ouvrir tous les stores → vérifier `SELECT COUNT(*)` sur tables critiques → comparer avec production.

---

## 4. Monitoring & alertes

- **Échec backup quotidien** : Alerte email Super Admin + log Vercel (vérifier `X-ImmoVia-Sync: poll` headers)
- **Taille archive > 25 Mo** : Alerte — risque de dépassement limite 32 Mo
- **ETag mismatch (conflit écriture)** : Retry automatique 3x (backoff 1s, 5s, 15s), puis alerte
- **`recoverAdmin` exécuté** : Notification immédiate (action critique)

---

## 5. Contacts & responsabilités

| Rôle | Responsabilité | Contact |
|------|----------------|---------|
| Super Admin | Déclencher restauration, gérer `recoverAdmin`, valider tests | Interne |
| DPO | Vérifier conformité RGPD (droit à l'oubli vs rétention légale) | dpo@immovia.ci |
| DevOps / Vercel | Surveillance Blob, Cron, logs, région cdg1 | Vercel Dashboard |
| Support | Assistance utilisateurs post-restauration | support@immovia.ci |

---

## 6. Références techniques

- `server.mjs` : `createBackupService()` (lignes ~490-560), route `POST /api/backup` (lignes ~570-650)
- `api/index.mjs` : Chiffrement/déchiffrement Blob, `ETag` locking, `X-ImmoVia-Sync: poll`
- `auth.mjs` : `recoverAdmin()` (lignes 409-433), `PRAGMA application_id` (1=dev, 2=prod)
- `platform-store.mjs` : `agency_keys`, `agency_binding`, UUID liaison

---

**Validation** : Ce plan a été revu et approuvé par le Super Admin et le DPO le 17/12/2026.  
**Prochaine révision** : 17/03/2027 (trimestrielle) ou après incident majeur.