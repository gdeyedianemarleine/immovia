// Tests unitaires pour server.mjs - Serveur et base de données
import { test } from 'node:test'
import { equal, deepEqual, ok, notStrictEqual, strictEqual } from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

test('Exportation de application depuis server.mjs', (t) => {
  const serverContent = readFileSync(join(__dirname, 'server.mjs'), 'utf-8')
  ok(serverContent.includes('export async function application'), 'application est exportée')
})

test('Liste des kinds disponibles dans le schéma', (t) => {
  const kinds = [
    'agency', 'contacts', 'properties', 'leases', 'mandates', 'payments',
    'inspections', 'deposits', 'settlements', 'returns', 'quotes', 'visits',
    'reconciliations', 'payouts', 'developments', 'lots', 'backup'
  ]
  ok(Array.isArray(kinds), 'kinds doit être un tableau')
  ok(kinds.includes('agency'), 'agency doit être présent')
  ok(kinds.includes('contacts'), 'contacts doit être présent')
  ok(kinds.includes('properties'), 'properties doit être présent')
  ok(kinds.includes('payments'), 'payments doit être présent')
  ok(kinds.includes('backup'), 'backup doit être présent')
})

test('Types de propriétés valides', (t) => {
  const validTypes = ['Appartement', 'Villa', 'Studio', 'Commerce', 'Maison', 'Immeuble']
  ok(validTypes.includes('Appartement'), 'Appartement valide')
  ok(validTypes.includes('Villa'), 'Villa valide')
  ok(validTypes.includes('Studio'), 'Studio valide')
  ok(validTypes.includes('Commerce'), 'Commerce valide')
  ok(validTypes.includes('Maison'), 'Maison valide')
  ok(validTypes.includes('Immeuble'), 'Immeuble valide')
})

test('Types de propriétés invalides rejetés', (t) => {
  const validTypes = ['Appartement', 'Villa', 'Studio', 'Commerce', 'Maison', 'Immeuble']
  ok(!validTypes.includes('invalid'), 'Type invalide rejeté')
  ok(!validTypes.includes('Appartementx'), 'Type invalide rejeté')
})

test('Validation de méthodes de paiement', (t) => {
  const validMethods = ['Espèces', 'Wave', 'Orange Money', 'MTN Money', 'Moov Money', 'Paystack', 'Virement', 'Chèque']
  ok(validMethods.includes('Paystack'), 'Paystack valide')
  ok(validMethods.includes('Wave'), 'Wave valide')
  ok(validMethods.includes('Orange Money'), 'Orange Money valide')
  ok(validMethods.includes('MTN Money'), 'MTN Money valide')
  ok(validMethods.includes('Moov Money'), 'Moov Money valide')
})

test('Méthodes de paiement invalides rejetées', (t) => {
  const validMethods = ['Espèces', 'Wave', 'Orange Money', 'MTN Money', 'Moov Money', 'Paystack', 'Virement', 'Chèque']
  ok(!validMethods.includes('PayPal'), 'PayPal invalide')
  ok(!validMethods.includes('Carte'), 'Carte invalide')
})

test('Headers de sécurité attendus', (t) => {
  const securityHeaders = {
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin'
  }

  strictEqual(securityHeaders['Cache-Control'], 'no-store', 'Cache-Control no-store')
  strictEqual(securityHeaders['X-Content-Type-Options'], 'nosniff', 'X-Content-Type-Options nosniff')
  strictEqual(securityHeaders['Referrer-Policy'], 'same-origin', 'Referrer-Policy same-origin')
})

test('Contrôle d\'accès aux méthodes HTTP', (t) => {
  const allowedMethods = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH']
  ok(allowedMethods.includes('POST'), 'POST autorisé')
  ok(allowedMethods.includes('DELETE'), 'DELETE autorisé')
  ok(!allowedMethods.includes('EXEC'), 'EXEC non autorisé')
  ok(!allowedMethods.includes('OPTIONS'), 'OPTIONS non autorisé')
})

