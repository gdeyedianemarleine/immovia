// The store calls this validator inside BEGIN IMMEDIATE. Payment snapshots
// retain the commission and owner even when the property changes hands.
export const financeSchema = Object.freeze({
  reconciliations:'paymentId date reference amount',
  payouts:'paymentId date reference amount method'
})

export function validateFinance(kind, row, { get, list, check, actor }) {
  check(Number.isSafeInteger(row.paymentId) && row.paymentId > 0, 'Sélectionnez un reçu.')
  const p = get('payments', row.paymentId)
  check(row.date >= p.date && row.date <= new Date().toISOString().slice(0,10),
    'La date doit être comprise entre le paiement et aujourd’hui.')
  check(Number.isSafeInteger(row.amount) && row.amount > 0, 'Montant positif en francs CFA requis.')
  const key = s => s.normalize('NFKC').replace(/\s+/gu,'').toUpperCase()
  check(key(row.reference).length > 0 && row.reference.length <= 160, 'Référence du justificatif requise, 160 caractères maximum.')
  const existing = list(kind)
  check(!existing.some(r=>key(r.reference)===key(row.reference)), 'Référence déjà utilisée pour cette opération.', 409)
  const { owner, mandate } = p.snapshot
  row.actor = actor
  row.createdAt = new Date().toISOString()
  row.ownerId = owner.id
  row.receipt = p.receipt
  if (kind === 'reconciliations') {
    check(!existing.some(r=>r.paymentId===p.id), 'Ce paiement est déjà rapproché.', 409)
    check(row.amount === p.amount, 'Le montant du justificatif ne correspond pas au reçu.')
    row.method = p.method
    return
  }
  const reconciliation = list('reconciliations').find(r=>r.paymentId===p.id)
  check(reconciliation, 'Rapprochez d’abord le paiement.')
  check(mandate && Number.isFinite(mandate.commission) && mandate.commission>=0 && mandate.commission<=100,
    'Aucun mandat exploitable sur ce reçu. Reversement bloqué.')
  check(['Virement','Chèque','Espèces','Wave','Orange Money','MTN Money','Moov Money'].includes(row.method),
    'Mode de reversement non reconnu.')
  row.reconciliationId = reconciliation.id
  row.rate = mandate.commission
  row.commission = Math.round(p.amount * mandate.commission / 100)
  row.net = p.amount - row.commission
  row.previous = existing.filter(r=>r.paymentId===p.id).reduce((sum,r)=>sum+r.amount,0)
  row.balance = row.net - row.previous - row.amount
  check(row.balance>=0,'Le montant dépasse le net disponible après commission et reversements précédents.',409)
}
