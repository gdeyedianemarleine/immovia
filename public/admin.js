;(() => {
  const tabs={users:['Utilisateurs','users'],agencies:['Agences','building'],events:['Journal de sécurité','shield']}
  const roles={superadmin:'Super Admin',manager:'Responsable',agent:'Agent immobilier',viewer:'Lecteur',comptable:'Comptable',caisse:'Caisse',juriste:'Juriste',foncier:'Foncier',inspecteur:'Inspecteur'}
  const scopes={
    manager:'Gère les dossiers et les paramètres de son agence. Peut supprimer des fiches et consulter le journal de l’agence.',
    agent:'Consulte, crée et modifie les dossiers de son agence, sans suppression ni modification des paramètres.',
    viewer:'Consulte uniquement les dossiers de son agence.',
    superadmin:'Administre les comptes et les agences. Gère les dossiers de son agence.',
    comptable:'Gère les paiements, rapprochements bancaires et états financiers. Lecture seule sur les autres dossiers.',
    caisse:'Gère les encaissements, dépôts, règlements et remboursements. Lecture seule sur les autres dossiers.',
    juriste:'Gère les mandats, biens, lots et programmes. Consulte les états des lieux, devis, dépôts et règlements.',
    foncier:'Gère entièrement biens, lots, programmes, mandats. Crée/modifie contacts et baux. Lecture seule sur le reste.',
    inspecteur:'Gère entièrement les visites et états des lieux. Consulte les contacts. Lecture seule sur le reste.'
  }
  const action=(cmd,title,symbol='',cls='btn')=>`<button type="button" data-adm="${cmd}" class="${cls}">${symbol?icon(symbol,16):''}${title}</button>`
  const option=(value,label,selected)=>`<option value="${esc(value)}" ${String(value)===String(selected)?'selected':''}>${esc(label)}</option>`
  const norm=value=>String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  const counter=(n,total)=>`${n} sur ${total}`
  const badge=(active,blocked=false)=>`<span class="adm-badge ${active&&!blocked?'on':''}">${active?(blocked?'Agence suspendue':'Actif'):'Suspendu'}</span>`
  const agencyLabel=a=>a.name+' · n° '+a.id
  const dateTime=new Intl.DateTimeFormat('fr-FR',{timeZone:'Africa/Abidjan',dateStyle:'medium',timeStyle:'medium'})
  const generate=()=>{
    const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-!'
    return Array.from(crypto.getRandomValues(new Uint8Array(24)),n=>chars[n&63]).join('')
  }
  async function send(target,data,id){
    const self=target==='users'&&id===sessionUser.id
    // La révocation de session peut arriver avant la réponse contenant le nouveau code.
    if(self)selfUpdate=true
    try{
      return await api('admin/'+target+(id?'/'+id:''),{
        method:id?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
      })
    }finally{if(self)selfUpdate=false}
  }

  window.renderAdmin=async(firstTab="users",intent={})=>{
    if(sessionUser?.role!=='superadmin')return
    const area=document.getElementById('content')
    area.innerHTML='<section class="adm"><p>Chargement de l’administration…</p></section>'
    const root=area.firstElementChild
    let users,agencies,events,byId,tab=firstTab,offset=0,scope=intent.scope||'',loading=false
    const limit=15
    function draw(){
      root.innerHTML=`<div class="adm-top">
        <div class="adm-tabs">${Object.entries(tabs).map(([key,[name,symbol]])=>`
          <button type="button" data-tab="${key}" aria-pressed="${key===tab}">
            ${icon(symbol,18)} ${name}
            <span>${({users,agencies,events})[key].length}</span>
          </button>`).join('')}</div>
        <div class="adm-actions">
          ${action('agency','Nouvelle agence','building')}${action('new','Nouvel utilisateur','plus','btn primary')}
        </div>
      </div>
      <div class="panel">
        <div class="adm-filters">
          <label class="adm-search">${icon('search',17)}<input aria-label="Rechercher" type="search" placeholder="${tab==='events'?'Acteur, action ou cible…':tab==='users'?'Nom, identifiant ou agence…':'Nom ou numéro de l’agence…'}"></label>
          ${tab==='users'?`<select aria-label="Agence" name="agency"><option value="">Toutes les agences</option>${agencies.map(a=>option(a.id,agencyLabel(a),scope)).join('')}</select>
          <select aria-label="Rôle" name="role"><option value="">Tous les rôles</option>${Object.entries(roles).map(([key,title])=>option(key,title)).join('')}</select>`:''}
          ${tab==='events'?`<select aria-label="Action" name="event"><option value="">Toutes les actions</option>${[...new Set(events.map(x=>x.action))].map(x=>option(x,x)).join('')}</select>`:
            '<select aria-label="Statut" name="status"><option value="">Tous les statuts</option><option value="on">Actifs</option><option value="off">Suspendus</option></select>'}
          ${action('refresh','Actualiser','history','adm-refresh')}
        </div>
        <div class="adm-body"></div>
      </div>
      <p class="adm-caption">${tab==='events'?'Activité récente de la plateforme, heure d’Abidjan.':tab==='agencies'?'Chaque agence possède son propre espace de gestion. La suspension bloque les accès sans supprimer les données.':'Un identifiant appartient à une seule agence. Les utilisateurs d’une agence suspendue ne peuvent pas se connecter.'}</p>`
      root.querySelector('.adm-filters').oninput=()=>{offset=0;display()}
      display()
    }

    function display(){
      const selected=k=>root.querySelector('[name="'+k+'"]')?.value||''
      const phrase=norm(root.querySelector('input').value.trim())
      const role=selected('role'),status=selected('status'),event=selected('event')
      scope=selected('agency')
      const isUser=tab==='users',isEvent=tab==='events'
      const matches=({users,agencies,events})[tab].filter(row=>{
        if(isEvent)return (!event||event===row.action)&&norm([row.actor,row.action,row.target].join(' ')).includes(phrase)
        const a=isUser?byId.get(row.agencyId):row
        const active=row.active&&a.active
        return (!scope||a.id===Number(scope))&&(!role||row.role===role)&&
          (!status||status===(active?'on':'off'))&&norm([row.name,row.login,agencyLabel(a)].join(' ')).includes(phrase)
      })
      if(offset>=matches.length)offset=0
      const headings=isEvent?['Date et heure','Acteur','Action','Cible']:isUser?['Utilisateur','Agence','Rôle','Accès','']:['Agence','Utilisateurs','Accès','']
      const body=matches.slice(offset,offset+limit).map(row=>{
        const cells=[]
        if(isEvent){
          cells.push(esc(dateTime.format(new Date(row.date))),esc(row.actor),esc(row.action),esc(row.target||'—'))
        }else if(isUser){
          const agency=byId.get(row.agencyId)
          cells.push(`<div class="adm-person"><span class="avatar">${initial(row.name)}</span><div><strong>${esc(row.name)}</strong>${row.id===sessionUser.id?' (vous)':''}<small>${esc(row.login)}</small></div></div>`,
            esc(agency.name),esc(roles[row.role]),badge(row.active,!agency.active),action('manage','Gérer','edit'))
        }else{
          const n=users.filter(u=>u.agencyId===row.id).length
          cells.push(`<strong>${esc(row.name)}</strong><small>Agence n° ${row.id}</small>`,
            action('members',n+' compte'+(n===1?'':'s'),'users','adm-link'),
            badge(row.active),row.id===1?'<small>Agence principale</small>':action('toggle',row.active?'Suspendre':'Réactiver'))
        }
        return `<tr data-id="${row.id||''}">${cells.map((v,i)=>`<td data-label="${headings[i]}">${v}</td>`).join('')}</tr>`
      }).join('')
      root.querySelector('.adm-body').innerHTML=(body?`<table><thead><tr>${headings.map(t=>'<th>'+t+'</th>').join('')}</tr></thead><tbody>${body}</tbody></table>`:'<div class="adm-empty">Aucun résultat.</div>')+
        `<div class="adm-page"><small aria-live="polite">${counter(matches.length?offset+1+' – '+Math.min(matches.length,offset+limit):0,matches.length)}</small>
          ${matches.length>limit?action('prev','Précédent')+action('next','Suivant'):''}</div>`
      if(matches.length>limit){
        root.querySelector('[data-adm=prev]').disabled=!offset
        root.querySelector('[data-adm=next]').disabled=offset+limit>=matches.length
      }
    }
    async function reload(next=tab,agency=scope){
      if(!root.isConnected||loading)return
      loading=true
      try{
        const result=await api('admin/overview')
        if(!root.isConnected)return
        ;({users,agencies,events}=result)
        byId=new Map(agencies.map(a=>[a.id,a]))
        tab=next;scope=agency;offset=0
        draw()
      }catch(err){
        if(!root.isConnected)return
        root.innerHTML=`<div class="panel adm-empty">${esc(err.message)} ${action('refresh','Réessayer')}</div>`
      }finally{loading=false}
    }
    root.onclick=e=>{
      const b=e.target.closest('button')
      if(!b||loading)return
      const id=Number(b.closest('tr')?.dataset.id)
      if(b.dataset.tab)return go(({users:'admin',agencies:'agencies',events:'security'})[b.dataset.tab])
      switch(b.dataset.adm){
        case 'refresh':return reload()
        case 'prev':offset-=limit;return display()
        case 'next':offset+=limit;return display()
        case 'members':return saUsers(id)
        case 'toggle':return toggleAgency(byId.get(id))
        case 'agency':return newAgency()
        case 'new':return userForm()
        case 'manage':return userForm(users.find(u=>u.id===id))
      }
    }

    function formBox(title,fields,submit,fn,cls='primary'){
      const box=modal(title,`<form class="adm-form" autocomplete="off">
        ${fields}<p role="alert" class="adm-error"></p>
        <div class="adm-actions">${action('cancel','Annuler')}<button type="submit" class="btn ${cls}">${submit}</button></div>
      </form>`,550)
      const form=box.querySelector('form')
      form.querySelector('[data-adm=cancel]').onclick=()=>closeModal()
      const dialog=form.closest('dialog')
      const dismiss=dialog.querySelector('#dismiss')
      const block=e=>e.preventDefault()
      dialog.addEventListener('close',()=>{if(!dialog.open)form.remove()},{once:true})
      form.onsubmit=async e=>{
        e.preventDefault()
        if(form.inert)return
        const error=form.querySelector('.adm-error')
        error.textContent=''
        const data=Object.fromEntries(new FormData(form))
        form.inert=true;dismiss.disabled=true
        dialog.addEventListener('cancel',block)
        try{
          await fn(data,form)
        }catch(err){
          error.textContent=err.message
        }finally{
          dialog.removeEventListener('cancel',block)
          form.inert=false;dismiss.disabled=false
        }
      }
      return form
    }

    function newAgency(){
      formBox('Nouvelle agence',`<label>Nom de l’agence<input name="name" maxlength="150" required></label>
        <p class="adm-help">Un espace indépendant sera créé. Ajoutez ensuite un responsable pour permettre à l’agence de démarrer.</p>`,
        'Créer l’agence',async({name})=>{
          const agency=await send('agencies',{name:name.trim()})
          closeModal();toast('Agence créée. Ajoutez son premier utilisateur.')
          saUsers(agency.id)
        })
    }
    function toggleAgency(a){
      formBox(a.active?'Suspendre l’agence':'Réactiver l’agence',`
        <p><strong>${esc(agencyLabel(a))}</strong></p>
        <p>${a.active?'Tous ses utilisateurs seront déconnectés. Les dossiers resteront conservés.':'Seuls les utilisateurs actifs retrouveront leur accès.'}</p>`,
        a.active?'Suspendre':'Réactiver',async()=>{
          await send('agencies',{active:!a.active},a.id)
          closeModal();toast(a.active?'Agence suspendue':'Agence réactivée')
          await reload()
        },a.active?'danger':'primary')
    }
    function receipt(user,code,password,self){
      const line=(label,value)=>`<label>${label}<span class="adm-key"><input readonly value="${esc(value)}" autocomplete="off">${action('copy','Copier','clipboard')}</span></label>`
      const secrets=code||password
      const box=modal(secrets?'Accès de '+user.name:'Modification enregistrée',`
        <section id="adm-secrets" class="adm-form">
          ${secrets?`<p class="adm-help">${icon('shield')} Ces informations ne seront plus affichées après fermeture. Conservez-les dans un gestionnaire de mots de passe et transmettez le code et le mot de passe séparément.</p>
            ${line('Identifiant',user.login)}
            ${code?line('Code d’accès personnel',code):''}
            ${password?line('Mot de passe',password):''}
            ${!password?'<p>Le mot de passe reste inchangé.</p>':''}
            ${!code?'<p>Le code d’accès reste inchangé.</p>':''}`:''}
          ${self?'<p>Votre session a été révoquée. Reconnectez-vous avec vos identifiants à jour.</p>':''}
          <p role="status" class="adm-status"></p>
          ${action('ok',self?'Retour à la connexion':'Terminer','check','btn primary')}
        </section>`)
      const node=box.querySelector('#adm-secrets')
      if(self)node.dataset.self='true'
      node.querySelectorAll('[data-adm=copy]').forEach(b=>b.onclick=async()=>{
        const input=b.previousElementSibling
        const feedback=node.querySelector('.adm-status')
        try{
          await navigator.clipboard.writeText(input.value)
          feedback.textContent='Copié dans le presse-papiers.'
        }catch{
          input.focus();input.select()
          feedback.textContent='Copiez la valeur sélectionnée avec le menu de votre appareil.'
        }
      })
      node.querySelector('[data-adm=ok]').onclick=()=>closeModal()
      node.closest('dialog').addEventListener('close',()=>{
        node.remove()
        if(self)location.reload()
      },{once:true})
    }

    function userForm(u){
      const self=u?.id===sessionUser.id
      const assigned=byId.get(u?.agencyId)
      const permissions=u?.role==='superadmin'?'superadmin':u?.role||'agent'
      const form=formBox(u?'Gérer le compte':'Nouvel utilisateur',`
        ${u?`<div class="adm-summary"><div><strong>${esc(u.login)}</strong><small>${esc(agencyLabel(assigned))}</small></div>${badge(u.active,!assigned.active)}</div>`:
          `<label>Agence<select name="agencyId" required>
            ${option('','Choisir une agence')}${agencies.filter(a=>a.active).map(a=>option(a.id,agencyLabel(a),scope)).join('')}
          </select></label>
          <label>Identifiant<input name="login" required minlength="3" maxlength="100" autocapitalize="none" autocomplete="off" spellcheck="false">
          <small>3 à 100 caractères. Lettres sans accent, chiffres et . _ @ + -</small></label>`}
        <label>Nom complet<input name="name" maxlength="150" value="${esc(u?.name)}" required></label>
        <label>Rôle<select name="role" ${self?'disabled':''}>
          ${Object.entries(roles).filter(([k])=>self?k==='superadmin':k!=='superadmin').map(([k,v])=>option(k,v,permissions)).join('')}
        </select></label>
        <small class="adm-permissions">${scopes[permissions]}</small>
        <label>${u?'Nouveau mot de passe (facultatif)':'Mot de passe'}
          <span class="adm-key"><input name="password" type="password" ${u?'':'required'} minlength="12" maxlength="256" autocomplete="new-password" placeholder="12 caractères minimum">
          ${action('generate','Générer','key')}</span>
        </label>
        ${u?`<label class="adm-check"><input type="checkbox" name="rotate"> Générer un nouveau code et invalider l’ancien</label>
          <small>Toute modification ferme les sessions du compte. L’agence et l’identifiant sont définitifs.</small>
          <div class="adm-tools">
            ${action('revoke','Fermer les sessions','shield')}
            ${self?'':action('active',u.active?'Suspendre le compte':'Réactiver le compte','',u.active?'btn adm-red':'btn')}
          </div>`:
          '<small>Après création, le code d’accès personnel sera affiché une seule fois avec le mot de passe.</small>'}`,
        u?'Enregistrer':'Créer le compte',async values=>{
          const name=values.name.trim()
          if(!name)throw Error('Indiquez un nom complet.')
          const data={name}
          if(!self)data.role=values.role
          if(!u){
            data.agencyId=Number(values.agencyId)
            data.login=values.login.trim()
            if(!/^[a-zA-Z0-9._@+-]{3,100}$/.test(data.login))throw Error('L’identifiant contient des caractères non autorisés.')
          }
          if(values.password)data.password=values.password
          if(values.rotate)data.rotateCode=true
          if(u&&!data.password&&!data.rotateCode&&u.name===name&&(self||u.role===data.role))throw Error('Aucune modification à enregistrer.')
          if(u&&!confirm('Mettre à jour le compte '+u.login+' et fermer ses sessions ?'+(data.rotateCode?' Son ancien code sera invalidé.':'')))return
          const result=await send('users',data,u?.id)
          if(!form.isConnected)return
          if(result.code||data.password||self)receipt(result.user,result.code,data.password,self)
          else {closeModal();toast('Compte mis à jour')}
          if(!self)await reload(firstTab,firstTab==='users'?(u?scope:data.agencyId):'')
        })
      form.elements.role.onchange=e=>form.querySelector('.adm-permissions').textContent=scopes[e.target.value]
      form.querySelector('[data-adm=generate]').onclick=()=>{
        const password=form.elements.password
        password.value=generate()
        password.type='text'
        password.focus();password.select()
        password.oninput=()=>{password.type='password'}
      }
      if(!u)return
      form.querySelectorAll('.adm-tools button').forEach(b=>b.onclick=()=>{
        const revoke=b.dataset.adm==='revoke'
        formBox(b.textContent,`<p><strong>${esc(u.name)}</strong> · ${esc(u.login)}</p>
          <p>${revoke?'Toutes les sessions de ce compte seront fermées. Les identifiants resteront valides.':
            u.active?'La connexion sera bloquée et les sessions de cet utilisateur seront fermées.':
            assigned.active?'La connexion sera à nouveau autorisée.':'La connexion restera bloquée tant que l’agence est suspendue.'}</p>`,
          'Confirmer',async()=>{
            const result=await send('users',revoke?{revoke:true}:{active:!u.active},u.id)
            if(self)return receipt(result.user,null,null,true)
            closeModal();toast(revoke?'Sessions fermées':'Statut mis à jour')
            await reload()
          },revoke||u.active?'danger':'primary')
      })
    }
    await reload()
    if(intent.create&&root.isConnected&&agencies)newAgency()
  }
})()
