# Sauvegardes et reprise ImmoVia

## Politique retenue

- **Fréquence :** snapshot quotidien à **02:00 UTC** par Vercel Cron, soit 02:00 à Abidjan.
- **Rétention :** 30 snapshots quotidiens, identifiés en UTC sous `immovia/backups/YYYY-MM-DD.bin`. Les archives expirées sont supprimées par la même tâche.
- **Stockage :** Vercel Blob privé. Le snapshot reprend l’archive applicative `immovia/v1.bin`, déjà chiffrée et authentifiée par AES-256-GCM.
- **RPO cible :** au plus 24 h **si chaque exécution planifiée réussit**. Une exécution manquée peut dépasser cette cible ; ce n’est pas une garantie de disponibilité.
- **RTO :** non défini. Il doit être approuvé avec l’exploitant avant toute promesse de reprise client.

Les suppressions effectuées dans l’application peuvent rester présentes dans une sauvegarde jusqu’à son expiration, pendant au plus 30 jours selon le calendrier UTC. La politique de sauvegarde ne remplace pas une politique de conservation légale pour les données de production.

## Fonctionnement et contrôles

La route planifiée `/api/internal/backup` accepte uniquement GET et exige `Authorization: Bearer <CRON_SECRET>`. Elle lit l’archive courante, vérifie son authenticité et sa structure avant de la copier. Une seule archive est créée par date UTC ; les exécutions répétées sont idempotentes. La purge ne vise que les chemins de sauvegarde datés sous le préfixe `immovia/backups/`.

`CRON_SECRET`, `VAULT_KEY`, `MFA_KEY` et `BLOB_READ_WRITE_TOKEN` sont des secrets distincts gérés dans l’environnement Vercel ; ne pas les écrire dans le dépôt, un ticket ou un journal. **La perte ou rotation non planifiée de `VAULT_KEY` rend les archives indéchiffrables.** Toute rotation doit inclure une stratégie de migration et de conservation sécurisée de l’ancienne clé pour les archives encore retenues.

Après déploiement, l’exploitant doit vérifier chaque jour l’état de l’exécution Cron et les journaux de fonction, sans y exposer de contenu client. Une réponse 503 ou une absence de snapshot doit déclencher une investigation ; ne pas désactiver la vérification d’intégrité ni écraser l’archive courante pour faire disparaître une erreur.

## Restauration contrôlée

Le test automatisé `backup-api.test.mjs` chiffre des bases SQLite de test, ouvre l’archive dans un répertoire temporaire isolé, puis contrôle chaque base avec `PRAGMA integrity_check`. Il vérifie aussi l’authentification du Cron, la création idempotente et la purge. **Ce test utilise un stockage simulé et des données synthétiques : il ne prouve pas encore une restauration depuis le Blob de production.** Aucun accès ni changement de données de production n’a été effectué.

Avant la commercialisation, réaliser et consigner une répétition depuis un snapshot réel dans un projet Vercel et un Blob **isolés**, avec des opérateurs autorisés et la clé fournie uniquement par l’environnement sécurisé. Ne pas restaurer directement en production sans approbation explicite.

Une archive contient aussi `agency.sqlite.auth.sqlite` : comptes, empreintes de mots de passe, facteurs MFA et sessions historiques. **Restaurer cette base telle quelle peut rétablir des sessions ou états de compte révoqués après la date du snapshot.** Toute reprise doit être précédée d’un gel des écritures et de la préservation de l’état actuel, puis faire l’objet d’une revue de l’authentification, d’une révocation des sessions et d’une vérification des administrateurs, des références Paystack et des opérations financières. La procédure opérationnelle de restauration en production reste à concevoir et valider hors production.
