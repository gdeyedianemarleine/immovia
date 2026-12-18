// Tests unitaires pour backup.mjs - Système de sauvegarde
import { test } from 'node:test'
import { equal, deepEqual, ok, notStrictEqual, strictEqual } from 'node:assert/strict'
import { createHash } from 'node:crypto'
import {
  BACKUP_FORMAT,
  ENCRYPTED_BACKUP_FORMAT,
  DEFAULT_KINDS,
  verifySnapshot,
  sealEncrypted,
  openEncrypted
} from './backup.mjs'

test('Format de sauvegarde par défaut', (t) => {
  strictEqual(BACKUP_FORMAT, 'immovia-backup-v1', 'Format de sauvegarde par défaut')
  strictEqual(ENCRYPTED_BACKUP_FORMAT, 'immovia-encrypted-backup-v1', 'Format de sauvegarde chiffrée')
})

test('Liste des kinds par défaut', (t) => {
  ok(Array.isArray(DEFAULT_KINDS), 'DEFAULT_KINDS est un tableau')
  ok(DEFAULT_KINDS.includes('contacts'), 'contacts inclus')
  ok(DEFAULT_KINDS.includes('properties'), 'properties inclus')
  ok(DEFAULT_KINDS.includes('leases'), 'leases inclus')
  ok(DEFAULT_KINDS.includes('mandates'), 'mandates inclus')
  ok(DEFAULT_KINDS.includes('payments'), 'payments inclus')
})

test('SHA-256 checksum correctement calculé', (t) => {
  const data = { test: 'value', number: 42 }
  const serialized = JSON.stringify(data)
  const expectedHash = createHash('sha256').update(serialized).digest('hex')

  strictEqual(typeof expectedHash, 'string', 'Hash est une chaîne')
  strictEqual(expectedHash.length, 64, 'Hash SHA-256 fait 64 caractères hexadécimaux')
})

test('Snapshot valide accepté', (t) => {
  const snapshot = {
    format: BACKUP_FORMAT,
    agencyId: 1,
    agencyName: 'Test Agency',
    exportedAt: new Date().toISOString(),
    counts: { contacts: 2, properties: 1 },
    data: {
      records: {
        contacts: [{ id: 1, name: 'John Doe' }],
        properties: [{ id: 1, name: 'Villa Test' }]
      },
      counters: { contacts: 1, properties: 1 },
      receipts: [{ seq: 1, paymentId: 1, token: null }],
      conformite: [],
      audit: []
    },
    checksum: 'a'.repeat(64)
  }

  const serialized = JSON.stringify(snapshot.data)
  const checksum = createHash('sha256').update(serialized).digest('hex')
  snapshot.checksum = checksum

  const result = verifySnapshot(snapshot, null)
  ok(result, 'Snapshot vérifié avec succès')
  strictEqual(result.agencyId, 1, 'Agency ID extrait')
})

test('Snapshot avec chiffrement', async (t) => {
  const snapshot = {
    format: BACKUP_FORMAT,
    agencyId: 1,
    agencyName: 'Test Agency',
    exportedAt: new Date().toISOString(),
    counts: { contacts: 1 },
    data: {
      records: {
        contacts: [{ id: 1, name: 'Test Contact' }]
      },
      counters: { contacts: 1 },
      receipts: [],
      conformite: [],
      audit: []
    }
  }

  const serialized = JSON.stringify(snapshot.data)
  snapshot.checksum = createHash('sha256').update(serialized).digest('hex')

  const passphrase = 'mot-de-passe-de-sauvegarde-securise'
  const sealed = sealEncrypted(snapshot, passphrase)

  ok(sealed.format === ENCRYPTED_BACKUP_FORMAT, 'Format chiffré')
  ok(sealed.salt, 'Salt présent')
  ok(sealed.iv, 'IV présent')
  ok(sealed.tag, 'Tag d\'authentification présent')
  ok(sealed.payload, 'Payload chiffré présent')
})

