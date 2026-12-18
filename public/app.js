let pollMode=false
const el=id=>document.getElementById(id)
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const money=n=>Number(n).toLocaleString('fr-FR')+' FCFA'
const today=()=>new Date().toISOString().slice(0,10)
const displayDate=(s,options)=>new Date(s).toLocaleDateString('fr-FR',{...options,timeZone:'UTC'})
const fmtDate=s=>displayDate(s,{day:'2-digit',month:'short',year:'numeric'})
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1)
const fmtMonth=s=>cap(displayDate(s+'-01',{month:'long',year:'numeric'}))
const icon=(name,size=18)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name]||paths.file}</svg>`
const initial=s=>esc(s.trim().split(/\s+/).slice(0,2).map(i=>i[0]).join('').toUpperCase())
let state,page,month=today().slice(0,7),writing=0,navTop=0
const nav={
...fieldPages,
platform:['Tableau de bord','dashboard','','Vue d’ensemble de la plateforme ImmoVia'],
agencies:['Agences','building','','Gérez les agences et leur accès à la plateforme.'],
admin:['Utilisateurs','users','','Gérez les comptes et les accès à ImmoVia.'],
security:['Journal de sécurité','shield','','Connexions et opérations administratives récentes.'],
subscriptions:['Abonnements','wallet','','Gérez les formules, tarifs et échéances de chaque agence.'],
'saas-plans':['Plans SaaS','wallet','','Consultez les formules et tarifs SaaS ImmoVia.'],
finance:['Rapprochements','bank','','Contrôlez les reçus et reversements.'],
accounting:['Comptabilité','pie','Enregistrer une dépense','Journal SYSCOHADA, dépenses, balance et résultat.'],
conformite:['Conformité','shield','','Obligations, justificatifs, RGPD et échéances.'],
backup:['Sauvegardes','download','','Sauvegardes chiffrées, restauration et importation CSV.'],
audit:['Journal d’activité','history','','Consultez les opérations enregistrées dans votre agence.'],
dashboard:['Tableau de bord','dashboard','','Vue d’ensemble de votre activité locative'],
properties:['Biens immobiliers','building','Ajouter un bien','Gérez vos biens et leurs caractéristiques.'],
contacts:['Clients','users','Ajouter un client','Retrouvez vos locataires, propriétaires et prospects.'],
leases:['Contrats de bail','file','Nouveau bail','Suivez les locations et préparez vos contrats.'],
mandates:['Mandats de gestion','sign','Nouveau mandat','Gérez les accords entre votre agence et les propriétaires.'],
payments:['Paiements et reçus','wallet','Encaisser un loyer','Historique des loyers encaissés et justificatifs.'],
dues:['Suivi des loyers','clock','Encaisser un loyer','Consultez les échéances et les soldes par locataire.'],
cashbox:['Caisse & Clôture','cash','','Ouverture, encaissements du jour, écarts et clôture de caisse.'],
recovery:['Recouvrement','alert','','Impayés par ancienneté, ventilation FIFO, relances et promesses.'],
maintenance:['Maintenance','tools','Nouveau ticket','Déclaration d’incidents, travaux, techniciens et coûts.'],
'logis-ai':['LOGIS AI','spark','','Assistant intelligent, prévisions financières, rentabilité et simulateurs.'],
'patrimoine-pro':['Patrimoine & Carte','map','Ajouter un bien','Vues Grille, Tableau, Carte géographique interactive et fiches détaillées.'],
crm:['CRM & Prospection','users','Nouveau prospect','Pipeline prospects, visites commerciales et assistant locataire 6 étapes.'],
portals:['Portails Client','home','','Espace Propriétaire (LOGIS Owner) & Espace Locataire (LOGIS Tenant).'],
reports:['Documents & Rapports','file','','Documents officiels A4/A5, avis d’échéance, reçus et exports Excel.'],
scanner:['Scanner & OCR','camera','','Terminal smartphone Android/iOS, extraction CNI/Passeport et configuration OCR.'],
'enterprise-setup':['Entreprise & Licence','brief','','Assistant de configuration entreprise (RCCM, SYSCOHADA, numérotation) et éditions.'],
updates:['Mises à jour','download','','Vérification GitHub Releases, notifications clients et téléchargements vérifiés SHA-256.'],
'sync-cloud':['Offline & Sync','refresh','','Cache local IndexedDB, file d’attente Outbox et synchronisation PWA.'],
statements:['Relevés propriétaires','bank','Imprimer / PDF','Loyers reçus par date d’encaissement et commissions estimées.'],
proprietaires:['Propriétaires','users','Ajouter un propriétaire','Gérez vos propriétaires et leurs biens.'],
developments:['Lotissements','map','Nouveau lotissement','Organisez vos opérations foncières.'],
lots:['Lots de terrain','lots','Ajouter un lot','Gérez les parcelles, réservations et ventes.'],
settings:['Paramètres','settings','','Informations utilisées pour vos reçus et contrats.']}
function modal(title,html,width=580){
 el('modalTitle').textContent=title
 el('dialog').style.width=width+'px'
 el('modalBody').innerHTML=html
 if(!el('dialog').open)el('dialog').showModal()
 el('dialog').scrollTop=0
 return el('modalBody')
}
function closeModal(){el('dialog').close()}
el('dismiss').innerHTML=icon('close',21)
function toast(message,type='success'){
 const div=document.createElement('div')
 div.className=type==='error'?'error':''
 div.textContent=message
 el('toasts').append(div)
 setTimeout(()=>div.remove(),4000)
}
async function api(path,options){
 const headers=new Headers(options?.headers)
 if(sessionUser)headers.set('X-User-Id',sessionUser.id)
 const r=await fetch('/api/'+path,{...options,headers})
 if(r.headers.get('X-ImmoVia-Sync')==='poll')pollMode=true
 if(r.status===401&&sessionUser)endSession()
 let data={}
 try{data=await r.json()}catch{}
 if(!r.ok)throw Error(data.error||('Erreur serveur ('+r.status+')'))
 return data
}
async function write(url,method,data,key){
 writing++
 try{
 const headers={'Content-Type':'application/json'}
 if(key)headers['Idempotency-Key']=key
 const row=await api(url,{method,headers,body:JSON.stringify(data)})
 state=await api('state?photos=0')
 render()
 return row
 }finally{writing--}
}
const save=(resource,data,id=null,key=null)=>write(resource+(id?'/'+id:''),id?'PUT':'POST',data,key)
const removeRow=(resource,id)=>write(resource+'/'+id,'DELETE')
function toggleMenu(){document.body.classList.toggle('openNav')}
function go(key){
 document.body.classList.remove('openNav')
 closeModal()
 location.hash=key
 if(page===key)render()
}
async function navigate(){
 const route=location.hash.slice(1)
 page=Object.hasOwn(nav,route)&&allows(route)?route:(isAdmin()?'platform':'dashboard')
 if(!onPlatform()&&!state){
   try{state=await api('state?photos=0');window.logisOffline?.cacheState(state)}
   catch(e){toast(e.message,'error');if(isAdmin())go('platform');else throw e;return}
 }
 closeModal()
 render()
 window.scrollTo(0,0)
}
function render(){
 if(onPlatform()){state=null;if(typeof renderBottomNav==='function')renderBottomNav();return renderPlatform()}
 const agency=state.agency[0]
 const openTickets=(state.tickets||[]).filter(t=>['Ouvert','Assigné','En cours'].includes(t.status)).length
 const link=(k,badge='')=>`<button class="navItem ${page===k?'selected':''}" title="${nav[k][0]}" onclick="go('${k}')">${icon(nav[k][1],19)}<span class="nav-label">${nav[k][0]}</span>${badge}</button>`
 navTop=el('side').querySelector('nav')?.scrollTop||0
 el('side').innerHTML=`<button class="brand" onclick="go('dashboard')"><img src="/mark.svg" width="35" alt=""><div class="brand-meta"><div>LOGIS <span>PRO</span></div><span class="brand-sub">AFRICA</span></div></button>
 <button class="agency" onclick="go('settings')"><b>${icon('building',19)}</b><span>${esc(agency.name)}<small>Agence immobilière</small></span>${icon('chevron',15)}</button>
 <nav>${link('dashboard')}${link('logis-ai','<span class="nav-badge">IA</span>')}${isAdmin()?'<button class="navItem" title="Super Admin" onclick="go(\'platform\')">'+icon('admin',19)+'<span class="nav-label">Super Admin</span></button>':''}<h4>Gestion locative</h4>${['patrimoine-pro','properties','contacts','crm','leases','mandates','proprietaires','portals'].map(k=>link(k)).join('')}
 <h4>Exploitation & Terrain</h4>${link('maintenance',openTickets?`<span class="nav-badge danger">${openTickets}</span>`:'')}${link('recovery')}${Object.keys(fieldPages).map(k=>link(k)).join('')}
 <h4>Finances & Rapports</h4>${link('payments')}${link('dues')}${link('cashbox')}${link('statements')}${link('reports')}${canFinance()?link('finance')+link('accounting'):''}<h4>Foncier & Cloud</h4>${link('developments')}${link('lots')}${link('scanner')}${link('sync-cloud')}${link('updates')}${canDelete()?link('enterprise-setup')+link('audit')+link('conformite')+link('backup'):''}</nav>
 <div class="sideFoot">${link('settings')}<button class="navItem" title="Centre d’aide" onclick="help()">${icon('help',19)}<span class="nav-label">Centre d’aide</span></button></div>`
 el('side').querySelector('nav').scrollTop=navTop
 const isDark=document.documentElement.getAttribute('data-theme')==='dark'
 el('top').innerHTML=`<button class="icon-btn menu" aria-label="Menu" onclick="toggleMenu()">${icon('menu',22)}</button><button class="icon-btn side-toggle" aria-label="Réduire ou agrandir le menu" title="Réduire / agrandir le menu" onclick="toggleSideCollapse()">${icon('panel',20)}</button><button class="searchBar" onclick="searchAll()">${icon('search',19)}<span>Rechercher un bien, un client…</span><kbd>Ctrl K</kbd></button>
 <span id="netStatusPill" class="net-pill ${navigator.onLine?'':'offline'}"><i></i>${navigator.onLine?'En ligne':'Mode local'}</span>
 <button id="themeToggleBtn" class="icon-btn theme-toggle" aria-label="Changer de thème" title="Mode sombre / clair" onclick="toggleTheme()">${icon(isDark?'sun':'moon',18)}</button>
 <button aria-label="Notifications" class="icon-btn bell" onclick="notifications()">${icon('bell',21)}${outstanding().length||agendaRows().length||(canDelete()&&conformiteCount())?'<i></i>':''}</button>
 <button class="profile" aria-label="Mon compte" onclick="profile()"><b>${initial(sessionUser.name)}</b><span>${esc(sessionUser.name)}<small>${roleTitle()}</small></span>${icon('chevron',16)}</button>`
 const [title,,action,subtitle]=nav[page], financial=['payments','dashboard','dues'].includes(page)
 document.title=title+' · LOGIS PRO AFRICA'
 el('heading').innerHTML=`<div><h1>${title}</h1><p>${page==='dashboard'?'Bonjour '+esc(sessionUser.name)+' · '+esc(agency.name):subtitle}</p></div><div class="actions">${['dashboard','dues','statements','finance'].includes(page)?`<button class="btn" onclick="chooseMonth()">${icon('calendar',17)}${fmtMonth(month)}${icon('chevron',15)}</button>`:''}
 ${page==='dashboard'?'<button class="btn" onclick="go(\'logis-ai\')">'+icon('spark',17)+'LOGIS AI</button><button class="btn" onclick="openPortfolioAnalytics()">'+icon('pie',18)+'Analytique</button>':''}
 ${page==='payments'?'<button class="btn" onclick="printBatchReceipts(month)">'+icon('print',18)+'Imprimer le mois</button>':''}
 ${!['admin','audit','settings','finance','conformite','backup','cashbox','recovery','logis-ai','portals','reports','sync-cloud','scanner','enterprise-setup','updates'].includes(page)&&(canWrite()||page==='statements')?`<button class="btn primary" onclick="${fieldPages[page]?'runField(5)':page==='statements'?'window.print()':page==='proprietaires'?'startProprietaire()':page==='accounting'?'openExpenseForm()':page==='maintenance'?'openTicketForm()':page==='crm'?'openProspectForm()':page==='contacts'?'openClientWizard()':page==='patrimoine-pro'?"editRecord('properties')":financial?'collect()':'editRecord(page)'}">${icon(page==='statements'?'print':page==='proprietaires'||page==='contacts'?'users':'plus',19)}${action||'Encaisser un loyer'}</button>`:''}</div>`
 el('content').innerHTML=''
 if(page==='finance')renderFinance()
 else if(page==='accounting')renderAccounting()
 else if(page==='backup')renderBackup()
 else if(page==='conformite')renderConformite()
 else if(page==='audit')renderAudit()
 else if(page==='maintenance')renderMaintenance()
 else if(page==='cashbox')renderCashbox()
 else if(page==='recovery')renderRecovery()
 else if(page==='logis-ai')renderLogisAI()
 else if(page==='patrimoine-pro')renderPatrimoinePro()
 else if(page==='crm')renderCrm()
 else if(page==='portals')renderPortals()
 else if(page==='reports')renderReportsCenter()
 else if(page==='scanner')renderScannerCenter()
 else if(page==='enterprise-setup')renderEnterpriseConfig()
 else if(page==='updates')renderUpdatesCenter()
 else if(page==='sync-cloud')renderSyncCenter()
 else if(page==='dashboard')dashboard()
 else if(page==='settings')settings()
 else if(page==='statements')renderStatement()
 else if(page==='proprietaires')renderProprietaires()
 else if(financial)renderLoyers(page)
 else if(fieldPages[page])runField(4)
 else renderGestion(page)
 if(typeof renderBottomNav==='function')renderBottomNav()
}
function chooseMonth(){
 modal('Période',`<form id="monthForm" class="stack"><input aria-label="Mois" type="month" min="1900-01" max="9999-12" value="${month}" required><button class="btn primary">Afficher</button></form>`,350)
 el('monthForm').onsubmit=e=>{
 e.preventDefault()
 const m=e.target.elements[0].value
 if(!/^\d{4}-(0[1-9]|1[012])$/.test(m))return toast('Mois invalide','error')
 month=m;closeModal();render()
 }
}
function settings(){
 const a=state.agency[0]
 el('content').innerHTML=`<form class="panel stack" id="agencyForm"><h2>Votre agence</h2>${Object.entries({name:'Nom de l’agence',address:'Adresse',phone:'Téléphone',email:'Adresse e-mail',agent:'Agent responsable',license:'Numéro d’agrément'}).map(([k,v])=>`<label>${v}<input type="${k==='email'?'email':'text'}" name="${k}" value="${esc(a[k])}" ${k==='license'?'':'required'}></label>`).join('')}<button class="btn primary">Enregistrer</button></form>
 ${canDelete()?`<section class="panel stack" style="margin-top:16px"><h2>Administration, Scanner, RGPD & Sauvegardes</h2><div style="display:flex;flex-wrap:wrap;gap:10px"><button type="button" class="btn" onclick="setScannerTab('config');go('scanner')">${icon('camera',17)} Configurer Scanner & OCR</button><button type="button" class="btn" onclick="openRgpdModal()">${icon('shield',17)} Politique RGPD / ARTCI</button><button type="button" class="btn" onclick="go('backup')">${icon('download',17)} Sauvegardes & Import CSV</button><button type="button" class="btn" onclick="go('conformite')">${icon('clipboard',17)} Registre de conformité</button></div></section>`:''}`
 renderTarifs(el('agencyForm'),a.tarifs)
 if(!canDelete()){
 el('agencyForm').querySelectorAll('input').forEach(i=>i.readOnly=true)
 el('agencyForm').querySelector('button').remove()
 el('agencyForm').onsubmit=e=>e.preventDefault()
 return
 }
 el('agencyForm').onsubmit=async e=>{
 e.preventDefault()
 try{await save('agency',agencyPayload(e.target),a.id);toast('Agence mise à jour')}catch(e){toast(e.message,'error')}
 }
}
function help(){
 modal('Centre d’aide',`<div class="stack"><h3>Démarrer</h3>Renseignez les paramètres de l’agence. Ajoutez le propriétaire et le locataire dans Clients, puis le bien, le mandat et le bail.<h3>Encaisser un loyer</h3>Choisissez le mois et le bail dans Suivi des loyers. Vérifiez le montant effectivement reçu avant de valider. Retrouvez le justificatif dans Paiements et reçus. Pour créer un PDF, sélectionnez cette destination lors de l’impression.<h3>Préparer un contrat</h3>Les modèles habitation, bail professionnel OHADA et mandat sont des projets éditables à compléter et à faire valider avant signature.<h3>Comptabilité & Sauvegardes</h3>Les responsables et comptables disposent du journal SYSCOHADA, des dépenses, de la balance générale et des sauvegardes chiffrées AES-256-GCM.<h3>Installer ImmoVia</h3>Utilisez « Installer » dans le menu de Chrome ou Edge, ou « Sur l’écran d’accueil » dans Safari.<h3>Documents légaux</h3><p><a href="/cgu.html" target="_blank">CGU / CGV</a> · <a href="/politique_confidentialite.html" target="_blank">Politique de confidentialité (ARTCI / RGPD)</a> · <a href="/mentions_legales.html" target="_blank">Mentions légales</a> · <a href="/tarifs_saas.html" target="_blank">Tarifs SaaS</a> · <a href="/contact.html" target="_blank">Contact support</a></p></div>`)
}
function searchAll(){
 if(onPlatform())return saSearch()
 modal('Recherche globale','<input type="search" id="q" placeholder="Nom, téléphone, bien, reçu…" autocomplete="off"><div id="matches"></div>')
 const input=el('q')
 input.focus()
 const clean=v=>v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 input.oninput=()=>{
 let rows=[]
 if(input.value.trim()){
 for(const [key,[label,symbol]] of Object.entries(fieldPages))if(clean(label).includes(clean(input.value.trim())))rows.push(`<button class="match" onclick="go('${key}')">${icon(symbol)}${label}<small>Ouvrir la page</small></button>`)
 for(const l of state.leases){
 const d=dossier(l.id)
 const label=d.tenant.name+' · '+d.property.name
 if(clean([label,d.deposit?.reference,d.settlement?.reference].join(' ')).includes(clean(input.value.trim())))rows.push(`<button class="match" onclick="openDeposit(${l.id})">${icon('shield')}${esc(label)}<small>Caution et départ</small></button>`)
 }}
 for(const k of ['contacts','properties','developments','lots','leases','mandates','payments']){
 for(const r of state[k]){
 const text=r.name||r.receipt|| (k==='lots'?'Lot '+r.number:state.properties.find(p=>p.id===r.propertyId)?.name)
 if(clean([text,r.phone,r.city,r.address,r.reference,r.snapshot?.tenant.name,state.contacts.find(c=>c.id===r.tenantId)?.name].join(' ')).includes(clean(input.value.trim())))
 rows.push(`<button class="match" onclick="${k==='payments'?'showReceipt('+r.id+')':"showRecord('"+k+"',"+r.id+")"}">${icon(nav[k][1])}${esc(text)}<small>${nav[k][0]}</small></button>`)
 }}
 el('matches').innerHTML=rows.slice(0,60).join('')||'<p>Aucun résultat</p>'
 }
 input.oninput()
}
function notifications(){
 const rows=outstanding()
 modal('Notifications',`<div class="stack">${canDelete()?conformiteAlerts():''}${fieldAlerts()}<h3>${fmtMonth(month)} · ${rows.length} loyers à solder</h3>${rows.map(l=>`<button class="match" onclick="${canWrite()?'collect('+l.id+')':'go(\'dues\')'}">${icon('clock')}${esc(state.contacts.find(c=>c.id===l.tenantId)?.name)}<small>${money(l.balance)}</small></button>`).join('')||'Aucun solde en attente.'}</div>`)
}
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='k'&&sessionUser&&!el('dialog').open){e.preventDefault();searchAll()}})
function refreshView(){
 if(page==='settings'||onPlatform())return
 if(el('dialog').open)el('dialog').addEventListener('close',render,{once:true})
 else render()
}
async function start(){
 await navigate()
 window.onhashchange=navigate
 if(pollMode){
   let busy=false
   const timer=setInterval(async()=>{
     if(busy||writing||document.hidden||!sessionUser)return
     busy=true
     try{
       if(onPlatform()){const {user}=await api('auth/me');if(user?.id!==sessionUser?.id)endSession();return}
       const next=await api('state?photos=0')
       if(!writing&&!onPlatform()&&JSON.stringify(next)!==JSON.stringify(state)){
         state=next;refreshView();toast('Données actualisées')
       }
     }catch{}finally{busy=false}
   },60000)
   sessionStream={close:()=>clearInterval(timer)}
   return
 }
 const stream=sessionStream=new EventSource('/api/events')
 stream.addEventListener('expired',endSession)
 let reconnect=false
 stream.onerror=async()=>{
 reconnect=true
 try{
 const {user}=await api('auth/me')
 if(!user||user.id!==sessionUser.id)endSession()
 }catch{}
 }
 stream.onopen=async()=>{
 if(!reconnect||onPlatform())return
 reconnect=false
 state=await api('state?photos=0')
 refreshView()
 toast('Connexion rétablie')
 }
 stream.onmessage=async e=>{
 if(onPlatform()){state=null;return}
 if(writing)return
 const event=JSON.parse(e.data)
 state=await api('state?photos=0')
 refreshView()
 toast('Mise à jour · '+(nav[event.kind]?.[0]||'Agence'))
 }
}
boot()

let ownerId
function renderStatement(){
 const owners=new Map(state.contacts.filter(c=>c.role==='Propriétaire').map(c=>[c.id,c.name]))
 const payments=state.payments.filter(p=>p.date.startsWith(month))
 for(const {snapshot:{owner}} of payments)if(!owners.has(owner.id))owners.set(owner.id,owner.name)
 if(!owners.has(ownerId))ownerId=payments[0]?.snapshot.owner.id||owners.keys().next().value
 const rows=payments.filter(p=>p.snapshot.owner.id===ownerId)
 let sum=0,fees=0,missing=false
 const lines=rows.map(p=>{
 const {property,mandate}=p.snapshot
 const fee=mandate?Math.round(p.amount*mandate.commission/100):null
 if(fee===null)missing=true
 sum+=p.amount;fees+=fee||0
 return `<tr><td>${fmtDate(p.date)}</td><td>${esc(property.name)}</td><td><button onclick="showReceipt(${p.id})">${esc(p.receipt)}</button></td><td>${money(p.amount)}</td><td>${mandate?mandate.commission+' %':'À vérifier'}</td><td>${fee===null?'—':money(fee)}</td></tr>`
 }).join('')
 el('content').innerHTML=`<section class="panel stack statement"><div><h2>${esc(state.agency[0].name)} · ${fmtMonth(month)}</h2><p>Relevé de gestion · ${esc(owners.get(ownerId)||'Aucun propriétaire')}</p></div>
 <select aria-label="Propriétaire" onchange="ownerId=+this.value;renderStatement()">${[...owners].map(([id,name])=>`<option value="${id}" ${id===ownerId?'selected':''}>${esc(name)}</option>`).join('')}</select>
 <div class="tableWrap"><table><thead><tr><th>Date</th><th>Bien</th><th>Reçu</th><th>Loyer perçu</th><th>Taux</th><th>Commission</th></tr></thead><tbody>${lines||'<tr><td colspan="6">Aucun encaissement.</td></tr>'}</tbody></table></div>
 <p>Total perçu · ${money(sum)}<br>Commissions calculées · ${money(fees)}</p>
 <h2>${missing?'Mandat à vérifier avant reversement':'Net estimé à reverser · '+money(sum-fees)}</h2>
 <small>Les commissions sont arrondies par reçu au franc CFA, selon le mandat enregistré à la date du paiement. Hors taxes, frais et reversements déjà effectués. Ce relevé indicatif ne prouve aucun transfert.</small></section>`
}
