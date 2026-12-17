;(()=>{
  const standalone=matchMedia('(display-mode: standalone)')
  let promptEvent=null
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault()
    promptEvent=event
  })
  window.addEventListener('appinstalled',()=>{
    promptEvent=null
    document.querySelectorAll('[data-install]').forEach(button=>button.remove())
    if(document.querySelector('#installGuide'))closeModal()
    toast('ImmoVia est installé.')
  })
  function guide(){
    const body=modal('Installer ImmoVia',`<div id="installGuide" class="stack">
      ${!isSecureContext?'<p>Ouvrez l’adresse HTTPS de votre agence pour installer l’application.</p>':''}
      ${promptEvent?'<button type="button" class="btn primary" id="installNow">Installer sur cet appareil</button>':''}
      <p><b>Android</b><br>Dans Chrome, ouvrez le menu ⋮ puis « Ajouter à l’écran d’accueil » et « Installer ».</p>
      <p><b>iPhone et iPad</b><br>Dans Safari, choisissez « Partager », puis « Sur l’écran d’accueil » et « Ajouter ».</p>
      <p><b>Ordinateur</b><br>Dans Chrome ou Edge, sélectionnez l’icône d’installation dans la barre d’adresse ou recherchez « Installer ImmoVia » dans le menu du navigateur.</p>
      <small>Utilisez un appareil de confiance. Une connexion au serveur reste nécessaire après l’installation.</small>
    </div>`,465)
    const install=body.querySelector('#installNow')
    if(install)install.onclick=async()=>{
      const event=promptEvent
      promptEvent=null
      install.remove()
      try{await event.prompt()}catch{toast('Utilisez le menu de votre navigateur.','error')}
    }
  }
  function addButton(target,style){
    if(!target||target.parentNode.querySelector('[data-install]'))return
    const button=document.createElement('button')
    button.type='button'
    button.className=style
    button.dataset.install=''
    button.innerHTML=icon('download',17)+' Installer ImmoVia'
    button.onclick=guide
    target.before(button)
  }
  function offer(){
    if(standalone.matches||navigator.standalone)return
    addButton(document.querySelector('#login .loginFoot'),'installLink')
    addButton(document.getElementById('signOut'),'btn')
  }
  const observer=new MutationObserver(offer)
  for(const id of ['login','modalBody'])observer.observe(document.getElementById(id),{childList:true})
  offer()

  // Keep unsent edits in memory. Never retry financial operations automatically.
  const lost=document.createElement('dialog')
  lost.id='connectionLost'
  lost.setAttribute('aria-labelledby','lostTitle')
  lost.innerHTML='<h2 id="lostTitle">Connexion indisponible</h2><p>Reconnectez-vous au réseau. Avant de répéter un encaissement, vérifiez les reçus déjà enregistrés.</p><button class="btn primary">Vérifier la connexion</button><p role="status"></p>'
  document.body.append(lost)
  lost.oncancel=event=>event.preventDefault()
  async function retry(){
    if(!lost.open)return
    const message=lost.querySelector('[role=status]')
    message.textContent='Vérification…'
    try{
      const response=await fetch('/api/auth/me',{cache:'no-store',signal:AbortSignal.timeout(8000)})
      if(!response.ok)throw Error()
      const {user}=await response.json()
      if(user?.id!==sessionUser?.id){location.reload();return}
      lost.close()
      message.textContent=''
    }catch{message.textContent='Serveur inaccessible. Réessayez dans un instant.'}
  }
  lost.querySelector('button').onclick=retry
  function disconnect(){if(!lost.open)lost.showModal()}
  window.addEventListener('offline',disconnect)
  window.addEventListener('online',retry)
  if(!navigator.onLine)disconnect()
  if('serviceWorker' in navigator&&isSecureContext)
    navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>{})
})()