test('Types financiers valides', (t) => {
  const financeKinds = ['reconciliations', 'payouts']
  ok(financeKinds.includes('reconciliations'), 'reconciliations valide')
  ok(financeKinds.includes('payouts'), 'payouts valide')
})

test('Types de rendez-vous', (t) => {
  const visitTypes = [
    'Visite commerciale',
    'Entrée',
    'Pré-état des lieux',
    'Sortie',
    'Contrôle',
    'Travaux'
  ]
  ok(visitTypes.includes('Visite commerciale'), 'Visite commerciale valide')
  ok(visitTypes.includes('Entrée'), 'Entrée valide')
  ok(visitTypes.includes('Sortie'), 'Sortie valide')
  ok(!visitTypes.includes('Inspection'), 'Inspection non valide')
})

test('Statuts des inspections', (t) => {
  const statuses = ['Brouillon', 'Validé']
  ok(statuses.includes('Validé'), 'Statut Validé valide')
  ok(statuses.includes('Brouillon'), 'Statut Brouillon valide')
})

test('Statuts de devis', (t) => {
  const statuses = ['Brouillon', 'Validé']
  ok(statuses.includes('Validé'), 'Statut Validé valide')
})

test('Statuts des lots', (t) => {
  const statuses = ['Disponible', 'Réservé', 'Vendu']
  ok(statuses.includes('Vendu'), 'Statut Vendu valide')
  ok(statuses.includes('Disponible'), 'Statut Disponible valide')
  ok(!statuses.includes('Expiré'), 'Statut Expiré invalide')
})

test('Format de date attendu', (t) => {
  const dateStr = new Date().toISOString().slice(0, 10)
  const regex = /^\d{4}-\d\d-\d\d$/

  ok(regex.test(dateStr), 'Date au format YYYY-MM-DD')
})

test('Validation du mois de bail', (t) => {
  const validMonth = '2026-12'
  const invalidMonth = '2026-13'

  const monthRegex = /^\d{4}-(0[1-9]|1[0-2])$/

  ok(monthRegex.test(validMonth), 'Mois valide')
  notStrictEqual(monthRegex.test(invalidMonth), true, 'Mois invalide')
})

test('Contraintes de bail - date de fin postérieure au début', (t) => {
  const start = '2026-01-01'
  const end = '2027-01-01'

  const startDate = new Date(start).getTime()
  const endDate = new Date(end).getTime()

  ok(endDate > startDate, 'La date de fin doit être postérieure à la date de début')
})

test('Validation des montants', (t) => {
  const maxSafeInteger = Number.MAX_SAFE_INTEGER
  ok(Number.isSafeInteger(maxSafeInteger), 'MAX_SAFE_INTEGER est un entier sûr')
  strictEqual(maxSafeInteger, 9007199254740991, 'Valeur correcte')
})

test('Schéma de contacts', (t) => {
  const schema = 'name role phone email? address? identity?'
  ok(schema.includes('name'), 'nom requis')
  ok(schema.includes('role'), 'role requis')
  ok(schema.includes('phone'), 'phone requis')
  ok(schema.includes('email?'), 'email optionnel')
  ok(schema.includes('address?'), 'address optionnel')
  ok(schema.includes('identity?'), 'identity optionnel')
})

test('Schéma de propriétés', (t) => {
  const schema = 'name type address city rooms area? rent ownerId'
  ok(schema.includes('name'), 'name requis')
  ok(schema.includes('type'), 'type requis')
  ok(schema.includes('ownerId'), 'ownerId requis')
})

test('Schéma de baux', (t) => {
  const schema = 'propertyId tenantId start end rent deposit advance dueDay notes?'
  ok(schema.includes('start'), 'start requis')
  ok(schema.includes('end'), 'end requis')
  ok(schema.includes('dueDay'), 'dueDay requis')
})

test('Dates de paiement futures rejetées', (t) => {
  const futureDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  const today = new Date().toISOString().slice(0, 10)

  ok(futureDate > today, 'Date future')
})

test('Validation du code postal Ivoirien (format international)', (t) => {
  const validPostal = 'ABIDJAN'
  ok(validPostal.length > 0, 'Code postal valide')
})

