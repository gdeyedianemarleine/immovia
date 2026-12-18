;(()=>{
  // Suggested checkpoints only. No statutory deadline is inferred by the application.
  const examples=[
    ['Activité immobilière','Vérifier agrément, assurance et garantie','Code de la construction et de l’habitat · loi n° 2019-576 et textes professionnels'],
    ['Contrats','Contrôler les pouvoirs du mandataire','Mandat signé, durée et pouvoirs d’encaissement'],
    ['Contrats','Vérifier la signature et l’enregistrement du bail','Code de la construction et de l’habitat et formalités DGI'],
    ['Dépôts et restitutions','Contrôler la restitution du dépôt','Code de la construction et de l’habitat et procès-verbal de remise des clés'],
    ['Données personnelles','Vérifier les formalités et les transferts','Loi n° 2013-450 · formalités auprès de l’ARTCI'],
    ['Fiscalité','Vérifier la facturation normalisée','DGI · champ, calendrier et exceptions de la FNE'],
    ['Foncier','Vérifier les titres et l’approbation du lotissement','Code de l’urbanisme et du domaine foncier urbain · loi n° 2020-624'],
    ['Consommation','Vérifier les frais et le traitement des réclamations','Loi n° 2016-412 relative à la consommation'],
    ['Autre','Contrôle interne','Procédure interne']
  ]
  const categories=[...new Set(examples.map(x=>x[0]))]
  const statuses=['À traiter','En cours','Réalisée','Non applicable']
  const options=(items,value)=>items.map(s=>`<option ${value===s?'selected':''}>${esc(s)}</option>`).join('')
  const days=r=>(Date.parse(r.due)-Date.parse(today()))/86400000
  function group(r){
    if(statuses.indexOf(r.status)>=2)return 'closed'
    const left=days(r)
    return left<0?'late':left<=r.reminder?'soon':'later'
  }
  function tag(r){
    const key=group(r)
    const text=key==='late'?'En retard':key==='soon'?(days(r)?'J − '+days(r):'Aujourd’hui'):r.status
    return `<span class="cf-tag cf-${key}">${esc(text)}</span>`
  }
  const rows=()=>canDelete()?(state?.conformite||[]).slice().sort((a,b)=>a.due.localeCompare(b.due)||a.id-b.id):[]
  const alerts=()=>rows().filter(r=>['late','soon'].includes(group(r)))
  window.conformiteCount=()=>alerts().length
  window.conformiteAlerts=()=>{
    const list=alerts()
    return list.length?`<h3>Échéances de conformité · ${list.length}</h3>${list.slice(0,4).map(r=>`<button class="match" onclick="openConformite(${r.id})">${icon('shield')}${esc(r.title)}<small>${fmtDate(r.due)}</small></button>`).join('')}<button class="btn" onclick="go('conformite')">Voir le registre</button>`:''
  }
  const views=new WeakMap()
  window.renderConformite=()=>{
    if(!canDelete())return
    const view=views.get(sessionUser)||{group:'',q:'',category:''}
    views.set(sessionUser,view)
    const records=rows()
    const links=[['','Toutes'],['late','En retard'],['soon','À rappeler'],['later','À venir'],['closed','Clôturées']]
    el('content').innerHTML=`<section class="panel cf-panel">
      <div class="cf-head"><div><h2>Registre des obligations</h2><small>Rappels dans l’application, à l’heure d’Abidjan.</small></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="cfRgpd">${icon('shield')} Politique RGPD / ARTCI</button><button class="btn primary" id="cfAdd">${icon('plus')} Ajouter une obligation</button></div></div>
      <div class="cf-filter">${links.map(([key,label])=>`<button data-cf="${key}">${label} · ${records.filter(r=>!key||group(r)===key).length}</button>`).join('')}</div>
      <div class="cf-search"><input id="cfQuery" type="search" aria-label="Rechercher une obligation" placeholder="Dossier, obligation, responsable, justificatif…" value="${esc(view.q)}">
        <select id="cfDomain" aria-label="Domaine"><option value="">Tous les domaines</option>${options(categories,view.category)}</select></div>
      <div id="cfRows"></div></section>
      <section class="panel cf-models"><h2>Points de contrôle en Côte d’Ivoire</h2>
      <p>Pistes à adapter à chaque dossier. Confirmez les textes en vigueur et les délais auprès de votre conseil avant de fixer une échéance. La clôture reste déclarative.</p>
      <div>${examples.slice(0,-1).map(([domain,title],i)=>`<button data-template="${i}"><span><small>${domain}</small>${title}</span>${icon('plus',16)}</button>`).join('')}</div></section>`
    const filters=document.querySelectorAll('[data-cf]')
    function draw(){
      for(const b of filters)b.setAttribute('aria-pressed',String(b.dataset.cf===view.group))
      const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
      const q=normalize(view.q.trim())
      const filtered=records.filter(r=>(!view.group||view.group===group(r))&&(!view.category||r.category===view.category)&&
        normalize([r.id,r.assignee,r.title,r.scope,r.source,r.status,r.evidence].join(' ')).includes(q))
      el('cfRows').innerHTML=filtered.map(r=>`<button class="cf-row" onclick="openConformite(${r.id})">
        <span>${esc(r.title)}<small>${esc(r.category)} · ${esc(r.scope)}</small></span>
        <span>${esc(r.assignee)}<small>${esc(r.status)}</small></span>
        <span>${fmtDate(r.due)}</span>${tag(r)}${icon('chevron',15)}</button>`).join('')||
        `<p class="cf-empty">${records.length?'Aucun résultat pour ces filtres.':'Ajoutez une obligation ou choisissez un point de contrôle ci-dessous.'}</p>`
    }
    el('cfRgpd').onclick=()=>openRgpdModal()
    el('cfAdd').onclick=()=>edit()
    for(const b of filters)b.onclick=()=>{view.group=b.dataset.cf;draw()}
    for(const b of document.querySelectorAll('[data-template]'))b.onclick=()=>{
      const [category,title,source]=examples[Number(b.dataset.template)]
      edit({category,title,source})
    }
    el('cfQuery').oninput=e=>{view.q=e.target.value;draw()}
    el('cfDomain').onchange=e=>{view.category=e.target.value;draw()}
    draw()
  }
  function details(r){
    return `<div class="cf-details"><h2>${esc(r.title)}</h2>${tag(r)}<dl>${Object.entries({
      Domaine:r.category,Dossier:r.scope,Responsable:r.assignee,Statut:r.status,
      Échéance:fmtDate(r.due),'Rappel avant échéance':r.reminder+' j',
      Fondement:r.source,Justificatif:r.evidence||'—',Observations:r.notes||'—',
      'Enregistré par':r.actor+' · '+fmtDate(r.at.slice(0,10))+' à '+r.at.slice(11)+' UTC'
    }).map(([key,value])=>`<dt>${key}</dt><dd>${esc(value)}</dd>`).join('')}</dl></div>`
  }
  window.openConformite=async id=>{
    if(!canDelete())return
    const box=modal('Obligation n° '+id,'Chargement…',650)
    const waiting=document.createElement('span')
    box.append(waiting)
    try {
      const {row,history}=await api('conformite/'+id)
      if(!waiting.isConnected||!el('dialog').open)return
      box.innerHTML=details(row)+`<div class="cf-actions"><button class="btn" id="cfCopy">Nouvelle échéance</button><button class="btn primary" id="cfEdit">${icon('edit')} Mettre à jour</button></div>
      ${history.length>1?'<h3>Versions précédentes</h3>':''}${history.slice(1).map(r=>`<details class="cf-history"><summary>Version ${r.revision} · ${esc(r.status)} · ${fmtDate(r.at.slice(0,10))}</summary>${details(r)}</details>`).join('')}`
      el('cfEdit').onclick=()=>edit(row)
      el('cfCopy').onclick=()=>edit({...row,id:null,status:statuses[0],evidence:'',notes:'',due:''})
    }catch(error){if(waiting.isConnected)box.textContent=error.message}
  }
  function edit(r={}){
    const form=modal(r.id?'Mettre à jour l’obligation':'Ajouter une obligation',`
      <form class="stack cf-form">
      <label class="cf-wide">Obligation<input name="title" value="${esc(r.title)}" required maxlength="180"></label>
      <label>Domaine<select name="category">${options(categories,r.category)}</select></label>
      <label>Statut<select name="status">${options(statuses,r.status)}</select></label>
      <label>Dossier ou périmètre<input name="scope" value="${esc(r.scope)}" required maxlength="180" placeholder="Agence, bail n°…"></label>
      <label>Responsable<input name="assignee" value="${esc(r.assignee||sessionUser.name)}" required maxlength="180"></label>
      <label>Échéance confirmée<input type="date" name="due" min="1900-01-01" max="9999-12-31" value="${esc(r.due)}" required></label>
      <label>Rappel anticipé (jours)<input type="number" name="reminder" value="${r.reminder??14}" min="0" max="365" required></label>
      <label class="cf-wide">Fondement ou consigne vérifiée<textarea name="source" required maxlength="400">${esc(r.source)}</textarea></label>
      <label class="cf-wide">Référence du justificatif<input name="evidence" value="${esc(r.evidence)}" maxlength="300"><small>Requise pour clôturer. Conservez la pièce dans vos archives sécurisées.</small></label>
      <label class="cf-wide">Observations ou motif de non-application<textarea name="notes" maxlength="1500">${esc(r.notes)}</textarea></label>
      <small class="cf-wide">Chaque version reste dans le registre. N’inscrivez aucun numéro de pièce d’identité ni secret.</small>
      <div class="cf-actions cf-wide"><button type="button" class="btn" id="cfBack">Annuler</button><button class="btn primary" type="submit">Enregistrer</button></div>
      </form>`,660).querySelector('form')
    const f=form.elements
    const sync=()=>{
      f.evidence.required=f.status.selectedIndex>=2
      f.notes.required=f.status.value==='Non applicable'
    }
    f.status.onchange=sync
    sync()
    el('cfBack').onclick=()=>r.id?openConformite(r.id):closeModal()
    form.onsubmit=async e=>{
      e.preventDefault()
      const button=form.querySelector('[type=submit]')
      button.disabled=true
      try{
        const data=Object.fromEntries(new FormData(form))
        data.reminder=Number(data.reminder)
        if(r.id)data.revision=r.revision
        const saved=await save('conformite',data,r.id)
        if(form.isConnected&&el('dialog').open)openConformite(saved.id)
        toast('Obligation enregistrée')
      } catch(error){button.disabled=false;toast(error.message,'error')}
    }
  }
})()