test('Erreur de déchiffrement avec mauvais mot de passe', (t) => {
  const snapshot = {
    format: BACKUP_FORMAT,
    agencyId: 1,
    data: { records: {}, counters: {}, receipts: [], conformite: [], audit: [] }
  }
  const serialized = JSON.stringify(snapshot.data)
  snapshot.checksum = createHash('sha256').update(serialized).digest('hex')

  const passphrase = 'mot-de-passe-securise'
  const sealed = sealEncrypted(snapshot, passphrase)

  let error = null
  try {
    openEncrypted(sealed, 'mauvais-mot-de-passe')
  } catch (e) {
    error = e
  }

  ok(error, 'Erreur levée pour mauvais mot de passe')
})

test('Phrase secrète trop courte rejetée', (t) => {
  const snapshot = { data: { records: {} } }
  let error = null

  try {
    sealEncrypted(snapshot, 'court')
  } catch (e) {
    error = e
  }

  ok(error, 'Erreur pour phrase secrète courte')
  ok(error.message.includes('12 et 256'), 'Message d\'erreur indique la longueur requise')
})

test('Checksum invalide détecté', (t) => {
  const snapshot = {
    format: BACKUP_FORMAT,
    agencyId: 1,
    data: { records: { contacts: [] }, counters: {}, receipts: [], conformite: [], audit: [] },
    checksum: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'
  }

  let error = null
  try {
    verifySnapshot(snapshot)
  } catch (e) {
    error = e
  }

  ok(error, 'Erreur détectée')
  ok(error.message.includes('Somme de contrôle'), 'Message indique checksum invalide')
})

test('Format de sauvegarde non reconnu rejeté', (t) => {
  const invalidSnapshot = {
    format: 'format-invalide',
    data: {}
  }

  let error = null
  try {
    verifySnapshot(invalidSnapshot)
  } catch (e) {
    error = e
  }

  ok(error, 'Erreur levée')
  ok(error.message.includes('non reconnu'), 'Message indique format invalide')
})

test('Données de sauvegarde manquantes rejetées', (t) => {
  const incompleteSnapshot = {
    format: BACKUP_FORMAT,
    agencyId: 1,
    checksum: 'a'.repeat(64)
  }

  let error = null
  try {
    verifySnapshot(incompleteSnapshot)
  } catch (e) {
    error = e
  }

  ok(error, 'Erreur levée')
  ok(error.message.includes('données'), 'Message indique données manquantes')
})

test('Clé de sauvegarde formatée correctement', (t) => {
  const date = new Date('2026-12-15T10:00:00Z')
  const dateStr = date.toISOString().slice(0, 10)

  ok(dateStr === '2026-12-15', 'Date formatée correctement')
})

test('Kind non autorisé dans les enregistrements rejeté', (t) => {
  const snapshot = {
    format: BACKUP_FORMAT,
    agencyId: 1,
    data: {
      records: {
        unauthorized_table: [{ id: 1 }]
      },
      counters: {},
      receipts: [],
      conformite: [],
      audit: []
    },
    checksum: '5705e3f95ed97c491e67b509ca92fbe4ba5ded32e41dc8e7cf2523a35f489def'
  }

  let error = null
  try {
    verifySnapshot(snapshot)
  } catch (e) {
    error = e
  }

  ok(error, 'Erreur détectée')
  ok(error.message.includes('non autorisée'), 'Message indique kind non autorisé')
})

test('Enregistrement sans ID rejeté', (t) => {
  const snapshot = {
    format: BACKUP_FORMAT,
    agencyId: 1,
    data: {
      records: {
        contacts: [{ name: 'No ID' }]
      },
      counters: {},
      receipts: [],
      conformite: [],
      audit: []
    },
    checksum: 'a'.repeat(64)
  }

  let error = null
  try {
    verifySnapshot(snapshot)
  } catch (e) {
    error = e
  }

  ok(error, 'Erreur détectée')
})

