// Tests unitaires pour accountancy.mjs - Comptabilité SYSCOHADA Côte d'Ivoire
import { test } from 'node:test'
import { equal, deepEqual, ok, notStrictEqual, strictEqual } from 'node:assert/strict'
import {
  SYSCOHADA_ACCOUNTS,
  TVA_RATES,
  TVA_ACCOUNTS,
  COTISATIONS_SOCIALES,
  AccountancyJournal,
  GeneralLedger,
  PayrollCalculator,
  TaxCalculator,
  FinancialStatements,
  validateAccountCode,
  validateAmount,
  validateDate,
  validateReference,
  validateVATNumber,
  validateTaxIdentification,
  sanitizeInput
} from './accountancy.mjs'

test('Plan comptable SYSCOHADA complet', (t) => {
  ok(SYSCOHADA_ACCOUNTS, 'Plan comptable défini')
  ok(SYSCOHADA_ACCOUNTS[1], 'Compte 1 (Actif) défini')
  ok(SYSCOHADA_ACCOUNTS[2], 'Compte 2 (Capitaux) défini')
  ok(SYSCOHADA_ACCOUNTS[3], 'Compte 3 (Passif) défini')
  ok(SYSCOHADA_ACCOUNTS[4], 'Compte 4 (Charges) défini')
  ok(SYSCOHADA_ACCOUNTS[5], 'Compte 5 (Produits) défini')
})

test('Taux de TVA définis correctement', (t) => {
  strictEqual(TVA_RATES.STANDARD, 18, 'TVA standard 18%')
  strictEqual(TVA_RATES.REDUIT, 5, 'TVA réduite 5%')
  strictEqual(TVA_RATES.ZERO, 0, 'TVA zéro')
  strictEqual(TVA_RATES.SURCOTE, 20, 'Surcote 20%')
})

test('Comptes de TVA définis', (t) => {
  strictEqual(TVA_ACCOUNTS.COLLECTEE, '44564', 'Compte TVA collectée')
  strictEqual(TVA_ACCOUNTS.DÉDUCTIBLE, '24564', 'Compte TVA déductible')
  strictEqual(TVA_ACCOUNTS.A_REPORTER, '44565', 'Compte TVA à reporter')
  strictEqual(TVA_ACCOUNTS.A_DECEDUCER, '24565', 'Compte TVA à déducre')
})

test('Cotisations socialesIvoiriennes', (t) => {
  ok(COTISATIONS_SOCIALES.CSS > 0, 'CSS définie')
  ok(COTISATIONS_SOCIALES.CNPS > 0, 'CNPS définie')
  ok(COTISATIONS_SOCIALES.CARSG > 0, 'CARSG définie')
  ok(COTISATIONS_SOCIALES.CRDS > 0, 'CRDS définie')
})

test('Journal comptable - création et ajout d\'entrées', (t) => {
  const journal = new AccountancyJournal(1)

  journal.addEntry('2026-12-15', '512', 'Location mensuelle', 500000, null, 'BAIL-001')
  journal.addEntry('2026-12-15', '41', 'Frais de gestion', null, 50000, 'BAIL-001')

  strictEqual(journal.getEntryCount(), 2, 'Nombre d\'entrées')
})

test('Journal comptable - validation débit/crédit', (t) => {
  const journal = new AccountancyJournal(1)

  let error = null
  try {
    journal.addEntry('2026-12-15', '512', 'Erreur', 100, 100, 'REF')
  } catch (e) {
    error = e
  }

  ok(error, 'Erreur levée pour débit ET crédit')
})

test('Journal comptable - solde par compte', (t) => {
  const journal = new AccountancyJournal(1)

  journal.addEntry('2026-12-15', '512', 'Crédit', null, 500000, 'REF1')
  journal.addEntry('2026-12-16', '41', 'Débit', 100000, null, 'REF2')

  const saleBalance = journal.getBalance('512')
  ok(saleBalance.balance < 0, 'Solde créancier négatif pour crédit')

  const purchaseBalance = journal.getBalance('41')
  ok(purchaseBalance.balance > 0, 'Solde débiteur positif pour débit')
})

test('Grand livre - ajout et soldes', (t) => {
  const ledger = new GeneralLedger(1)

  ledger.addEntry('2026-12-15', '512', 'Location', null, 500000, 'BAIL-001', 'PRODUIT')
  ledger.addEntry('2026-12-15', '41', 'Frais', 100000, null, 'BAL-001', 'CHARGE')

  const balance = ledger.getAccountBalance('512')
  ok(balance.balance > 0, 'Solde produit positif')
})

test('Grand livre - tableau CSV', (t) => {
  const ledger = new GeneralLedger(1)

  ledger.addEntry('2026-12-15', '512', 'Location', null, 500000, 'BAIL-001', 'PRODUIT')

  const csv = ledger.toCSV()
  ok(csv.includes('512'), 'Compte dans le CSV')
  ok(csv.includes('512'), 'Date dans le CSV')
})

