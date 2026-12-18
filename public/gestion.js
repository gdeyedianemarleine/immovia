;(() => {
  const tenant = 'Locataire', owner = 'Propriétaire'
  const relation = (key,label,source,role) => ({key,label,source,role})
  const field = (key,label,type='text',props={}) => ({key,label,type,...props})
  const choice = (key,label,...options) => ({key,label,options})
  const number = (key,label,min=0,max,step=1) => field(key,label,'number',{min,max,step})
  const optional = f => ({...f,optional:true})
  const geoField = () => ({key:'city',label:'Commune ou ville',type:'geo',autocomplete:true})
  const address = field('address','Adresse')
  const address = field('address','Adresse')
  const ownerField = relation('ownerId',owner,'contacts',owner)
  const property = relation('propertyId','Bien','properties')
  const dates = [field('start','Date de début','date'), field('end','Date de fin','date')]
  const rent = number('rent','Loyer mensuel (FCFA)',1)
  const area = number('area','Surface (m²)',0.01,undefined,0.01)
  const notes = optional(field('notes','Clauses particulières (imprimées)','textarea'))
  const reference = optional(field('reference','Référence foncière'))
  const schemas = {
    contacts:{
      title:'Contact', columns:['name','role','phone','email'], filter:'role',
      fields:[field('name','Nom complet ou raison sociale'),choice('role','Profil',tenant,owner,'Prospect'),
        field('phone','Téléphone','tel'),optional(field('email','E-mail','email')),optional(address),
        optional(field('identity','Pièce d’identité (type et n°)'))]
    },
    properties:{
      title:'Bien immobilier',columns:['name','type','rooms','ownerId','rent','occupancy'],filter:'occupancy',
      fields:[field('name','Nom ou désignation'),choice('type','Type','Appartement','Villa','Studio','Commerce','Maison','Immeuble'),
        geoField(),address,number('rooms','Pièces',1),optional(area),rent,ownerField]
    },
    leases:{
      title:'Bail',columns:['tenantId','propertyId','end','rent','term'],filter:'term',
      fields:[property,relation('tenantId',tenant,'contacts',tenant),...dates,rent,number('dueDay','Jour d’échéance',1,28),
        number('deposit','Dépôt de garantie (FCFA)'),number('advance','Avance (FCFA)'),notes]
    },
    mandates:{
      title:'Mandat de gestion',columns:['propertyId','landlord','end','commission','term'],filter:'term',
      fields:[property,number('commission','Commission (%)',0,100,0.01),...dates,notes]
    },
    developments:{
      title:'Lotissement',columns:['name','ownerId','area','lots','available'],filter:'city',
      fields:[field('name','Nom du lotissement'),geoField(),area,ownerField,reference]
    },
    lots:{
      title:'Lot',columns:['number','developmentId','area','price','status','clientId'],filter:'status',
      fields:[relation('developmentId','Lotissement','developments'),field('number','N° de lot'),
        area,number('price','Prix de vente (FCFA)'),choice('status','Statut','Disponible','Réservé','Vendu'),
        optional(relation('clientId','Client','contacts')),reference]
    }
  }
  const computed = {term:'Statut',occupancy:'Occupation',landlord:owner,lots:'Lots',available:'Disponibles'}
  const find = (r,id) => state[r].find(x=>x.id===id)
  const title = (r,row) => row.name || (r==='lots' ? 'Lot '+row.number : schemas[r].title+' n° '+row.id)
  const active = x => x.start<=today() && today()<=x.end
  const getField = (r,k) => schemas[r].fields.find(f=>f.key===k)
  const label = (r,k) => computed[k] || ({price:'Prix',rent:'Loyer',commission:'Commission'})[k] || getField(r,k).label
  function value(r,x,k) {
    const raw=x[k], f=getField(r,k)
    switch(k) {
      case 'term':return active(x)?'En cours':x.start>today()?'À venir':'Échu'
      case 'occupancy':return state.leases.some(b=>b.propertyId===x.id && active(b))?'Loué':'Libre'
      case 'landlord':return find('contacts',find('properties',x.propertyId)?.ownerId)?.name || '—'
      case 'lots':case 'available':return state.lots.filter(l=>l.developmentId===x.id && (k==='lots'||l.status==='Disponible')).length
      case 'deposit':case 'advance':case 'rent':case 'price':return money(raw)
      case 'commission':return raw+' %'
    }
    if(raw==null || raw==='') return '—'
    if(f.source) return find(f.source,raw)?.name || '—'
    return f.type==='date'?fmtDate(raw):raw
  }
  function display(r,x,k,detail=false) {
    const v=value(r,x,k), f=getField(r,k)
    const sub=!detail && k==='name' ? x.city : null
    if(['term','status','occupancy','role'].includes(k)) {
      const cls=['En cours','Loué','Disponible',tenant].includes(v)?'good':['Réservé','À venir',owner].includes(v)?'wait':''
      return `<span class="g-status ${cls}">${esc(v)}</span>`
    }
    if(detail && f?.source && x[k]) return link(f.source,x[k],v)
    return esc(String(v))+(sub?`<small>${esc(sub)}</small>`:'')
  }
  const link=(r,id,text)=>`<button class="g-link" data-source="${r}" data-id="${id}">${esc(text)}</button>`
  const action=(key,text,symbol,cls='')=>`<button type="button" class="g-btn ${cls}" data-action="${key}">${symbol?icon(symbol,16):''}${text}</button>`
  const contract=r=>['leases','mandates'].includes(r)
  const normalize = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  let view={}
  function renderGestion(r) {
    if(view.r!==r) view={r,query:'',filter:'',offset:0}
    const {columns,filter,fields}=schemas[r], panel=document.getElementById('content')
    const options=getField(r,filter)?.options || [...new Set(state[r].map(x=>value(r,x,filter)))]
    if(!options.includes(view.filter)) view.filter=''
    panel.innerHTML=`<section class="g-panel">
      <div class="g-tools">
        <input type="search" aria-label="Rechercher" placeholder="Rechercher…" value="${esc(view.query)}">
        <select aria-label="${label(r,filter)}"><option value="">${label(r,filter)} · Tous</option>
        ${options.map(o=>`<option ${view.filter===o?'selected':''}>${esc(o)}</option>`).join('')}</select>
        ${action('csv','Exporter', 'download','g-push')}
      </div><div class="g-results"></div></section>`
    const results=panel.querySelector('.g-results')
    let rows
    function draw() {
      const query=normalize(view.query.trim())
      rows=state[r].filter(x=>(!view.filter || value(r,x,filter)===view.filter) &&
        (!query || normalize(fields.map(f=>value(r,x,f.key)).join(' ')).includes(query))).reverse()
      const limit=15
      if(view.offset>=rows.length) view.offset=0
      const start=view.offset, end=Math.min(rows.length,start+limit)
      results.innerHTML=rows.length?`<div class="g-scroll"><table class="g-grid">
        <thead><tr>${columns.map(k=>`<th>${label(r,k)}</th>`).join('')}<th></th></tr></thead>
        <tbody>${rows.slice(start,end).map(x=>`<tr data-id="${x.id}" tabindex="0">
          ${columns.map(k=>`<td data-label="${label(r,k)}">${display(r,x,k)}</td>`).join('')}
          <td>${contract(r)?action('print','Document','print'):icon('chevron',16)}</td>
        </tr>`).join('')}</tbody></table></div>
        <div class="g-tail"><span>${start+1}–${end} sur ${rows.length}</span>
        ${rows.length>limit?`<div>${action('prev','Précédent')} ${action('next','Suivant')}</div>`:''}</div>`
        :'<div class="g-empty">'+(state[r].length?'Aucun résultat pour ces critères.':'Aucune fiche enregistrée.')+'</div>'
      if(rows.length>limit) {
        results.querySelector('[data-action=prev]').disabled=!start
        results.querySelector('[data-action=next]').disabled=end===rows.length
      }
    }
    panel.querySelector('input').oninput=e=>{view.query=e.target.value;view.offset=0;draw()}
    panel.querySelector('select').onchange=e=>{view.filter=e.target.value;view.offset=0;draw()}
    panel.querySelector('[data-action=csv]').onclick=()=>{
      const quote=v=>'"'+String(v).replace(/^(?=\s*[=+@-])/,"'").replaceAll('"','""')+'"'
      const table=[fields.map(f=>f.label),...rows.map(x=>fields.map(f=>f.type==='number'?x[f.key]??'':value(r,x,f.key)))]
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob(['\ufeff'+table.map(row=>row.map(quote).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
      a.download=r+'-'+today()+'.csv'
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),1000)
    }
    results.onclick=e=>{
      const cmd=e.target.closest('button')?.dataset.action, row=e.target.closest('tr[data-id]')
      if(row) return cmd==='print'?window.printContract(r,+row.dataset.id):showRecord(r,+row.dataset.id)
      if(['next','prev'].includes(cmd)){ view.offset+=cmd==='next'?15:-15;draw() }
    }
    results.onkeydown=e=>{if(e.key==='Enter'&&e.target.matches('tr'))e.target.click()}
    draw()
  }
  function showRecord(r,id) {
    const row=find(r,id)
    if(!row) return toast('Fiche introuvable','error')
    const {fields,columns}=schemas[r]
    const related=[]
    for(const [other,schema] of Object.entries(schemas)) {
      const joins=schema.fields.filter(f=>f.source===r)
      if(!joins.length) continue
      for(const x of state[other]) {
        if(joins.some(f=>x[f.key]===id)) related.push(link(other,x.id,title(other,x)+(contract(other)?' · '+value(other,x,'propertyId')+' · '+value(other,x,'term'):'')))
      }
    }
    if(r==='contacts'||r==='properties'){
      for(const v of state.visits.filter(v=>v[r==='contacts'?'clientId':'propertyId']===id))related.push(link('visits',v.id,v.type+' · '+fmtDate(v.date)+' · '+v.status))
      for(const l of state.leases.filter(l=>l[r==='contacts'?'tenantId':'propertyId']===id))related.push(link('deposits',l.id,'Caution et départ · Bail n° '+l.id))
    }
    const receipts=r==='leases'?state.payments.filter(p=>p.leaseId===id).reverse():[]
    const keys=[...fields.map(f=>f.key),...columns.filter(k=>computed[k])]
    const node=modal(schemas[r].title+' n° '+id,`
      <dl class="g-list">${keys.map(k=>`<div class="${k==='notes'?'g-wide':''}"><dt>${getField(r,k)?.label||computed[k]}</dt><dd>${display(r,row,k,true)}</dd></div>`).join('')}</dl>
      ${related.length?`<div class="g-related"><strong>Fiches associées</strong>${related.join('')}</div>`:''}
      ${receipts.length?`<details class="g-related"><summary>Reçus de paiement (${receipts.length})</summary>
        ${receipts.map(p=>link('payments',p.id,p.receipt+' · '+fmtMonth(p.month)+' · '+money(p.amount))).join('')}</details>`:''}
      <div class="g-actions">
        ${canDelete()?action('delete','Supprimer','trash','g-danger'):''}
        ${r==='contacts'&&canDelete()?action('rgpd-export','Export RGPD','download')+action('rgpd-anon','Anonymiser','shield'):''}
        ${contract(r)?action('print','Document','print'):''}
        ${canWrite()?action('edit','Modifier','edit','g-push'):''}
        ${r==='leases'?(canWrite()?action('visit','Visite','visit')+action('remind','Relancer','alert')+action('renew','Renouveler','refresh'):'')+action('notice','Avis échéance','file')+action('timeline','Dossier 360°','dashboard')+action('exit','Caution et départ','shield'):''}
        ${r==='leases'&&canWrite()?action('collect','Encaisser','wallet','g-primary'):''}
      </div>`,780)
    node.querySelectorAll('[data-source]').forEach(b=>b.onclick=()=>b.dataset.source==='visits'?openVisit(+b.dataset.id):b.dataset.source==='deposits'?openDeposit(+b.dataset.id):b.dataset.source==='payments'?showReceipt(+b.dataset.id):showRecord(b.dataset.source,+b.dataset.id))
    if(canWrite())node.querySelector('[data-action=edit]').onclick=()=>editRecord(r,id)
    if(r==='contacts'&&canDelete()){
      node.querySelector('[data-action=rgpd-export]').onclick=()=>exportContactRgpd(id)
      node.querySelector('[data-action=rgpd-anon]').onclick=()=>anonymizeContactRgpd(id,()=>closeModal())
    }
    if(contract(r)) node.querySelector('[data-action=print]').onclick=()=>window.printContract(r,id)
    if(r==='leases'){
      if(canWrite()){
        node.querySelector('[data-action=visit]').onclick=()=>editVisit(null,id)
        node.querySelector('[data-action=remind]').onclick=()=>openReminderModal(id)
        node.querySelector('[data-action=renew]').onclick=()=>renewLeaseModal(id)
      }
      node.querySelector('[data-action=notice]').onclick=()=>window.printRentNotice(id)
      node.querySelector('[data-action=timeline]').onclick=()=>openLeaseTimeline(id)
      node.querySelector('[data-action=exit]').onclick=()=>openDeposit(id)
    }
    if(r==='leases'&&canWrite()) node.querySelector('[data-action=collect]').onclick=()=>collect(id)
    if(canDelete())node.querySelector('[data-action=delete]').onclick=()=>{
      const confirmation=modal('Confirmer la suppression',`
        <p>Supprimer définitivement la fiche « ${esc(title(r,row))} » ?</p>
        <div class="g-error" role="alert"></div><div class="g-actions">
        ${action('cancel','Annuler')} ${action('remove','Supprimer','trash','g-danger g-push')}</div>`,460)
      confirmation.querySelector('[data-action=cancel]').onclick=()=>showRecord(r,id)
      confirmation.querySelector('[data-action=remove]').onclick=async e=>{
        const b=e.currentTarget
        b.disabled=true
        try {
          await removeRow(r,id)
          if(b.isConnected) closeModal()
          toast('Fiche supprimée')
        } catch(err) {
          b.disabled=false
          confirmation.querySelector('.g-error').textContent=err.message
        }
      }
    }
  }
  function control(f,v) {
    const attrs=`name="${f.key}" ${f.optional?'':'required'}`
    const initial=esc(String(v??''))
    const options=f.source?state[f.source].filter(x=>!f.role||x.role===f.role)
        .map(x=>[x.id,x.name+' · '+(x.phone||x.city)]):f.options?.map(s=>[s,s])
    if(options) return `<select ${attrs}><option value="">${options.length?'Sélectionner…':'Aucune fiche disponible'}</option>
      ${options.map(([k,t])=>`<option value="${esc(String(k))}" ${String(k)===String(v)?'selected':''}>${esc(t)}</option>`).join('')}</select>
      ${!options.length&&!f.optional?`<small>À créer au préalable · ${f.role||schemas[f.source].title}</small>`:''}`
    if(f.type==='geo') {
      const regions = window.ciGeo?.regions || {}
      const regionsList = Object.keys(regions)
      return `<div class="g-geo">
        <select name="region" data-region="${f.key}"><option value="">Région…</option>
          ${regionsList.map(r=>`<option value="${esc(r)}">${esc(r)}</option>`).join('')}
        </select>
        <select name="town" data-town="${f.key}" disabled><option value="">Ville…</option></select>
        <select name="commune" data-commune="${f.key}" disabled><option value="">Commune…</option></select>
        <input type="hidden" name="${f.key}" value="${initial}">
      </div>`
    }
    if(f.type==='textarea') return `<textarea ${attrs} rows="3">${initial}</textarea>`
    const bounds=f.type==='number'?`min="${f.min}" step="${f.step}" ${f.max?'max="'+f.max+'"':''}`:''
    return `<input type="${f.type}" ${attrs} value="${initial}" ${bounds}>`
  }
  function editRecord(r,id=null,defaults={}) {
    if(!canWrite())return id?showRecord(r,id):undefined
    const {fields,title}=schemas[r]
    const tarifs=state.agency[0].tarifs
    const initial=id?find(r,id):{...tarifsFiche(r,tarifs),...defaults,start:defaults.start||today(),status:defaults.status||'Disponible'}
    if(!initial) return toast('Fiche introuvable','error')
    const node=modal((id?'Modifier':'Ajouter')+' · '+title,`
      <form class="g-form">
        ${fields.map(f=>`<label class="${f.type==='textarea'?'g-wide':''}">${f.label}${f.optional?'':' *'}${control(f,initial[f.key])}</label>`).join('')}
        ${r==='lots'?'<p class="g-hint">Pour une vente, indiquez le client, un prix positif et la référence foncière.</p>':''}
        ${r==='leases'?'<p class="g-hint">Vérifiez les montants proposés avant signature. Pour l’habitation, le dépôt et l’avance sont limités chacun à deux mois de loyer. Pour les locaux commerciaux, le modèle de bail professionnel OHADA (AUDCG) est généré automatiquement.</p>':''}
        <div class="g-error" role="alert"></div>
        <div class="g-actions">${action('cancel','Annuler')}<button type="submit" class="g-btn g-primary g-push">Enregistrer</button></div>
      </form>`,620)
    const form=node.querySelector('form')
    form.querySelector('[data-action=cancel]').onclick=()=>closeModal()
    if(!id)bindTarifs(form,r,tarifs)
    if(r==='leases') form.elements.propertyId.onchange=e=>{
      form.elements.rent.value=find('properties',+e.target.value)?.rent??''
      form.elements.rent.dispatchEvent(new Event('input'))
    }
    if(contract(r)) {
      form.elements.start.onchange=()=>{form.elements.end.min=form.elements.start.value}
      form.elements.start.onchange()
    }
    form.onsubmit=async e=>{
      e.preventDefault()
      const submit=form.querySelector('[type=submit]')
      if(submit.disabled)return
      const data={}
      for(const f of fields) {
        const raw=form.elements[f.key].value.trim()
        if(f.optional&&!raw){data[f.key]=null;continue}
        data[f.key]=f.type==='number'||f.source?Number(raw):raw
      }
      submit.disabled=true
      try {
        const row=await save(r,data,id)
        if(submit.isConnected) {
          if(contract(r)) showRecord(r,row.id)
          else closeModal()
        }
        toast('Fiche enregistrée')
      } catch(err) {
        submit.disabled=false
        form.querySelector('.g-error').textContent=err.message
      }
    }
  }
  Object.assign(window,{renderGestion,editRecord,showRecord})
})()