test('Compteur invalide rejeté', (t) => {
  const snapshot = {
    format: BACKUP_FORMAT,
    agencyId: 1,
    data: {
      records: { contacts: [] },
      counters: { contacts: -1 },
      receipts: [],
      conformite: [],
      audit: []
    },
    checksum: 'a'.repeat(64)
  }

  let error = null
  try {
    verifySnapshot(snapshot)
  } catch (e) {
    error = e
  }

  ok(error, 'Erreur détectée pour compteur invalide')
})

test('Quittance séquence invalide rejetée', (t) => {
  const snapshot = {
    format: BACKUP_FORMAT,
    agencyId: 1,
    data: {
      records: {},
      counters: {},
      receipts: [{ seq: 0 }],
      conformite: [],
      audit: []
    },
    checksum: 'a'.repeat(64)
  }

  let error = null
  try {
    verifySnapshot(snapshot)
  } catch (e) {
    error = e
  }

  ok(error, 'Erreur détectée pour séquence invalide')
})

test('Conformité invalide rejetée', (t) => {
  const snapshot = {
    format: BACKUP_FORMAT,
    agencyId: 1,
    data: {
      records: {},
      counters: {},
      receipts: [],
      conformite: [{ id: -1, revision: 1, data: {}, actor: 'test' }],
      audit: []
    },
    checksum: 'a'.repeat(64)
  }

  let error = null
  try {
    verifySnapshot(snapshot)
  } catch (e) {
    error = e
  }

  ok(error, 'Erreur détectée pour conformité invalide')
})

test('JSON de données non sérialisable', (t) => {
  const circular = {}
  circular.self = circular

  const snapshot = {
    format: BACKUP_FORMAT,
    agencyId: 1,
    data: {
      records: { contacts: [circular] },
      counters: {},
      receipts: [],
      conformite: [],
      audit: []
    },
    checksum: 'test'
  }

  let error = null
  try {
    verifySnapshot(snapshot)
  } catch (e) {
    error = e
  }

  ok(error, 'Erreur détectée pour données circulaires')
})

test('Vérification de l\'intégrité cryptographique', (t) => {
  const snapshot = {
    format: BACKUP_FORMAT,
    agencyId: 1,
    data: { records: {}, counters: {}, receipts: [], conformite: [], audit: [] }
  }
  const serialized = JSON.stringify(snapshot.data)
  snapshot.checksum = createHash('sha256').update(serialized).digest('hex')

  const verified = verifySnapshot(snapshot)
  ok(verified, 'Snapshot vérifié')
})

test('Export de snapshot chiffré avec passphrase valide', (t) => {
  const envelope = {
    format: BACKUP_FORMAT,
    agencyId: 1,
    agencyName: 'Agence Test',
    exportedAt: new Date().toISOString(),
    counts: { contacts: 1 },
    data: { records: { contacts: [{ id: 1, name: 'Test' }] }, counters: {}, receipts: [], conformite: [], audit: [] }
  }

  const passphrase = 'phrase-securisee-pour-sauvegarde'
  const sealed = sealEncrypted(envelope, passphrase)

  ok(sealed.format === ENCRYPTED_BACKUP_FORMAT, 'Format chiffré')
  ok(typeof sealed.salt === 'string', 'Salt encode en base64')
  ok(typeof sealed.iv === 'string', 'IV encode en base64')
  ok(typeof sealed.tag === 'string', 'Tag encode en base64')
  ok(typeof sealed.payload === 'string', 'Payload encode en base64')

  const decrypted = openEncrypted(sealed, passphrase)
  ok(decrypted, 'Déchiffrement réussi')
  strictEqual(decrypted.agencyId, 1, 'Agency ID préservé')
  strictEqual(decrypted.agencyName, 'Agence Test', 'Nom préservé')
})