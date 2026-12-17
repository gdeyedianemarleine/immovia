# Revue de Sécurité ImmoVia

Documentation technique de sécurité basée sur l'analyse du code source.

## 🛡️ Architecture de Sécurité

### Schéma de sécurité par niveaux

```
Internet
    ↓
[Vercel Edge] → CSP, Security Headers
    ↓
[API Handler] → Validation CORS, Rate Limiting
    ↓
[Auth Layer] → Session, MFA, MFA Recovery
    ↓
[Business Logic] → Validation métier, transactions
    ↓
[SQLite] → Données chiffrées via Vercel Blob
```

---

## 🔐 Authentification & Sessions

### Mécanisme d'authentification

** fichier source `auth.mjs` **

#### 1. Hachage des mots de passe
- Algorithme : scrypt (KDF)
- Coût : N=32768, r=8, p=3, maxmem=64MB
- Sel : 16 octets aléatoires
- Longueur mot de passe : 12-256 caractères

#### 2. Gestion des sessions
- Token : HMAC-SHA256, 32 octets
- Durée : 8 heures (`lifetime = 8*60*60`)
- Cookie : HttpOnly, SameSite=Strict, Secure (production)
- Stockage : Base SQLite sessions

#### 3. Double authentification (MFA)
- Protocole : TOTP RFC 6238
- Clé : AES-256-GCM chiffrée
- Durée code : 30 secondes
- Backup : Code de récupération (24 caractères)
- Validation : Code en temporel, synchronisation ±30s

### Exposition des fuites potentielles

| Risque | Mitigation | Niveau |
|--------|------------|--------|
| Force brute mot de passe | Limite 8 tentatives/minute, 50 IP/minute | ✅ |
| Session volée | 8h expiration, HttpOnly cookies | ✅ |
| Attaque par replay TOTP | Rejet des étapes déjà utilisés | ✅ |
| Mot de passe clair | jamais stocké | ✅ |

---

## 💳 Transactions Financières

### Validation des paiements (`finance.mjs`, `server.mjs`)

#### 1. Schéma de rapprochement
```
Paiement → Réconciliation → Reversement → Payout
```

#### 2. Contrôles de cohérence
- Le montant du justificatif doit correspondre au reçu
- Le reversement peut se faire uniquement après rapprochement
- Le net disponible doit couvrir le montant demandé
- Référence unique par mode de paiement

#### 3. Sécurité des données financières
- Snapshots conservés (lease, property, mandate, owner, tenant)
- Montants arrondis en centimes de FCFA (entier)
- Vérification Paystack : date correspondance stricte

---

## 🗃️ Protection des Données

### Chiffrement des données (`api/index.mjs`)

#### Schéma de chiffrement

```javascript
// Archive des fichiers SQLite
seal(files, key) {
  - Génération IV aléatoire 12 octets
  - Compression gzip
  - Chiffrement AES-256-GCM
  - Authentification TAG 16 octets
  - Taille max: 32MB
}
```

#### Fichiers chiffrés stockés
- `agency.sqlite` : Base principale
- `agency.sqlite.auth.sqlite` : Auth
- `agency.sqlite.agency-{id}.sqlite` : Par agence

#### Clés cryptographiques
- `VAULT_KEY` : Chiffrement données sensibles
- `MFA_KEY` : Chiffrement double authentification

---

## 🛡️ Headers HTTP de Sécurité

### Configuration Vite (`vercel.json:l7-l13`)

```json
{
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
  "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; ...",
  "Permissions-Policy": "geolocation=(), microphone=()",
  "Cache-Control": "no-store"
}
```

### Explications

| Header | Protection | Critique |
|--------|------------|----------|
| CSP | XSS, injection de scripts | 'unsafe-inline' nécessaire pour l'app MVP |
| Nosniff | MIME-sniffing | ✅ |
| Referrer-Policy | fuite d'URL | ✅ |
| Permissions-Policy | API géoloc/mic | ✅ |
| Cache-Control | Pas de cache | ✅ |

---

## ⚖️ Validation des Entrées

### Schémas de validation (`server.mjs:l108-l131`)

### Schémas par entité

| Entité | Champs | Validation |
|--------|--------|------------|
| contacts | name, role, phone, email, address, identity | Nom ≤150, email format, rôle enum |
| properties | name, type, address, city, rooms, area, rent, ownerId | Type enum, surfaces ≥0, loyer >0 |
| leases | propertyId, tenantId, start, end, rent, deposit, advance, dueDay | Date fin > début, dépôt ≤2x loyer |
| payments | leaseId, month, amount, date, method, reference | Mois dans période bail, montant >0 |

