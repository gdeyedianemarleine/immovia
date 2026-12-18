;(() => {
const valid='Validé', draft='Brouillon', pending='À chiffrer'
const tenant='Locataire', owner='Propriétaire', undecided='À déterminer'
const files=()=>state.inspections.filter(r=>r.type==='Sortie'&&r.status===valid)
  .sort((a,b)=>b.date.localeCompare(a.date)).map(r=>dossier(r.leaseId))
const nameOf=d=>[d.tenant.name,d.property.name,fmtDate(d.exit.date)].join(' · ')
const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()
const quoteNumber=q=>'DEV-'+String(q.id).padStart(5,'0')
const entryItem=(d,item)=>{
  if(d.entry?.status!==valid)return
  const matches=d.entry.items.filter(x=>fold(x.room)===fold(item.room)&&fold(x.label)===fold(item.label))
  if(matches.length===1)return matches[0]
}
const affected=d=>d.exit.items.flatMap((it,index)=>['Dégradé','Manquant'].includes(it.condition)?[{
  index,work:it.condition==='Manquant'?'Remplacement':'Réparation',price:'',quantity:1,payer:undecided
}]:[])
const statusTag=s=>'<span class="qt-tag '+(s===valid?'done':s===draft?'draft':'')+'">'+esc(s)+'</span>'
const noExit=()=>!canWrite()?'<div class="qt-empty">Aucun devis enregistré.</div>':`<div class="qt-empty">${icon('clipboard',30)}<h2>Aucune sortie validée</h2><p>Validez un état des lieux de sortie pour chiffrer les travaux.</p><button type="button" class="btn" onclick="go('inspections')">États des lieux</button></div>`
const itemName=i=>i.room+' · '+i.label
const options=(list,sel)=>list.map((s,i)=>`<option value="${i}" ${sel===i?'selected':''}>${esc(s)}</option>`).join('')
window.renderQuotes=()=>{
  const root=el('content')
  const rows=files().filter(d=>canWrite()||d.quote)
  if(!rows.length){root.innerHTML='<section class="panel">'+noExit()+'</section>';return}
  root.innerHTML=`<section class="panel qt-list">
   <div class="qt-bar"><label>${icon('search')}<input type="search" aria-label="Recherche de devis" placeholder="Locataire, bien, devis…"></label>
   <select aria-label="État du devis"><option value="">Tous les statuts</option>${[pending,draft,valid].map(s=>'<option>'+s+'</option>').join('')}</select></div>
   <div class="qt-results"></div></section>`
  const search=root.querySelector('input')
  const status=root.querySelector('select')
  function draw(){
    const matches=rows.filter(d=>(!status.value||status.value===(d.quote?.status||pending))&&fold(nameOf(d)+(d.quote?' '+quoteNumber(d.quote):'')).includes(fold(search.value)))
    root.querySelector('.qt-results').innerHTML=matches.map(d=>{
      const q=d.quote
      return `<div class="qt-row">
        <div><strong>${esc(d.tenant.name)}</strong><small>${esc(d.property.name)}</small></div>
        <div>${statusTag(q?.status||pending)}<small>${q?quoteNumber(q)+' · '+fmtDate(q.date):'Sortie du '+fmtDate(d.exit.date)}</small></div>
        <div><small>Travaux</small><b>${q?money(q.total):affected(d).length+' à vérifier'}</b></div>
        <div><small>Part locataire</small><b>${q?money(q.tenantTotal):'—'}</b></div>
        <button class="btn" data-id="${d.lease.id}">${!q?'Chiffrer':q.status===draft&&canWrite()?'Modifier':'Consulter'}${icon('arrow',15)}</button>
      </div>`
    }).join('')||'<div class="qt-empty">Aucun résultat pour cette sélection.</div>'
  }
  search.oninput=status.onchange=draw
  root.querySelector('.qt-results').onclick=e=>{
    const btn=e.target.closest('[data-id]')
    if(btn)editQuote(+btn.dataset.id)
  }
  draw()
}
function simulation(d,items){
  const total=p=>items.reduce((s,r)=>s+(!p||p===r.payer?r.quantity*r.price:0),0)
  const share=total(tenant)
  const deposit=d.deposit?.amount
  const line=(label,n)=>'<div><small>'+label+'</small><b>'+money(n)+'</b></div>'
  return `<div class="qt-sums">${line('Total des travaux',total())}${line('Part propriétaire',total(owner))}${line('Part locataire',share)}${total(undecided)?line('À déterminer',total(undecided)):''}</div>
    ${d.settlement?'<p>Décompte déjà établi. Consultez la caution pour les montants définitifs.</p>':deposit==null?'<p>Dépôt reçu non renseigné. La simulation sera disponible après sa saisie.</p>':
    `<p>Simulation si la part locataire est acceptée en totalité</p><div class="qt-sums">${line('Dépôt reçu',deposit)}${line('Retenue possible',Math.min(deposit,share))}${share>deposit?line('Complément',share-deposit):line('À restituer',deposit-share)}</div>`}
    <small>Aucune retenue automatique. Vérifiez l’usure normale, les justificatifs et l’accord des parties.</small>`
}
function printable(d){
  const {quote:q,exit,entry}=d
  const {agency:a,owner:o,tenant:t,property:p}=q.snapshot||d
  return `<h1>Devis de remise en état</h1>
    <p>${quoteNumber(q)} · ${esc(q.status)} · ${fmtDate(q.date)} · ${esc(q.agent)}</p>
    <p><b>${esc(a.name)}</b> · ${esc(a.address)} · ${esc(a.phone)}</p>
    <h2>${esc(p.name)}</h2>
    <p>${esc(p.address)}, ${esc(p.city)} · Bail n° ${d.lease.id}<br>
    Locataire · ${esc(t.name)}<br>Propriétaire · ${esc(o.name)}<br>
    Entrée · ${entry?.status===valid?fmtDate(entry.date):'sans constat validé'} · Sortie · ${fmtDate(exit.date)}</p>
    ${q.items.length?`<table><thead><tr><th>Élément et constat</th><th>Travaux et imputation</th><th>Qté</th><th>PU (FCFA)</th><th>Total (FCFA)</th></tr></thead><tbody>
    ${q.items.map(r=>{
      const i=exit.items[r.index],old=entryItem(d,i)
      return `<tr><td><b>${esc(itemName(i))}</b><br>${esc(old?.condition||'Non comparé')} → ${esc(i.condition)}${i.notes?'<br>'+esc(i.notes):''}</td>
        <td>${esc(r.work)}<br><b>${esc(r.payer)}</b>${r.reason?'<br>'+esc(r.reason):''}</td>
        <td>${r.quantity}</td><td>${r.price.toLocaleString('fr-FR')}</td><td>${(r.price*r.quantity).toLocaleString('fr-FR')}</td></tr>`
    }).join('')}</tbody></table>`:'<p>Aucune intervention prévue.</p>'}
    <h2>Total estimé · ${money(q.total)}</h2>
    <p>Part locataire · ${money(q.tenantTotal)}<br>Part propriétaire · ${money(q.items.reduce((s,r)=>s+(r.payer===owner?r.price*r.quantity:0),0))}</p>
    ${q.notes?'<p>'+esc(q.notes)+'</p>':''}
    <p>Estimation sous réserve de justificatifs et d’accord écrit. Ce devis seul ne vaut pas autorisation de retenue.</p>
    <footer><p>Date, observations et signatures</p><table><tbody><tr>${['Agence','Propriétaire','Locataire'].map(x=>'<td>'+x+'<br><br><br><br></td>').join('')}</tr></tbody></table></footer>`
}
function review(d){
  const html=printable(d)
  const box=modal(d.quote.status===valid?'Devis validé':'Brouillon du devis',`<div class="qt-form"><article class="qt-preview">${html}</article>
    <div class="qt-totals">${simulation(d,d.quote.items)}</div>
    <div class="qt-buttons">${canWrite()?`<button class="btn" id="qt-visit">${icon("visit")} Planifier les travaux</button>`: ''}<button class="btn" id="qt-print">${icon('print')} Imprimer / PDF</button>
    <button class="btn primary" onclick="openDeposit(${d.lease.id})">Dépôt et restitution ${icon('arrow')}</button></div></div>`,810)
  if(canWrite())box.querySelector('#qt-visit').onclick=()=>editVisit(null,d.lease.id,{
    type:'Travaux',notes:(quoteNumber(d.quote)+'\n'+d.quote.items.map(i=>itemName(d.exit.items[i.index])+' · '+i.work+' × '+i.quantity).join('\n')).slice(0,8000)
  })
  box.querySelector('#qt-print').onclick=()=>printSheet(quoteNumber(d.quote),html)
}
window.editQuote=function(leaseId=null){
  if(!leaseId){
    const rows=files().filter(d=>canWrite()||d.quote)
    const box=modal('Choisir un état des lieux de sortie',rows.length?`<div class="qt-form"><label>Locataire, bien et date de sortie
      <select><option value="">Choisir une sortie validée</option>${options(rows.map(d=>nameOf(d)+' · '+(d.quote?.status||pending)))}</select></label></div>`:noExit())
    const select=box.querySelector('select')
    if(select)select.onchange=()=>{if(select.value!=='')editQuote(rows[+select.value].lease.id)}
    return
  }
  const d=dossier(+leaseId)
  if(d.exit?.status!==valid)return modal('Sortie à valider',noExit())
  if(!canWrite()&&!d.quote)return modal('Devis de réparation',noExit())
  if(!canWrite()||d.quote?.status===valid)return review(d)
  const {quote:q,exit}=d
  const box=modal(q?'Modifier le devis':'Chiffrer les travaux',`
   <form class="qt-form" novalidate>
     <div><b>${esc(d.tenant.name)} · ${esc(d.property.name)}</b>
      <small>Sortie du ${fmtDate(exit.date)} · ${d.entry?.status===valid?'Entrée du '+fmtDate(d.entry.date):'Sans état d’entrée validé'}</small></div>
     <div class="qt-grid"><label>Date du devis<input type="date" name="date" min="${esc(exit.date)}" max="${today()}" value="${esc(q?.date||today())}" required></label>
     <label>Agent<input name="agent" value="${esc(q?.agent||sessionUser.name)}" required maxlength="100"></label></div>
     <div><h2>Travaux par élément</h2>${!q?'<small>Les éléments dégradés ou manquants sont proposés. Vérifiez chaque ligne et retirez les interventions inutiles.</small>':''}</div>
     <div class="qt-lines"></div>
     <button class="btn" type="button" id="qt-add" ${!exit.items.length?'disabled':''}>${icon('plus')} Ajouter une intervention</button>
     <label>Observations<textarea name="notes" rows="2" maxlength="8000">${esc(q?.notes)}</textarea></label>
     <div class="qt-totals" aria-live="polite"></div>
     <div role="alert" class="qt-error" hidden></div>
     <div class="qt-buttons">
      <button class="btn" value="draft">Enregistrer le brouillon</button>
      <button class="btn primary" value="validate">${icon('check')} Valider le devis</button>
     </div>
   </form>`,790)
  const form=box.querySelector('form')
  const lines=form.querySelector('.qt-lines')
  const error=form.querySelector('.qt-error')
  const payers=[undecided,tenant,owner]
  const blocks=()=>Array.from(lines.children)
  function line(r){
    const row=document.createElement('fieldset')
    row.innerHTML=`
      <div class="qt-flex"><label>Élément de sortie<select name="index">${options(exit.items.map(itemName),r.index)}</select></label>
        <button type="button" class="icon-btn" title="Retirer cette intervention" aria-label="Retirer cette intervention">${icon('trash')}</button></div>
      <div class="qt-compare"></div>
      <div class="qt-price"><label>Intervention<input name="work" value="${esc(r.work)}" placeholder="Ex. peinture" required maxlength="500"></label>
        <label>Quantité<input name="quantity" type="number" inputmode="numeric" value="${r.quantity}" required min="1"></label>
        <label>Prix unitaire (FCFA)<input name="price" type="number" inputmode="numeric" value="${r.price}" required min="0" placeholder="0"></label></div>
      <div class="qt-grid"><label>À la charge de<select name="payer">${options(payers,payers.indexOf(r.payer||undecided))}</select></label>
        <label><span>Justification</span><input name="reason" maxlength="8000" value="${esc(r.reason)}" placeholder="Motif, justificatif…"></label></div>
      <div class="qt-flex"><button type="button" class="qt-more">${icon('plus',16)} Même élément</button><strong></strong></div>`
    const select=row.querySelector('[name=index]')
    function compare(){
      const item=exit.items[+select.value]
      const old=entryItem(d,item)
      const report=it=>it?esc([it.condition,it.notes].filter(Boolean).join(' · ')):'Comparaison indisponible'
      row.querySelector('.qt-compare').innerHTML=`<div><b>Entrée</b> ${report(old)}</div><div><b>Sortie</b> ${report(item)}</div>`
    }
    select.onchange=compare
    compare()
    row.querySelector('.icon-btn').onclick=()=>{row.remove();update()}
    row.querySelector('.qt-more').onclick=()=>insert(+select.value,row)
    return row
  }
  function insert(index=0,after){
    const row=line({index,quantity:1,price:''})
    if(after)after.after(row)
    else lines.append(row)
    update()
    row.querySelector(after?'input':'select').focus()
  }
  function update(){
    const items=blocks().map(row=>{
      const get=name=>row.querySelector('[name='+name+']').value.trim()
      const item={index:+get('index'),work:get('work'),quantity:+get('quantity'),price:+get('price'),payer:payers[+get('payer')],reason:get('reason')}
      row.querySelector('strong').textContent=money(item.quantity*item.price)
      row.querySelector('label span').textContent=item.payer===tenant?'Justification obligatoire':'Justification'
      return item
    })
    form.querySelector('.qt-totals').innerHTML=simulation(d,items)
    error.hidden=true
    return items
  }
  form.querySelector('#qt-add').onclick=()=>insert()
  for(const r of q?.items||affected(d))lines.append(line(r))
  form.oninput=update
  update()
  function warn(message,target){
    error.hidden=false
    error.textContent=message
    if(target){target.focus();target.setCustomValidity(message);target.reportValidity();target.setCustomValidity('')}
    else error.scrollIntoView({block:'nearest'})
  }
  form.onsubmit=async e=>{
    e.preventDefault()
    const items=update()
    const {date,agent,notes}=form.elements
    const status=e.submitter?.value==='validate'?valid:draft
    if(status===valid){
      if(!agent.value.trim())return warn('Indiquez le nom de l’agent.',agent)
      if(!date.value||date.value<exit.date||date.value>today())return warn('La date doit se situer entre la sortie et aujourd’hui.',date)
      for(const [i,r] of items.entries()){
        const row=blocks()[i]
        if(!r.work)return warn('Précisez les travaux à effectuer.',row.querySelector('[name=work]'))
        if(!Number.isSafeInteger(r.quantity)||r.quantity<1)return warn('Quantité positive requise.',row.querySelector('[name=quantity]'))
        if(!Number.isSafeInteger(r.price)||r.price<0)return warn('Prix unitaire invalide.',row.querySelector('[name=price]'))
        if(r.payer===undecided)return warn('Précisez qui prendra en charge cette intervention.',row.querySelector('[name=payer]'))
        if(r.payer===tenant&&!r.reason)return warn('Justifiez la part du locataire.',row.querySelector('[name=reason]'))
      }
      const summary=items.length?'Total de '+money(items.reduce((n,r)=>n+r.price*r.quantity,0)):'Aucune intervention prévue'
      if(!confirm(summary+'. Une fois validé, le devis ne pourra plus être modifié. Confirmer la validation ?'))return
    }
    const data={leaseId:d.lease.id,date:date.value,agent:agent.value.trim(),notes:notes.value.trim(),items,status,revision:q?.revision||1}
    const buttons=form.querySelectorAll('button')
    buttons.forEach(b=>b.disabled=true)
    try{
      await save('quotes',data,q?.id)
      toast(status===valid?'Devis validé':'Brouillon enregistré')
      if(status===valid)editQuote(d.lease.id)
      else closeModal()
    }catch(err){
      buttons.forEach(b=>b.disabled=false)
      warn(err.message)
    }
  }
}
})()
