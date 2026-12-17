# Guide Utilisateur ImmoVia

**Version documentée :** `0.5.0` (Côte d’Ivoire · FCFA · OHADA / ARTCI)  
**Fuseau horaire de référence :** Heure d’Abidjan (UTC / GMT)

ImmoVia est une application web progressive (PWA) de gestion locative et foncière conçue pour les agences immobilières en Côte d’Ivoire. Ce guide décrit pas à pas l’utilisation des fonctionnalités réellement disponibles dans l’application, ainsi que les limites et modules non encore activés dans la version `0.5.0`.

---

## 1. Prise en main & configuration initiale

### 1.1 Connexion à votre espace

Il n’existe pas d’inscription libre en ligne : tous les comptes sont créés et gérés par le **Super Admin** de la plateforme.

Pour vous connecter :
1. Ouvrez l’adresse HTTPS de votre espace ImmoVia.
2. Saisissez les trois informations transmises séparément par le Super Admin :
   - **Identifiant** (3 à 100 caractères alphanumériques sans accent, ou `._@+-`, insensible à la casse) ;
   - **Code d’accès** personnel (sensible aux majuscules/minuscules) ;
   - **Mot de passe** (12 caractères minimum, sensible à la casse).
3. Si vous avez activé la **double authentification (MFA)**, dépliez la section **Double authentification** et saisissez le code temporaire à 6 chiffres fourni par votre application d’authentification (ou votre code de secours à usage unique).
4. Cliquez sur **Se connecter**. La session reste active pendant **8 heures**.

> **Mode démonstration :** En environnement de démonstration (`NODE_ENV !== 'production'`), deux boutons d’accès rapide apparaissent sur l’écran de connexion : **Agence** (`agence` / `AGENCE-DEMO-2026` / `EssaiAgence!2026`, profil Responsable) et **Super Admin** (`admin` / `IMMO-DEMO-2026` / `ImmoVia!2026`).

### 1.2 Paramètres de l’agence & barèmes

Avant d’émettre votre premier reçu de loyer, configurez les coordonnées de votre agence :
1. Dans le menu latéral, cliquez sur le nom de votre agence en haut ou sur **Paramètres** (accessible également depuis votre menu de profil).
2. Renseignez les champs obligatoires dans la section **Votre agence** :
   - **Nom de l’agence**
   - **Adresse**
   - **Téléphone** *(obligatoire avant tout encaissement côté serveur)*
   - **Adresse e-mail**
   - **Agent responsable**
   - **Numéro d’agrément** *(facultatif, affiché sur les quittances et mandats)*
3. Dans la section **Montants et échéances** (barèmes), définissez vos valeurs par défaut qui prérempliront les nouveaux biens, baux, mandats et lots :
   - **Loyer mensuel proposé (FCFA)** (facultatif) ;
   - **Jour d’échéance** (entre le `1` et le `28`, défaut `5`) ;
   - **Dépôt de garantie (mois)** (entre `0` et `2` mois pour l’habitation, jusqu’à 2 décimales) ;
   - **Avance de loyer (mois)** (entre `0` et `2` mois pour l’habitation, jusqu’à 2 décimales) ;
   - **Commission de gestion (%)** (entre `0` et `100` %, jusqu’à 2 décimales) ;
   - **Prix des terrains (FCFA/m²)** (facultatif).
   Un aperçu en temps réel (**Simulation**) calcule automatiquement le dépôt, l’avance et la commission mensuelle dès qu’un loyer de référence est saisi.
4. Cliquez sur **Enregistrer**.

> **Important :** La modification des barèmes n’affecte jamais rétroactivement les contrats ni les reçus déjà enregistrés. Seuls les rôles **Responsable** et **Super Admin** peuvent modifier les paramètres de l’agence.

### 1.3 Sécurité du compte & Double authentification (MFA)