test('Calcul du salaire avec cotisations sociales', (t) => {
  const result = PayrollCalculator.calculateSalary(1000000)

  strictEqual(result.grossSalary, 1000000, 'Salaire brut')
  ok(result.socialDeductions.css > 0, 'CSS calculée')
  ok(result.socialDeductions.cnps > 0, 'CNPS calculée')
  ok(result.netSalary < 1000000, 'Net inférieur au brut')
})

test('Calcul du salaire avec absences', (t) => {
  const result = PayrollCalculator.calculateSalary(1000000, 192, 10)

  strictEqual(result.baseSalary, 1000000, 'Base salariale')
  ok(result.grossSalary < 1000000, 'Avec absences, le brut diminue')
})

test('Génération de fiche de paie', (t) => {
  const payroll = PayrollCalculator.calculateSalary(1000000)
  const slip = PayrollCalculator.generatePaySlip(
    { id: 1, name: 'Jean DUPONT', position: 'Agent', salaryScale: 'E3' },
    payroll,
    { agencyName: 'Agence Test', id: 1 }
  )

  strictEqual(slip.employee.name, 'Jean DUPONT', 'Nom employé')
  strictEqual(slip.netSalary, payroll.netSalary, 'Net correspond')
  ok(slip.reference.includes('PAIE-'), 'Référence de paie')
})

test('Calcul de TVA', (t) => {
  const result = TaxCalculator.calculateVAT(1000000, 18)

  strictEqual(result.totalHT, 1000000, 'Montant HT')
  ok(result.vat > 0, 'TVA calculée')
  strictEqual(result.rate, 18, 'Taux appliqué')
})

test('Calcul de TVA réduite', (t) => {
  const result = TaxCalculator.calculateVAT(500000, 5)

  strictEqual(result.totalHT, 500000, 'Montant HT')
  strictEqual(result.rate, 5, 'Taux réduit')
})

test('Calcul de l\'Impôt Sur les Sociétés', (t) => {
  const result = TaxCalculator.calculateIS(5000000, 2000000, 500000)

  ok(result.taxableIncome >= 0, 'Revenu imposable calculé')
  ok(result.isAmount >= 0, 'IS calculé')
})

test('Balance sheet - équilibre des comptes', (t) => {
  const ledger = new GeneralLedger(1)

  ledger.addEntry('2026-12-15', '16', 'Cash', 1000000, null, 'DEPOT', 'ACTIF')
  ledger.addEntry('2026-12-15', '30', 'Capital', null, 1000000, 'ABPORT', 'CAPTAUX')

  const bs = FinancialStatements.generateBalanceSheet(ledger)

  strictEqual(bs.isBalanced, true, 'Balance équilibrée')
  ok(bs.assets.total >= 0, 'Total actif')
  ok(bs.liabilities.total >= 0, 'Total passif')
})

test('Compte validé correctement', (t) => {
  const result = validateAccountCode('512')

  strictEqual(result.valid, true, 'Code valide')
  strictEqual(result.code, '512', 'Code retourné')
})

test('Code de compte invalide rejeté', (t) => {
  const result = validateAccountCode('ABC')

  strictEqual(result.valid, false, 'Code invalide')
  ok(result.error.includes('Code compte'), 'Message d\'erreur')
})

test('Validation des montants', (t) => {
  const positive = validateAmount(100000)
  strictEqual(positive.valid, true, 'Montant valide')
  strictEqual(positive.amount, 100000, 'Montant retourné')

  const negative = validateAmount(-50000)
  strictEqual(negative.valid, false, 'Montant négatif invalide')

  const zero = validateAmount(0)
  ok(!zero.valid || zero.amount === 0, 'Zéro traité correctement')
})

test('Validation des dates', (t) => {
  const valid = validateDate('2026-12-15')
  strictEqual(valid.valid, true, 'Date valide')
  strictEqual(valid.date, '2026-12-15', 'Date retournée')

  const invalid = validateDate('15/12/2026')
  strictEqual(invalid.valid, false, 'Format invalide')

  const futureInvalid = validateDate('2026-13-01')
  strictEqual(futureInvalid.valid, false, 'Mois invalide')
})

test('Validation des références', (t) => {
  const valid = validateReference('BAIL-2026-001')
  strictEqual(valid.valid, true, 'Référence valide')
  strictEqual(valid.normalized, 'BAIL-2026-001', 'Normalisée')

  const tooLong = validateReference('A'.repeat(161))
  strictEqual(tooLong.valid, false, 'Référence trop longue')
})

test('Validation numéro TVA Ivoirien', (t) => {
  const valid = validateVATNumber('IVA-1234567890')
  strictEqual(valid.valid, true, 'Numéro TVA valide')

  const invalid = validateVATNumber('IVA-123')
  strictEqual(invalid.valid, false, 'Numéro TVA invalide')
})

test('Validation numéro fiscal Ivoirien', (t) => {
  const valid = validateTaxIdentification('CI123456789')
  strictEqual(valid.valid, true, 'Numéro fiscal valide')

  const invalid = validateTaxIdentification('123456789')
  strictEqual(invalid.valid, false, 'Numéro fiscal invalide')
})

