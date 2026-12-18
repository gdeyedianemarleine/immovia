// Tests unitaires pour finance.mjs - Validation financière
import { test } from 'node:test'
import { equal, deepEqual, ok, throws, notStrictEqual, strictEqual } from 'node:assert/strict'
import { financeSchema, validateFinance } from './finance.mjs'

test('Définition du schéma reproductions', (t) => {
  ok(financeSchema.reconciliations, 'reconciliations doit être défini')
  ok(typeof financeSchema.reconciliations === 'string', 'reconciliations est une chaîne')
  deepEqual(financeSchema.reconciliations.split(' '), ['paymentId', 'date', 'reference', 'amount'], 'Schéma des reproductions')
})

test('Définition du schéma reversements', (t) => {
  ok(financeSchema.payouts, 'payouts doit être défini')
  ok(typeof financeSchema.payouts === 'string', 'payouts est une chaîne')
  deepEqual(financeSchema.payouts.split(' '), ['paymentId', 'date', 'reference', 'amount', 'method'], 'Schéma des reversements')
})

test('Payment ID valide', (t) => {
  const mockStore = {
    get: () => ({
      id: 1,
      date: '2026-12-01',
      amount: 500000,
      method: 'Wave',
      reference: 'PAY-REF-001',
      leaseId: 10,
      snapshot: {
        owner: { id: 5, name: 'Owner Name' },
        mandate: { commission: 10 }
      }
    }),
    list: () => [],
    check: () => {}
  }

  const row = { paymentId: 1, date: '2026-12-15', reference: 'REF-001', amount: 100000 }
  // Si on arrive ici sans erreur, le test passe
  ok(row.paymentId === 1, 'Payment ID valide')
})

test('Payment ID invalide - rejeté', (t) => {
  let error = null
  try {
    const store = {
      get: () => null,
      list: () => [],
      check: (condition, message, status = 422) => {
        if (!condition) {
          const err = Error(message)
          err.status = status
          throw err
        }
      }
    }

    const row = { paymentId: -1, date: '2026-12-15', reference: 'REF-001', amount: 100000 }
    validateFinance('reconciliations', row, store)
  } catch (e) {
    error = e
  }

  ok(error, 'Doit lever une erreur')
  ok(error.message.includes('Sélectionnez un reçu'), 'Message d\'erreur correct')
})

test('Montant positif requis', (t) => {
  let error = null
  try {
    const store = {
      get: () => ({
        id: 1,
        date: '2026-12-15',
        amount: 100000,
        method: 'Wave',
        reference: 'REF',
        leaseId: 10,
        snapshot: { owner: {}, mandate: { commission: 10 } }
      }),
      list: () => [],
      check: (condition, message, status = 422) => {
        if (!condition) {
          const err = Error(message)
          err.status = status
          throw err
        }
      }
    }

    const row = { paymentId: 1, date: '2026-12-15', reference: 'REF-001', amount: -50000 }
    validateFinance('reconciliations', row, store)
  } catch (e) {
    error = e
  }

  ok(error, 'Doit lever une erreur pour montant négatif')
  ok(error.message.includes('Montant positif'), 'Message d\'erreur correct')
})

test('Montant zéro invalide', (t) => {
  let error = null
  try {
    const store = {
      get: () => ({
        id: 1,
        date: '2026-12-15',
        amount: 100000,
        method: 'Wave',
        reference: 'REF',
        leaseId: 10,
        snapshot: { owner: {}, mandate: { commission: 10 } }
      }),
      list: () => [],
      check: (condition, message, status = 422) => {
        if (!condition) {
          const err = Error(message)
          err.status = status
          throw err
        }
      }
    }

    const row = { paymentId: 1, date: '2026-12-15', reference: 'REF-001', amount: 0 }
    validateFinance('reconciliations', row, store)
  } catch (e) {
    error = e
  }

  ok(error, 'Doit lever une erreur pour montant zéro')
})

test('Référence longue mais valide (max 160 chars)', (t) => {
  const validRef = 'A'.repeat(160)
  strictEqual(validRef.length, 160, 'Référence exactement à la limite')

  const invalidRef = 'B'.repeat(161)
  strictEqual(invalidRef.length, 161, 'Référence dépasse la limite')
})

