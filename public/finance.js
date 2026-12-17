;(()=>{
const steps=['À rapprocher','Mandat absent','À reverser','Soldé']
function summarize(p,match,transfers){
 const {owner,tenant,property,mandate}=p.snapshot
 const fee=mandate?Math.round(p.amount*mandate.commission/100):null
 const net=fee==null?null:p.amount-fee
 const paid=transfers.reduce((sum,r)=>sum+r.amount,0)
 const balance=net==null?null:net-paid
 const status=!match?0:!mandate?1:balance?2:3
 return {p,owner,tenant,property,mandate,match,transfers,fee,net,paid,balance,status}
}
const amount=n=>n==null?'—':money(n)
const stat=(name,n)=>`<span><small>${name}</small><strong>${amount(n)}</strong></span>`
const chips=r=>`<span class="fin-tag ft${r.status}">${steps[r.status]}</span>`
const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
let filter='',query='',scope=''
window.renderFinance=()=>{
 const key=sessionUser.id+'/'+month
 if(scope!==key){scope=key;filter='';query=''}
 const matches=new Map(state.reconciliations.map(r=>[r.paymentId,r]))
 const payouts=new Map()
 for(const r of state.payouts){
   if(!payouts.has(r.paymentId))payouts.set(r.paymentId,[])
   payouts.get(r.paymentId).push(r)
 }
 const all=state.payments.filter(p=>p.date.startsWith(month)).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id)
  .map(p=>summarize(p,matches.get(p.id),payouts.get(p.id)||[]))
 el('content').innerHTML=`<section class="panel fin">
  <div class="fin-controls"><input type="search" aria-label="Recherche financière" placeholder="Propriétaire, bien, locataire, référence…" value="${esc(query)}">
   <select aria-label="Statut"><option value="">Tous les statuts</option>${steps.map((s,i)=>`<option value="${i}" ${filter===String(i)?'selected':''}>${s}</option>`).join('')}</select></div>
  <div id="fin-results"></div>
  <small>Par date d’encaissement · ${fmtMonth(month)}. Les reversements indiqués concernent ces reçus, quelle que soit la date du transfert. Seuls les reçus rapprochés avec mandat entrent dans le disponible.</small>
 </section>`
 function draw(){
  const rows=all.filter(r=>(!filter||r.status===+filter)&&fold([r.owner.name,r.tenant.name,r.property.name,r.p.receipt,r.p.reference,r.match?.reference,...r.transfers.map(x=>x.reference)].join(' ')).includes(fold(query.trim())))
  const sum=f=>rows.reduce((s,r)=>s+f(r),0)
  el('fin-results').innerHTML=`
   <div class="fin-stats">${stat('À rapprocher',sum(r=>r.match?0:r.p.amount))}${stat('Commissions sur reçus rapprochés',sum(r=>r.match?r.fee||0:0))}${stat('Reversé',sum(r=>r.paid))}${stat('Disponible à reverser',sum(r=>r.match?r.balance||0:0))}</div>
   ${rows.map(r=>`<button class="fin-line" data-payment="${r.p.id}">
    <span>${esc(r.owner.name)}<small>${esc(r.property.name)}</small></span>
    <span>${esc(r.p.receipt)}<small>${fmtDate(r.p.date)} · ${esc(r.p.method)}</small></span>
    ${stat('Encaissé',r.p.amount)}${stat('Net restant',r.match?r.balance:null)}${chips(r)}${icon('arrow',16)}
   </button>`).join('')||'<p>Aucun reçu pour cette sélection.</p>'}`
 }
 draw()
 el('content').querySelector('input').oninput=e=>{query=e.target.value;draw()}
 el('content').querySelector('select').onchange=e=>{filter=e.target.value;draw()}
 el('fin-results').onclick=e=>{
  const id=e.target.closest('button')?.dataset.payment
  if(id)openFinance(+id)
 }
}
function history(label,r){
 return `<p><b>${label} · ${money(r.amount)}</b><br>${fmtDate(r.date)} · ${esc(r.method)} · ${esc(r.reference)}
 <br>Enregistré par ${esc(r.actor)} le ${new Date(r.createdAt).toLocaleString('fr-FR',{timeZone:'Africa/Abidjan'})} UTC</p>`
}
window.openFinance=id=>{
 const p=state.payments.find(p=>p.id===id)
 if(!p)return toast('Reçu introuvable','error')
 const r=summarize(p,state.reconciliations.find(x=>x.paymentId===id),state.payouts.filter(x=>x.paymentId===id))
 const recon=!r.match
 const detail=`<p><b>${esc(r.owner.name)} · ${esc(r.property.name)}</b><br>Locataire · ${esc(r.tenant.name)}</p>
 <p>Reçu ${esc(p.receipt)} · ${fmtDate(p.date)} · ${esc(p.method)} ${esc(p.reference)}<br>Encaissement par ${esc(p.agent)} · ${money(p.amount)}</p>
 <p>${r.mandate?`Mandat n° ${r.mandate.id} · Commission ${r.mandate.commission} % · ${money(r.fee)}<br>Net propriétaire · ${money(r.net)}`:'Aucun mandat sur le reçu. Reversement bloqué.'}</p>
 ${r.match?history('Rapprochement',r.match):'<p>Paiement non rapproché</p>'}
 ${r.transfers.map((x,i)=>history('Reversement n° '+x.id,x)).join('')}
 <p>Total reversé · ${money(r.paid)}<br><b>Disponible à reverser · ${amount(r.match?r.balance:null)}</b></p>`
 const box=modal('Suivi du reçu '+p.receipt,`<div class="fin-detail stack">${detail}
  <div class="fin-controls"><button class="btn" onclick="showReceipt(${id})">Voir le reçu</button>
  <button class="btn" id="fin-print">${icon('print')} Imprimer / PDF</button></div>
  ${canDelete()&&(recon||r.status===2)?`<form class="stack">
   <h2>${recon?'Rapprocher avec un justificatif':'Enregistrer un reversement effectué'}</h2>
   <div class="fin-pair">
   <label>Date ${recon?'du contrôle':'du versement'}<input type="date" name="date" required min="${p.date}" max="${today()}" value="${today()}"></label>
   <label>Montant ${recon?'constaté':'reversé'} (FCFA)<input type="number" inputmode="numeric" min="1" ${recon?'':`max="${r.balance}" value="${r.balance}"`} name="amount" required></label>
   </div>
   ${recon?'':`<label>Mode de versement<select name="method">${['Virement','Chèque','Espèces','Wave','Orange Money','MTN Money','Moov Money'].map(m=>'<option>'+m+'</option>').join('')}</select></label>`}
   <label>Référence unique du justificatif<input name="reference" maxlength="160" placeholder="Référence de ligne ou de transaction" required></label>
   <small>Enregistrement définitif par ${esc(sessionUser.login)}. Aucun transfert d’argent ne sera déclenché.</small>
   <label class="fin-check"><input type="checkbox" required> Je confirme avoir vérifié le justificatif et le montant.</label>
   <p role="alert" hidden></p>
   <button class="btn primary">${recon?'Confirmer le rapprochement':'Enregistrer le reversement'}</button>
  </form>`:''}</div>`,630)
 box.querySelector('#fin-print').onclick=()=>printSheet('Suivi '+p.receipt,`<h1>Suivi des reversements</h1><p>${esc(p.snapshot.agency.name)}</p>${detail}<footer>Ce relevé ne remplace pas les justificatifs de transfert.</footer>`)
 const form=box.querySelector('form')
 if(!form)return
 form.onsubmit=async e=>{
   e.preventDefault()
   const data=Object.fromEntries(new FormData(form))
   data.amount=Number(data.amount)
   data.paymentId=p.id
   const button=form.querySelector('button')
   if(button.disabled)return
   button.disabled=true
   try{
     await save(recon?'reconciliations':'payouts',data)
     toast(recon?'Paiement rapproché':'Reversement enregistré')
     if(form.isConnected&&el('dialog').open)openFinance(id)
   }catch(err){
     button.disabled=false
     const error=form.querySelector('[role=alert]')
     error.hidden=false
     error.textContent=err.message
   }
 }
}
})()
