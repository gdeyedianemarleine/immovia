;(() => {
  const types = ['Visite commerciale','Entrée','Pré-état des lieux','Sortie','Contrôle','Travaux']
  const statuses = ['Planifiée','Effectuée','Annulée']
  const inspectionType = type => types.slice(1,4).includes(type)
  const find = (kind,id) => state[kind].find(record => record.id === Number(id))
  const option = (id, label, selected) => `<option value="${esc(id)}" ${id===selected?'selected':''}>${esc(label)}</option>`
  const options = (items, selected) => items.map(item=>option(item,item,selected)).join('')
  const pad = n => String(n).padStart(2,'0')
  const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  const badge = status => `<span class="vi-status vi-s${statuses.indexOf(status)}">${esc(status)}</span>`
  let period, selected='', filter='', query=''

  window.renderVisits = () => {
    period ||= today().slice(0,7)
    const host = el('content')
    host.innerHTML = `<section class="vi-layout">
      <div class="panel vi-calendar">
        <div class="vi-month">
          <button type="button" class="icon-btn" id="viPrev" aria-label="Mois précédent">${icon('chevron')}</button>
          <h2>${fmtMonth(period)}</h2>
          <button type="button" class="icon-btn" id="viNext" aria-label="Mois suivant">${icon('chevron')}</button>
        </div>
        <div class="vi-grid" id="viGrid"></div>
        <div class="vi-nav"><button id="viToday">Aujourd’hui</button><button id="viAll">Tout le mois</button></div>
      </div>
      <div class="panel vi-list">
        <div class="vi-filters">
          <input type="search" value="${esc(query)}" id="viSearch" aria-label="Rechercher une visite" placeholder="Bien, client, agent, type…">
          <select aria-label="Statut de visite" id="viStatus"><option value="">Tous les statuts</option>${options(statuses,filter)}</select>
        </div>
        <div id="viResults"></div>
      </div>
    </section>`
    const first = new Date(period+'-01T00:00Z')
    const next = offset => new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth()+offset,1))
    function move(offset) {
      period = next(offset).toISOString().slice(0,7)
      selected=''
      renderVisits()
    }
    el('viPrev').disabled = period==='1900-01'
    el('viNext').disabled = period==='9999-12'
    el('viPrev').onclick = () => move(-1)
    el('viNext').onclick = () => move(1)
    el('viToday').onclick = () => {
      selected=today()
      period=selected.slice(0,7)
      renderVisits()
    }
    el('viAll').onclick = () => { selected=''; refresh() }
    el('viSearch').oninput = e => { query=e.target.value; refresh() }
    el('viStatus').onchange = e => { filter=e.target.value; refresh() }
    el('viGrid').onclick = e => {
      const date=e.target.closest('button')?.dataset.date
      if (date) { selected=selected===date?'':date; refresh() }
    }

    function refresh() {
      const properties = new Map(state.properties.map(p=>[p.id,p.name]))
      const clients = new Map(state.contacts.map(c=>[c.id,c.name]))
      const needle=fold(query.trim())
      const matching = state.visits.filter(v=>v.date.startsWith(period) && (!filter||filter===v.status) &&
        fold([v.type,v.agent,properties.get(v.propertyId),clients.get(v.clientId)].join(' ')).includes(needle))
      const counts = new Map()
      for(const v of matching) counts.set(v.date,(counts.get(v.date)||0)+1)
      const days = (next(1)-first)/86400000
      el('viGrid').innerHTML = ['Lu','Ma','Me','Je','Ve','Sa','Di'].map(n=>'<small>'+n+'</small>').join('')+
        '<span></span>'.repeat((first.getUTCDay()+6)%7)+Array.from({length:days},(_,i)=>{
          const date=period+'-'+pad(i+1)
          const count=counts.get(date)||0
          return `<button data-date="${date}" aria-label="${fmtDate(date)}, ${count} visite(s)" aria-pressed="${selected===date}" class="${date===today()?'vi-now':''}">${i+1}${count?'<i></i>':''}</button>`
        }).join('')
      const visits=matching.filter(v=>!selected||v.date===selected).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
      let day=''
      el('viResults').innerHTML = `<div class="vi-count">${visits.length} visite${visits.length!==1?'s':''} · ${selected?fmtDate(selected):fmtMonth(period)}</div>`+
        (visits.map(v=>{
          const heading = day===v.date?'':`<h3>${cap(displayDate(v.date,{weekday:'long',day:'numeric',month:'long'}))}</h3>`
          day=v.date
          return heading+`<button class="vi-row" onclick="openVisit(${v.id})">
            <span>${esc(v.time)}<small>${v.duration} min</small></span>
            <span>${esc(v.type)} · ${esc(properties.get(v.propertyId))}<small>${esc(clients.get(v.clientId))} · Agent : ${esc(v.agent)}</small></span>
            ${badge(v.status)}${icon('chevron',15)}</button>`
        }).join('')||`<div class="vi-empty">${icon('calendar',32)}<p>Aucune visite pour cette sélection.</p>
          ${filter||query?'<button id="viClear">Effacer les filtres</button>':canWrite()?'<button onclick="editVisit()">Planifier une visite</button>':''}</div>`)
      if(el('viClear')) el('viClear').onclick=()=>{filter=query='';renderVisits()}
    }
    refresh()
  }

  function printVisit(v,property,client) {
    const agency = state.agency[0]
    const title = 'Bon de visite n° '+v.id
    printSheet(title,`<h1>${title}</h1>
      <p>${esc(agency.name)} · ${esc(agency.address)} · ${esc(agency.phone)}</p>
      <h2>${esc(v.type)} · ${esc(v.status)}</h2>
      <p>Le ${fmtDate(v.date)} à ${esc(v.time)} à l’heure d’Abidjan, pour ${v.duration} minutes.</p>
      <p>Agent responsable — ${esc(v.agent)}</p><p>Visiteur — ${esc(client.name)}</p>
      <h2>Bien visité</h2><p>${esc(property.name)} · ${esc(property.type)}</p>
      <p>${esc(property.address)}, ${esc(property.city)}</p>
      <p>Les signatures ci-dessous attestent la visite du bien. Ce bon ne vaut ni engagement de location, ni état des lieux.</p>
      <p>Observations ...................................................................................................................</p>
      <p>Fait à ............................................... le ...............................................</p>
      <table><tbody><tr><th>Le visiteur</th><th>L’agent immobilier</th></tr>
      <tr><td><br><br><br><br></td><td></td></tr></tbody></table>`)
  }

  window.openVisit = id => {
    const v = find('visits',id)
    if(!v) return toast('Visite introuvable','error')
    const property=find('properties',v.propertyId), client=find('contacts',v.clientId)
    const linked=v.leaseId&&inspectionType(v.type)&&v.status!=='Annulée'&&
      (canWrite()||dossier(v.leaseId)[v.type==='Entrée'?'entry':'exit'])
    const body=modal('Visite n° '+v.id,`<div class="vi-detail stack">
      <div class="vi-nav"><h2>${esc(v.type)}</h2>${badge(v.status)}</div>
      <p>${icon('calendar')} ${fmtDate(v.date)} à ${esc(v.time)} · ${v.duration} min</p>
      <div><b>${esc(property.name)}</b><p>${esc(property.address)}, ${esc(property.city)}</p></div>
      <div><b>${esc(client.name)}</b><p>${esc(client.phone)}${v.leaseId?' · Bail n° '+v.leaseId:''}</p></div>
      <p>Agent responsable · ${esc(v.agent)}</p>
      ${v.notes?`<p class="vi-notes">${esc(v.notes)}</p>`:''}
      ${v.type==='Travaux'&&v.leaseId&&dossier(v.leaseId).quote?`<button class="btn" onclick="editQuote(${v.leaseId})">Consulter le devis de réparation</button>`:''}
      ${linked?`<button class="btn primary" id="viInspection">${icon('clipboard')} État des lieux ${v.type==='Entrée'?'d’entrée':'de sortie'}</button>`:''}
      <div class="vi-actions">
        ${canDelete()?`<button class="icon-btn" aria-label="Supprimer la visite" id="viDelete">${icon('trash')}</button>`:''}
        ${v.status!=='Annulée'?`<button class="btn" id="viPrint">${icon('print')} Bon de visite</button>`:''}
        ${canWrite()?`<button class="btn" id="viEdit">${icon('edit')} Modifier</button>`:''}
      </div></div>`)
    if(canWrite())body.querySelector('#viEdit').onclick=()=>editVisit(v.id)
    if(linked) el('viInspection').onclick=()=>editInspection(v.leaseId,v.type==='Entrée'?'Entrée':'Sortie')
    if(el('viPrint')) el('viPrint').onclick=()=>printVisit(v,property,client)
    if(canDelete())el('viDelete').onclick=()=>{
      modal('Supprimer cette visite ?',`<div class="stack"><p>${esc(v.type)} · ${fmtDate(v.date)} à ${esc(v.time)} · ${esc(property.name)}</p>
        <div class="vi-actions"><button class="btn" onclick="openVisit(${v.id})">Annuler</button><button class="btn danger" id="viConfirm">Supprimer</button></div></div>`)
      el('viConfirm').onclick=async e=>{
        const button=e.currentTarget
        button.disabled=true
        try {await removeRow('visits',v.id); closeModal(); toast('Visite supprimée')}
        catch(error){button.disabled=false;toast(error.message,'error')}
      }
    }
  }

  window.editVisit = (id=null,leaseId=null,preset=null) => {
    if(!canWrite())return id?openVisit(id):undefined
    if(!state.properties.length || !state.contacts.length){
      const missing=!state.contacts.length?'contacts':'properties'
      return modal('Préparer une visite',`<div class="stack"><p>Une visite nécessite un bien et un contact.</p>
        <button class="btn primary" onclick="editRecord('${missing}')">Ajouter un ${missing==='contacts'?'contact':'bien'}</button></div>`)
    }
    const start = page==='visits' && selected || (page==='visits' && period && !today().startsWith(period) ? period+'-01' : today())
    const v = id ? find('visits',id) : {
      date:start, time:'09:00', duration:30, agent:sessionUser.name,
      status:statuses[0], type:preset?.type||(leaseId?'Entrée':types[0]), leaseId, notes:preset?.notes||''
    }
    if(!v) return toast('Visite introuvable','error')
    const choices=(kind,key,describe=row=>row.name)=>state[kind].map(row=>option(row.id,describe(row),v[key])).join('')
    const form = modal(id?'Modifier la visite':'Planifier une visite',`
      <form class="stack vi-form">
        <label>Type de visite<select name="type">${options(types,v.type)}</select></label>
        <label>Statut<select name="status">${options(statuses,v.status)}</select></label>
        <label class="vi-wide">Bail associé<select name="leaseId"><option value="">Sans bail</option>
          ${choices('leases','leaseId',l=>'N° '+l.id+' · '+find('properties',l.propertyId).name+' · '+find('contacts',l.tenantId).name)}
        </select><small id="viHint">Associez un bail pour accéder à l’état des lieux.</small></label>
        <label>Bien<select name="propertyId" required><option value="">Sélectionner</option>${choices('properties','propertyId',p=>p.name+' · '+p.city)}</select></label>
        <label>Client<select name="clientId" required><option value="">Sélectionner</option>${choices('contacts','clientId',c=>c.name+' · '+c.role)}</select></label>
        <label>Date<input type="date" min="1900-01-01" max="9999-12-31" name="date" value="${v.date}" required></label>
        <label>Heure d’Abidjan<input type="time" name="time" value="${esc(v.time)}" required></label>
        <label>Durée (min)<input type="number" min="5" max="480" name="duration" value="${v.duration}" required></label>
        <label>Agent responsable<input name="agent" value="${esc(v.agent)}" required></label>
        <label class="vi-wide">Notes internes<textarea name="notes" rows="2">${esc(v.notes)}</textarea></label>
        <small class="vi-wide" id="viClash" role="status" hidden></small>
        <div class="vi-actions vi-wide"><button class="btn" type="button" id="viCancel">Annuler</button><button class="btn primary" type="submit">Enregistrer</button></div>
      </form>`,640).querySelector('form')
    const f = form.elements
    el('viCancel').onclick=()=>id?openVisit(id):closeModal()
    const sync=()=>{
      const lease=find('leases',f.leaseId.value)
      el('viHint').hidden=!!lease || !inspectionType(f.type.value)
      f.clientId.disabled=f.propertyId.disabled=!!lease
      if(lease){
        f.clientId.value=lease.tenantId
        f.propertyId.value=lease.propertyId
      }
      const time = x=>Date.parse(x.date+'T'+x.time+'Z')
      const start = time({date:f.date.value,time:f.time.value})
      const conflict = f.status.value!=='Annulée'&&state.visits.find(x=>x.id!==id&&x.status!=='Annulée'&&
        (fold(x.agent)===fold(f.agent.value.trim())||x.propertyId===Number(f.propertyId.value))&&
        start<time(x)+x.duration*60000&&time(x)<start+Number(f.duration.value)*60000)
      el('viClash').hidden=!conflict
      el('viClash').textContent=conflict?`Créneau partagé avec la visite n° ${conflict.id}. Vérifiez la disponibilité du bien et de l’agent.`:''
    }
    form.oninput=sync
    sync()
    form.onsubmit=async e=>{
      e.preventDefault()
      const data=Object.fromEntries(new FormData(form))
      data.propertyId=Number(f.propertyId.value)
      data.clientId=Number(f.clientId.value)
      data.duration=Number(data.duration)
      if(data.leaseId) data.leaseId=Number(data.leaseId)
      else data.leaseId=null
      if(id) data.revision=v.revision
      const button=form.querySelector('[type=submit]')
      button.disabled=true
      try {
        const saved=await save('visits',data,id)
        period=saved.date.slice(0,7)
        selected=query=filter=''
        if(page==='visits')renderVisits()
        if(form.isConnected && el('dialog').open) openVisit(saved.id)
        toast('Visite enregistrée')
      } catch(error) {button.disabled=false;toast(error.message,'error')}
    }
  }
})()
