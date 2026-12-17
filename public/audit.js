;(() => {
  const kinds = {
    conformite:'Obligation',reconciliations:'Rapprochement',payouts:'Reversement',agency:'Agence', contacts:'Contact', properties:'Bien immobilier', leases:'Bail',
    mandates:'Mandat', payments:'Paiement', developments:'Lotissement', lots:'Lot',
    visits:'Visite', inspections:'État des lieux', quotes:'Devis', deposits:'Dépôt de garantie',
    settlements:'Décompte', returns:'Règlement de sortie'
  }
  const actions = {create:'Création',update:'Modification',delete:'Suppression'}
  const icons = {create:'plus',update:'edit',delete:'trash'}
  const pageSize = 20
  const fold = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  const label = (labels,key) => Object.hasOwn(labels,key) ? labels[key] : String(key)
  const views = new WeakMap()

  function openCurrent({kind,id}) {
    const row = state[kind]?.find(r=>r.id===Number(id))
    if (!row) return toast('Cette fiche n’est plus disponible.','error')
    switch (kind) {
      case 'conformite': return openConformite(row.id)
      case 'reconciliations': case 'payouts': return go('finance')
      case 'agency': return go('settings')
      case 'payments': return showReceipt(row.id)
      case 'visits': return openVisit(row.id)
      case 'inspections': return editInspection(row.leaseId,row.type)
      case 'quotes': return editQuote(row.leaseId)
      case 'deposits': case 'settlements': case 'returns': return openDeposit(row.leaseId)
      default: return showRecord(kind,row.id)
    }
  }

  // Only export historical values. Current names can differ from those at the time of the event.
  function exportRows(rows) {
    function cell(value) {
      const s = String(value??'').replace(/[\r\n\t]/g,' ')
      const prefix = /^[\s\u0000-\u001f]*[=+@\-＝＋＠－]/u.test(s) ? "'" : ''
      return '"' + prefix + s.replaceAll('"','""') + '"'
    }
    const data = [['Événement','Date et heure (UTC)','Utilisateur','Action','Ressource','Identifiant'],
      ...rows.map(r=>[r.seq,r.at,r.actor,label(actions,r.action),label(kinds,r.kind),r.id])]
    const csv = data.map(row=>row.map(cell).join(';')).join('\r\n')
    const link = document.createElement('a')
    link.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}))
    link.download='journal-agence-'+today()+'.csv'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }

  function prepare(rows) {
    const records = new Map(Object.keys(kinds).map(k=>[k,new Map((state[k]||[]).map(r=>[r.id,r]))]))
    return rows.slice().sort((a,b)=>b.seq-a.seq).map(r=>{
      const current = r.action==='delete' ? null : records.get(r.kind)?.get(Number(r.id))
      const title = label(kinds,r.kind)+' n° '+r.id
      const detail = current && (current.name || current.receipt ||
        (r.kind==='lots'?'Lot '+current.number:'') ||
        records.get('properties').get(current.propertyId)?.name ||
        (current.leaseId?'Bail n° '+current.leaseId:''))
      const actor=r.actor||'Non renseigné'
      const day=r.at.slice(0,10)
      const text=fold([actor,title,detail,r.at,'#'+r.seq,label(actions,r.action)].join(' '))
      return {...r,actor,day,title,detail,text,available:!!current}
    })
  }

  window.renderAudit = async () => {
    const host=el('content')
    const section=document.createElement('section')
    section.className='panel au-panel'
    section.innerHTML='<p class="au-empty" role="status">Chargement du journal…</p>'
    host.replaceChildren(section)
    const user=sessionUser
    let rows
    try {
      const data=await api('audit')
      if(!section.isConnected || sessionUser!==user) return
      rows=prepare(data.rows)
    } catch(error) {
      if(!section.isConnected || sessionUser!==user) return
      section.innerHTML=`<div class="au-empty"><p role="alert">${esc(error.message)}</p><button class="btn">Réessayer</button></div>`
      section.querySelector('button').onclick=renderAudit
      return
    }
    const view=views.get(user)||{index:0,query:'',kind:'',action:'',from:'',to:''}
    views.set(user,view)
    const options=(labels,key)=>Object.entries(labels).map(([value,text])=>
      `<option value="${value}" ${view[key]===value?'selected':''}>${text}</option>`).join('')
    section.innerHTML=`
      <div class="au-head">
        <div><h2>${esc(state.agency[0].name)}</h2>
        <small>Heure d’Abidjan (UTC) · 1 000 dernières opérations au maximum</small></div>
        <button type="button" class="btn primary" data-export>${icon('download')} Exporter en CSV</button>
      </div>
      <form class="au-filters">
        <input name="query" type="search" aria-label="Rechercher dans le journal" placeholder="Utilisateur, fiche, référence…" value="${esc(view.query)}">
        <select name="action" aria-label="Action"><option value="">Toutes les actions</option>${options(actions,'action')}</select>
        <select name="kind" aria-label="Ressource"><option value="">Toutes les ressources</option>${options(kinds,'kind')}</select>
        <label>Du<input name="from" type="date" value="${esc(view.from)}"></label>
        <label>Au<input name="to" type="date" value="${esc(view.to)}"></label>
        <button type="button" data-reset>Réinitialiser</button>
      </form>
      <div class="au-results"></div>
      <div class="au-pages">
        <span role="status"></span>
        <div><button class="icon-btn" type="button" aria-label="Page précédente">${icon('chevron')}</button>
          <b></b><button class="icon-btn" type="button" aria-label="Page suivante">${icon('chevron')}</button></div>
      </div>`
    const form=section.querySelector('form')
    const results=section.querySelector('.au-results')
    const pages=section.querySelector('.au-pages')
    const [prev,next]=pages.querySelectorAll('button')
    const download=section.querySelector('[data-export]')
    let filtered=[]
    function draw() {
      const query=fold(view.query.trim())
      const invalid=view.from && view.to && view.from>view.to
      filtered=rows.filter(r=>(!view.kind||view.kind===r.kind)&&(!view.action||view.action===r.action)
        &&(!view.from||r.day>=view.from)&&(!view.to||r.day<=view.to)&&r.text.includes(query))
      const count=filtered.length
      const total=Math.max(1,Math.ceil(count/pageSize))
      view.index=Math.max(0,Math.min(view.index,total-1))
      const start=view.index*pageSize
      let last=''
      results.innerHTML=filtered.slice(start,start+pageSize).map((r,i)=>{
        const heading=last===r.day?'':`<h3>${fmtDate(r.day)}</h3>`
        last=r.day
        const action=Object.hasOwn(actions,r.action)?r.action:''
        return heading+`<div class="au-row">
          <span class="au-time">${esc(r.at.slice(11,19))}<small>#${esc(r.seq)}</small></span>
          <span class="au-action au-${action}"><i>${icon(icons[action]||'info',16)}</i>${esc(label(actions,r.action))}</span>
          <span class="au-actor">${esc(r.actor)}</span>
          <span class="au-record">${esc(r.title)}${r.detail?`<small>${esc(r.detail)}</small>`:''}</span>
          ${r.available?`<button type="button" class="icon-btn" data-index="${start+i}" title="Ouvrir la fiche actuelle" aria-label="Ouvrir la fiche actuelle · ${esc(r.title)}">${icon('eye')}</button>`:`<small class="au-gone">${r.action==='delete'?'Supprimée':'Indisponible'}</small>`}
        </div>`
      }).join('')||`<p class="au-empty">${invalid?'La date de début doit précéder ou égaler la date de fin.':rows.length?'Aucune opération ne correspond à ces filtres.':'Aucune opération enregistrée dans cette agence.'}</p>`
      prev.disabled=view.index===0
      next.disabled=view.index===total-1
      pages.querySelector('b').textContent=(view.index+1)+' / '+total
      pages.querySelector('span').textContent=count?(start+1)+' – '+Math.min(start+pageSize,count)+' sur '+count:'0 résultat'
      download.disabled=!count
      download.title='Exporter les '+count+' opérations filtrées'
    }
    form.onsubmit=e=>e.preventDefault()
    form.oninput=()=>{Object.assign(view,Object.fromEntries(new FormData(form)),{index:0});draw()}
    form.querySelector('[data-reset]').onclick=()=>{
      for(const input of form.querySelectorAll('input,select')) input.value=''
      form.oninput()
    }
    results.onclick=e=>{
      const button=e.target.closest('button[data-index]')
      if(button) openCurrent(filtered[Number(button.dataset.index)])
    }
    download.onclick=()=>exportRows(filtered)
    function shift(n) {view.index+=n;draw();section.scrollIntoView({block:'start'})}
    prev.onclick=()=>shift(-1)
    next.onclick=()=>shift(1)
    draw()
  }
})()
