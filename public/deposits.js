;(()=>{
const ready=x=>x?.status==='Validé'
const transfer=d=>state.returns?.find(x=>x.leaseId===d.lease.id)
const due=d=>d.settlement?.refund||d.settlement?.extra||0
const step=d=>d.settlement?(due(d)&&!transfer(d)?4:5):ready(d.quote)?3:ready(d.exit)?2:d.exit?1:0
const labels=['En location','Sortie en cours','Devis à finaliser','À décompter','Solde à régler','Clôturé']
const status=d=>`<span class="dpTag dpS${step(d)}">${step(d)?labels[step(d)]:!d.deposit?'Caution à vérifier':d.lease.end<today()?'Bail échu':labels[0]}</span>`
const display=n=>n==null?'—':money(n)
const note=message=>`<div class="dpNote">${icon('info',17)}<span>${message}</span></div>`
const head=d=>`<div class="dpHead"><div><h2>${esc(d.tenant.name)}</h2><small>${esc(d.property.name)} · Bail n° ${d.lease.id} · Fin le ${fmtDate(d.lease.end)}</small></div>${status(d)}</div>`
let filter='',query=''
function stats(rows){
 const box=(name,label,value,color)=>`<div class="panel"><i style="color:${color};background:${color}12">${icon(name,21)}</i><div><small>${label}</small><b>${money(value)}</b></div></div>`
 const sum=fn=>rows.reduce((n,d)=>n+(fn(d)||0),0)
 return `<div class="dpStats">${box('shield','Cautions non liquidées',sum(d=>!d.settlement&&d.deposit?.amount),'#078662')}${box('tools','Retenues validées',sum(d=>d.settlement?.retained),'#df861b')}${box('wallet','Restitutions en attente',sum(d=>!transfer(d)&&d.settlement?.refund),'#487bdd')}</div>`
}
window.renderDeposits=()=>{
 const rows=state.leases.map(l=>dossier(l.id)).sort((a,b)=>Number(step(b)>0&&step(b)<5)-Number(step(a)>0&&step(a)<5)||a.lease.end.localeCompare(b.lease.end))
 el('content').innerHTML=stats(rows)+`<section class="panel dpList"><div class="dpBar"><input type="search" id="dpFind" aria-label="Rechercher un bail" placeholder="Locataire, bien, référence…" value="${esc(query)}"><select aria-label="État du dossier" id="dpFilter"><option value="">Tous les dossiers</option><option value="pending">Départs à traiter</option><option value="missing">Cautions à vérifier</option><option value="pay">Soldes à régler</option><option value="closed">Clôturés</option></select></div><div id="dpRows"></div></section>`
 el('dpFilter').value=filter
 const clean=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 function draw(){
 const list=rows.filter(d=>({pending:step(d)>0&&step(d)<5,missing:!d.deposit,pay:step(d)===4,closed:step(d)===5}[filter]??true)&&clean([d.tenant.name,d.property.name,d.deposit?.reference,d.lease.id].join(' ')).includes(clean(query.trim())))
 el('dpRows').innerHTML=`<div class="dpRow dpTitles"><span>Locataire et bien</span><span>Versé</span><span>Devis total</span><span>Part locataire</span><span>Étape</span></div>`+list.map(d=>`<button class="dpRow" onclick="openDeposit(${d.lease.id})"><span><b>${esc(d.tenant.name)}</b><small>${esc(d.property.name)}</small></span><span data-title="Versé">${display(d.deposit?.amount)}</span><span data-title="Devis total">${display(d.quote?.total)}</span><span data-title="Part locataire">${display(d.quote?.tenantTotal)}</span>${status(d)}${icon('right',16)}</button>`).join('')+(!list.length?'<p>Aucun dossier pour cette sélection.</p>':'')
 }
 el('dpFilter').onchange=e=>{filter=e.target.value;draw()}
 el('dpFind').oninput=e=>{query=e.target.value;draw()}
 draw()
}
const frame=(d,content)=>`<div class="dpBox">${head(d)}${content}</div>`
const card=(iconName,title,sub,action,run,done=false,available=done)=>`<button class="dpCard" data-go="${run}" ${!canWrite()&&!available?'disabled':''}><i>${icon(iconName,19)}</i><span>${esc(title)}<small>${esc(sub)}</small></span><strong>${done?icon('tick',15):''}${canWrite()?action:available?'Consulter':'—'}</strong>${canWrite()||available?icon('right',16):''}</button>`
window.openDeposit=(id=null)=>{
 if(!id){
 if(!state.leases.length&&!canWrite())return modal('Cautions et départs','<p>Aucun bail enregistré.</p>')
 const box=modal('Choisir le bail',`<div class="stack">${state.leases.length?`<select aria-label="Bail" id="dpLease">${state.leases.map(l=>{const d=dossier(l.id);return `<option value="${l.id}">${esc(d.tenant.name)} · ${esc(d.property.name)} · ${fmtDate(l.start)}</option>`}).join('')}</select><button class="btn primary">Ouvrir le dossier</button>`:'<button class="btn primary">Créer un bail</button>'}</div>`)
 box.querySelector('button').onclick=()=>state.leases.length?openDeposit(+el('dpLease').value):editRecord('leases')
 return
 }
 const d=dossier(id),{lease,entry,exit,deposit,quote,settlement}=d
 if(!lease)return toast('Bail introuvable','error')
 const paid=transfer(d)
 const visits=state.visits.filter(v=>v.leaseId===id&&v.status==='Planifiée').sort((a,b)=>a.date.localeCompare(b.date))
 const content=card('shield','Dépôt de garantie',deposit?money(deposit.amount)+' versés · '+deposit.reference:money(lease.deposit)+' prévus au bail',deposit?'Consulter':'Renseigner','deposit',!!deposit)
 +card('visit','Visite',visits.length?visits[0].type+' · '+fmtDate(visits[0].date)+' à '+visits[0].time:'Aucune visite planifiée',visits.length?'Voir':'Planifier','visit',false,visits.length)
 +[['Entrée',entry],['Sortie',exit]].map(([type,r])=>card('clipboard','État des lieux · '+type,r?r.status+' · '+fmtDate(r.date):'Aucun constat enregistré',ready(r)?'Consulter':r?'Reprendre':'Créer',type,ready(r),!!r)).join('')
 +card('tools','Devis de réparation',quote?money(quote.total)+' dont '+money(quote.tenantTotal)+' pour le locataire':!canWrite()?'Aucun devis enregistré':ready(exit)?'Chiffrer les travaux, même à zéro':'Valider le constat de sortie au préalable',ready(quote)?'Consulter':quote?'Reprendre':'Préparer','quote',ready(quote),!!quote)
 +card('receipt','Décompte de sortie',settlement?money(settlement.retained)+' retenus sur le dépôt':canWrite()?'Vérifier le dépôt et le devis validé':'Aucun décompte enregistré',settlement?'Imprimer':'Préparer','settle',!!settlement)
 +(due(d)?card('wallet',settlement.refund?'Restitution au locataire':'Complément du locataire',money(due(d))+(paid?' · '+paid.reference:''),paid?'Justificatif':'Confirmer','payment',!!paid):'')
 +`<div class="dpActions"><button class="btn" data-go="lease">Voir le bail</button>${canWrite()&&settlement&&exit?.date&&lease.end>exit.date?`<button class="btn" data-go="end">Ajuster la fin du bail</button>`:''}${canWrite()?`<button class="btn primary" data-go="next">${step(d)===5?'Voir le décompte':'Étape suivante'} ${icon('arrow',16)}</button>`:''}</div><p class="dpError" role="alert"></p>`
 const box=modal('Dossier de départ',frame(d,content),680)
 const warning=s=>box.querySelector('.dpError').textContent=s
 const actions={
 deposit:()=>deposit?depositView(d):edit(d,'deposits'),
 visit:()=>visits.length?openVisit(visits[0].id):editVisit(null,id,{type:ready(exit)?'Travaux':'Pré-état des lieux'}),
 Entrée:()=>editInspection(id,'Entrée'),Sortie:()=>editInspection(id,'Sortie'),
 quote:()=>ready(exit)?editQuote(id):warning('Validez d’abord l’état des lieux de sortie.'),
 settle:()=>settlement?statement(d):!deposit?warning('Renseignez le dépôt réellement versé, y compris si son montant est nul.'):!ready(quote)?warning('Validez le devis avant le décompte.'):edit(d,'settlements'),
 payment:()=>paid?statement(d):edit(d,'returns'),
 lease:()=>showRecord('leases',id),end:()=>editRecord('leases',id),
 next:()=>actions[!deposit?'deposit':!ready(exit)?'Sortie':!ready(quote)?'quote':step(d)===4?'payment':'settle']()
 }
 box.querySelectorAll('[data-go]').forEach(b=>b.onclick=actions[b.dataset.go])
}
function depositView(d){
 const a=d.deposit
 const html=`<h2>Enregistrement du dépôt de garantie</h2><p>${esc(d.agency.name)} · Bail n° ${d.lease.id}</p><p>${esc(d.tenant.name)} · ${esc(d.property.name)}</p><p>${fmtDate(a.date)} · ${esc(a.method)} · ${esc(a.reference)}</p><h2>${money(a.amount)}</h2><p>Agent · ${esc(a.agent)}</p><footer>Signature de l’agent et du locataire</footer>`
 const box=modal('Dépôt de garantie',`<div class="dpBox">${html}<div class="dpActions"><button class="btn" id="dpBack">Retour</button>${d.settlement||!canWrite()?'':'<button id="dpEdit" class="btn">Modifier</button>'}<button class="btn primary" id="dpPrint">Imprimer / PDF</button></div></div>`)
 el('dpBack').onclick=()=>openDeposit(d.lease.id)
 el('dpPrint').onclick=()=>printSheet('Dépôt de garantie',html)
 if(!d.settlement&&canWrite())box.querySelector('#dpEdit').onclick=()=>edit(d,'deposits')
}
function numbers(amount,deposit){
 return `<div class="dpFigures">${[['Retenue',Math.min(amount,deposit)],['À restituer',Math.max(0,deposit-amount)],['Complément',Math.max(0,amount-deposit)]].map(([label,n])=>`<div><small>${label}</small><b>${money(n)}</b></div>`).join('')}</div>`
}
function edit(d,key){
 if(!canWrite())return
 const dep=key==='deposits',set=key==='settlements',prev=dep?d.deposit:null
 const max=dep?d.lease.deposit:d.quote.tenantTotal
 const label=dep?'Dépôt de garantie':set?'Décompte de sortie':d.settlement.refund?'Restitution au locataire':'Complément encaissé'
 const minDate=set?[d.deposit.date,d.quote.date].sort().at(-1):dep?'':d.settlement.date
 const methodList=dep?['Espèces','Wave','Orange Money','Virement','Chèque','MTN Money','Moov Money','Aucun versement']:['Espèces','Wave','Orange Money','Virement','Chèque','MTN Money','Moov Money']
 const formHtml=`<form class="dpForm">
 ${dep?note('Montant prévu au bail · '+money(max)+'. Consignez le montant effectivement reçu, zéro compris.'):set?note('Dépôt versé · '+money(d.deposit.amount)+'<br>Part du locataire au devis · '+money(max)+'. Vérifiez les justificatifs et l’accord des parties. Excluez l’usure normale.'):note('Montant · '+money(due(d))+'. Confirmez uniquement après règlement intégral. Aucun transfert n’est déclenché.')}
 ${dep||set?`<label>${dep?'Montant réellement versé':'Frais de réparation approuvés'} (FCFA)<input required type="number" name="amount" min="0" max="${max}" step="1" value="${prev?.amount??(max===0?0:'')}"></label>`:''}
 ${set?'<div id="dpCalc"></div>':''}
 <label>Date ${dep?'de versement':set?'du décompte':'du règlement'}<input type="date" required name="date" ${minDate?`min="${esc(minDate)}"`:''} max="${today()}" value="${prev?.date||today()}"></label>
 ${set?'':`<label>Mode de paiement<input required name="method" list="dpMethods" maxlength="80" value="${esc(prev?.method)}"><datalist id="dpMethods">${methodList.map(v=>'<option>'+v+'</option>').join('')}</datalist></label>`}
 <label>${set?'Référence de l’accord écrit ou du justificatif':'Référence du versement ou justificatif'}<input name="reference" maxlength="160" required value="${esc(prev?.reference)}"></label>
 <label>Agent<input name="agent" readonly value="${esc(sessionUser.name)}"></label>
 ${set?'<label>Observations<textarea name="notes" maxlength="2000" placeholder="Détail des frais acceptés ou écartés…"></textarea></label>':''}
 ${!dep?'<label class="dpConfirm"><input required type="checkbox"> Je confirme les justificatifs et l’enregistrement définitif.</label>':''}
 <p class="dpError" role="alert"></p>
 <div class="dpActions"><button class="btn" type="button">Retour</button><button class="btn primary">${dep?'Enregistrer':set?'Valider le décompte':'Confirmer le règlement'}</button></div></form>`
 const form=modal(label,frame(d,formHtml),640).querySelector('form')
 form.querySelector('[type=button]').onclick=()=>openDeposit(d.lease.id)
 if(set){
 const field=form.elements.amount
 field.oninput=()=>el('dpCalc').innerHTML=field.validity.valid?numbers(+field.value,d.deposit.amount):''
 field.oninput()
 }
 form.onsubmit=async e=>{
 e.preventDefault()
 const data={leaseId:d.lease.id,...Object.fromEntries(new FormData(form))}
 if(set||dep)data.amount=Number(data.amount)
 if(prev)data.revision=prev.revision
 if(set)data.depositRevision=d.deposit.revision
 const submit=form.querySelector('.primary')
 submit.disabled=true
 try{
 await save(key,data,prev?.id)
 if(form.isConnected){
 const fresh=dossier(d.lease.id)
 if(dep)openDeposit(d.lease.id)
 else statement(fresh)
 }
 toast('Dossier mis à jour')
 }catch(err){form.querySelector('.dpError').textContent=err.message;submit.disabled=false}
 }
}
function statement(d){
 const s=d.settlement,t=transfer(d),{agency,property,owner,tenant,quote,deposit}=s.snapshot
 const html=`<h1>Décompte de sortie n° ${s.id}</h1><p>${esc(agency.name)} · ${esc(agency.address)} · ${esc(agency.phone)}</p>
 <p>${fmtDate(s.date)} · Bail n° ${s.leaseId} · ${esc(property.name)}, ${esc(property.address)}</p>
 <p>Propriétaire · ${esc(owner.name)}<br>Locataire · ${esc(tenant.name)}</p>
 <h2>Devis n° ${quote.id} · ${money(quote.total)}</h2>
 <table><thead><tr><th>Travaux</th><th>Responsable</th><th>Coût</th></tr></thead><tbody>${quote.items.map(i=>`<tr><td>${esc(i.work)}</td><td>${esc(i.payer)}</td><td>${money(i.price*i.quantity)}</td></tr>`).join('')}</tbody></table>
 <p>Part locative au devis · ${money(quote.tenantTotal)}<br>Frais approuvés · ${money(s.amount)}<br>Justificatif · ${esc(s.reference)}${s.notes?'<br>'+esc(s.notes):''}</p>
 <h2>Dépôt versé · ${money(deposit.amount)}</h2><p>${fmtDate(deposit.date)} · ${esc(deposit.reference)}</p>
 <table><tbody>${[['Retenue sur le dépôt',s.retained],['Restitution au locataire',s.refund],['Complément du locataire',s.extra]].map(([k,v])=>`<tr><th>${k}</th><td>${money(v)}</td></tr>`).join('')}</tbody></table>
 <p>${t?`Règlement enregistré · ${money(t.amount)} · ${fmtDate(t.date)} · ${esc(t.method)}<br>Référence · ${esc(t.reference)} · ${esc(t.agent)}`:due(d)?'Solde en attente de règlement. Ce décompte ne prouve pas le versement.':'Aucun solde à régler.'}</p>
 <p>Agent · ${esc(s.agent)}. Ce décompte couvre uniquement le dépôt et les réparations.</p><footer>Signatures de l’agence et du locataire</footer>`
 modal('Décompte de sortie',`<div class="dpBox"><div class="dpActions"><button class="btn" id="dpBack">Retour</button><button class="btn primary" id="dpPrint">${icon('print')} Imprimer / PDF</button></div><article class="dpPaper">${html}</article></div>`,720)
 el('dpBack').onclick=()=>openDeposit(d.lease.id)
 el('dpPrint').onclick=()=>printSheet('Décompte n° '+s.id,html)
}
})()