### Contrôles croisés (`server.mjs:l170-l209`)
- Propriétaire doit avoir rôle "Propriétaire"
- Locataire doit avoir rôle "Locataire"
- Dates de bail non chevauchantes
- Dépot + avance ≤ 2x loyer (hors commerciaux)

---

## 🗑️ Gestion des Suppressions

### Protections anti-suppression accidentelle

#### Bail (`server.mjs:l182-l195`)
- Verrouillage si paiements associés
- Vérification compatibilité modification
- Ne pas modifier si reçus existants

#### Propriété (`server.mjs:l197-l200`)
- Ne pas changer propriétaire si baux/mandats associés

#### Éléments d'inspection (`server.mjs:l316-l337`)
- Photo JPEG requise si fournie
- Validation magique JPEG (FF D8 FF ... FF D9)
- Taille max 120Ko par photo

---

## 🚫 Restrictions d'Accès

### Rôles utilisateurs (`auth.mjs:l26`)

| Rôle | permissions | Description |
|------|-------------|-------------|
| superadmin | Tous | Accès complet |
| manager | Tous | Accès agence |
| agent | Lectures/écriture limitées | Pas finance, pas admin |
| viewer | Lectures seulement | Vue uniquement |

### Restrictions par endpoint

| Endpoint | Restriction |
|----------|-------------|
| /api/auth/* | Public |
| /api/admin/* | superadmin seulement |
| /api/finance/* | manager seulement |
| /api/conformite/* | manager seulement |
| DELETE | agent/manager uniquement |

---

## 🧪 Tests de Sécurité Recommandés

### Scénarios à tester

#### 1. Authentification
- [ ] Connexion avec mot de passe < 12 chars
- [ ] Connexion avec code admin incorrect
- [ ] Timeout session après 8h
- [ ] MFA avec code expiré

#### 2. Transactions
- [ ] Paiement avec référence doublon
- [ ] Paiement futur (date > aujourd'hui)
- [ ] Montant > solde du mois
- [ ] Reversement sans rapprochement

#### 3. Cross-site scripting
- [ ] Email `<script>alert(1)</script>@test.com`
- [ ] Nom avec HTML injecté
- [ ] Notes avec JavaScript

#### 4. Injection SQL
- [ ] Les paramètres sont préparés ✓
- [ ] Pas de concaténation dynamique ✓

---

## 📋 Conformité RGPD/CNIL

### Points de conformité

| Exigence | Implémentation | Statut |
|----------|----------------|--------|
| Consentement | Formulaire inscription | ✅ |
| Droit d'accès | Export données via admin | ✅ |
| Droit à l'effacement | Suppression comptes | ✅ |
| Sécurité des données | Chiffrement AES-256 | ✅ |
| Minimisation | Seulement données nécessaires | ✅ |
| Durée de conservation | Non définie - à configurer | ⚠️ |

### Données collectées

#### Contacts
- Nom, téléphone, email, adresse, pièce d'identité

#### Biens
- Nom, type, adresse, surfaces, superficie, loyer

#### Baux
- Période, montant, garanties, échéance

#### Paiements
- Date, montant, mode, référence, reçu

#### États des lieux
- Photos, items, états, notes

---

## 🚨 Incidents & Alertes

### Journalisation (`auth.mjs:l80`, `server.mjs:l263`)

Types d'événements journalisés :
- Connexion / Déconnexion
- Échec connexion
- Création compte
- Modification rôle
- MFA activée/désactivée
- Paiements

### Alertes automatiques

| Événement | Action |
|-----------|--------|
| > 50 échecs IP en 1 min | Rate limiting |
| > 8 échecs login/mois | Alerte admin |
| Tentative d'accès finance par agent | Journal détaillé |
| Paiement non vérifié | Notification |

---

## 🔒 Checklist Sécurité Production

- [ ] Mots de passe par défaut remplacés
- [ ] MFA activé pour admin
- [ ] Clés de chiffrement générées
- [ ] CSP Review (unsafe-inline nécessaire ?)
- [ ] Tests penTest effectués
- [ ] Politique de mots de passe définie
- [ ] Procédure backup documentée
- [ ] Clés de récupération stockées en sécurité
- [ ] Journal des accès revu
- [ ] HTTPS forcé (Vercel Edge)

---

## 📞 Contacts Sécurité

- **Responsable sécurité** : À définir
- **Découverte vulnérabilités** : À définir
- **Urgences** : À définir

---

*Revue effectuée : Décembre 2026*
*Prochaine revue : Décembre 2027*