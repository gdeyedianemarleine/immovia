// Module SYSCOHADA - Comptabilité pour la Côte d'Ivoire
// Conforme au Plan Comptable GénéralIvoirien

const SYSCOHADA_ACCOUNTS = {
  // 1 - Comptes patrimoniaux (Actif)
  1: { code: '1', name: 'Actif', type: 'PATRI', children: {} },
  10: { code: '10', name: 'Capital', type: 'ACTIF' },
  11: { code: '11', name: 'Immobilisations', type: 'ACTIF' },
  12: { code: '12', name: 'Immobilisations Financières', type: 'ACTIF' },
  13: { code: '13', name: 'Stocks et DISPONIBLES', type: 'ACTIF' },
  14: { code: '14', name: 'Créants', type: 'ACTIF' },
  15: { code: '15', name: 'Fonds de roulement', type: 'ACTIF' },
  16: { code: '16', name: 'Disponibilités', type: 'ACTIF' },

  // 2 - Comptes patrimoniaux (Capitaux)
  2: { code: '2', name: 'Capitaux propres', type: 'PATRI' },
  20: { code: '20', name: 'Capital', type: 'CAPTAUX' },
  21: { code: '21', name: 'Réserves', type: 'CAPTAUX' },
  22: { code: '22', name: 'Résultat de l\'exercice', type: 'CAPTAUX' },

  // 3 - Comptes de passif (Passif)
  3: { code: '3', name: 'Passif', type: 'PASSIF' },
  30: { code: '30', name: 'Capitaux conférés et apportés', type: 'PASSIF' },
  31: { code: '31', name: 'Dettes financières', type: 'PASSIF' },
  32: { code: '32', name: 'Dettes fiscales et sociales', type: 'PASSIF' },
  33: { code: '33', name: 'Dettes fournisseurs', type: 'PASSIF' },
  34: { code: '34', name: 'Engagements', type: 'PASSIF' },

  // 4 - Comptes de charges (Charges)
  4: { code: '4', name: 'Charges', type: 'CHARGE' },
  41: { code: '41', name: 'Achats et fournitures', type: 'CHARGE' },
  42: { code: '42', name: 'Achats de biens immobiliers', type: 'CHARGE' },
  43: { code: '43', name: ' charges de personnel', type: 'CHARGE' },
  44: { code: '44', name: 'Charges financières', type: 'CHARGE' },
  45: { code: '45', name: 'Autres charges', type: 'CHARGE' },

  // 5 - Comptes de produits (Produits)
  5: { code: '5', name: 'Produits', type: 'PRODUIT' },
  51: { code: '51', name: 'Ventes de biens immobiliers', type: 'PRODUIT' },
  52: { code: '52', name: 'Locations et loyers', type: 'PRODUIT' },
  53: { code: '53', name: 'Produits financiers', type: 'PRODUIT' },
  54: { code: '54', name: 'Autres produits', type: 'PRODUIT' },

  // 6 - Comptes d'engagements
  6: { code: '6', name: 'Engagements', type: 'ENGAGE' },

  // 7 - Comptes d'opérations
  7: { code: '7', name: 'Opérations courantes', type: 'OPERATION' }
}

const TVA_RATES = {
  STANDARD: 18,
  REDUIT: 5,
  ZERO: 0,
  SURCOTE: 20
}

const TVA_ACCOUNTS = {
  COLLECTEE: '44564',
  DÉDUCTIBLE: '24564',
  A_REPORTER: '44565',
  A_DECEDUCER: '24565'
}

const COTISATIONS_SOCIALES = {
  CSS: 0.16, // Contribution Sociale de Protection
  CNPS: 0.08, // Caisse Nationale de Prévoyance des Salariés
  CARSG: 0.02, // Caisse d'Assurance Retraite et de Gestion des Allocations de Solidarité
  CRDS: 0.015 // Contribution de Recouvrement de la Dotation Spécifique
}

export class AccountancyJournal {
  constructor(agencyId) {
    this.agencyId = agencyId
    this.entries = []
    this.date = new Date().toISOString().split('T')[0]
  }

  addEntry(date, accountCode, description, debit, credit, reference) {
    if (debit && credit) {
      throw new Error('Un écriture doit être au débit OU au crédit')
    }
    if (!debit && !credit) {
      throw new Error('Un écriture doit avoir un montant')
    }

    this.entries.push({
      date,
      accountCode: String(accountCode),
      description,
      debit: debit || 0,
      credit: credit || 0,
      reference,
      timestamp: new Date().toISOString()
    })
  }

