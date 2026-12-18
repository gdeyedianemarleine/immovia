let range=6
function shiftMonth(m,n){
 const date=new Date(m+'-01')
 date.setUTCMonth(date.getUTCMonth()+n)
 return date.toISOString().slice(0,7)
}
function ledger(m){
 const paid=new Map()
 for(const p of state.payments)if(p.month===m)paid.set(p.leaseId,(paid.get(p.leaseId)||0)+p.amount)
 const now=today()
 return state.leases.filter(l=>l.start.slice(0,7)<=m&&l.end.slice(0,7)>=m).map(l=>{
   const scheduled=m+'-'+String(l.dueDay).padStart(2,'0')
   const dueDate=scheduled<l.start?l.start:scheduled
   const balance=l.rent-(paid.get(l.id)||0)
   return {...l,balance,dueDate,late:balance>0&&dueDate<now}
 })
}
function outstanding(){return ledger(month).filter(l=>l.balance>0)}
function totals(m){
 const rows=ledger(m)
 const due=rows.reduce((sum,l)=>sum+l.rent,0)
 const balance=rows.reduce((sum,l)=>sum+l.balance,0)
 return {due,balance,paid:due-balance,rows}
}
function dashboard(){
 const {due,balance,paid,rows}=totals(month)
 const occupied=new Set(rows.map(l=>l.propertyId)).size
 const count=state.properties.length
 const full=rows.filter(l=>!l.balance).length
 const late=rows.filter(l=>l.late).length
 const partial=rows.filter(l=>!l.late&&l.balance>0&&l.rent!==l.balance).length
 const upcoming=rows.length-full-partial-late
 const ratio=due?Math.round(paid*100/due):0
 const sum=n=>n.toLocaleString('fr-FR')+' <em>FCFA</em>'
 const tile=(name,label,value,info,key)=>`<button class="panel kpi" onclick="go('${key}')"><span><i>${icon(name,19)}</i>${label}</span><strong>${value}</strong><small>${info}</small></button>`
 let angle=0
 const split=[['Payés',full,'#0aae7a'],['Partiels',partial,'#ffb341'],['En retard',late,'#fa7568'],['À venir',upcoming,'#91abcf']]
 const segments=split.map(([label,n,color])=>{
 if(!n)return ''
 const size=n/rows.length*100
 const arc=`<circle cx="60" cy="60" r="50" fill="none" stroke="${color}" stroke-width="14" pathLength="100" stroke-dasharray="${size===100?100:size-Math.min(.6,size*.1)} 100" stroke-dashoffset="-${angle}" transform="rotate(-90 60 60)"><title>${label} · ${n}</title></circle>`
 angle+=size;return arc
 }).join('')
 el('content').innerHTML=`<div class="lp-quick-actions">
 ${canWrite()?`<button type="button" class="lp-quick-btn" onclick="collect()"><i>${icon('wallet',16)}</i>Encaisser un loyer</button><button type="button" class="lp-quick-btn" onclick="openClientWizard()"><i>${icon('users',16)}</i>Nouveau client (6 étapes)</button><button type="button" class="lp-quick-btn" onclick="openIdScannerModal()"><i>${icon('camera',16)}</i>Scanner CNI (Mobile)</button>`:''}
 <button type="button" class="lp-quick-btn" onclick="go('recovery')"><i>${icon('alert',16)}</i>Recouvrement & FIFO</button>
 <button type="button" class="lp-quick-btn" onclick="go('cashbox')"><i>${icon('cash',16)}</i>Caisse du jour</button>
 <button type="button" class="lp-quick-btn" onclick="go('maintenance')"><i>${icon('tools',16)}</i>Maintenance</button>
 <button type="button" class="lp-quick-btn" onclick="go('logis-ai')"><i>${icon('spark',16)}</i>LOGIS AI & Simulateurs</button>
 </div>
 <section class="kpis">
 ${tile('wallet','Loyers encaissés',sum(paid),'Sur '+money(due)+' attendus','payments')}
 ${tile('clock','Reste à encaisser',sum(balance),(rows.length-full)+' à solder · '+late+' en retard','dues')}
 ${tile('building','Biens immobiliers',count,occupied+' occupés · '+(count-occupied)+' disponibles','properties')}
 ${tile('users','Locataires actifs',new Set(rows.map(r=>r.tenantId)).size,rows.length+' baux sur la période','contacts')}
 </section>
 <section class="graphs"><div class="panel graph"><div class="panelTitle"><h2>Évolution des loyers</h2>
 <select aria-label="Durée du graphique" onchange="range=+this.value;drawGraph()"><option value="6">6 derniers mois</option><option value="12" ${range===12?'selected':''}>12 derniers mois</option><option value="3" ${range===3?'selected':''}>3 derniers mois</option></select></div>
 <div class="chartLegend"><span>Encaissés</span><span>Attendus</span></div><div id="chart"></div></div>
 <div class="panel ring"><div class="panelTitle"><h2>État des loyers</h2><button class="icon-btn" aria-label="Détail des loyers" onclick="go('dues')">${icon('up',19)}</button></div>
 <div class="donut"><svg viewBox="0 0 120 120">${segments||'<circle cx="60" cy="60" r="50" fill="none" stroke="#eef1f4" stroke-width="14"/>'}</svg><div><strong>${ratio}%</strong><small>Encaissé</small></div></div>
 <div class="ringLegend">${split.map(([label,n,c])=>`<div><i style="background:${c}"></i>${label}<b>${n}</b></div>`).join('')}</div></div></section>
 <section class="panel dash-priorities" id="dash-priorities" aria-labelledby="dash-priority-title"></section>
 <section class="panel recent"><div class="panelTitle"><h2>Derniers encaissements</h2><button onclick="go('payments')">Voir tout ${icon('arrow',16)}</button></div>
 <div class="tableWrap"><table><thead><tr>${['Locataire','Bien immobilier','Date','Mode de paiement','Montant','Reçu'].map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>
 ${state.payments.filter(p=>p.month===month).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id).slice(0,5).map(p=>{
 const {tenant,property}=p.snapshot
 return `<tr onclick="showReceipt(${p.id})"><td><b class="avatar">${initial(tenant.name)}</b>${esc(tenant.name)}</td><td>${esc(property.name)}</td><td>${fmtDate(p.date)}</td><td><span class="method">${icon(p.method==='Espèces'?'bank':p.method==='Virement'?'building':'phone',16)}${esc(p.method)}</span></td><td>${money(p.amount)}</td><td><button class="icon-btn" title="Ouvrir le reçu">${icon('receipt')}</button></td></tr>`
 }).join('')||'<tr><td colspan="6">Aucun paiement pour cette période.</td></tr>'}</tbody></table></div></section>`
 drawGraph()
 renderPriorities(rows)
}
function drawGraph(){
 const box=el('chart')
 if(!box)return
 const W=box.clientWidth,H=box.clientHeight-32
 if(W<=73||H<=20)return
 const data=Array.from({length:range},(_,i)=>{const m=shiftMonth(month,i-range+1);return {m,...totals(m)}})
 const raw=Math.max(1000,...data.map(d=>d.due))/4
 const base=10**Math.floor(Math.log10(raw))
 const step=Math.ceil(raw/base*2)/2*base
 const slot=Math.max(0,(W-73)/(range-1)),rectH=Math.max(0,H+20)
 const x=i=>49+i*slot,y=n=>H-(H-8)*n/(step*4)
 const line=key=>data.map((d,i)=>{
 if(!i)return 'M'+x(i)+' '+y(d[key])
 const mid=(x(i-1)+x(i))/2
 return `C${mid} ${y(data[i-1][key])} ${mid} ${y(d[key])} ${x(i)} ${y(d[key])}`
 }).join('')
 const axis=n=>n?(n>=1e6?(n/1e6).toLocaleString('fr-FR')+' M':n/1000+' k'):'0'
 box.innerHTML=`<svg width="100%" height="100%"><defs><linearGradient id="shade" x2="0" y2="1"><stop stop-color="#12c692" stop-opacity=".24"/><stop offset="1" stop-color="#15cf95" stop-opacity=".01"/></linearGradient></defs>
 ${[0,1,2,3,4].map(i=>`<path d="M49 ${y(step*i)}H${W-12}" stroke="#dfe6ea" stroke-dasharray="4 4"/><text x="0" y="${y(step*i)+4}">${axis(step*i)}</text>`).join('')}
 <path d="${line('paid')} V${H} H49Z" fill="url(#shade)"/>
 <path d="${line('due')}" stroke="#a0aec2" stroke-dasharray="6 5" fill="none" stroke-width="2"/>
 <path d="${line('paid')}" stroke="#04aa78" fill="none" stroke-width="3"/>
 ${data.map((d,i)=>`<circle cx="${x(i)}" cy="${y(d.paid)}" r="4.5" stroke="white" fill="#04aa78" stroke-width="2"/>
 ${W<335&&range===12&&i%3!==2||range>6&&W>=335&&W<540&&i%2===0?'':`<text text-anchor="middle" x="${x(i)}" y="${H+26}">${cap(displayDate(d.m+'-01',{month:'short'}))}</text>`}
 <rect x="${Math.max(0,x(i)-slot/2)}" width="${slot}" height="${rectH}" fill="transparent" data-index="${i}"/>`).join('')}</svg><div class="tip" hidden></div>`
 const tip=box.lastElementChild
 box.onpointermove=e=>{
 const i=e.target.dataset.index
 if(!i)return
 const d=data[i]
 tip.innerHTML=`<b>${fmtMonth(d.m)}</b><br>Encaissés · ${money(d.paid)}<br>Attendus · ${money(d.due)}`
 tip.hidden=false
 tip.style.left=Math.min(W-tip.offsetWidth,Math.max(0,x(+i)-90))+'px'
 }
 box.onpointerleave=()=>tip.hidden=true
}
window.addEventListener('resize',drawGraph)