Chaque utilisateur peut activer la double authentification TOTP (RFC 6238, codes à 6 chiffres renouvelés toutes les 30 secondes, compatible Google Authenticator, Authy, FreeOTP, etc.) :
1. Cliquez sur votre nom en haut à droite pour ouvrir **Mon compte**.
2. Cliquez sur **Double authentification**.
3. Saisissez votre **mot de passe actuel**, puis cliquez sur **Configurer l’application**.
4. Dans votre application d’authentification, ajoutez manuellement un compte **TOTP (30 secondes, SHA-1)** avec la **clé secrète** affichée (aucun QR code n’est généré : la clé Base32 est à copier/saisir manuellement sous 10 minutes).
5. Saisissez le code à 6 chiffres généré par l’application et cliquez sur **Confirmer l’activation**.
6. **Conservez impérativement le code de secours à usage unique** affiché une seule fois : il permet de désactiver la MFA lors d’une connexion si vous perdez votre téléphone. Toutes vos autres sessions actives sont fermées automatiquement.

Pour désactiver la MFA, ouvrez **Mon compte → Double authentification**, puis saisissez votre mot de passe actuel et un code temporaire neuf.

> **Prérequis serveur :** En production, la MFA nécessite que la variable `MFA_KEY` soit configurée par l’exploitant.

---

## 2. Gestion des rôles et permissions

ImmoVia applique un contrôle d’accès strict basé sur 4 rôles :

| Rôle | Libellé interface | Périmètre & droits |
| :--- | :--- | :--- |
| **`superadmin`** | **Super Admin** | Administre la plateforme multi-agences (création/suspension d’agences, gestion des comptes utilisateurs, réinitialisation de mots de passe et codes d’accès, suivi des abonnements, journal de sécurité) ET dispose de tous les droits d’un **Responsable** dans son agence d’affectation (agence n° 1 par défaut). |
| **`manager`** | **Responsable** | Accès complet à son agence : création, modification et **suppression** des fiches, encaissements **Paystack**, **Rapprochements & Reversements**, **Relevés propriétaires**, **Paramètres de l’agence**, **Journal d’activité** et registre **Conformité**. |
| **`agent`** | **Agent immobilier** | Crée, consulte et modifie les dossiers courants (Clients, Biens, Baux, Mandats, Lotissements, Lots, Visites, États des lieux, Devis, Cautions/Départs, Encaissements hors Paystack). **Ne peut pas** supprimer de fiches, modifier les paramètres de l’agence, encaisser via Paystack, ni accéder aux Rapprochements, à la Conformité ou au Journal d’activité. |
| **`viewer`** | **Lecteur** | Consultation uniquement (lecture seule sur les dossiers autorisés de l’agence, consultation des reçus et relevés, sans accès aux Rapprochements, à la Conformité ni au Journal d’activité). |

### Console Super Admin (rôle `superadmin`)

Depuis le bouton **Super Admin** du menu latéral, le Super Admin accède à :
- **Vue d’ensemble** : indicateurs SaaS (Revenu mensuel prévu, Agences actives, Comptes actifs, Échéances d’abonnements à suivre), graphique de répartition des abonnements, échéances à horizon 7/14/30/60 jours, dernière activité sécurité.
- **Agences** : créer une nouvelle agence (espace de données SQLite isolé) ou suspendre/réactiver une agence (l’agence n° 1 est protégée contre la suspension).
- **Utilisateurs** : créer un compte dans une agence active (génération de mot de passe aléatoire de 24 caractères et affichage unique du **code d’accès personnel**), modifier le nom/rôle, renouveler le code d’accès, révoquer les sessions ou suspendre un compte.
- **Abonnements** : suivi commercial manuel par agence (Formule, Tarif mensuel FCFA, Statut `Essai` / `Actif` / `Résilié`, Échéance) avec historique révisé. *(Note : ce suivi est purement déclaratif et ne bloque pas l’accès technique ni ne génère de facture).*
- **Journal de sécurité** : historique des connexions, échecs de connexion et opérations d’administration (200 derniers événements).

---

## 3. Gestion locative et foncière

Tous les modules de gestion disposent d’une barre de recherche instantanée, d’un filtre par statut/profil, d’une pagination par 15 lignes, d’un bouton **Exporter** (CSV séparé par `;`, encodé UTF-8 avec BOM pour Excel) et de fiches détaillées avec liens croisés entre dossiers.

### 3.1 Contacts (`Clients`)

1. Allez dans **Gestion locative → Clients → Ajouter un client**.
2. Renseignez : **Nom complet ou raison sociale**, **Profil** (`Locataire`, `Propriétaire` ou `Prospect`), **Téléphone** *(obligatoire)*, et optionnellement **E-mail**, **Adresse**, **Pièce d’identité (type et n°)**.
3. **Verrouillage de profil :** Un contact déjà associé à un bien, un lotissement ou un bail ne peut plus changer de profil.