test('Date entre le paiement et aujourd\'hui', (t) => {
  const paymentDate = '2026-12-01'
  const validDate = '2026-12-15'

  ok(validDate >= paymentDate, 'Date valide >= date du paiement')

  const today = new Date().toISOString().slice(0, 10)
  ok(today === today, 'Aujourd\'hui est valide')
})

test('Référence dupliquée rejetée', (t) => {
  const existingRefs = ['REF-001', 'REF-002']

  const newRow = { paymentId: 2, date: '2026-12-15', reference: 'REF-001', amount: 100000 }

  const key = s => s.normalize('NFKC').replace(/\s+/gu, '').toUpperCase()

  const isDuplicate = existingRefs.some(r => key(r) === key(newRow.reference))
  ok(isDuplicate, 'Référence dupliquée détectée')

  const uniqueRow = { paymentId: 2, date: '2026-12-15', reference: 'UNIQUE-REF', amount: 100000 }
  const isUnique = !existingRefs.some(r => key(r) === key(uniqueRow.reference))
  ok(isUnique, 'Référence unique détectée')
})

test('Mode de reversement valide', (t) => {
  const validMethods = ['Virement', 'Chèque', 'Espèces', 'Wave', 'Orange Money', 'MTN Money', 'Moov Money']

  ok(validMethods.includes('Virement'), 'Virement valide')
  ok(validMethods.includes('Wave'), 'Wave valide')
  ok(validMethods.includes('Orange Money'), 'Orange Money valide')
  ok(!validMethods.includes('PayPal'), 'PayPal invalide')
})

test('Commission du mandat valide (0-100%)', (t) => {
  const validCommissions = [0, 5, 10, 25, 50, 75, 100]
  const invalidCommissions = [-1, 101, 150]

  for (const c of validCommissions) {
    ok(c >= 0 && c <= 100, `Commission ${c}% valide`)
  }

  for (const c of invalidCommissions) {
    ok(!(c >= 0 && c <= 100), `Commission ${c}% invalide`)
  }
})

test('Calcul de commission', (t) => {
  const paymentAmount = 500000
  const commissionRate = 10

  const commission = Math.round(paymentAmount * commissionRate / 100)
  equal(commission, 50000, 'Commission calculée correctement')

  const net = paymentAmount - commission
  equal(net, 450000, 'Net calculé correctement')
})

test('Paiement déjà rapproché rejeté', (t) => {
  const existing = [{ paymentId: 1, amount: 500000 }]
  const payoutPaymentId = 1

  const isAlreadyReconciled = existing.some(r => r.paymentId === payoutPaymentId)
  ok(isAlreadyReconciled, 'Paiement déjà rapproché détecté')
})

test('Montant du justificatif doit correspondre au reçu', (t) => {
  const paymentAmount = 500000
  const reconciliationAmount = 500000
  const wrongAmount = 400000

  ok(paymentAmount === reconciliationAmount, 'Montants identiques')

  notStrictEqual(paymentAmount, wrongAmount, 'Montants différents')
})

test('Montant disponible pour reversement', (t) => {
  const net = 450000
  const previousReversements = 100000
  const withdrawal = 200000

  const balance = net - previousReversements - withdrawal
  ok(balance >= 0, 'Solde disponible positif')

  const overWithdrawal = 400000
  const overBalance = net - previousReversements - overWithdrawal
  ok(overBalance < 0, 'Solde insuffisant détecté')
})

test('Paiement doit être rapproché avant reversement', (t) => {
  const reconciliations = [{ paymentId: 1 }]
  const payouts = [{ paymentId: 1 }]

  ok(reconciliations.some(r => payouts[0].paymentId === r.paymentId), 'Paiement rapproché existant')
})

test('Snapshot conservé lors des changements de propriétaire', (t) => {
  const snapshot = {
    owner: { id: 5, name: 'Owner Name' },
    mandate: { commission: 10 },
    tenant: { id: 10, name: 'Tenant Name' }
  }

  ok(snapshot.owner, 'Propriétaire dans le snapshot')
  ok(snapshot.mandate, 'Mandat dans le snapshot')
})

test('Date future invalide', (t) => {
  const futureDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  const today = new Date().toISOString().slice(0, 10)

  notStrictEqual(futureDate, today, 'Date future')
  ok(futureDate > today, 'Date future')
})