;(() => {
  const tenant = 'Locataire', owner = 'Propriétaire', prospect = 'Prospect'
  const todayStr = () => new Date().toISOString().slice(0,10)
  const monthName = m => new Date(m+'-01T12:00Z').toLocaleDateString('fr-FR',{month:'long',year:'numeric',timeZone:'UTC'})

  function propertyOf(ownerId){
    return state.properties.filter(p=>p.ownerId===ownerId)
  }
  function propertyStatus(prop){
    const lease = state.leases.find(l=>l.propertyId===prop.id && l.start<=todayStr() && l.end>=todayStr())
    if(lease) return {text:'Loué',cls:'good'}
    if(prop.status) return {text:prop.status,cls:prop.status==='Disponible'?'good':'wait'}
    return {text:'Disponible',cls:'good'}
  }
  function mandatesOf(ownerId){
    const props = propertyOf(ownerId).map(p=>p.id)
    return state.mandates.filter(m=>props.includes(m.propertyId))
  }
  function paymentsOf(ownerId){
    const ids = new Set(state.properties.filter(pr=>pr.ownerId===ownerId).map(pr=>pr.id))
    return state.payments.filter(p=>p.snapshot?.property && ids.has(p.snapshot.property.id))
  }
  function summarizePayments(ownerId){
    const payments = paymentsOf(ownerId)
    const reconciledSet = new Set((state.reconciliations || []).map(r=>r.paymentId))
    const transferredByPayment = new Map()
    for(const r of (state.payouts || [])){
      transferredByPayment.set(r.paymentId, (transferredByPayment.get(r.paymentId) || 0) + r.amount)
    }
    const stats = {
      total:0,
      commissions:0,
      toReverse:0,
      reversed:0,
      pendingMandat:0
    }
    for(const p of payments){
      const amount = p.amount
      stats.total += amount
      const mandate = p.snapshot?.mandate
      if(mandate){
        const fee = Math.round(amount * mandate.commission / 100)
        const net = amount - fee
        stats.commissions += fee
        const transferred = transferredByPayment.get(p.id) || 0
        if(reconciledSet.has(p.id)){
          stats.reversed += transferred
          stats.toReverse += Math.max(0, net - transferred)
        } else {
          stats.toReverse += net
        }
      } else {
        stats.pendingMandat += amount
      }
    }
    const ownerExpenses = (state.expenses || []).filter(e=>e.imputer==='Propriétaire' && e.ownerId===ownerId).reduce((s,e)=>s+e.amount,0)
    stats.toReverse = Math.max(0, stats.toReverse - ownerExpenses)
    return stats
  }

  window.renderProprietaires = function(){
    const owners = state.contacts.filter(c=>c.role===owner).sort((a,b)=>a.name.localeCompare(b.name))
    el('content').innerHTML = `<section class="pr-panel">
      <div class="pr-toolbar">
        <input type="search" aria-label="Rechercher un propriétaire" placeholder="Nom, téléphone, bien…" value="">
      </div>
      <div class="pr-results"></div>
    </section>`
    const results = el('content').querySelector('.pr-results')

    function draw(){
      const q = el('content').querySelector('input').value.toLowerCase().trim()
      const filtered = owners.filter(o=>
        o.name.toLowerCase().includes(q) ||
        o.phone?.toLowerCase().includes(q) ||
        propertyOf(o.id).some(p=>p.name.toLowerCase().includes(q))
      )
      if(!filtered.length){
        results.innerHTML = '<div class="pr-empty"><p class="pr-hint">Aucun propriétaire trouvé.</p></div>'
        return
      }
      results.innerHTML = filtered.map(o=>{
        const props = propertyOf(o.id)
        const mandates = mandatesOf(o.id)
        const payments = paymentsOf(o.id)
        const stats = summarizePayments(o.id)
        const activeMandats = mandates.filter(m=>m.start <= todayStr() && todayStr() <= m.end)
        return `<button class="pr-owner" data-owner="${o.id}">
          <div style="display:flex;align-items:center;gap:12px;width:100%">
            <div style="flex:1">
              <strong>${esc(o.name)}</strong>
              <small style="color:#68788b">${esc(o.phone||(o.email?'• '+o.email:''))}</small>
              ${o.address?`<div style="font-size:13px;color:#68788b">${esc(o.address)}${o.city?esc(', '+o.city):''}</div>`:''}
            </div>
            <div style="text-align:right">
              <div style="font-size:14px;color:#16293c"><strong>${props.length}</strong> biens</div>
              <div style="font-size:14px;color:#168765"><strong>${money(stats.total)}</strong> reçus</div>
              <div style="font-size:14px;color:#b03636">${stats.pendingMandat>0?`Mandat absent<br>`:''}${stats.toReverse>0?`À reverser<br>${money(stats.toReverse)}`:''}</div>
            </div>
          </div>
        </button>`
      }).join('')
    }
    draw()

    el('content').querySelector('input').oninput = e => {
      draw()
    }

    results.onclick = e => {
      const btn = e.target.closest('button[data-owner]')
      if(btn) openOwner(Number(btn.dataset.owner))
    }
  }

  window.openOwner = function(id){
    const ownerRecord = state.contacts.find(c=>c.id===id && c.role===owner)
    if(!ownerRecord){
      toast('Propriétaire introuvable','error')
      return
    }
    const properties = propertyOf(id)
    const mandates = mandatesOf(id)
    const payments = paymentsOf(id).sort((a,b)=>b.date.localeCompare(a.date))
    const stats = summarizePayments(id)
    const reconciledSet = new Set((state.reconciliations || []).map(r=>r.paymentId))

    const mandatsList = mandates.map(m=>{
      const prop = state.properties.find(p=>p.id===m.propertyId)
      const status = m.start <= todayStr() && todayStr() <= m.end ? 'En cours' : m.start > todayStr() ? 'À venir' : 'Échu'
      const cls = status === 'En cours' ? 'good' : 'wait'
      return `<tr>
        <td>${esc(prop?.name||'—')}</td>
        <td>${esc(m.commission)} %</td>
        <td>${m.start.slice(0,10)} à ${m.end.slice(0,10)}</td>
        <td><span class="g-status ${cls}">${esc(status)}</span></td>
      </tr>`
    }).join('') || '<tr><td colspan="4" style="text-align:center;color:#8394a5">Aucun mandat</td></tr>'

    const paymentsList = payments.map(p=>{
      const prop = p.snapshot?.property
      const mandate = p.snapshot?.mandate
      const method = p.method || '—'
      const commission = mandate ? money(Math.round(p.amount * mandate.commission / 100)) : '—'
      const net = mandate ? money(p.amount - Math.round(p.amount * mandate.commission / 100)) : '—'
      const isReconciled = reconciledSet.has(p.id)
      const status = isReconciled ? 'Rapproché' : 'À rapprocher'
      const cls = isReconciled ? 'good' : 'wait'
      return `<tr>
        <td>${esc(p.receipt)}</td>
        <td>${esc(prop?.name||'—')}</td>
        <td>${fmtDate(p.date)}</td>
        <td>${money(p.amount)}</td>
        <td>${esc(method)}</td>
        <td>${commission}</td>
        <td>${net}</td>
        <td><span class="g-status ${cls}">${esc(status)}</span></td>
      </tr>`
    }).join('') || '<tr><td colspan="8" style="text-align:center;color:#8394a5">Aucun paiement</td></tr>'

    const identity = ownerRecord.identity ? `<div class="pr-mandat"><strong>Pièce d’identité</strong><small>${esc(ownerRecord.identity)}</small></div>` : ''

    modal('Propriétaire · '+ownerRecord.name,`
      <div class="stack">
        <div style="display:flex;gap:20px;flex-wrap:wrap">
          <div style="flex:1">
            <h3>Informations</h3>
            ${ownerRecord.email?`<div><strong>E-mail</strong><br><a href="mailto:${esc(ownerRecord.email)}">${esc(ownerRecord.email)}</a></div>`:''}
            ${ownerRecord.phone?`<div><strong>Téléphone</strong><br>${esc(ownerRecord.phone)}</div>`:''}
            ${ownerRecord.address?`<div><strong>Adresse</strong><br>${esc(ownerRecord.address)}${ownerRecord.city?esc(', '+ownerRecord.city):''}</div>`:''}
            <div><strong>Nombre de biens</strong><br>${properties.length}</div>
            <div><strong>Total encaissé</strong><br>${money(stats.total)}</div>
            <div><strong>Net à reverser</strong><br>${stats.toReverse>0?money(stats.toReverse):'<span style="color:#8394a5">—</span>'}</div>
          </div>
          <div style="flex:1">
            <h3>Biens immobiliers</h3>
            ${properties.length ? properties.map(pr=>{
        const st = propertyStatus(pr)
        return `<div style="margin-bottom:8px;padding:8px;background:#f7f9fc;border-radius:6px">
          <div style="display:flex;justify-content:space-between;align-items:center;width:100%">
            <div style="flex:1">
              <strong>${esc(pr.name)}</strong>
              ${pr.address?`<div style="font-size:12px;color:#68788b">${esc(pr.address)}${pr.city?esc(', '+pr.city):''}</div>`:''}
            </div>
            <span style="font-size:12px;color:${st.cls==='good'?'#168765':'#b03636'}">${esc(st.text)}</span>
        ${st.cls==='good'?'<div style="margin-top:4px;font-size:10px;color:#16a34a">Disponible</div>':'<div style="margin-top:4px;font-size:10px;color:#dc2626">Loué</div>'}
          </div>
          ${canWrite()?`<div style="margin-top:6px;text-align:right">
            ${canDelete()?`<button class="g-btn g-danger" onclick="deleteProperty(${pr.id})" style="font-size:12px">${icon('trash',12)} Supprimer</button>`:''}
            ${state.mandates.filter(m=>m.propertyId===pr.id && m.start <= '${todayStr()}' && '${todayStr()}' <= m.end).length===0 ?
              `<button class="g-btn" onclick="addMandateForProperty(${pr.id})" style="font-size:12px">${icon('plus',12)} Mandat</button>` : ''}
          </div>`:''}
        </div>`
      }).join('') : '<p style="color:#8394a5">Aucun bien</p>'}
          </div>
        </div>
        ${identity}
        <h3>Mandats de gestion (${mandates.length})</h3>
        <table class="pr-grid" style="margin-bottom:0">
          <thead><tr><th>Bien</th><th>Commission</th><th>Période</th><th>Statut</th></tr></thead>
          <tbody>${mandatsList}</tbody>
        </table>
        <h3>Paiements (${payments.length})</h3>
        <table class="pr-grid" style="margin-bottom:0">
          <thead><tr><th>Reçu</th><th>Bien</th><th>Date</th><th>Montant</th><th>Méthode</th><th>Commission</th><th>Net</th><th>Statut</th></tr></thead>
          <tbody>${paymentsList}</tbody>
        </table>
      </div>
      <div class="pr-actions">
        <button class="btn" onclick="closeModal()">Fermer</button>
        ${canWrite()?`<button class="btn primary" onclick="editProprietaire(${ownerRecord.id})">${icon('edit')} Modifier</button>`:''}
        ${canWrite()?`<button class="btn" onclick="addPropertyForOwner(${ownerRecord.id})">${icon('plus')} Ajouter un bien</button>`:''}
      </div>`, 820)
  }

  window.editProprietaire = function(id){
    const o = state.contacts.find(c=>c.id===id)
    if(!o || o.role!==owner){
      toast('Propriétaire introuvable','error')
      return
    }
    editRecord('contacts', id)
  }

  window.startProprietaire = function(ownerId){
    if(!canWrite())return
    const form = modal('Ajouter · Propriétaire','',620)
    form.innerHTML = `<form class="g-form">
      <label>Nom complet ou raison sociale *<input name="name" value="" required></label>
      <label>Téléphone *<input name="phone" type="tel" placeholder="Ex: +225 07 00 00 00" required></label>
      <label>E-mail<input name="email" type="email" placeholder="exemple@domaine.com"></label>
      <label>Adresse<input name="address" placeholder="Adresse"></label>
      <label class="g-wide">Pièce d’identité (type et n°)<input name="identity" placeholder="CNI, passeport, etc."></label>
      <div class="g-error" role="alert"></div>
      <div class="g-actions"><button data-action="cancel" class="g-btn" type="button">Annuler</button><button type="submit" class="g-btn g-primary g-push">Enregistrer</button></div>
    </form>`
    form.querySelector('[data-action=cancel]').onclick = closeModal
    form.onsubmit = async e => {
      e.preventDefault()
      const submit = form.querySelector('[type=submit]')
      if(submit.disabled)return
      const data = {role:owner, name:form.elements.name.value.trim(), phone:form.elements.phone.value.trim()}
      for(const f of ['email','address','identity'])data[f] = form.elements[f].value.trim() || null
      submit.disabled = true
      try {
        await save('contacts', data)
        if(form.isConnected)closeModal()
        toast('Fiche enregistrée')
      } catch(err) {
        submit.disabled = false
        form.querySelector('.g-error').textContent = err.message
      }
    }
  }

  window.addPropertyForOwner = function(ownerId){
    if(!canWrite())return
    editRecord('properties', null, {ownerId})
  }

  window.addMandateForProperty = function(propertyId){
    if(!canWrite())return
    if(!confirm('Créer un mandat de gestion pour ce bien ?'))return
    editRecord('mandates', null, {propertyId})
  }

  window.deleteProperty = async function(propertyId){
    if(!canDelete())return
    if(!confirm('Supprimer ce bien immobilier ? Cette action est irréversible.'))return
    try {
      await removeRow('properties', propertyId)
      closeModal()
      toast('Bien supprimé')
    } catch(err) {
      toast(err.message || 'Erreur lors de la suppression', 'error')
    }
  }
// Keyboard navigation support
document.addEventListener('keydown', e => {
  if(e.key === 'Escape') closeModal()
  if(e.key === 'Tab') {
    const focusable = document.querySelectorAll('button, input, [onclick]')
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if(e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if(!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }
})

})()