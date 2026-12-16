# ImmoVia — prérequis de lancement Côte d’Ivoire

Cette checklist rassemble des constats techniques et des décisions à valider. Elle n’est ni un avis juridique ou fiscal, ni une certification comptable, réglementaire ou de sécurité.

## Périmètre confirmé

- Lancement initial : Côte d’Ivoire, dans l’espace UEMOA.
- ImmoVia enregistre et rapproche des paiements effectués hors plateforme ; il ne conserve ni ne reverse les fonds des propriétaires.
- Paystack est utilisé pour vérifier une transaction XOF déjà effectuée, pas pour débiter ou conserver des fonds dans l’application.

## Mesures techniques réalisées dans ce changement

- MFA désormais obligatoire pour le compte **Super Admin** avant l’accès aux données et fonctions privilégiées ; la désactivation depuis ce compte est bloquée. Un code de secours permet la réinscription, qui reste imposée avant le retour aux données.
- Snapshots Blob privés quotidiens, rétention de 30 jours, route Cron authentifiée par `CRON_SECRET`, contrôle d’intégrité cryptographique et purge des archives échues.
- Tests couvrant MFA sans facteur puis avec facteur, accès privilégié refusé/autorisé, archive isolée et intégrité SQLite, authentification/idempotence du Cron, rétention et vérification Paystack.

## Décisions et validations bloquantes avant commercialisation

### Protection des données et contrats

- Faire confirmer par un conseil ivoirien les formalités applicables au titre de la loi ivoirienne n° 2013-450 du 19 juin 2013 (déclarations/autorisations, droits des personnes, données sensibles et mesures de sécurité) et les rôles respectifs d’ImmoVia et des agences.
- Vérifier formellement les transferts et sous-traitants : la configuration Vercel consultée annonce la région `cdg1` (Paris), mais elle ne permet pas d’établir à elle seule tous les lieux de traitement, sauvegarde et journalisation. Obtenir les garanties et formalités requises auprès de l’ARTCI et du conseil avant d’utiliser des données réelles.
- Rédiger et faire valider la notice de confidentialité, les conditions d’utilisation, les clauses agence/sous-traitant, le traitement des demandes d’accès/rectification/export/suppression et la procédure de violation de données.
- Définir une durée de conservation par catégorie (contacts, pièces/photos, dossiers locatifs, paiements, comptes, journaux). La rétention de sauvegarde de 30 jours implique qu’une suppression reste récupérable jusqu’à l’expiration du snapshot correspondant.
- Les données peuvent inclure identité, coordonnées, adresses, contrats, montants, références de paiement, notes libres et photos d’intérieur. Limiter les informations saisies aux besoins définis ; les champs libres et photos peuvent révéler des données non prévues.

### Fiscalité et comptabilité

- Faire valider par un expert-comptable/fiscaliste ivoirien les plans tarifaires, commissions, taxes, dates de fait générateur, pièces justificatives, règles d’arrondi et traitement des remboursements.
- Le relevé et les événements enregistrés dans ImmoVia ne constituent pas un grand livre SYSCOHADA équilibré, un relevé bancaire ni une preuve de reversement. Valider les écritures, comptes de passage, rapprochements, clôtures et pièces avant de les utiliser comme comptabilité statutaire.
- Confirmer auprès de la DGI et du conseil l’application de la Facture Normalisée Électronique (FNE) aux factures émises par ImmoVia et par les agences. Les reçus ImmoVia ne doivent pas être présentés comme des factures FNE ou comme une certification fiscale sans validation/interfaçage requis.
- Distinguer clairement dans les contrats et l’interface le reçu interne, la transaction effectivement confirmée par Paystack et le paiement hors plateforme saisi par un utilisateur.

### Paiements et réglementation

- Faire confirmer par le conseil et Paystack les conditions contractuelles d’utilisation, la preuve attendue pour rattacher chaque transaction au bon locataire/bail, la gestion des contestations et le rôle réglementaire d’ImmoVia. La vérification d’une transaction réussie ne démontre pas à elle seule l’identité du payeur ni le rapprochement au bon bail.
- Si ImmoVia commence à initier, recevoir, conserver ou reverser des fonds, arrêter le lancement de cette fonctionnalité jusqu’à une analyse de l’Instruction BCEAO n° 001-01-2024 et des agréments/partenariats applicables.

### Sécurité et continuité

- Vérifier les secrets de production (ADMIN_LOGIN, ADMIN_PASSWORD, ADMIN_CODE, MFA_KEY, VAULT_KEY, CRON_SECRET, Blob et Paystack) dans les variables Vercel ; remplacer tout secret de démonstration et tester la récupération administrateur hors production.
- Après déploiement autorisé, constater une première exécution Cron réussie et surveiller quotidiennement les exécutions. Ne pas considérer le RPO de 24 h comme atteint si le job échoue ou n’est pas supervisé.
- Réaliser une restauration depuis un vrai snapshot dans un projet/Blob isolés. Les tests actuels valident un fixture synthétique, pas les données du Blob de production. Définir un RTO et une procédure de restauration, en tenant compte des sessions et facteurs MFA inclus dans l’archive.
- Faire une revue d’accès par rôle et tester avec comptes de chaque rôle et plusieurs agences ; la revue statique relève une lecture trop large de certaines données personnelles et de paiement pour les rôles agent/lecteur. Les accès inter-agences restent à revalider en test dédié.
- Valider la sécurité et le rapprochement des paiements entre référence Paystack, payeur, bail et reçu ; le code vérifie le succès, le domaine, la devise, le montant et la date, mais n’établit pas à lui seul l’identité du payeur ni son rattachement au bail.

## Sources officielles à consulter avec les conseils

- ARTCI : loi n° 2013-450 relative à la protection des données à caractère personnel et formalités de transfert.
- ARTCI : loi n° 2013-546 relative aux transactions électroniques.
- OHADA : AUDCIF et SYSCOHADA révisé.
- BCEAO : Instruction n° 001-01-2024 relative aux services de paiement dans l’UMOA.
- DGI Côte d’Ivoire : régime et interfaçage FNE en vigueur.

Les versions applicables, textes d’exécution, décisions récentes et formalités précises doivent être confirmés par les autorités et professionnels compétents avant mise en production.