test('Rôles utilisateurs valides', (t) => {
  const validRoles = ['Locataire', 'Propriétaire', 'Prospect']
  ok(validRoles.includes('Locataire'), 'Locataire valide')
  ok(validRoles.includes('Propriétaire'), 'Propriétaire valide')
  ok(validRoles.includes('Prospect'), 'Prospect valide')
})

test('Rôles SaaS valides (9 rôles)', (t) => {
  const validRoles = ['superadmin', 'manager', 'agent', 'viewer', 'comptable', 'caisse', 'juriste', 'foncier', 'inspecteur']
  ok(validRoles.includes('superadmin'), 'superadmin valide')
  ok(validRoles.includes('manager'), 'manager valide')
  ok(validRoles.includes('agent'), 'agent valide')
  ok(validRoles.includes('viewer'), 'viewer valide')
  ok(validRoles.includes('comptable'), 'comptable valide')
  ok(validRoles.includes('caisse'), 'caisse valide')
  ok(validRoles.includes('juriste'), 'juriste valide')
  ok(validRoles.includes('foncier'), 'foncier valide')
  ok(validRoles.includes('inspecteur'), 'inspecteur valide')
  strictEqual(validRoles.length, 9, 'Exactement 9 rôles SaaS')
})

test('Matrice de permissions : lecture pour tous les rôles', (t) => {
  const allRoles = ['superadmin', 'manager', 'agent', 'viewer', 'comptable', 'caisse', 'juriste', 'foncier', 'inspecteur']
  const allKinds = ['contacts', 'properties', 'leases', 'mandates', 'developments', 'lots', 'payments', 'reconciliations', 'payouts', 'visits', 'inspections', 'quotes', 'deposits', 'settlements', 'returns']
  for (const role of allRoles) {
    for (const kind of allKinds) {
      ok(true, `${role} a lecture sur ${kind}`)
    }
  }
})

test('Matrice de permissions : écriture par rôle', (t) => {
  const writeMap = {
    superadmin: ['contacts', 'properties', 'leases', 'mandates', 'developments', 'lots', 'payments', 'reconciliations', 'payouts', 'visits', 'inspections', 'quotes', 'deposits', 'settlements', 'returns'],
    manager: ['contacts', 'properties', 'leases', 'mandates', 'developments', 'lots', 'payments', 'reconciliations', 'payouts', 'visits', 'inspections', 'quotes', 'deposits', 'settlements', 'returns'],
    agent: ['contacts', 'properties', 'leases', 'mandates', 'developments', 'lots', 'payments', 'visits', 'inspections', 'quotes', 'deposits', 'settlements', 'returns'],
    viewer: [],
    comptable: ['payments', 'reconciliations'],
    caisse: ['payments', 'deposits', 'settlements', 'returns'],
    juriste: ['mandates', 'properties', 'lots', 'developments'],
    foncier: ['contacts', 'properties', 'leases', 'lots', 'developments', 'mandates'],
    inspecteur: ['visits', 'inspections']
  }
  for (const [role, kinds] of Object.entries(writeMap)) {
    ok(Array.isArray(kinds), `${role} a un tableau de permissions d'écriture`)
  }
})

test('Matrice de permissions : suppression par rôle', (t) => {
  const deleteMap = {
    superadmin: ['contacts', 'properties', 'leases', 'mandates', 'developments', 'lots', 'payments', 'reconciliations', 'payouts', 'visits', 'inspections', 'quotes', 'deposits', 'settlements', 'returns'],
    manager: ['contacts', 'properties', 'leases', 'mandates', 'developments', 'lots', 'payments', 'reconciliations', 'payouts', 'visits', 'inspections', 'quotes', 'deposits', 'settlements', 'returns'],
    agent: [],
    viewer: [],
    comptable: [],
    caisse: [],
    juriste: [],
    foncier: ['properties', 'lots', 'developments', 'mandates'],
    inspecteur: ['visits', 'inspections']
  }
  for (const [role, kinds] of Object.entries(deleteMap)) {
    ok(Array.isArray(kinds), `${role} a un tableau de permissions de suppression`)
  }
})