### 3.2 Biens immobiliers

1. Allez dans **Gestion locative → Biens immobiliers → Ajouter un bien**.
2. Renseignez : **Nom ou désignation**, **Type** (`Appartement`, `Villa`, `Studio`, `Commerce`, `Maison`, `Immeuble`), **Commune ou ville**, **Adresse**, **Pièces** (entier ≥ 1), **Surface (m²)** *(facultatif)*, **Loyer mensuel (FCFA)** et **Propriétaire** (sélectionné parmi les contacts `Propriétaire`).
3. Le statut **Loué / Libre** est calculé automatiquement selon l’existence d’un bail actif à la date du jour. Le changement de propriétaire est bloqué tant qu’un bail ou un mandat (même échu) reste associé au bien.

### 3.3 Mandats de gestion

1. Allez dans **Gestion locative → Mandats de gestion → Nouveau mandat**.
2. Sélectionnez le **Bien**, la **Commission (%)** (`0` à `100` %), les dates **Date de début** et **Date de fin**, ainsi que les éventuelles **Clauses particulières (imprimées)**.
3. Un bien ne peut pas avoir deux mandats dont les dates se chevauchent.
4. Cliquez sur l’icône d’impression (**Document**) pour prévisualiser le projet de **Mandat de gestion locative**, compléter les champs éditables surlignés (RCCM, représentant habilité, modalités d’exclusivité, reddition des comptes, fiscalité HT/TTC, lieu et date) et l’imprimer ou l’enregistrer en PDF.

> **Important :** Un mandat actif couvrant la date d’encaissement est indispensable pour pouvoir **reverser** les loyers au propriétaire dans le module Rapprochements.

### 3.4 Baux d’habitation & Baux professionnels OHADA

1. Allez dans **Gestion locative → Contrats de bail → Nouveau bail**.
2. Sélectionnez le **Bien** (le loyer mensuel est prérempli) et le **Locataire**.
3. Renseignez **Date de début**, **Date de fin**, **Loyer mensuel (FCFA)**, **Jour d’échéance** (`1` à `28`), **Dépôt de garantie (FCFA)**, **Avance (FCFA)** et les **Clauses particulières**.
4. **Règles légales appliquées automatiquement :**
   - Aucun chevauchement de bail n’est autorisé sur un même bien.
   - Pour les biens d’habitation (tout type sauf `Commerce`), le **dépôt de garantie** et l’**avance de loyer** sont plafonnés **chacun à 2 mois de loyer** maximum.
   - L’avance prévue au bail doit être encaissée séparément si vous souhaitez générer un reçu de paiement.
   - Une fois des reçus ou dossiers de sortie liés au bail, le bien, le locataire et le montant du loyer deviennent verrouillés.
5. **Impression du contrat :**
   - **Bail à usage d’habitation** : cliquez sur **Document** pour ouvrir le projet de bail personnalisable (champs éditables surlignés avant impression/PDF).
   - **Bail à usage professionnel (OHADA) :** Si le bien est de type **`Commerce`**, le plafond des 2 mois de dépôt/avance est levé à la saisie du bail, **mais aucun modèle imprimable de bail professionnel OHADA n’est intégré dans la version `0.5.0`**. Lors du clic sur *Document*, ImmoVia affiche un avertissement invitant à faire rédiger un bail professionnel conforme au droit OHADA (AUDCG) par un conseil juridique.

### 3.5 Lotissements & Lots de terrain (`Foncier`)

1. **Lotissements :** Créez une opération foncière dans **Foncier → Lotissements → Nouveau lotissement** (Nom, Commune ou ville, Surface totale en m², Propriétaire, Référence foncière facultative).
2. **Lots de terrain :** Ajoutez les parcelles dans **Foncier → Lots de terrain → Ajouter un lot** (Lotissement, N° de lot unique dans le lotissement, Surface en m², Prix de vente en FCFA, Statut `Disponible` / `Réservé` / `Vendu`, Client, Référence foncière).
3. La somme des surfaces des lots ne peut jamais dépasser la superficie du lotissement. Le passage au statut **Vendu** exige un **Client**, un **Prix positif** et une **Référence foncière**.

