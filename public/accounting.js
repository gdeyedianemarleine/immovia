;(() => {
  const CATEGORIES = [
    'Entretien & Réparations',
    'Charges locatives',
    'Taxes & Impôts fonciers',
    'Assurance',
    'Frais bancaires & Mobile Money',
    'Honoraires & Frais de gestion',
    'Autre'
  ]
  const IMPUTERS = ['Propriétaire', 'Agence', 'Locataire']
  const METHODS = ['Espèces', 'Wave', 'Orange Money', 'MTN Money', 'Moov Money', 'Virement', 'Chèque']
  const TABS = [
    ['synthese', 'Synthèse & Trésorerie'],
    ['depenses', 'Dépenses & Charges'],
    ['journal', 'Journal & Grand Livre'],
    ['balance', 'Balance & Résultat'],
    ['mandants', 'Mandants & Impayés']
  ]
  const JOURNALS = [
    ['EN', 'Encaissements'],
    ['CA', 'Cautions'],
    ['RE', 'Restitutions'],
    ['RV', 'Reversements'],
    ['DE', 'Dépenses']
  ]

  const fold = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const numFmt = n => (n ? money(n) : '0 FCFA')
  const signedMoney = n => (n < 0 ? '−' + money(Math.abs(n)) : money(n))
  const endOfMonth = ym => {
    const [y, m] = ym.split('-').map(Number)
    return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
  }

  let scope = ''
  let activeTab = 'synthese'
  let fromDate = ''
  let toDate = ''
  let fetchSeq = 0
  let lastReport = null

  let expQuery = ''
  let expCategory = ''
  let expImputer = ''

  let jnlJournal = ''
  let jnlAccount = ''
  let jnlQuery = ''

  function ensurePeriod() {
    const key = (sessionUser?.id || 0) + '/' + month
    if (scope !== key) {
      scope = key
      fromDate = month + '-01'
      toDate = endOfMonth(month)
      expQuery = ''
      expCategory = ''
      expImputer = ''
      jnlJournal = ''
      jnlAccount = ''
      jnlQuery = ''
    }
  }

  function csvCell(v) {
    let s = String(v ?? '')
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s
    return '"' + s.replace(/"/g, '""') + '"'
  }

  function exportFecCsv(report) {
    if (!report) return toast('Aucune donnée comptable à exporter.', 'error')
    const header = [
      'JournalCode', 'JournalLib', 'EcritureNum', 'EcritureDate',
      'CompteNum', 'CompteLib', 'CompAuxLib', 'PieceRef',
      'PieceDate', 'EcritureLib', 'Debit', 'Credit', 'ModeReglement'
    ]
    const lines = [header.map(csvCell).join(';')]
    for (const e of report.entries || []) {
      lines.push([
        e.journal,
        e.journalLabel,
        e.id,
        e.date,
        e.account,
        e.accountLabel,
        e.thirdParty,
        e.piece,
        e.date,
        e.label,
        e.debit || 0,
        e.credit || 0,
        e.channel || ''
      ].map(csvCell).join(';'))
    }
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `immovia-fec-${report.period.from}-${report.period.to}.csv`
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    toast('Export CSV SYSCOHADA téléchargé')
  }

  function printAccountingReport(report) {
    if (!report) return toast('Aucune donnée à imprimer.', 'error')
    const agency = state.agency[0] || {}
    const { trialBalance, incomeStatement, treasury, ownerBalances, agedReceivables, period, kpis } = report
    const html = `
      <div class="acc-print-doc">
        <header class="acc-print-head">
          <div>
            <h1>${esc(agency.name || 'Agence immobilière')}</h1>
            <p>${esc([agency.address, agency.phone, agency.email].filter(Boolean).join(' · '))}${agency.license ? ' · Agrément ' + esc(agency.license) : ''}</p>
          </div>
          <div>
            <h2>État comptable SYSCOHADA</h2>
            <p>Période : du ${fmtDate(period.from)} au ${fmtDate(period.to)}</p>
          </div>
        </header>
        <h3>Synthèse de la période</h3>
        <table>
          <tbody>
            <tr><th>Loyers encaissés</th><td>${money(kpis.totalCollected)}</td><th>Honoraires de gestion</th><td>${money(kpis.totalCommissions)}</td></tr>
            <tr><th>Dépenses enregistrées</th><td>${money(kpis.totalExpenses)}</td><th>Reversements mandants</th><td>${money(kpis.totalPayouts)}</td></tr>
            <tr><th>Trésorerie nette période</th><td>${signedMoney(kpis.treasuryNet)}</td><th>Résultat net agence</th><td>${signedMoney(kpis.netResult)}</td></tr>
          </tbody>
        </table>
        <h3>Trésorerie par canal</h3>
        <table>
          <thead><tr><th>Canal</th><th>Entrées</th><th>Sorties</th><th>Solde net</th></tr></thead>
          <tbody>
            ${treasury.channels.map(c => `<tr><td>${esc(c.channel)}</td><td>${money(c.inflows)}</td><td>${money(c.outflows)}</td><td>${signedMoney(c.net)}</td></tr>`).join('')}
            <tr><th>Total</th><th>${money(treasury.totals.inflows)}</th><th>${money(treasury.totals.outflows)}</th><th>${signedMoney(treasury.totals.net)}</th></tr>
          </tbody>
        </table>
        <h3>Balance générale SYSCOHADA</h3>
        <table>
          <thead><tr><th>Compte</th><th>Intitulé</th><th>Débit</th><th>Crédit</th><th>Solde débiteur</th><th>Solde créditeur</th></tr></thead>
          <tbody>
            ${trialBalance.rows.map(r => `<tr><td>${esc(r.account)}</td><td>${esc(r.label)}</td><td>${money(r.debit)}</td><td>${money(r.credit)}</td><td>${money(r.debitBalance)}</td><td>${money(r.creditBalance)}</td></tr>`).join('') || '<tr><td colspan="6">Aucune écriture sur la période.</td></tr>'}
            <tr><th colspan="2">Totaux</th><th>${money(trialBalance.totals.debit)}</th><th>${money(trialBalance.totals.credit)}</th><th>${money(trialBalance.totals.debitBalance)}</th><th>${money(trialBalance.totals.creditBalance)}</th></tr>
          </tbody>
        </table>
        <h3>Compte de résultat agence</h3>
        <table>
          <tbody>
            <tr><th>Total produits (Classe 7)</th><td>${money(incomeStatement.totalRevenues)}</td></tr>
            <tr><th>Total charges agence (Classe 6)</th><td>${money(incomeStatement.totalCharges)}</td></tr>
            <tr><th>Résultat net</th><td><strong>${signedMoney(incomeStatement.netResult)}</strong></td></tr>
            <tr><th>TVA indicative (18 % sur honoraires)</th><td>${money(incomeStatement.tvaEstimate)}</td></tr>
          </tbody>
        </table>
        <h3>Soldes des propriétaires mandants</h3>
        <table>
          <thead><tr><th>Propriétaire</th><th>Encaissé</th><th>Commissions</th><th>Dépenses</th><th>Reversé</th><th>Net disponible</th></tr></thead>
          <tbody>
            ${ownerBalances.map(o => `<tr><td>${esc(o.ownerName)}</td><td>${money(o.collected)}</td><td>${money(o.commissions)}</td><td>${money(o.ownerExpenses)}</td><td>${money(o.payouts)}</td><td>${signedMoney(o.netAvailable)}</td></tr>`).join('') || '<tr><td colspan="6">Aucun mandant.</td></tr>'}
          </tbody>
        </table>
        <h3>Balance âgée des impayés au ${fmtDate(period.today)}</h3>
        <table>
          <thead><tr><th>Locataire</th><th>Bien</th><th>0–30 j</th><th>31–60 j</th><th>&gt; 60 j</th><th>Total dû</th></tr></thead>
          <tbody>
            ${agedReceivables.rows.map(r => `<tr><td>${esc(r.tenantName)}</td><td>${esc(r.propertyName)}</td><td>${money(r.b0_30)}</td><td>${money(r.b31_60)}</td><td>${money(r.b60plus)}</td><td>${money(r.total)}</td></tr>`).join('') || '<tr><td colspan="6">Aucun loyer impayé à cette date.</td></tr>'}
            <tr><th colspan="2">Totaux impayés</th><th>${money(agedReceivables.totals.b0_30)}</th><th>${money(agedReceivables.totals.b31_60)}</th><th>${money(agedReceivables.totals.b60plus)}</th><th>${money(agedReceivables.totals.total)}</th></tr>
          </tbody>
        </table>
        <footer>Document généré depuis ImmoVia · Référentiel SYSCOHADA (FCFA). Vérifiez les pièces justificatives originales avant clôture fiscale.</footer>
      </div>`
    printSheet(`Comptabilité ${period.from} au ${period.to}`, html)
  }

  function renderSynthese(report) {
    const { kpis, treasury, incomeStatement } = report
    return `
      <div class="kpis acc-kpis">
        <div class="panel kpi"><span><i>${icon('coins', 18)}</i>Encaissements loyers</span><strong>${money(kpis.totalCollected)}</strong><small>Honoraires : ${money(kpis.totalCommissions)}</small></div>
        <div class="panel kpi"><span><i>${icon('bank', 18)}</i>Trésorerie nette période</span><strong>${signedMoney(kpis.treasuryNet)}</strong><small>Entrées ${money(treasury.totals.inflows)} · Sorties ${money(treasury.totals.outflows)}</small></div>
        <div class="panel kpi"><span><i>${icon('wallet', 18)}</i>Dépenses enregistrées</span><strong>${money(kpis.totalExpenses)}</strong><small>Reversements : ${money(kpis.totalPayouts)}</small></div>
        <div class="panel kpi"><span><i>${icon('trend', 18)}</i>Résultat net agence</span><strong>${signedMoney(kpis.netResult)}</strong><small>Impayés à date : ${money(kpis.totalReceivables)}</small></div>
      </div>
      <div class="acc-grid">
        <section class="panel acc-card">
          <div class="acc-card-head"><h2>Trésorerie par canal de règlement</h2><small>Flux encaissés et décaissés sur la période</small></div>
          <div class="tableWrap">
            <table class="acc-table">
              <thead><tr><th>Canal</th><th class="num">Entrées</th><th class="num">Sorties</th><th class="num">Solde net</th></tr></thead>
              <tbody>
                ${treasury.channels.map(c => `
                  <tr>
                    <td><strong>${esc(c.channel)}</strong></td>
                    <td class="num">${numFmt(c.inflows)}</td>
                    <td class="num">${numFmt(c.outflows)}</td>
                    <td class="num ${c.net < 0 ? 'acc-neg' : 'acc-pos'}"><strong>${signedMoney(c.net)}</strong></td>
                  </tr>`).join('')}
              </tbody>
              <tfoot>
                <tr>
                  <th>Total trésorerie</th>
                  <th class="num">${money(treasury.totals.inflows)}</th>
                  <th class="num">${money(treasury.totals.outflows)}</th>
                  <th class="num">${signedMoney(treasury.totals.net)}</th>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
        <section class="panel acc-card">
          <div class="acc-card-head"><h2>Compte de résultat résumé (Agence)</h2><small>Honoraires (7xx) et charges imputées à l’agence (6xx)</small></div>
          <div class="acc-summary-list">
            <div><span>Produits d’exploitation (Classe 7)</span><strong class="acc-pos">${money(incomeStatement.totalRevenues)}</strong></div>
            <div><span>dont Honoraires de gestion (706100)</span><strong>${money(incomeStatement.commissionRevenue)}</strong></div>
            <div><span>Charges d’exploitation agence (Classe 6)</span><strong class="acc-neg">${money(incomeStatement.totalCharges)}</strong></div>
            <div class="acc-divider"><span>Résultat net de l’agence</span><strong class="${incomeStatement.netResult < 0 ? 'acc-neg' : 'acc-pos'}">${signedMoney(incomeStatement.netResult)}</strong></div>
            <div><span>TVA indicative (18 % sur honoraires)</span><strong>${money(incomeStatement.tvaEstimate)}</strong></div>
          </div>
          <small class="acc-note">Les dépenses imputées aux propriétaires diminuent leur compte mandant (467100) et n’affectent pas le résultat de l’agence.</small>
        </section>
      </div>`
  }

  function renderDepenses() {
    const properties = new Map((state.properties || []).map(p => [p.id, p]))
    const contacts = new Map((state.contacts || []).map(c => [c.id, c]))
    const allInPeriod = (state.expenses || [])
      .filter(e => e.date >= fromDate && e.date <= toDate)
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)

    const q = fold(expQuery.trim())
    const rows = allInPeriod.filter(e => {
      if (expCategory && e.category !== expCategory) return false
      if (expImputer && e.imputer !== expImputer) return false
      if (!q) return true
      const prop = e.propertyId ? properties.get(e.propertyId) : null
      const owner = e.ownerId ? contacts.get(e.ownerId) : null
      return fold([e.vendor, e.reference, e.category, e.method, e.notes, prop?.name, owner?.name].join(' ')).includes(q)
    })

    const sumBy = imp => rows.filter(r => r.imputer === imp).reduce((s, r) => s + r.amount, 0)
    const total = rows.reduce((s, r) => s + r.amount, 0)

    return `
      <div class="acc-subbar">
        <div class="acc-filters">
          <input id="acc-exp-q" type="search" aria-label="Rechercher une dépense" placeholder="Fournisseur, référence, bien, motif…" value="${esc(expQuery)}">
          <select id="acc-exp-cat" aria-label="Filtrer par catégorie">
            <option value="">Toutes les catégories</option>
            ${CATEGORIES.map(c => `<option value="${esc(c)}" ${expCategory === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
          <select id="acc-exp-imp" aria-label="Filtrer par imputation">
            <option value="">Toutes les imputations</option>
            ${IMPUTERS.map(i => `<option value="${esc(i)}" ${expImputer === i ? 'selected' : ''}>${esc(i)}</option>`).join('')}
          </select>
        </div>
        ${canWrite() ? `<button class="btn primary" id="acc-exp-add">${icon('plus', 17)} Enregistrer une dépense</button>` : ''}
      </div>
      <div class="fin-stats acc-stats">
        <span><small>Total filtré (${rows.length})</small><strong>${money(total)}</strong></span>
        <span><small>Imputé Propriétaires</small><strong>${money(sumBy('Propriétaire'))}</strong></span>
        <span><small>Imputé Agence</small><strong>${money(sumBy('Agence'))}</strong></span>
        <span><small>Récupérable Locataires</small><strong>${money(sumBy('Locataire'))}</strong></span>
      </div>
      <div class="tableWrap">
        <table class="acc-table">
          <thead><tr><th>Date</th><th>Référence</th><th>Catégorie</th><th>Fournisseur</th><th>Bien / Mandant</th><th>Imputation</th><th>Mode</th><th class="num">Montant</th><th></th></tr></thead>
          <tbody>
            ${rows.map(e => {
              const prop = e.propertyId ? properties.get(e.propertyId) : null
              const owner = e.ownerId ? contacts.get(e.ownerId) : null
              const impClass = e.imputer === 'Propriétaire' ? 'imp-owner' : e.imputer === 'Agence' ? 'imp-agency' : 'imp-tenant'
              return `<tr>
                <td>${fmtDate(e.date)}</td>
                <td><code>${esc(e.reference)}</code></td>
                <td>${esc(e.category)}</td>
                <td><strong>${esc(e.vendor)}</strong>${e.notes ? `<small>${esc(e.notes)}</small>` : ''}</td>
                <td>${prop ? esc(prop.name) : '—'}${owner ? `<small>${esc(owner.name)}</small>` : ''}</td>
                <td><span class="acc-badge ${impClass}">${esc(e.imputer)}</span></td>
                <td>${esc(e.method)}</td>
                <td class="num"><strong>${money(e.amount)}</strong></td>
                <td class="acc-row-actions">${canDelete() ? `<button class="icon-btn" data-del-expense="${e.id}" aria-label="Supprimer la dépense ${esc(e.reference)}" title="Supprimer">${icon('trash', 16)}</button>` : ''}</td>
              </tr>`
            }).join('') || '<tr><td colspan="9" class="acc-empty">Aucune dépense enregistrée sur cette période.</td></tr>'}
          </tbody>
        </table>
      </div>`
  }

  function renderJournal(report) {
    const accounts = report.trialBalance.rows
    const q = fold(jnlQuery.trim())
    const rows = (report.entries || []).filter(e => {
      if (jnlJournal && e.journal !== jnlJournal) return false
      if (jnlAccount && e.account !== jnlAccount) return false
      if (!q) return true
      return fold([e.piece, e.account, e.accountLabel, e.thirdParty, e.label, e.channel].join(' ')).includes(q)
    })
    const sumDebit = rows.reduce((s, r) => s + r.debit, 0)
    const sumCredit = rows.reduce((s, r) => s + r.credit, 0)
    const balanced = sumDebit === sumCredit

    return `
      <div class="acc-subbar">
        <div class="acc-filters">
          <input id="acc-jnl-q" type="search" aria-label="Rechercher dans le journal" placeholder="Pièce, tiers, libellé, compte…" value="${esc(jnlQuery)}">
          <select id="acc-jnl-code" aria-label="Filtrer par journal">
            <option value="">Tous les journaux</option>
            ${JOURNALS.map(([code, label]) => `<option value="${code}" ${jnlJournal === code ? 'selected' : ''}>${code} · ${label}</option>`).join('')}
          </select>
          <select id="acc-jnl-acc" aria-label="Filtrer par compte SYSCOHADA">
            <option value="">Tous les comptes</option>
            ${accounts.map(a => `<option value="${esc(a.account)}" ${jnlAccount === a.account ? 'selected' : ''}>${esc(a.account)} · ${esc(a.label)}</option>`).join('')}
          </select>
        </div>
        <div class="acc-eq ${balanced ? 'ok' : 'warn'}">
          ${icon(balanced ? 'tick' : 'alert', 16)}
          <span>${rows.length} écritures · ${balanced ? 'Débit = Crédit' : 'Filtre partiel (hors équilibre journal)'}</span>
        </div>
      </div>
      <div class="tableWrap">
        <table class="acc-table">
          <thead><tr><th>Date</th><th>Journal</th><th>Pièce</th><th>Compte</th><th>Intitulé</th><th>Tiers</th><th>Libellé</th><th>Canal</th><th class="num">Débit</th><th class="num">Crédit</th></tr></thead>
          <tbody>
            ${rows.map(e => `<tr>
              <td>${fmtDate(e.date)}</td>
              <td><span class="acc-jnl">${esc(e.journal)}</span></td>
              <td><code>${esc(e.piece)}</code></td>
              <td><code>${esc(e.account)}</code></td>
              <td>${esc(e.accountLabel)}</td>
              <td>${esc(e.thirdParty || '—')}</td>
              <td>${esc(e.label)}</td>
              <td>${esc(e.channel || '—')}</td>
              <td class="num">${e.debit ? money(e.debit) : '—'}</td>
              <td class="num">${e.credit ? money(e.credit) : '—'}</td>
            </tr>`).join('') || '<tr><td colspan="10" class="acc-empty">Aucune écriture comptable sur cette sélection.</td></tr>'}
          </tbody>
          <tfoot>
            <tr>
              <th colspan="8">Totaux sélection</th>
              <th class="num">${money(sumDebit)}</th>
              <th class="num">${money(sumCredit)}</th>
            </tr>
          </tfoot>
        </table>
      </div>`
  }

  function renderBalance(report) {
    const { trialBalance, incomeStatement } = report
    const balanced = trialBalance.totals.debit === trialBalance.totals.credit &&
      trialBalance.totals.debitBalance === trialBalance.totals.creditBalance

    return `
      <section class="acc-section">
        <div class="acc-card-head">
          <div><h2>Balance générale SYSCOHADA</h2><small>Contrôle de partie double sur la période du ${fmtDate(report.period.from)} au ${fmtDate(report.period.to)}</small></div>
          <span class="acc-eq ${balanced ? 'ok' : 'warn'}">${icon(balanced ? 'tick' : 'alert', 16)} ${balanced ? 'Équilibre vérifié (Débit = Crédit)' : 'Écart détecté'}</span>
        </div>
        <div class="tableWrap">
          <table class="acc-table">
            <thead><tr><th>Compte</th><th>Intitulé du compte</th><th class="num">Mvt Débit</th><th class="num">Mvt Crédit</th><th class="num">Solde débiteur</th><th class="num">Solde créditeur</th></tr></thead>
            <tbody>
              ${trialBalance.rows.map(r => `<tr>
                <td><code>${esc(r.account)}</code></td>
                <td>${esc(r.label)}</td>
                <td class="num">${numFmt(r.debit)}</td>
                <td class="num">${numFmt(r.credit)}</td>
                <td class="num">${r.debitBalance ? money(r.debitBalance) : '—'}</td>
                <td class="num">${r.creditBalance ? money(r.creditBalance) : '—'}</td>
              </tr>`).join('') || '<tr><td colspan="6" class="acc-empty">Aucun mouvement comptable sur la période.</td></tr>'}
            </tbody>
            <tfoot>
              <tr>
                <th colspan="2">Totaux généraux</th>
                <th class="num">${money(trialBalance.totals.debit)}</th>
                <th class="num">${money(trialBalance.totals.credit)}</th>
                <th class="num">${money(trialBalance.totals.debitBalance)}</th>
                <th class="num">${money(trialBalance.totals.creditBalance)}</th>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
      <section class="acc-section acc-two">
        <div class="panel acc-card">
          <div class="acc-card-head"><h2>Produits d’exploitation (Classe 7)</h2></div>
          <div class="tableWrap">
            <table class="acc-table">
              <thead><tr><th>Compte</th><th>Libellé</th><th class="num">Montant</th></tr></thead>
              <tbody>
                ${incomeStatement.revenues.map(r => `<tr><td><code>${esc(r.account)}</code></td><td>${esc(r.label)}</td><td class="num">${money(r.amount)}</td></tr>`).join('') || '<tr><td colspan="3" class="acc-empty">Aucun produit enregistré.</td></tr>'}
              </tbody>
              <tfoot><tr><th colspan="2">Total Produits</th><th class="num">${money(incomeStatement.totalRevenues)}</th></tr></tfoot>
            </table>
          </div>
        </div>
        <div class="panel acc-card">
          <div class="acc-card-head"><h2>Charges de l’agence (Classe 6)</h2></div>
          <div class="tableWrap">
            <table class="acc-table">
              <thead><tr><th>Compte</th><th>Libellé</th><th class="num">Montant</th></tr></thead>
              <tbody>
                ${incomeStatement.charges.map(c => `<tr><td><code>${esc(c.account)}</code></td><td>${esc(c.label)}</td><td class="num">${money(c.amount)}</td></tr>`).join('') || '<tr><td colspan="3" class="acc-empty">Aucune charge agence enregistrée.</td></tr>'}
              </tbody>
              <tfoot><tr><th colspan="2">Total Charges</th><th class="num">${money(incomeStatement.totalCharges)}</th></tr></tfoot>
            </table>
          </div>
        </div>
      </section>
      <div class="fin-stats acc-stats">
        <span><small>Total Produits (7xx)</small><strong>${money(incomeStatement.totalRevenues)}</strong></span>
        <span><small>Total Charges (6xx)</small><strong>${money(incomeStatement.totalCharges)}</strong></span>
        <span><small>Résultat net agence</small><strong class="${incomeStatement.netResult < 0 ? 'acc-neg' : ''}">${signedMoney(incomeStatement.netResult)}</strong></span>
        <span><small>TVA indicative (18 % honoraires)</small><strong>${money(incomeStatement.tvaEstimate)}</strong></span>
      </div>`
  }

  function renderMandants(report) {
    const { ownerBalances, agedReceivables, period } = report
    const ownTotals = ownerBalances.reduce(
      (t, o) => ({
        collected: t.collected + o.collected,
        commissions: t.commissions + o.commissions,
        ownerExpenses: t.ownerExpenses + o.ownerExpenses,
        payouts: t.payouts + o.payouts,
        netAvailable: t.netAvailable + o.netAvailable
      }),
      { collected: 0, commissions: 0, ownerExpenses: 0, payouts: 0, netAvailable: 0 }
    )

    return `
      <section class="acc-section">
        <div class="acc-card-head">
          <div><h2>Soldes nets des propriétaires mandants</h2><small>Loyers encaissés sur la période, déduction faite des commissions, dépenses imputées et reversements</small></div>
        </div>
        <div class="tableWrap">
          <table class="acc-table">
            <thead><tr><th>Propriétaire</th><th class="num">Loyers encaissés</th><th class="num">Commissions</th><th class="num">Dépenses imputées</th><th class="num">Reversements</th><th class="num">Solde net disponible</th></tr></thead>
            <tbody>
              ${ownerBalances.map(o => `<tr>
                <td><strong>${esc(o.ownerName)}</strong></td>
                <td class="num">${numFmt(o.collected)}</td>
                <td class="num">${numFmt(o.commissions)}</td>
                <td class="num">${numFmt(o.ownerExpenses)}</td>
                <td class="num">${numFmt(o.payouts)}</td>
                <td class="num ${o.netAvailable < 0 ? 'acc-neg' : 'acc-pos'}"><strong>${signedMoney(o.netAvailable)}</strong></td>
              </tr>`).join('') || '<tr><td colspan="6" class="acc-empty">Aucun propriétaire mandant.</td></tr>'}
            </tbody>
            <tfoot>
              <tr>
                <th>Totaux mandants</th>
                <th class="num">${money(ownTotals.collected)}</th>
                <th class="num">${money(ownTotals.commissions)}</th>
                <th class="num">${money(ownTotals.ownerExpenses)}</th>
                <th class="num">${money(ownTotals.payouts)}</th>
                <th class="num">${signedMoney(ownTotals.netAvailable)}</th>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
      <section class="acc-section">
        <div class="acc-card-head">
          <div><h2>Balance âgée des loyers impayés</h2><small>Créances locatives échues et non soldées au ${fmtDate(period.today)}</small></div>
        </div>
        <div class="fin-stats acc-stats">
          <span><small>0 – 30 jours</small><strong>${money(agedReceivables.totals.b0_30)}</strong></span>
          <span><small>31 – 60 jours</small><strong>${money(agedReceivables.totals.b31_60)}</strong></span>
          <span><small>Plus de 60 jours</small><strong>${money(agedReceivables.totals.b60plus)}</strong></span>
          <span><small>Total impayés</small><strong>${money(agedReceivables.totals.total)}</strong></span>
        </div>
        <div class="tableWrap">
          <table class="acc-table">
            <thead><tr><th>Locataire</th><th>Bien</th><th>Propriétaire</th><th>Retard</th><th class="num">0–30 j</th><th class="num">31–60 j</th><th class="num">&gt; 60 j</th><th class="num">Total dû</th></tr></thead>
            <tbody>
              ${agedReceivables.rows.map(r => `<tr>
                <td><strong>${esc(r.tenantName)}</strong></td>
                <td>${esc(r.propertyName)}</td>
                <td>${esc(r.ownerName || '—')}</td>
                <td><span class="acc-badge ${r.maxDaysLate > 60 ? 'imp-late' : r.maxDaysLate > 30 ? 'imp-warn' : 'imp-soft'}">${r.maxDaysLate} j · ${r.unpaidMonths} mois</span></td>
                <td class="num">${r.b0_30 ? money(r.b0_30) : '—'}</td>
                <td class="num">${r.b31_60 ? money(r.b31_60) : '—'}</td>
                <td class="num">${r.b60plus ? money(r.b60plus) : '—'}</td>
                <td class="num"><strong>${money(r.total)}</strong></td>
              </tr>`).join('') || '<tr><td colspan="8" class="acc-empty">Aucun loyer impayé à la date du jour.</td></tr>'}
            </tbody>
            <tfoot>
              <tr>
                <th colspan="4">Totaux impayés</th>
                <th class="num">${money(agedReceivables.totals.b0_30)}</th>
                <th class="num">${money(agedReceivables.totals.b31_60)}</th>
                <th class="num">${money(agedReceivables.totals.b60plus)}</th>
                <th class="num">${money(agedReceivables.totals.total)}</th>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>`
  }

  function renderTabBody(report) {
    const bodyEl = el('acc-body')
    if (!bodyEl) return
    if (activeTab === 'synthese') bodyEl.innerHTML = renderSynthese(report)
    else if (activeTab === 'depenses') bodyEl.innerHTML = renderDepenses()
    else if (activeTab === 'journal') bodyEl.innerHTML = renderJournal(report)
    else if (activeTab === 'balance') bodyEl.innerHTML = renderBalance(report)
    else bodyEl.innerHTML = renderMandants(report)
    bindTabEvents(report)
  }

  function bindTabEvents(report) {
    if (activeTab === 'depenses') {
      const qEl = el('acc-exp-q')
      const catEl = el('acc-exp-cat')
      const impEl = el('acc-exp-imp')
      const addEl = el('acc-exp-add')
      if (qEl) qEl.oninput = e => { expQuery = e.target.value; renderTabBody(report); el('acc-exp-q')?.focus() }
      if (catEl) catEl.onchange = e => { expCategory = e.target.value; renderTabBody(report) }
      if (impEl) impEl.onchange = e => { expImputer = e.target.value; renderTabBody(report) }
      if (addEl) addEl.onclick = () => window.openExpenseForm()

      const bodyEl = el('acc-body')
      bodyEl.querySelectorAll('[data-del-expense]').forEach(btn => {
        btn.onclick = () => confirmDeleteExpense(Number(btn.dataset.delExpense))
      })
    } else if (activeTab === 'journal') {
      const qEl = el('acc-jnl-q')
      const codeEl = el('acc-jnl-code')
      const accEl = el('acc-jnl-acc')
      if (qEl) qEl.oninput = e => { jnlQuery = e.target.value; renderTabBody(report); el('acc-jnl-q')?.focus() }
      if (codeEl) codeEl.onchange = e => { jnlJournal = e.target.value; renderTabBody(report) }
      if (accEl) accEl.onchange = e => { jnlAccount = e.target.value; renderTabBody(report) }
    }
  }

  function confirmDeleteExpense(id) {
    const exp = (state.expenses || []).find(x => x.id === id)
    if (!exp) return toast('Dépense introuvable.', 'error')
    const box = modal('Supprimer la dépense', `
      <div class="stack">
        <p>Confirmez-vous la suppression de la dépense <strong>${esc(exp.reference)}</strong> (${esc(exp.vendor)} · ${money(exp.amount)}) ?</p>
        <div class="acc-modal-actions">
          <button type="button" class="btn" id="acc-del-cancel">Annuler</button>
          <button type="button" class="btn danger" id="acc-del-ok">${icon('trash', 16)} Supprimer</button>
        </div>
      </div>`, 440)
    box.querySelector('#acc-del-cancel').onclick = closeModal
    box.querySelector('#acc-del-ok').onclick = async e => {
      const btn = e.currentTarget
      btn.disabled = true
      try {
        await removeRow('expenses', id)
        closeModal()
        toast('Dépense supprimée')
      } catch (err) {
        btn.disabled = false
        toast(err.message, 'error')
      }
    }
  }

  window.renderAccounting = async () => {
    ensurePeriod()
    const root = el('content')
    root.innerHTML = `
      <section class="panel acc">
        <div class="acc-toolbar">
          <div class="acc-period">
            <label>Du <input id="acc-from" type="date" value="${esc(fromDate)}"></label>
            <label>Au <input id="acc-to" type="date" value="${esc(toDate)}"></label>
            <button class="btn" id="acc-refresh">${icon('refresh', 16)} Actualiser</button>
          </div>
          <div class="acc-exports">
            ${canWrite() ? `<button class="btn primary" id="acc-top-add">${icon('plus', 16)} Nouvelle dépense</button>` : ''}
            <button class="btn" id="acc-csv">${icon('download', 16)} Exporter CSV (FEC / SYSCOHADA)</button>
            <button class="btn" id="acc-print">${icon('print', 16)} Imprimer / PDF</button>
          </div>
        </div>
        <div class="acc-tabs" role="tablist">
          ${TABS.map(([id, label]) => `<button type="button" role="tab" aria-selected="${activeTab === id}" data-tab="${id}">${esc(label)}</button>`).join('')}
        </div>
        <div id="acc-body" class="acc-body"><p class="acc-loading">Chargement des écritures SYSCOHADA…</p></div>
      </section>`

    const load = async () => {
      const seq = ++fetchSeq
      const bodyEl = el('acc-body')
      if (bodyEl) bodyEl.innerHTML = '<p class="acc-loading">Chargement des écritures SYSCOHADA…</p>'
      try {
        const report = await api(`accounting?from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`)
        if (seq !== fetchSeq || !el('acc-body')) return
        lastReport = report
        renderTabBody(report)
      } catch (err) {
        if (seq !== fetchSeq || !el('acc-body')) return
        el('acc-body').innerHTML = `<p class="acc-error" role="alert">${esc(err.message || 'Impossible de charger la comptabilité.')}</p>`
      }
    }

    el('acc-refresh').onclick = () => {
      const f = el('acc-from').value
      const t = el('acc-to').value
      if (!f || !t || f > t) return toast('Période invalide : vérifiez les dates.', 'error')
      fromDate = f
      toDate = t
      load()
    }
    el('acc-from').onchange = el('acc-refresh').onclick
    el('acc-to').onchange = el('acc-refresh').onclick
    el('acc-csv').onclick = () => exportFecCsv(lastReport)
    el('acc-print').onclick = () => printAccountingReport(lastReport)
    el('acc-top-add')?.addEventListener('click', () => window.openExpenseForm())

    root.querySelectorAll('[data-tab]').forEach(btn => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab
        root.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === activeTab)))
        if (lastReport) renderTabBody(lastReport)
      }
    })

    await load()
  }

  window.openExpenseForm = () => {
    if (!canWrite()) return toast('Droits insuffisants.', 'error')
    ensurePeriod()
    const contacts = new Map((state.contacts || []).map(c => [c.id, c]))
    const properties = (state.properties || []).slice().sort((a, b) => a.name.localeCompare(b.name))
    const propertyMap = new Map(properties.map(p => [p.id, p]))
    const leases = (state.leases || []).slice().sort((a, b) => b.id - a.id)
    const defaultDate = toDate && toDate <= today() ? toDate : today()

    const box = modal('Enregistrer une dépense', `
      <form class="stack acc-form" id="acc-expense-form">
        <div class="fin-pair">
          <label>Date de la dépense<input type="date" name="date" required max="${today()}" value="${esc(defaultDate)}"></label>
          <label>Montant (FCFA)<input type="number" name="amount" inputmode="numeric" min="1" step="1" required placeholder="Ex. 25000"></label>
        </div>
        <div class="fin-pair">
          <label>Catégorie<select name="category" required>${CATEGORIES.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}</select></label>
          <label>Imputation comptable<select name="imputer" required>${IMPUTERS.map(i => `<option value="${esc(i)}">${esc(i)}</option>`).join('')}</select></label>
        </div>
        <div class="fin-pair">
          <label>Mode de règlement<select name="method" required>${METHODS.map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join('')}</select></label>
          <label>Référence justificatif (unique)<input type="text" name="reference" required maxlength="160" placeholder="N° facture, reçu ou transaction"></label>
        </div>
        <label>Fournisseur / Bénéficiaire<input type="text" name="vendor" required maxlength="150" placeholder="Artisan, CIE, SODECI, assureur…"></label>
        <div class="fin-pair">
          <label>Bien immobilier <small id="acc-prop-hint">(Requis si imputé au Propriétaire)</small>
            <select name="propertyId">
              <option value="">— Aucun bien (frais généraux) —</option>
              ${properties.map(p => `<option value="${p.id}">${esc(p.name)} · ${esc(contacts.get(p.ownerId)?.name || '')}</option>`).join('')}
            </select>
          </label>
          <label>Bail associé (optionnel)
            <select name="leaseId">
              <option value="">— Aucun bail —</option>
              ${leases.map(l => {
                const p = propertyMap.get(l.propertyId)
                const t = contacts.get(l.tenantId)
                return `<option value="${l.id}" data-prop="${l.propertyId}">Bail #${l.id} · ${esc(p?.name || '')} (${esc(t?.name || '')})</option>`
              }).join('')}
            </select>
          </label>
        </div>
        <label>Notes / Observations<textarea name="notes" rows="2" maxlength="8000" placeholder="Détails de la prestation ou référence complémentaire…"></textarea></label>
        <p role="alert" hidden></p>
        <div class="acc-modal-actions">
          <button type="button" class="btn" id="acc-form-cancel">Annuler</button>
          <button type="submit" class="btn primary">${icon('check', 16)} Enregistrer la dépense</button>
        </div>
      </form>`, 660)

    const form = box.querySelector('#acc-expense-form')
    const f = form.elements
    const syncHints = () => {
      const isOwner = f.imputer.value === 'Propriétaire'
      box.querySelector('#acc-prop-hint').textContent = isOwner
        ? '(Obligatoire pour imputation Propriétaire)'
        : '(Optionnel)'
    }
    f.imputer.onchange = syncHints
    f.leaseId.onchange = () => {
      const opt = f.leaseId.selectedOptions[0]
      if (opt?.dataset.prop) f.propertyId.value = opt.dataset.prop
    }
    syncHints()
    box.querySelector('#acc-form-cancel').onclick = closeModal

    form.onsubmit = async e => {
      e.preventDefault()
      const errEl = form.querySelector('[role=alert]')
      errEl.hidden = true
      const submitBtn = form.querySelector('[type=submit]')
      if (submitBtn.disabled) return
      submitBtn.disabled = true
      try {
        const fd = new FormData(form)
        const payload = {
          date: fd.get('date'),
          category: fd.get('category'),
          imputer: fd.get('imputer'),
          amount: Number(fd.get('amount')),
          method: fd.get('method'),
          reference: String(fd.get('reference') || '').trim(),
          vendor: String(fd.get('vendor') || '').trim(),
          agent: sessionUser.name
        }
        if (fd.get('propertyId')) payload.propertyId = Number(fd.get('propertyId'))
        if (fd.get('leaseId')) payload.leaseId = Number(fd.get('leaseId'))
        const notes = String(fd.get('notes') || '').trim()
        if (notes) payload.notes = notes

        await save('expenses', payload)
        closeModal()
        toast('Dépense enregistrée')
      } catch (err) {
        submitBtn.disabled = false
        errEl.hidden = false
        errEl.textContent = err.message || 'Erreur lors de l’enregistrement.'
      }
    }
  }
})()
