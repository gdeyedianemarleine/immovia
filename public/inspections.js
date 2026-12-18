;(() => {
  const IN='Entrée', OUT='Sortie', READY='Validé', DRAFT='Brouillon', UNKNOWN='À vérifier'
  const choices=[UNKNOWN,'Bon','Usé','Dégradé','Manquant']
  const catalog={
    'Portes et accès':['Porte','Serrure','Clé','Poignée','Fenêtre','Volet','Portail','Grille'],
    'Revêtements':['Peinture','Mur','Plafond','Carrelage','Sol','Plinthe','Vitres'],
    'Électricité':['Ampoule','Interrupteur','Prise','Climatiseur','Ventilateur','Tableau électrique'],
    'Douche et toilettes':['Pommeau de douche','Flexible de douche','Robinet','Lavabo','Miroir','WC','Abattant','Chasse d’eau','Siphon','Chauffe-eau'],
    'Cuisine':['Évier','Mitigeur','Plan de travail','Placard','Plaque de cuisson','Four','Réfrigérateur','Ustensiles'],
    'Mobilier':['Canapé','Fauteuil','Table','Chaise','Lit','Armoire','Rideau']
  }
  const leaseTitle=id=>{
    const {property,tenant}=dossier(id)
    return property.name+' · '+tenant.name+' · Bail n° '+id
  }
  const options=arr=>arr.map(v=>`<option>${esc(v)}</option>`).join('')
  const btn=(cmd,name,symbol='',cls='btn')=>`<button type="button" class="${cls}" data-cmd="${cmd}">${symbol?icon(symbol,16):''}${name}</button>`
  const concerns=i=>['Dégradé','Manquant'].includes(i.condition)
  const names=items=>[...new Set(items.map(i=>i.room))]
  const image=(i,alt='Photographie de l’élément')=>i?.photo?.startsWith('data:image/jpeg;base64,')?`<img width="100" alt="${alt}" src="${esc(i.photo)}">`:''
  const previous=(entry,i)=>entry?.items.find(x=>x.label.toLowerCase()===i.label.toLowerCase()&&x.room.toLowerCase()===i.room.toLowerCase())
  const progress=items=>items.filter(i=>i.condition!==UNKNOWN).length+' / '+items.length+' vérifiés'
  const error=msg=>`<p class="ins-warn">${esc(msg)}</p>`

  window.renderInspections=()=>{
    const root=document.getElementById('content')
    root.innerHTML=`<section class="ins panel">
      <div class="ins-bar">
        <input type="search" aria-label="Rechercher" placeholder="Bien, locataire, agent…">
        <select aria-label="Type"><option value="">Tous les types</option>${options([IN,OUT])}</select>
        <select aria-label="Statut"><option value="">Tous les statuts</option>${options([DRAFT,READY])}</select>
      </div><div class="ins-list"></div></section>`
    const [query,type,status]=root.querySelectorAll('input,select')
    const list=root.querySelector('.ins-list')
    function draw(){
      const rows=state.inspections.filter(x=>(!type.value||type.value===x.type)&&(!status.value||status.value===x.status)&&
        (leaseTitle(x.leaseId)+' '+x.agent).toLowerCase().includes(query.value.trim().toLowerCase()))
        .sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id)
      list.innerHTML=rows.map(x=>`<button class="ins-row" data-id="${x.id}">
        <span class="ins-symbol">${icon('clipboard',20)}</span>
        <span><strong>${esc(x.type)} · ${esc(dossier(x.leaseId).property.name)}</strong><small>${esc(dossier(x.leaseId).tenant.name)} · ${fmtDate(x.date)}</small></span>
        <span>${progress(x.items)}<small>${x.items.filter(concerns).length} dégradé(s) ou manquant(s)</small></span>
        <span class="ins-tag ${x.status===READY?'done':''}">${x.status}</span>${icon('chevron',16)}
      </button>`).join('')||`<div class="ins-empty">${state.inspections.length?'Aucun résultat.':'Aucun état des lieux enregistré.'}</div>`
    }
    for(const field of [query,type,status])field.oninput=draw
    list.onclick=e=>{
      const row=state.inspections.find(x=>x.id===Number(e.target.closest('button')?.dataset.id))
      if(row)editInspection(row.leaseId,row.type)
    }
    draw()
  }

  function choose(type){
    if(!state.leases.length){
      const box=modal('État des lieux','<p>Créez d’abord un bail pour identifier le logement et le locataire.</p><br>'+btn('new','Créer un bail','plus','btn primary'))
      box.querySelector('button').onclick=()=>editRecord('leases')
      return
    }
    const box=modal('État des lieux',`<form class="ins ins-fields">
      <label class="ins-full">Bail<select required name="leaseId">
      <option value="">Sélectionner un bail</option>
      ${state.leases.slice().reverse().map(x=>`<option value="${x.id}">${esc(leaseTitle(x.id))}</option>`).join('')}</select></label>
      <label class="ins-full">Type<select name="kind">${options([IN,OUT])}</select></label>
      <button class="btn primary ins-full">Ouvrir le dossier ${icon('arrow')}</button></form>`)
    const form=box.querySelector('form')
    form.elements.kind.value=type
    form.onsubmit=e=>{e.preventDefault();editInspection(+form.elements.leaseId.value,form.elements.kind.value)}
  }

  function report(x,entry){
    const {property,tenant,owner,agency}=x.snapshot||dossier(x.leaseId)
    const compare=x.type===OUT && entry
    const sign=['Agence ou bailleur','Locataire'].map(t=>`<td style="height:95px;vertical-align:top;width:50%">${t}<br>Nom, date et signature</td>`).join('')
    return `<article class="ins-report">
      <p>${esc(agency.name)} · ${esc(agency.phone)}</p>
      <h1>État des lieux · ${x.type} n° ${x.id}</h1>
      <p>${x.status} · ${fmtDate(x.date)} · Bail n° ${x.leaseId} · Agent ${esc(x.agent)}</p>
      <h2>${esc(property.name)}</h2>
      <p>${esc(property.address)}, ${esc(property.city)}<br>Propriétaire · ${esc(owner.name)}<br>Locataire · ${esc(tenant.name)}</p>
      <p>Clés · ${x.keys} &nbsp; Eau · ${esc(x.water||'—')} &nbsp; Électricité · ${esc(x.electricity||'—')}</p>
      ${compare?`<p>Entrée du ${fmtDate(entry.date)} · ${entry.keys} clé(s) · Eau ${esc(entry.water||'—')} · Électricité ${esc(entry.electricity||'—')}</p>`:x.type===OUT?'<p>Aucun état d’entrée validé.</p>':''}
      ${names(x.items).map(room=>`<h2>${esc(room)}</h2><table><thead><tr><th>Élément</th>${compare?'<th>Entrée</th>':''}<th>${x.type}</th></tr></thead>
      <tbody>${x.items.filter(i=>i.room===room).map(i=>{
        const old=previous(entry,i)
        const cell=item=>item?`<strong>${esc(item.condition)}</strong><div style="white-space:pre-wrap">${esc(item.notes||'')}</div>${image(item)}`:'—'
        return `<tr><td>${esc(i.label)}</td>${compare?`<td>${cell(old)}</td>`:''}<td>${cell(i)}</td></tr>`
      }).join('')}</tbody></table>`).join('')}
      <h2>Observations et réserves</h2><p style="white-space:pre-wrap">${esc(x.notes||'—')}</p>
      <p>Les écarts constatés ne déterminent pas à eux seuls les responsabilités ni les retenues éventuelles.</p>
      <table style="break-inside:avoid"><tbody><tr>${sign}</tr></tbody></table></article>`
  }

  function review(x,entry){
    const html=report(x,entry)
    const next=dossier(x.leaseId)[x.type===OUT?'quote':'exit']
    const box=modal(x.status===READY?'Constat validé':'Brouillon du constat',`<section class="ins">
      <div class="ins-bar">${btn('print','Imprimer / PDF','print')}
      ${!canWrite()&&!next?'':x.type===OUT?btn('quote','Devis de réparation','tools','btn primary'):btn('exit','État de sortie','arrow','btn primary')}</div>${html}</section>`,840)
    box.querySelector('[data-cmd=print]').onclick=()=>printSheet('État des lieux '+x.id,html)
    if(!canWrite()&&!next)return
    if(x.type===OUT)box.querySelector('[data-cmd=quote]').onclick=()=>editQuote(x.leaseId)
    else box.querySelector('[data-cmd=exit]').onclick=()=>editInspection(x.leaseId,OUT)
  }

  async function reduce(file){
    if(!file.type.startsWith('image/')||file.size>20000000)throw Error('Sélectionnez une image de moins de 20 Mo.')
    const bitmap=await createImageBitmap(file)
    try {
      const canvas=document.createElement('canvas')
      const ctx=canvas.getContext('2d')
      for(const max of [960,740,520,340]){
        const scale=Math.min(1,max/Math.max(bitmap.width,bitmap.height))
        canvas.width=Math.max(1,Math.round(bitmap.width*scale))
        canvas.height=Math.max(1,Math.round(bitmap.height*scale))
        ctx.fillStyle='#fff'
        ctx.fillRect(0,0,canvas.width,canvas.height)
        ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
        const data=canvas.toDataURL('image/jpeg',.76)
        if(data.startsWith('data:image/jpeg;')&&data.length<=119000)return data
      }
      throw Error('Photo trop volumineuse après compression.')
    } finally {bitmap.close()}
  }

  window.editInspection=async(leaseId=null,type=IN)=>{
    if(!leaseId)return canWrite()?choose(type):go('inspections')
    const d=dossier(leaseId)
    const exiting=type===OUT
    const remote=[d.entry,exiting?d.exit:null].filter(r=>r?.items.some(i=>i.hasPhoto))
    if(remote.length){
      const loading=modal('État des lieux','<p>Chargement des photos…</p>').firstChild
      try{
        const full=await Promise.all(remote.map(r=>api('inspections/'+r.id)))
        if(!loading.isConnected||!el('dialog').open)return
        for(const r of full)d[r.type===IN?'entry':'exit']=r
      }catch(err){loading.textContent=err.message;return}
    }
    const saved=exiting?d.exit:d.entry
    const entry=exiting&&d.entry?.status===READY?d.entry:null
    if(!canWrite()&&!saved)return toast('Aucun constat enregistré.','error')
    if(!canWrite()||saved?.status===READY)return review(saved,entry)
    if(!exiting&&d.exit?.status===READY){
      const box=modal('Dossier clôturé',error('La sortie est déjà validée. L’entrée ne peut plus être modifiée.')+btn('exit','Consulter la sortie'))
      box.querySelector('button').onclick=()=>editInspection(leaseId,OUT)
      return
    }
    const items=structuredClone(saved?.items||[])
    for(const {room,label} of entry?.items||[]){
      if(!items.some(i=>i.room===room&&i.label===label))items.push({room,label,condition:UNKNOWN})
    }
    const bedrooms=Array.from({length:Math.min(50,d.property.rooms-1)},(_,n)=>'Chambre '+(n+1))
    const rooms=[...new Set([...names(items),'Salon',...bedrooms,'Cuisine','Douche','Toilettes','Entrée','Balcon','Extérieur'])]
    const defaults=saved||{date:today(),agent:sessionUser.name,keys:exiting?'':0}
    const field=(k,title,t='text',attrs='')=>`<label>${title}<input name="${k}" type="${t}" value="${esc(defaults[k]??'')}" ${attrs}></label>`
    const box=modal('État des lieux · '+type,`<section class="ins">
      <p><strong>${esc(leaseTitle(leaseId))}</strong></p>
      <small>${d.property.rooms} pièce(s) · ${esc(d.property.address)}, ${esc(d.property.city)}</small>
      ${entry?`<p class="ins-info">Entrée du ${fmtDate(entry.date)} · ${entry.keys} clé(s) · Eau ${esc(entry.water||'—')} · Électricité ${esc(entry.electricity||'—')}<br>Vérifiez chaque élément repris du constat d’entrée.</p>`:exiting?error('Aucune entrée validée. Justifiez son absence dans les observations avant validation. La validation de la sortie bloquera toute modification de l’entrée.'):''}
      <form class="ins-fields">
        ${field('date','Date','date',`max="${today()}" required`)}${field('agent','Agent','text','required')}
        ${field('water','Index eau (m³)')}${field('electricity','Index électricité (kWh)')}
        ${field('keys',exiting?'Clés rendues':'Clés remises','number','min="0" required')}
        <label class="ins-full">Observations et réserves<textarea name="notes" rows="2" maxlength="8000">${esc(saved?.notes||'')}</textarea></label>
      </form>
      <div class="ins-title"><h2>Inventaire</h2><span class="ins-tag"></span></div>
      <div class="ins-chooser">
        <div class="ins-bar">
          <label>Pièce<input list="ins-rooms" maxlength="500" value="${esc(rooms[0])}" placeholder="Nom de pièce" autocomplete="off"></label>
          <datalist id="ins-rooms">${options(rooms)}</datalist>
          <label>Élément<input list="ins-items" maxlength="500" placeholder="Choisir ou saisir…" autocomplete="off"></label>
          <datalist id="ins-items">${options(Object.values(catalog).flat())}</datalist>
          ${btn('add','Ajouter','plus','btn primary')}
        </div>
        <button type="button" data-cmd="kit" class="ins-kit">${icon('clipboard',16)} Ajouter les contrôles usuels de la pièce</button>
        <details><summary>Catalogue des équipements</summary>
          ${Object.entries(catalog).map(([category,labels])=>`<h4>${category}</h4>${labels.map(l=>btn('pick',l,'plus','ins-chip')).join('')}`).join('')}
        </details>
      </div>
      <div class="ins-items"></div>
      <div class="ins-save">
        <div class="ins-error" role="alert"></div>
        <div class="ins-bar">${btn('draft','Enregistrer le brouillon')}${btn('validate','Valider','check','btn primary')}</div>
      </div>
    </section>`,840)
    const root=box.querySelector('.ins')
    const list=root.querySelector('.ins-items')
    const form=root.querySelector('form')
    form.onsubmit=e=>e.preventDefault()
    const [room,label]=root.querySelectorAll('.ins-chooser input')
    room.onfocus=()=>room.select()
    const issue=root.querySelector('.ins-error')
    let pending=0
    function count(){
      root.querySelector('.ins-title span').textContent=progress(items)
    }
    function draw(){
      count()
      list.innerHTML=names(items).map(name=>{
        const rows=items.map((i,n)=>{
          if(i.room!==name)return ''
          const old=previous(entry,i)
          return `<div class="ins-item" data-index="${n}">
            <div class="ins-bar">
              <strong>${esc(i.label)}</strong>
              <select aria-label="État de ${esc(i.label)}">${choices.map(c=>`<option ${c===i.condition?'selected':''}>${c}</option>`).join('')}</select>
              ${old?'':`<button class="icon-btn" data-cmd="remove" aria-label="Supprimer ${esc(i.label)}">${icon('trash',16)}</button>`}
            </div>
            ${old?`<div class="ins-old">${image(old,'Photo à l’entrée')} Entrée · ${esc(old.condition)} ${esc(old.notes||'')}</div>`:''}
            <div class="ins-bar">
              <input class="ins-note" aria-label="Observations sur ${esc(i.label)}" maxlength="8000" placeholder="Précisions, défauts constatés…" value="${esc(i.notes||'')}">
              <input type="file" accept="image/*" hidden>
              ${btn('camera',i.photo?'Remplacer':'Photo','camera')}
            </div>
            ${i.photo?`<div class="ins-bar">${image(i)}${btn('erase','Retirer la photo','trash','ins-clear')}</div>`:''}
          </div>`
        }).join('')
        return `<section><h3>${esc(name)}</h3>${rows}</section>`
      }).join('')||'<div class="ins-empty">Ajoutez vos premiers éléments depuis le catalogue ou saisissez un nom personnalisé.</div>'
    }
    draw()
    list.oninput=e=>{
      const i=items[e.target.closest('[data-index]').dataset.index]
      if(e.target.matches('select')){
        i.condition=e.target.value
        count()
      } else if(e.target.matches('.ins-note'))i.notes=e.target.value
    }
    list.onchange=async e=>{
      if(!e.target.matches('input[type=file]')||!e.target.files.length)return
      const i=items[e.target.closest('[data-index]').dataset.index]
      pending++
      try{
        i.photo=await reduce(e.target.files[0])
        draw()
      }catch(err){
        issue.textContent=err?.message||'Photo non ajoutée. Utilisez une image JPEG ou PNG de moins de 20 Mo.'
      }finally{pending--}
    }
    function add(value){
      const name=room.value.trim()
      if(!name||!value){
        issue.textContent='Précisez le nom de la pièce et de l’élément.'
        ;(!name?room:label).focus()
        return
      }
      if(items.some(i=>i.room.toLowerCase()===name.toLowerCase()&&i.label.toLowerCase()===value.toLowerCase())){
        issue.textContent='Élément déjà présent dans cette pièce. Ajoutez une précision ou un numéro.'
        return
      }
      if(!rooms.includes(name)){
        rooms.push(name)
        root.querySelector('#ins-rooms').innerHTML=options(rooms)
      }
      items.unshift({room:name,label:value,condition:UNKNOWN})
      label.value=''
      draw()
    }
    label.onkeydown=e=>{if(e.key==='Enter')root.querySelector('[data-cmd=add]').click()}
    root.onclick=e=>{
      const b=e.target.closest('[data-cmd]')
      if(!b)return
      const card=b.closest('[data-index]')
      const index=Number(card?.dataset.index)
      issue.textContent=''
      switch(b.dataset.cmd){
        case 'kit':{
          const name=room.value.trim()
          if(!name){issue.textContent='Indiquez la pièce à vérifier.';room.focus();return}
          const extra=/douche|bain|eau/i.test(name)?['Pommeau de douche','Flexible de douche','Robinet','Lavabo','Siphon']:
            /toilette|wc/i.test(name)?['WC','Abattant','Chasse d’eau','Robinet']:
            /cuisine/i.test(name)?['Évier','Mitigeur','Plan de travail','Placard','Prise']:
            /entrée|portail/i.test(name)?['Clé','Serrure','Poignée']:['Fenêtre','Prise','Interrupteur']
          const controls=['Porte','Peinture','Plafond','Ampoule','Sol',...extra]
          const missing=controls.filter(text=>!items.some(i=>i.room.toLowerCase()===name.toLowerCase()&&i.label.toLowerCase()===text.toLowerCase()))
          if(!missing.length){issue.textContent='Les contrôles de cette pièce sont déjà présents.';return}
          items.unshift(...missing.map(label=>({room:name,label,condition:UNKNOWN})))
          draw()
          return
        }
        case 'add':return add(label.value.trim())
        case 'pick':return add(b.textContent.trim())
        case 'camera':return card.querySelector('[type=file]').click()
        case 'erase':delete items[index].photo;return draw()
        case 'remove':
          if((items[index].notes||items[index].photo||items[index].condition!==UNKNOWN)&&!confirm('Retirer cet élément et ses observations ?'))return
          items.splice(index,1)
          return draw()
        case 'draft':return persist(DRAFT)
        case 'validate':return persist(READY)
      }
    }
    async function persist(status){
      if(pending){issue.textContent='Compression de la photo en cours. Réessayez dans un instant.';return}
      if(!form.reportValidity())return
      const data={...Object.fromEntries(new FormData(form)),type,leaseId,status,items,revision:saved?.revision}
      data.keys=Number(data.keys)
      if(label.value.trim()){
        issue.textContent='Ajoutez l’élément saisi ou videz son champ avant l’enregistrement.'
        return
      }
      if(status===READY&&entry&&entry.keys>data.keys&&!items.some(i=>i.label==='Clés non restituées')){
        if(confirm('Il manque '+(entry.keys-data.keys)+' clé(s). Ajouter cette différence à l’inventaire pour le devis ?')){
          items.push({room:'Entrée',label:'Clés non restituées',condition:'Manquant',notes:(entry.keys-data.keys)+' clé(s) à vérifier.'})
          draw()
        }
      }
      if(status===READY){
        if(!items.length){issue.textContent='Ajoutez au moins un élément à vérifier.';return}
        const n=items.findIndex(i=>i.condition===UNKNOWN)
        if(n!==-1){
          issue.textContent='Renseignez l’état de chaque élément avant de valider.'
          list.querySelector('[data-index="'+n+'"] select').focus()
          return
        }
        if(exiting&&!entry&&!data.notes.trim()){
          issue.textContent='Justifiez l’absence d’entrée validée dans les observations.'
          form.elements.notes.focus()
          return
        }
        if(!confirm('Valider définitivement cet état des lieux ? Aucune modification ne sera possible.'))return
      }
      root.inert=true
      try{
        const row=await save('inspections',data,saved?.id)
        if(!root.isConnected)return
        if(status===READY)review(row,entry)
        else closeModal()
        toast(status===READY?'État des lieux validé':'Brouillon enregistré')
      }catch(err){issue.textContent=err.message}
      finally{root.inert=false}
    }
  }
})()