---

## 4. Suivi des loyers, encaissements, quittances & impayés

### 4.1 Tableau de bord & Suivi des loyers

- Le **Tableau de bord** affiche pour le mois sélectionné (changeable via le bouton de période en haut à droite) :
  - les 4 indicateurs clés (**Loyers encaissés**, **Reste à encaisser**, **Biens immobiliers**, **Locataires actifs**) ;
  - la courbe d’évolution des loyers sur **3, 6 ou 12 mois** ;
  - le diagramme circulaire d’état des loyers (**Payés**, **Partiels**, **En retard**, **À venir**) ;
  - le panneau **Priorités de l’agence** (onglets *Visites*, *Retards*, *Fins de bail*, *Départs*) ;
  - les 5 derniers encaissements.
- La page **Finances → Suivi des loyers** liste tous les baux actifs du mois avec leur échéance, montant dû, montant encaissé, reste dû et statut (`En retard`, `Partiel`, `À venir`, `Soldé`).

### 4.2 Encaisser un loyer & Modes de paiement

1. Cliquez sur **Encaisser un loyer** (depuis le Tableau de bord, *Suivi des loyers*, *Paiements et reçus*, ou la fiche d’un bail).
2. Choisissez le **Bail**, le **Mois du loyer** et la **Date de paiement** (non future).
3. L’application calcule automatiquement le montant déjà versé et le **Reste dû**. Saisissez le **Montant (FCFA)** (entier positif ≤ reste dû — les paiements partiels sont acceptés).
4. Sélectionnez le **Mode de paiement** :
   - `Espèces`
   - `Wave`
   - `Orange Money`
   - `MTN Money`
   - `Moov Money`
   - `Virement`
   - `Chèque`
   - `Paystack` *(réservé aux rôles **Responsable** et **Super Admin**)*
5. Saisissez le **N° de référence** de la transaction (obligatoire pour **Paystack** ; l’unicité est contrôlée par mode de paiement pour Wave, Orange Money, MTN Money, Moov Money, Paystack et Virement afin d’éviter les doublons).
6. **Vérification Paystack :** Lorsque le mode `Paystack` est choisi, le serveur interroge directement l’API Paystack avant d’enregistrer le reçu : la transaction doit être en statut `success`, en devise `XOF`, pour le montant exact en FCFA et à la même date.
7. Cliquez sur **Encaisser et générer le reçu**. Une clé d’idempotence empêche les doubles enregistrements accidentels. **Tout encaissement validé est définitif et ne peut être ni modifié ni supprimé.**

### 4.3 Quittances de loyer & Reçus partiels

Chaque encaissement génère un numéro séquentiel (`RL-AAAA-000001`, ou `DEMO-...` en démo) avec un **instantané figé** des parties (agence, propriétaire, locataire, bien, mandat) à la date du paiement :
- Si le solde du mois devient nul (`0 FCFA`), le document est intitulé **Quittance de loyer**.
- S’il reste un solde à payer, il est intitulé **Reçu de paiement partiel** et mentionne les versements antérieurs et le solde restant.
- Le montant est automatiquement converti en toutes lettres en francs CFA.
- Cliquez sur **Imprimer / PDF** puis choisissez « Enregistrer au format PDF » dans la boîte d’impression du navigateur.

### 4.4 Suivi et relances des impayés

- **État actuel dans la v0.5.0 :** ImmoVia identifie automatiquement les impayés (loyers dont la date d’échéance du mois est dépassée avec un solde > 0) dans :
  1. L’onglet **Retards** du panneau **Priorités de l’agence** sur le Tableau de bord ;
  2. La page **Suivi des loyers** (filtre statut `En retard` ou `Partiel`) ;
  3. L’icône **Notifications** (cloche en haut à droite) qui liste les loyers à solder pour la période.
- **Limitation :** Il n’existe **pas de module d’envoi automatique de relances** (SMS, WhatsApp, e-mail ou courrier de mise en demeure) dans cette version. Les relances amiables sont effectuées manuellement par l’agent à partir des coordonnées de la fiche client.

---

## 5. Visites, états des lieux, devis et départs