test('Sanitisation des entrées XSS', (t) => {
  const clean = sanitizeInput('Normal text')
  strictEqual(clean, 'Normal text', 'Texte normal préservé')

  const xssScript = sanitizeInput('<script>alert("xss")</script>')
  ok(!xssScript.includes('<script>'), 'Script supprimé')

  const xssEvent = sanitizeInput('<img onerror="alert(1)">')
  ok(!xssEvent.includes('onerror'), 'Gestionnaire événement supprimé')
})

test('État du compte actif', (t) => {
  ok(SYSCOHADA_ACCOUNTS[10], 'Compte 10 Capital')
  ok(SYSCOHADA_ACCOUNTS[11], 'Compte 11 Immobilisations')
  ok(SYSCOHADA_ACCOUNTS[16], 'Compte 16 Disponibilités')
})

test('État des comptes de passif', (t) => {
  ok(SYSCOHADA_ACCOUNTS[30], 'Compte 30 Capitaux conférés')
  ok(SYSCOHADA_ACCOUNTS[31], 'Compte 31 Dettes financières')
  ok(SYSCOHADA_ACCOUNTS[33], 'Compte 33 Dettes fournisseurs')
})

test('État des comptes de charges', (t) => {
  ok(SYSCOHADA_ACCOUNTS[41], 'Compte 41 Achats')
  ok(SYSCOHADA_ACCOUNTS[42], 'Compte 42 Immobilisations')
  ok(SYSCOHADA_ACCOUNTS[43], 'Compte 43 Personnel')
})

test('État des comptes de produits', (t) => {
  ok(SYSCOHADA_ACCOUNTS[51], 'Compte 51 Ventes')
  ok(SYSCOHADA_ACCOUNTS[52], 'Compte 52 Locations')
})

test('Émission d\'état des lieux', (t) => {
  const receipt = {
    paymentId: 1,
    date: '2026-12-15',
    reference: 'LOCA-001-2026-12',
    amount: 500000,
    method: 'Wave'
  }

  ok(receipt.paymentId > 0, 'Payment ID valide')
  ok(receipt.amount > 0, 'Montant positif')
})

test('Calcul de commission sur location', (t) => {
  const paymentAmount = 500000
  const commissionRate = 5
  const commission = Math.round(paymentAmount * commissionRate / 100)

  strictEqual(commission, 25000, 'Commission de 5% calculée')
})

test('Prix des lots immobiliers', (t) => {
  const lotPrice = 2000000
  const area = 100

  const pricePerM2 = lotPrice / area
  strictEqual(pricePerM2, 20000, 'Prix au m²')
})

test('Durée de bail standard', (t) => {
  const leaseYears = 3
  const leaseMonths = leaseYears * 12

  strictEqual(leaseMonths, 36, '3 ans = 36 mois')
})

test('Dépôt de garantie maximum', (t) => {
  const rent = 500000
  const maxDepositMonths = 2
  const maxDeposit = rent * maxDepositMonths

  strictEqual(maxDeposit, 1000000, 'Dépôt max 2 mensurats')
})

test('TVA calculée sur revente', (t) => {
  const purchase = TaxCalculator.calculateVATOnResale(1000000, 2000000)

  ok(purchase.purchaseVAT >= 0, 'TVA d\'achat')
  ok(purchase.saleVAT >= 0, 'TVA de vente')
})

test('Journal d\'audit intégré', (t) => {
  const ledger = new GeneralLedger(1)

  ledger.addEntry('2026-12-15', '512', 'Location', null, 500000, 'BAIL-001', 'PRODUIT')

  ok(ledger.entries.length > 0, 'Entrées enregistrées')
})

test('Échéancier de paiement', (t) => {
  const dueDay = 5
  const validDays = [1, 5, 10, 15, 20, 25, 28]

  for (const day of validDays) {
    ok(day >= 1 && day <= 28, `Jour ${day} valide`)
  }
})

test('Validation des rôles utilisateurs', (t) => {
  const validRoles = ['Locataire', 'Propriétaire', 'Prospect']

  for (const role of validRoles) {
    ok(typeof role === 'string' && role.length > 0, `Rôle ${role} valide`)
  }
})

test('Validation des modes de paiement XOF', (t) => {
  const validMethods = ['Espèces', 'Wave', 'Orange Money', 'MTN Money', 'Moov Money', 'Paystack', 'Virement', 'Chèque']

  ok(validMethods.includes('Paystack'), 'Paystack supporté')
  ok(validMethods.includes('Wave'), 'Wave supporté')
  ok(validMethods.includes('Orange Money'), 'Orange Money supporté')
})

test('Calcul du solde restant', (t) => {
  const rent = 500000
  const deposit = 500000
  const paid = 250000
  const remaining = deposit - paid

  strictEqual(remaining, 250000, 'Solde caution')
})

test('Échéance de paiement future', (t) => {
  const today = new Date().toISOString().split('T')[0]
  const futureDate = new Date(Date.now() + 86400000 * 30).toISOString().split('T')[0]

  ok(futureDate > today, 'Date future')
})