// The selected period controls rents, the calendar and lease deadlines.
// Active departures remain visible until the settlement is paid in full.
const renderPriorities=(()=>{
 let choice={}
 const nameKey=s=>s.trim().replace(/\s+/g,' ').toLocaleLowerCase('fr').normalize('NFC')
 const byDate=(a,b)=>a.date.localeCompare(b.date)
 const pageSize=3
 return rows=>{
  const root=el('dash-priorities')
  const now=today(), current=now.startsWith(month)
  const datePlus=n=>new Date(Date.parse(now)+n*86400000).toISOString().slice(0,10)
  const properties=new Map(state.properties.map(p=>[p.id,p.name]))
  const names=new Map(state.contacts.map(c=>[c.id,c.name]))
  const leases=new Map(state.leases.map(l=>[l.id,l]))
  const visits=agendaRows().filter(v=>v.date.startsWith(month))
  const personal=visits.filter(v=>nameKey(v.agent)===nameKey(sessionUser.name))
  const key=[sessionUser.id,sessionUser.role,sessionUser.agencyId,month].join('/')
  if(choice.key!==key) choice={key,mine:sessionUser.role==='agent'&&personal.length>0,tab:'',offset:0}
  const exits=state.inspections.filter(x=>x.type==='Sortie')
  const settled=new Map(state.settlements.map(r=>[r.leaseId,r]))
  const paid=new Set((state.returns||[]).map(r=>r.leaseId))
  const quotes=new Map(state.quotes.map(r=>[r.leaseId,r]))
  const confirmed=new Set(state.deposits.map(d=>d.leaseId))
  const common=l=>({id:l.id,name:names.get(l.tenantId),property:properties.get(l.propertyId)})
  const departures=[]
  for(const x of exits){
   const s=settled.get(x.leaseId)
   if(s&&(!(s.extra||s.refund)||paid.has(x.leaseId)))continue
   const q=quotes.get(x.leaseId)
   const label=s?s.extra?'Complément en attente':'Restitution en attente':
    x.status!=='Validé'?'Sortie en brouillon':q?.status!=='Validé'?'Devis à finaliser':
    !confirmed.has(x.leaseId)?'Dépôt à vérifier':'Décompte à établir'
   departures.push({...common(leases.get(x.leaseId)),date:x.date,label,detail:'Sortie du '+fmtDate(x.date)})
  }
  departures.sort(byDate)
  const deadlines=state.leases.filter(l=>current?l.end>=now&&l.end<=datePlus(30):l.end.startsWith(month))
    .map(l=>({...common(l),date:l.end,label:'Fin du bail',detail:fmtDate(l.end)})).sort(byDate)
  const arrears=rows.filter(l=>l.late).map(l=>({...common(l),date:l.dueDate,balance:l.balance,label:money(l.balance),detail:'Échéance du '+fmtDate(l.dueDate)})).sort(byDate)
  function draw(){
   const agenda=(choice.mine?personal:visits).map(v=>({
    id:v.id,date:v.date,name:v.type+' · '+names.get(v.clientId),property:properties.get(v.propertyId),
    label:(v.date===now?'Aujourd’hui':v.date===datePlus(1)?'Demain':fmtDate(v.date))+' · '+v.time,
    detail:v.agent
   }))
   if(current)agenda.sort((a,b)=>Number(a.date<now)-Number(b.date<now))
   const tabs={
    visits:{title:'Visites',icon:'visit',rows:agenda,action:'Ouvrir',open:openVisit,
     hint:'Rendez-vous planifiés · '+fmtMonth(month),empty:choice.mine?'Aucune visite à votre nom ce mois-ci.':'Aucune visite planifiée sur la période.'},
    late:{title:'Retards',icon:'clock',rows:arrears,action:canWrite()?'Encaisser':'Voir le bail',
     open:id=>canWrite()?collect(id,month):showRecord('leases',id),
     hint:'Loyers de '+fmtMonth(month).toLocaleLowerCase('fr')+' · '+money(arrears.reduce((n,r)=>n+r.balance,0))+' en retard',
     empty:'Aucun loyer en retard sur la période.'},
    leases:{title:'Fins de bail',icon:'file',rows:deadlines,action:'Voir le bail',open:id=>showRecord('leases',id),
     hint:current?'Échéances d’aujourd’hui aux 30 prochains jours':'Baux se terminant en '+fmtMonth(month).toLocaleLowerCase('fr'),
     empty:'Aucun bail à échéance sur la période.'},
    departures:{title:'Départs',icon:'shield',rows:departures,action:'Voir le dossier',open:openDeposit,
     hint:'Départs en cours · Toutes périodes',empty:'Tous les dossiers de départ sont à jour.'}
   }
   if(!choice.tab){
    const order=sessionUser.role==='manager'?['late','departures','leases','visits']:Object.keys(tabs)
    choice.tab=order.find(k=>tabs[k].rows.length)||'visits'
   }
   const tab=tabs[choice.tab]
   const count=tab.rows.length
   if(choice.offset>=count)choice.offset=0
   root.innerHTML=`
    <div class="dash-top"><h2 id="dash-priority-title">Priorités de l’agence</h2>
     ${choice.tab==='visits'?`<select aria-label="Filtrer les visites">
      <option value="agency">Toute l’agence (${visits.length})</option>
      <option value="mine" ${choice.mine?'selected':''}>Mes visites (${personal.length})</option></select>`:''}</div>
    <div class="dash-tabs" role="group" aria-label="Catégories de priorités">${Object.entries(tabs).map(([k,t])=>`
     <button type="button" data-tab="${k}" aria-pressed="${k===choice.tab}">${icon(t.icon,17)}${t.title}<b>${t.rows.length}</b></button>`).join('')}</div>
    <div class="dash-sub"><span>${esc(tab.hint)}</span>
     ${count>pageSize?`<div><button class="icon-btn" aria-label="Précédents" data-move="-1" ${choice.offset?'':'disabled'}>${icon('chevron',15)}</button>
     ${choice.offset+1}–${Math.min(choice.offset+pageSize,count)} sur ${count}
     <button class="icon-btn" aria-label="Suivants" data-move="1" ${choice.offset+pageSize>=count?'disabled':''}>${icon('chevron',15)}</button></div>`:''}</div>
    ${tab.rows.slice(choice.offset,choice.offset+pageSize).map(row=>`
     <button class="dash-task" data-item="${row.id}">
      <span class="dash-glyph ${choice.tab}">${icon(tab.icon,19)}</span>
      <span>${esc(row.name)}<small>${esc(row.property)}</small></span>
      <span>${esc(row.label)}<small>${esc(row.detail)}</small></span>
      <span>${tab.action}${icon('arrow',15)}</span></button>`).join('')||`<div class="dash-clear">${icon('check',18)}${tab.empty}</div>`}`
   const filter=root.querySelector('select')
   if(filter)filter.onchange=()=>{choice.mine=filter.value==='mine';choice.offset=0;draw();root.querySelector('select').focus({preventScroll:true})}
   root.onclick=e=>{
    const button=e.target.closest('button')
    if(!button)return
    const {item,tab:key,move}=button.dataset
    if(item)return tab.open(+item)
    if(key){choice.tab=key;choice.offset=0}
    if(move)choice.offset+=Number(move)*pageSize
    draw()
    const focus=move?root.querySelector(`[data-move="${move}"]:enabled`):null
    ;(focus||root.querySelector('[aria-pressed=true]')).focus({preventScroll:true})
   }
  }
  draw()
 }
})()