Le parcours de sortie est structuré de manière chronologique et sécurisée autour du **dossier de bail**.

### 5.1 Visites

Dans **Visites et départs → Visites** :
- Consultez le calendrier mensuel et la liste des rendez-vous par jour ou par mois.
- Planifiez une visite (`Visite commerciale`, `Entrée`, `Pré-état des lieux`, `Sortie`, `Contrôle`, `Travaux`) avec date, heure d’Abidjan, durée (`5` à `480` min), agent et notes internes.
- Si vous associez un bail, le bien et le client sont renseignés et verrouillés automatiquement.
- L’application détecte en temps réel les **conflits d’horaire** (même agent ou même bien sur le même créneau).
- Depuis la fiche d’une visite non annulée, imprimez le **Bon de visite** à faire signer par le visiteur et l’agent.

### 5.2 États des lieux avec photos

Dans **Visites et départs → États des lieux** :
1. Choisissez un bail et le type (**Entrée** ou **Sortie**).
2. Renseignez la **Date**, l’**Agent**, les **index eau (m³)** et **électricité (kWh)**, le **nombre de clés** remises/rendues et les observations.
3. Constituez l’inventaire pièce par pièce :
   - Utilisez le sélecteur de pièce, le catalogue d’équipements (*Portes et accès*, *Revêtements*, *Électricité*, *Douche et toilettes*, *Cuisine*, *Mobilier*) ou le bouton **Ajouter les contrôles usuels de la pièce**.
   - Évaluez chaque élément : `Bon`, `Usé`, `Dégradé`, `Manquant` (ou `À vérifier` en brouillon).
4. **Ajout de photos :** Cliquez sur **Photo** sur n’importe quel élément. L’application compresse automatiquement l’image côté navigateur au format **JPEG** (≤ 120 Ko par photo, fichier source ≤ 20 Mo).
5. **Enregistrement :**
   - **Enregistrer le brouillon** permet de reprendre le constat ultérieurement.
   - **Valider** fige définitivement le constat (tous les éléments doivent avoir un état différent de `À vérifier`).
6. **Contrôles à la sortie :**
   - Lors d’un état des lieux de **Sortie**, tous les éléments présents sur l’état d’**Entrée** validé sont repris automatiquement pour comparaison côte à côte (`Entrée` vs `Sortie` avec photos d’entrée).
   - Si le nombre de clés rendues est inférieur à celui de l’entrée, l’application propose d’ajouter une ligne `Clés non restituées`.
   - La validation d’une sortie bloque définitivement toute modification de l’état des lieux d’entrée correspondant.

### 5.3 Devis de réparation

Dans **Visites et départs → Devis de réparation** (disponible dès qu’un état des lieux de **Sortie** est **Validé**) :
1. Ouvrez le dossier de sortie à chiffrer : ImmoVia pré-propose automatiquement les éléments notés `Dégradé` ou `Manquant`.
2. Pour chaque intervention : précisez les travaux, la quantité, le prix unitaire (FCFA), la prise en charge (**`Locataire`**, **`Propriétaire`** ou **`À déterminer`**) et une **justification** *(obligatoire pour toute ligne imputée au locataire lors de la validation)*.
3. Un bloc de **Simulation** calcule en temps réel le total des travaux, la part propriétaire, la part locataire et, si le dépôt de garantie est renseigné, la retenue possible, le montant à restituer ou le complément éventuel.
4. Enregistrez en **Brouillon** ou **Validez le devis** (`DEV-00001`). Un devis validé est définitif, imprimable pour signature des parties et permet de planifier directement une visite de type `Travaux`.

### 5.4 Dépôts de garantie & Décomptes de sortie

Dans **Visites et départs → Cautions et départs**, suivez chaque bail en 6 étapes :
1. **Dépôt de garantie :** Consignez le montant réellement versé par le locataire (0 FCFA compris, ≤ dépôt prévu au bail), la date, le mode et la référence. Imprimez le justificatif de dépôt.
2. **Visite** *(facultatif)* : planifiez un pré-état des lieux ou une visite de travaux.
3. **États des lieux (Entrée et Sortie)** : créez et validez les constats.
4. **Devis de réparation** : chiffrez et validez les travaux (même à `0 FCFA`).
5. **Décompte de sortie :** Saisissez le montant des frais de réparation approuvés par les parties (≤ part locataire du devis validé), la référence de l’accord écrit et vos observations. L’application calcule automatiquement la **retenue sur le dépôt**, la **restitution au locataire** ou le **complément du locataire**. Une fois validé, le décompte est définitif et imprimable.
6. **Restitution / Complément :** Confirmez le règlement effectif du solde (date ≥ date du décompte, mode de paiement, référence du justificatif).