  getBalance(accountCode) {
    const code = String(accountCode)
    const debits = this.entries
      .filter(e => e.accountCode === code && e.debit)
      .reduce((sum, e) => sum + e.debit, 0)
    const credits = this.entries
      .filter(e => e.accountCode === code && e.credit)
      .reduce((sum, e) => sum + e.credit, 0)
    return { debits, credits, balance: debits - credits }
  }

  toLedger() {
    return this.entries.slice().sort((a, b) => a.date.localeCompare(b.date))
  }

  getEntryCount() {
    return this.entries.length
  }
}

export class GeneralLedger {
  constructor(agencyId) {
    this.agencyId = agencyId
    this.accounts = new Map()
    this.entries = []
  }

  addEntry(date, accountCode, description, debit, credit, reference, kind = 'OPERATION') {
    const code = String(accountCode)
    if (!this.accounts.has(code)) {
      this.accounts.set(code, {
        code,
        name: SYSCOHADA_ACCOUNTS[code]?.name || `Compte ${code}`,
        entries: [],
        type: SYSCOHADA_ACCOUNTS[code]?.type || 'AUTRE'
      })
    }

    const entry = {
      date,
      accountCode: code,
      description,
      debit: debit || 0,
      credit: credit || 0,
      reference,
      kind,
      timestamp: new Date().toISOString()
    }

    this.entries.push(entry)
    this.accounts.get(code).entries.push(entry)
  }

  getAccountBalance(code) {
    const account = this.accounts.get(String(code))
    if (!account) return { balance: 0, type: 'INEXISTANT' }

    const balance = account.entries.reduce((sum, e) => {
      return account.type === 'ACTIF' || account.type === 'CHARGE'
        ? sum + e.debit - e.credit
        : sum + e.credit - e.debit
    }, 0)

    return { balance, type: account.type, entries: account.entries.length }
  }

  getClosingBalances() {
    const balances = {}
    for (const [code, account] of this.accounts) {
      balances[code] = this.getAccountBalance(code)
    }
    return balances
  }

  toCSV() {
    const lines = ['date;compte;description;débit;crédit;reference;type']
    for (const entry of this.entries) {
      lines.push(`${entry.date};${entry.accountCode};${entry.description};${entry.debit};${entry.credit};${entry.reference};${entry.kind}`)
    }
    return lines.join('\n')
  }

  toPDFFormat() {
    const header = 'PLAN_COMPTABLE_IVOIRIAN;CLOSE_DATE:' + new Date().toISOString()
    const footer = 'END_TRANSMISSION'
    const data = this.toCSV()
    return { header, data, footer }
  }
}

export class PayrollCalculator {
  static calculateSalary(baseSalary, hoursWorked = 192, absenteeism = 0) {
    const grossSalary = baseSalary * (1 - absenteeism / 192)

    const css = grossSalary * COTISATIONS_SOCIALES.CSS
    const cnps = grossSalary * COTISATIONS_SOCIALES.CNPS
    const cars = grossSalary * COTISATIONS_SOCIALES.CARSG
    const crds = grossSalary * COTISATIONS_SOCIALES.CRDS

    const socialDeductions = css + cnps + cars + crds
    const netSalary = grossSalary - socialDeductions

    return {
      baseSalary,
      hoursWorked,
      absenteeism,
      grossSalary: Math.round(grossSalary),
      socialDeductions: {
        css: Math.round(css),
        cnps: Math.round(cnps),
        cars: Math.round(cars),
        crds: Math.round(crds),
        total: Math.round(socialDeductions)
      },
      netSalary: Math.round(netSalary),
      employerCosts: Math.round(grossSalary * 1.25)
    }
  }

  static generatePaySlip(employee, payroll, agency) {
    const slip = {
      agency,
      employee: {
        id: employee.id,
        name: employee.name,
        position: employee.position,
        salaryScale: employee.salaryScale
      },
      period: payroll.period || new Date().toISOString().split('T')[0],
      earnings: payroll,
      totalGross: payroll.grossSalary || 0,
      totalDeductions: payroll.socialDeductions?.total || 0,
      netSalary: payroll.netSalary || 0,
      employerCosts: payroll.employerCosts || 0,
      createdAt: new Date().toISOString(),
      reference: `PAIE-${employee.id}-${payroll.period}`
    }
    return slip
  }
}

export class TaxCalculator {
  static calculateVAT(amount, rate = TVA_RATES.STANDARD) {
    const vat = amount * rate / 100
    const totalHT = amount
    const totalTTC = amount + vat
    return { totalHT, vat, totalTTC, rate }
  }

