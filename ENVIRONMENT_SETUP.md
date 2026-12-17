# Guide d'Configuration Environnement

## 📋 Variables d'Environnement Requises

### Variables Obligatoires pour Production

Ces variables doivent être configurées dans Vercel Dashboard > Settings > Environment Variables

#### Authentification

| Variable | Format | Exemple | Description |
|------------|--------|---------|-------------|
| `ADMIN_LOGIN` | email | `admin@immovia.ci` | Identifiant du super-admin |
| `ADMIN_PASSWORD` | 12-256 chars | `MonSuperMotDePasse123!` | Mot de passe admin (MINUSCULE) |
| `ADMIN_CODE` | 8-256 chars | `CODE-ADMIN-2026` | Code de récupération admin |

#### Sécurité

| Variable | Format | Génération | Description |
|----------|--------|------------|-------------|
| `MFA_KEY` | 64 hex chars | `openssl rand -hex 32` | Clé chiffrement MFA (double authentification) |
| `VAULT_KEY` | 64 hex chars | `openssl rand -hex 32` | Clé chiffrement données sensibles |
| `NODE_ENV` | `production` | - | Mode production Vercel |

#### Paiements (Optionnel)

| Variable | Format | Exemple | Description |
|----------|--------|---------|-------------|
| `PAYSTACK_SECRET_KEY` | clé API | `sk_live_xxx` | Clé secrète Paystack |
| `PAYSTACK_SECRET_KEY_{id}` | clé API | `sk_live_xxx` | Clés par agence |

---

## 🔧 Génération des Clés Secrètes

### Générer une clé MFA ou Vault

```bash
# Bash
openssl rand -hex 32

# Node.js
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# PowerShell
Get-Random -Maximum 340282366920938463463374607431768211455 | ForEach-Object { $_.ToString('X') }
```

### Exemple de sortie

```
a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2
```

---

## 🚀 Déploiement Vercel

### 1. Configuration initiale

```bash
# Installer Vercel CLI
npm install -g vercel

# Se connecter
vercel login

# Déployer en mode production
vercel --prod
```

### 2. Variables d'environnement dans Vercel

Accédez à votre projet Vercel > Settings > Environment Variables

| Environment | Variable | Value | Target |
|-------------|----------|-------|--------|
| Production | ADMIN_LOGIN | admin@votre-domaine.com | Server |
| Production | ADMIN_PASSWORD | MotDePasseUltraSecurise123 | Server |
| Production | ADMIN_CODE | CODE-ADMIN-UNIQUE-2026 | Server |
| Production | MFA_KEY | <clé_hex_de_64_caractères> | Server |
| Production | VAULT_KEY | <clé_hex_de_64_caractères> | Server |
| Production | PAYSTACK_SECRET_KEY | sk_live_xxx | Server |

### 3. Vérifier le déploiement

```bash
# Vérifier l'accès
curl -I https://immovia.vercel.app

# Vérifier les en-têtes de sécurité
curl -I https://immovia.vercel.app/api/auth/me
```

---

## 🧪 Test de Configuration

### 1. Vérifier l'administration

1. Accéder à `https://immovia.vercel.app`
2. Cliquer sur "Créer un compte"
3. Utiliser les identifiants admin :
   - Login : valeur de `ADMIN_LOGIN`
   - Mot de passe : valeur de `ADMIN_PASSWORD`
   - Code : valeur de `ADMIN_CODE`

### 2. Vérifier la double authentification

1. Activer MFA dans les paramètres user
2. Scanner le QR code avec Google Authenticator
3. Vérifier la connexion avec le code TOTP

---

## 🔐 Gestion des Secrets

### Ne JAMAIS faire :

- ❌ Commiter les secrets dans le dépôt git
- ❌ Partager les clés par email ou messagerie
- ❌ Utiliser des mots de passe faibles
- ❌ Conserver les secrets dans les fichiers de configuration

### Bonnes pratiques :

- ✅ Utiliser Vercel Environment Variables
- ✅ Changer les mots de passe par défaut immédiatement
- ✅ Conserver une copie sécurisée des clés (vault)
- ✅ Faire tourner les clés annuellement
- ✅ Utiliser des mots de passe uniques de 16+ caractères

---

## 🆘 Résolution des Problèmes

### Erreur: "Configuration privée incomplète"

**Cause** : Variables d'environnement manquantes

**Solution** :
1. Vérifier `NODE_ENV=production`
2. Vérifier `VAULT_KEY` et `MFA_KEY` sont définis
3. Redéployer le projet

### Erreur: "Remplacez les secrets de démonstration"

**Cause** : Mot de passe admin par défaut encore utilisé

**Solution** :
1. Modifier `ADMIN_PASSWORD` dans les variables d'environnement
2. Ne pas utiliser `ImmoVia!2026`
3. Redéployer

### Erreur: "Base incompatible avec le mode de lancement"

**Cause** : Base créée en mode développement, tentative de production

**Solution** :
1. Supprimer les fichiers SQLite existants
2. Redémarrer l'application (créera une nouvelle base)

---

## 📞 Support

Pour toute question concernant la configuration :
- Documentation : PRODUCTION_CHECKLIST.md
- Contacter : À définir