> **Note :** Si la sortie a eu lieu avant la date de fin prévue au bail, un bouton **Ajuster la fin du bail** apparaît pour mettre à jour la fiche du bail.

---

## 6. Rapprochements & Reversements propriétaires

*(Module réservé aux rôles **Responsable** et **Super Admin**)*

### 6.1 Rapprochements & Reversements (`Finances → Rapprochements`)

Ce module permet de contrôler chaque encaissement du mois sélectionné et de suivre les reversements au propriétaire :
1. **Étape 1 — Rapprocher le paiement :** Cliquez sur un reçu `À rapprocher`. Vérifiez votre relevé bancaire ou Mobile Money, saisissez la date du contrôle, le **montant exact du reçu** et la **référence unique du justificatif**, cochez la case de confirmation et validez **Confirmer le rapprochement**.
2. **Étape 2 — Enregistrer un reversement :** Une fois rapproché (et si le reçu comporte un **mandat exploitable**), l’application calcule automatiquement la **commission de l’agence** (arrondie au franc CFA) et le **Net disponible à reverser**. Saisissez un ou plusieurs reversements partiels ou total (Date, Montant ≤ disponible, Mode : `Virement`, `Chèque`, `Espèces`, `Wave`, `Orange Money`, `MTN Money`, `Moov Money`, Référence unique) puis cliquez sur **Enregistrer le reversement**.
3. Les écritures de rapprochement et de reversement sont **définitives** et horodatées. Aucun virement bancaire ou Mobile Money automatique n’est déclenché par ImmoVia : il s’agit d’un suivi comptable et documentaire.

### 6.2 Relevés propriétaires (`Finances → Relevés propriétaires`)

Sélectionnez un propriétaire et un mois : le relevé récapitule tous les loyers perçus à leur date d’encaissement, le taux et le montant des commissions estimées par reçu ainsi que le net estimé à reverser. Cliquez sur **Imprimer / PDF** pour éditer le relevé mensuel.

---

## 7. Comptabilité SYSCOHADA & Dépenses / Charges

> **État dans la version `0.5.0` — Module non implémenté :**  
> Malgré les références au référentiel SYSCOHADA dans la documentation projet, ImmoVia `0.5.0` **ne contient pas encore de module de comptabilité générale SYSCOHADA** (plan comptable, écritures de journal débit/crédit, grand livre, balance, compte de résultat) ni de **module de saisie des dépenses, factures fournisseurs ou charges locatives**.  
>
> Actuellement, le suivi financier se limite aux **encaissements de loyers**, **dépôts de garantie / décomptes de sortie**, **devis de réparation**, **rapprochements**, **reversements propriétaires** et **relevés de commissions**. Pour la tenue comptable SYSCOHADA et la TVA/FNE, exportez vos données en CSV vers votre logiciel comptable ou expert-comptable.

---

## 8. Conformité juridique (ARTCI, DGI, Habitat & RGPD)

### 8.1 Registre des obligations (`Conformité`)

*(Accessible aux rôles **Responsable** et **Super Admin**)*

Le module **Conformité** permet de piloter les échéances réglementaires de l’agence en Côte d’Ivoire :
- **9 points de contrôle pré-remplissables** en un clic :
  - *Activité immobilière* : agrément, assurance et garantie (loi n° 2019-576 / Code de la construction et de l’habitat) ;
  - *Contrats* : pouvoirs du mandataire, signature et enregistrement du bail (DGI) ;
  - *Dépôts et restitutions* : restitution dans le délai légal ;
  - *Données personnelles* : formalités et transferts auprès de l’**ARTCI** (loi n° 2013-450) ;
  - *Fiscalité* : facturation normalisée (**FNE / DGI**) ;
  - *Foncier* : titres et approbation de lotissement (loi n° 2020-624) ;
  - *Consommation* : frais et réclamations (loi n° 2016-412) ;
  - *Autre* : contrôle interne.