  static calculateIS(revenue, expenses, fixedAssetsDepreciation = 0) {
    const taxableIncome = revenue - expenses - fixedAssetsDepreciation
    const isRate = 0.30 // 30% pour la Côte d'Ivoire
    const isAmount = Math.max(0, taxableIncome) * isRate
    return { revenue, expenses, taxableIncome, isRate, isAmount }
  }

  static calculateVATOnResale(purchaseAmount, saleAmount) {
    const purchaseVAT = purchaseAmount * TVA_RATES.STANDARD / 100
    const saleVAT = saleAmount * TVA_RATES.SURCOTE / 100
    const vatDifference = saleVAT - purchaseVAT
    return { purchaseVAT, saleVAT, vatDifference }
  }
}

export class FinancialStatements {
  static generateBalanceSheet(ledger) {
    const balances = ledger.getClosingBalances()

    const assets = {
      current: 0,
      fixed: 0,
      financial: 0,
      total: 0
    }

    const liabilities = {
      capital: 0,
      debt: 0,
      provisions: 0,
      total: 0
    }

    for (const [code, { balance }] of Object.entries(balances)) {
      if (code.startsWith('1')) {
        assets.current += balance
      } else if (code.startsWith('11')) {
        assets.fixed += balance
      } else if (code.startsWith('12')) {
        assets.financial += balance
      } else if (code.startsWith('2')) {
        liabilities.capital += balance
      } else if (code.startsWith('3')) {
        liabilities.debt += balance
      }
    }

    assets.total = assets.current + assets.fixed + assets.financial
    liabilities.total = liabilities.capital + liabilities.debt

    return {
      assets,
      liabilities,
      equity: liabilities.capital,
      total: assets.total,
      isBalanced: Math.abs(assets.total - liabilities.total) < 1
    }
  }

  static generateIncomeStatement(journal) {
    const revenues = journal.entries
      .filter(e => e.accountCode.startsWith('5') && e.credit)
      .reduce((sum, e) => sum + e.credit, 0)

    const expenses = journal.entries
      .filter(e => e.accountCode.startsWith('4') && e.debit)
      .reduce((sum, e) => sum + e.debit, 0)

    return {
      revenues: Math.round(revenues),
      expenses: Math.round(expenses),
      netProfit: Math.round(revenues - expenses)
    }
  }
}

export function validateAccountCode(code) {
  const codeStr = String(code)
  if (!/^\d{2,6}$/.test(codeStr)) {
    return { valid: false, error: 'Code compte invalide (format: 2-6 chiffres)' }
  }
  return { valid: true, code: codeStr }
}

export function validateAmount(amount) {
  const num = Number(amount)
  if (isNaN(num) || num < 0) {
    return { valid: false, error: 'Montant invalide' }
  }
  if (num > 999999999999) {
    return { valid: false, error: 'Montant dépasse la limite' }
  }
  return { valid: true, amount: num }
}

export function validateDate(dateStr) {
  const regex = /^\d{4}-\d{2}-\d{2}$/
  if (!regex.test(dateStr)) {
    return { valid: false, error: 'Format date invalide (YYYY-MM-DD)' }
  }
  const date = new Date(dateStr)
  if (isNaN(date.getTime())) {
    return { valid: false, error: 'Date invalide' }
  }
  return { valid: true, date: dateStr }
}

export function validateReference(ref) {
  if (!ref || typeof ref !== 'string') {
    return { valid: false, error: 'Référence requise' }
  }
  if (ref.length > 160) {
    return { valid: false, error: 'Référence trop longue (max 160 caractères)' }
  }
  const normalized = ref.normalize('NFKC').replace(/\s+/gu, '').toUpperCase()
  return { valid: true, normalized, original: ref }
}

export function validateVATNumber(vatNumber) {
  const ivorianPattern = /^IVA-\d{10}$/
  if (!ivorianPattern.test(vatNumber)) {
    return { valid: false, error: 'Numéro TVA invalide (format: IVA-XXXXXXXXXX)' }
  }
  return { valid: true, vatNumber }
}

export function validateTaxIdentification(taxId) {
  const pattern = /^CI[\dA-Z]{9}$/
  if (!pattern.test(taxId)) {
    return { valid: false, error: 'Numéro fiscal invalide (format: CIXXXXXXXXX)' }
  }
  return { valid: true, taxId }
}

export function sanitizeInput(input) {
  if (typeof input !== 'string') return ''
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/on\w+="[^"]*"/gi, '')
    .trim()
}

export {
  SYSCOHADA_ACCOUNTS,
  TVA_RATES,
  TVA_ACCOUNTS,
  COTISATIONS_SOCIALES
}