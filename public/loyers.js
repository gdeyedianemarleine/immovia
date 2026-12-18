;(() => {
// Amounts on printed receipts are always expressed in whole CFA francs.
const small = 'zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize'.split(' ')
function letters(n) {
  if (n <= 16) return small[n]
  if (n < 20) return 'dix-' + letters(n-10)
  if (n < 100) {
    const base = n >= 80 ? 80 : n >= 60 ? 60 : n - n%10
    const prefix = ['','','vingt','trente','quarante','cinquante','soixante','','quatre-vingt'][base/10]
    const r = n - base
    if (!r) return prefix + (base === 80 ? 's' : '')
    return prefix + (base !== 80 && r%10 === 1 ? ' et ' : '-') + letters(r)
  }
  const [div,unit] = [[1e12,'billion'],[1e9,'milliard'],[1e6,'million'],[1000,'mille'],[100,'cent']].find(([d])=>n>=d)
  const k = Math.floor(n/div)
  const prefix = k===1 && div<=1000 ? '' : (div===1000 ? letters(k).replace(/(cent|vingt)s$/, '$1') : letters(k)) + ' '
  return prefix + unit + (k>1 && (div>=1e6 || div===100 && !(n%div)) ? 's' : '') + (n%div ? ' '+letters(n%div) : '')
}
const today = () => new Date().toISOString().slice(0,10) // Abidjan UTC
const fullDate = date => new Date(date+'T12:00Z').toLocaleDateString('fr-FR',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
const monthName = month => new Date(month+'-01T12:00Z').toLocaleDateString('fr-FR',{month:'long',year:'numeric',timeZone:'UTC'})
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const methods = ['Espèces','Wave','Orange Money','MTN Money','Moov Money','Virement','Chèque','Paystack']
const active = (l,m) => l.start.slice(0,7)<=m && l.end.slice(0,7)>=m
function related(l){
  const property = state.properties.find(p=>p.id===l.propertyId)
  return {
    lease:l, property, agency:state.agency[0],
    tenant:state.contacts.find(c=>c.id===l.tenantId),
    owner:state.contacts.find(c=>c.id===property.ownerId)
  }
}
const paid = (l,m) => state.payments.reduce((a,p)=>a+(p.month===m && p.leaseId===l.id ? p.amount : 0),0)
const field = (name,value) => '<div><span>'+name+'</span><strong>'+esc(value)+'</strong></div>'
const option = value => '<option>'+esc(value)+'</option>'
const empty = t => '<div class="lr-empty">'+icon('receipt',32)+'<strong>'+esc(t)+'</strong></div>'
let filters = {}
let last
window.renderLoyers = function(resource) {
  const dues = resource==='dues'
  if (last!==resource) filters={}
  last=resource
  const root = document.querySelector('#content')
  const statuses = ['En retard','Partiel','À venir','Soldé']
  root.innerHTML = `<section class="lr panel">
    <div class="lr-toolbar">
      <label>${icon('search')}<input name="q" type="search" aria-label="Rechercher" placeholder="Locataire, bien${dues?'':', reçu'}…"></label>
      ${dues?'':'<label>Mois du loyer<input name="period" type="month" aria-label="Mois du loyer"></label>'}
      <select name="type" aria-label="Filtrer par ${dues?'statut':'mode'}"><option value="">${dues?'Tous les statuts':'Tous les modes'}</option>${(dues?statuses:methods).map(option).join('')}</select>
    </div>
    <div class="lr-list"></div><div class="lr-footer"></div>
  </section>`
  const list = root.querySelector('.lr-list')
  const footer = root.querySelector('.lr-footer')
  const payments = [...state.payments].sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id)
  const duesRows = dues ? state.leases.filter(l=>active(l,month)).map(l=>{
    const due=month+'-'+String(l.dueDay).padStart(2,'0')
    const d=due<l.start?l.start:due
    const sum=paid(l,month)
    const balance=l.rent-sum
    const status=!balance?3:d<today()?0:sum?1:2
    return {...related(l),d,sum,balance,status}
  }).sort((a,b)=>a.status-b.status || a.d.localeCompare(b.d)) : []
  let index=0
  const size=15
  function draw(){
    const q=fold(filters.q?.trim()||'')
    const rows=(dues?duesRows:payments).filter(row=>{
      const {tenant,property} = dues?row:row.snapshot||related(state.leases.find(l=>l.id===row.leaseId))
      return (!filters.type||filters.type===(dues?statuses[row.status]:row.method)) &&
        (!filters.period||filters.period===row.month) &&
        fold([tenant.name,property.name,property.city,tenant.phone,row.receipt,row.reference,row.agent].join(' ')).includes(q)
    })
    const headers=dues?['Locataire / Bien','Échéance','Loyer','Encaissé','Reste dû','Statut','']:['Reçu','Locataire / Bien','Période','Date','Mode','Montant','']
    const body=rows.slice(index,index+size).map(row=>{
      const {tenant,property}=dues?row:row.snapshot||related(state.leases.find(l=>l.id===row.leaseId))
      const contact='<b>'+esc(tenant.name)+'</b><small>'+esc(property.name)+'</small>'
      const cells=dues ? [
        contact, fullDate(row.d), money(row.lease.rent),money(row.sum),'<b>'+money(row.balance)+'</b>',
        '<span class="lr-status s'+row.status+'">'+statuses[row.status]+'</span>',
        row.balance&&canWrite()?'<button class="btn" data-pay="'+row.lease.id+'">Encaisser</button> '+(row.status<2?'<button class="btn" data-remind="'+row.lease.id+'">Relancer</button>':''):''
      ] : [
        '<button data-receipt="'+row.id+'" class="lr-link">'+esc(row.receipt)+'</button>',contact,
        monthName(row.month),fullDate(row.date),esc(row.method),'<b>'+money(row.amount)+'</b>',
        '<button title="Voir le reçu" aria-label="Voir le reçu" class="icon-btn" data-receipt="'+row.id+'">'+icon('eye')+'</button>'
      ]
      return '<tr>'+cells.map((cell,i)=>'<td data-name="'+headers[i]+'">'+cell+'</td>').join('')+'</tr>'
    }).join('')
    list.innerHTML=body?'<table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table>':empty('Aucun '+(dues?'loyer':'paiement')+' pour cette sélection')
    footer.innerHTML=`<b>${dues?'Reste dû':'Total encaissé'} · ${money(rows.reduce((s,r)=>s+(dues?r.balance:r.amount),0))}</b>
      <div><button class="icon-btn" aria-label="Précédent" ${!index?'disabled':''} data-step="-1">‹</button>
      ${rows.length?index+1:0}–${Math.min(index+size,rows.length)} sur ${rows.length}
      <button class="icon-btn" aria-label="Suivant" ${index+size>=rows.length?'disabled':''} data-step="1">›</button></div>`
  }
  root.querySelectorAll('.lr-toolbar input,.lr-toolbar select').forEach(el=>{
    el.value=filters[el.name]||''
    el.oninput=()=>{filters[el.name]=el.value;index=0;draw()}
  })
  root.querySelector('.lr').onclick=e=>{
    const btn=e.target.closest('button')
    if(!btn)return
    if(btn.dataset.step){index+=size*Number(btn.dataset.step);draw()}
    if(btn.dataset.pay)collect(Number(btn.dataset.pay))
    if(btn.dataset.remind)openReminderModal(Number(btn.dataset.remind),month)
    if(btn.dataset.receipt)showReceipt(Number(btn.dataset.receipt))
  }
  draw()
}
window.collect = function(leaseId=null,period=month) {
  if(!canWrite())return
  if(!state.leases.length) {
    const box=modal('Encaisser un loyer',empty('Créez un bail avant le premier encaissement.')+'<button class="btn primary">Créer un bail</button>')
    box.querySelector('button').onclick=()=>editRecord('leases')
    return
  }
  const box=modal('Encaisser un loyer',`
    <form class="lr-form">
      <label class="wide">Locataire et bien
        <select name="leaseId" required><option value="">Sélectionner un bail</option>${[...state.leases].sort((a,b)=>Number(active(b,period)&&paid(b,period)<b.rent)-Number(active(a,period)&&paid(a,period)<a.rent)).map(l=>{
          const {tenant,property}=related(l)
          return `<option value="${l.id}" ${l.id===leaseId?'selected':''}>${esc(tenant.name)} · ${esc(property.name)} (${fullDate(l.start)})</option>`
        }).join('')}</select>
      </label>
      <label>Mois du loyer<input name="month" type="month" value="${esc(period)}" required></label>
      <label>Date de paiement<input name="date" type="date" value="${today()}" max="${today()}" required></label>
      <div class="wide lr-summary" hidden></div>
      <label>Montant (FCFA)<input name="amount" type="number" inputmode="numeric" placeholder="0" required min="1"></label>
      <label>Mode de paiement<select name="method">${methods.map(option).join('')}</select></label>
      <label>Référence (requise pour Paystack)<input name="reference" maxlength="80" placeholder="N° de transaction"></label>
      <label>Agent collecteur<input name="agent" maxlength="100" readonly value="${esc(sessionUser.name)}"></label>
      <div class="wide lr-note" hidden></div>
      <div role="alert" hidden class="wide lr-error"></div>
      <div class="wide lr-actions"><button class="btn" type="button">Annuler</button><button class="btn primary">${icon('receipt')} Encaisser et générer le reçu</button></div>
    </form>`,610)
  const form=box.querySelector('form')
  const {leaseId:lease,month:m,amount}=form.elements
  const summary=form.querySelector('.lr-summary')
  const note=form.querySelector('.lr-note')
  const error=form.querySelector('.lr-error')
  const submit=form.querySelector('.primary')
  form.querySelector('button').onclick=closeModal
  function update(){
    const l=state.leases.find(l=>l.id===+lease.value)
    error.hidden=true
    note.hidden=true
    summary.hidden=!l
    amount.value=''
    amount.disabled=submit.disabled=true
    if(!l) return
    if(!active(l,m.value)){
      summary.textContent='Sélectionnez un mois du bail entre '+monthName(l.start.slice(0,7))+' et '+monthName(l.end.slice(0,7))+'.'
      return
    }
    const previous=paid(l,m.value)
    const due=l.rent-previous
    summary.innerHTML=field('Loyer',money(l.rent))+field('Déjà versé',money(previous))+field('Reste dû',due?money(due):'Soldé')
    if(due>0){
      amount.value=amount.max=due
      amount.disabled=submit.disabled=false
      note.hidden=false
      amount.oninput=()=>{
        const partial=amount.valueAsNumber>0 && amount.valueAsNumber<due
        note.textContent=(partial?'Reçu partiel. Solde après paiement de '+money(due-amount.valueAsNumber)+'. ':'')+'Vérifiez les versements, y compris les avances. Chaque encaissement validé est définitif.'
      }
      amount.oninput()
    }
  }
  lease.onchange=m.onchange=update
  update()
  const key=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
  form.onsubmit=async e=>{
    e.preventDefault()
    if(submit.disabled)return
    const data=Object.fromEntries(new FormData(form))
    data.leaseId=Number(data.leaseId)
    data.amount=Number(data.amount)
    submit.disabled=true
    error.hidden=true
    let p
    try {
      p=await save('payments',data,null,key)
    } catch(err) {
      error.textContent=err.message
      error.hidden=false
      submit.disabled=false
      return
    }
    toast('Paiement enregistré · '+p.receipt)
    showReceipt(p.id)
  }
}
window.showReceipt=function(id){
  const p=state.payments.find(row=>row.id===Number(id))
  if(!p)return toast('Reçu introuvable','error')
  const l=state.leases.find(row=>row.id===p.leaseId)
  const {agency,tenant,owner,property,lease,balance}=p.snapshot||{...related(l),balance:l.rent-paid(l,p.month)}
  const prior=lease.rent-p.amount-balance
  const result=balance?'Reçu de paiement partiel':'Quittance de loyer'
  const box=modal('Reçu de paiement',`
    <article class="lr-paper">
      <header><div><strong>${esc(agency.name)}</strong><small>${esc(agency.address)}<br>${esc([agency.phone,agency.email].filter(Boolean).join(' · '))}${agency.license?'<br>Agrément '+esc(agency.license):''}</small></div>
      <div>N° ${esc(p.receipt)}<small>${fullDate(p.date)}</small></div></header>
      <h2>${result}</h2>${agency.license==='DÉMO'?'<b>Spécimen · Démonstration</b>':''}<p>Loyer de ${monthName(p.month)}</p>
      <section>${field('Locataire',tenant.name)}${field('Propriétaire',owner.name)}
      ${field('Bien loué',property.name)}${field('Adresse',[property.address,property.city].filter(Boolean).join(', '))}</section>
      <div class="lr-total">${field('Montant reçu',money(p.amount))}
      ${letters(p.amount)}${p.amount%1e6===0?' de':''} franc${p.amount===1?'':'s'} CFA</div>
      <section>${field('Mode de règlement',p.method)}${field('Référence',p.reference||'—')}
        ${field('Loyer mensuel',money(lease.rent))}${field('Versements antérieurs',money(prior))}
        ${field('Total versé pour le mois',money(prior+p.amount))}${field('Solde restant',money(balance))}</section>
      <footer>${field('Agent collecteur',p.agent)}<span>Signature et cachet de l’agence</span></footer>
    </article>
    <div class="lr-actions"><button class="btn">Fermer</button><button class="btn primary">${icon('print')} Imprimer / PDF</button></div>`,690)
  box.querySelector('button').onclick=closeModal
  box.querySelector('.primary').onclick=()=>{
    const paper=box.querySelector('.lr-paper').cloneNode(true)
    const title=document.title
    document.title=p.receipt
    document.body.append(paper)
    document.body.classList.add('lr-print')
    try {window.print()} finally {
      paper.remove()
      document.body.classList.remove('lr-print')
      document.title=title
    }
  }
}
})()