- Pour chaque obligation, renseignez le **Dossier / périmètre**, le **Responsable**, l’**Échéance**, le **Rappel anticipé (0 à 365 jours)**, le **Fondement**, et lors de la clôture (`Réalisée` ou `Non applicable`), la **Référence du justificatif** *(obligatoire)*.
- **Historique versionné :** Chaque mise à jour conserve toutes les versions précédentes avec auteur et horodatage UTC. Les obligations en retard ou arrivant à échéance apparaissent dans les **Notifications**.

### 8.2 Journal d’activité (`Audit`)

*(Accessible aux rôles **Responsable** et **Super Admin**)*

Le **Journal d’activité** retrace les **1 000 dernières opérations** de l’agence (créations, modifications, suppressions) avec utilisateur, date/heure UTC, ressource et lien vers la fiche actuelle, ainsi qu’un bouton **Exporter en CSV**.

### 8.3 Données personnelles, export & anonymisation (ARTCI / RGPD)

- **Limitation dans la version `0.5.0` :** Il n’existe **aucune fonction automatisée d’export individuel RGPD** (dossier complet d’une personne au format portable) ni **d’outil d’anonymisation automatique** des contacts dans l’application.
- **Pratiques disponibles aujourd’hui :**
  - Les fiches contacts sans bail, bien ou lotissement associé peuvent être **supprimées** par un Responsable.
  - Les fiches liées à des reçus ou dossiers conservés doivent rester intègres pour la traçabilité financière (les reçus contiennent un instantané des données à la date du paiement).
  - Ne saisissez jamais de numéros complets de pièces sensibles dans les champs libres du registre *Conformité*.

---

## 9. Sauvegardes, restauration & import/export CSV

### 9.1 Export CSV disponible

- **Par table de gestion** (*Clients*, *Biens*, *Baux*, *Mandats*, *Lotissements*, *Lots*) : cliquez sur **Exporter** pour télécharger un fichier `.csv` (séparateur `;`, UTF-8 avec BOM) correspondant aux filtres actifs.
- **Journal d’activité** : cliquez sur **Exporter en CSV** pour télécharger les opérations filtrées.

### 9.2 Sauvegardes chiffrées, restauration & import CSV

> **État dans la version `0.5.0` :**  
> - **Import CSV :** Non disponible dans l’interface ni via API. La saisie s’effectue depuis l’application.  
> - **Sauvegarde et restauration depuis l’interface utilisateur :** Non disponibles (aucun bouton de téléchargement d’archive chiffrée ni d’écran de restauration pour les agences).  
> - **Sauvegarde technique côté serveur :** En déploiement Vercel, l’ensemble des bases SQLite est automatiquement compressé (`gzip`), chiffré en **AES-256-GCM** et stocké sur **Vercel Blob** privé (`immovia/v1.bin`). En hébergement local/autonome, les sauvegardes et restaurations relèvent de l’opérateur système (copie des fichiers SQLite après arrêt ou checkpoint WAL).

---

## 10. Installation en tant qu’application (PWA)

ImmoVia peut être installée sur ordinateur et mobile pour un accès rapide en fenêtre dédiée. Un bouton **Installer ImmoVia** s’affiche automatiquement sur l’écran de connexion et dans le menu **Mon compte** lorsque l’application n’est pas encore installée.

- **Ordinateur (Chrome / Edge) :** Cliquez sur l’icône d’installation dans la barre d’adresse ou ouvrez le menu du navigateur → **Installer ImmoVia** (ou cliquez sur le bouton **Installer ImmoVia** dans l’application).
- **Android (Chrome) :** Ouvrez le menu **⋮** → **Ajouter à l’écran d’accueil** → **Installer**.
- **iPhone / iPad (Safari) :** Touchez le bouton **Partager** → **Sur l’écran d’accueil** → **Ajouter**.

> **Important :** Une **connexion Internet active** vers le serveur HTTPS reste indispensable pour utiliser ImmoVia. Par sécurité, aucune donnée métier ni aucun encaissement n’est mis en cache localement ; en cas de coupure réseau, un écran bloquant **Connexion indisponible** s’affiche afin d’éviter toute double saisie financière.
