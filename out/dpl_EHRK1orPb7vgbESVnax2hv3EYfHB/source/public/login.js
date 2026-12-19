let sessionUser=null,sessionStream=null,selfUpdate=false,signingOut=false,mfaEnrollmentRequired=false
const canWrite=()=>!!sessionUser&&sessionUser.role!=='viewer'
const canDelete=()=>['superadmin','manager'].includes(sessionUser?.role)
const isAdmin=()=>sessionUser?.role==='superadmin'
const roleTitle=()=>({superadmin:'Super Admin',agent:'Agent immobilier',manager:'Responsable',viewer:'Lecteur'})[sessionUser?.role]
const allows=k=>platformRoutes.includes(k)?isAdmin():['audit','conformite','finance'].includes(k)?canDelete():true
function endSession(){
 sessionStream?.close()
 if(signingOut||!sessionUser)return
 if(selfUpdate){setTimeout(endSession,500);return}
 if(el('adm-secrets')?.dataset.self&&el('dialog').open){
   el('dialog').addEventListener('close',()=>location.reload(),{once:true})
   return
 }
 signingOut=true
 document.body.classList.add('locked')
 el('login').textContent='Session terminée'
 location.reload()
}
async function signOut(){
 signingOut=true
 try{
 await api('auth/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
 sessionStream?.close()
 history.replaceState(null,'',location.pathname)
 location.reload()
 }catch(err){signingOut=false;toast(err.message,'error')}
}
function profile(){
 modal('Mon compte',`<div class="stack"><div class="myAccount"><b>${initial(sessionUser.name)}</b><div><h2>${esc(sessionUser.name)}</h2><small>${esc(sessionUser.login)} · ${roleTitle()}</small></div></div>
 <div>${esc(state?.agency[0]?.name||'Agence principale')}<small>Agence n° ${sessionUser.agencyId}</small></div>
 ${isAdmin()?'<button class="btn primary" onclick="go(\'platform\')">'+icon('admin')+' Administration SaaS</button>':''}
 ${canDelete()?'<button class="btn" onclick="go(\'audit\')">'+icon('history')+' Journal d’activité</button>':''}
 <button class="btn" onclick="go('settings')">${icon('settings')} Paramètres de l’agence</button>
 <button class="btn" onclick="mfaProfile()">${icon('shield')} Double authentification</button>
 <button id="signOut"  class="btn" onclick="signOut()">${icon('off')} Se déconnecter</button></div>`,430)
}
function requireMfaSetup(available){
 mfaEnrollmentRequired=true
 document.body.classList.add('locked')
 el('login').innerHTML=`<section class="loginPanel"><div class="loginTop"><div class="brand"><img src="/mark.svg" width="40" alt="">Immo<span>Via</span></div></div>
 <div class="stack"><h1>Protection du compte administrateur</h1>
 <p>La double authentification est obligatoire avant d’accéder aux données et aux fonctions d’administration.</p>
 ${available?'<button type="button" id="mfaRequiredStart" class="btn primary">Configurer l’application d’authentification</button>':'<p role="alert">Le service MFA n’est pas disponible. Contactez l’exploitant pour configurer MFA_KEY.</p>'}
 <button type="button" id="mfaRequiredLogout" class="btn">Se déconnecter</button></div></section>`
 el('mfaRequiredStart')?.addEventListener('click',mfaProfile)
 el('mfaRequiredLogout').addEventListener('click',signOut)
}
function loginHelp(){
 modal('Aide à la connexion',`<div class="stack"><h3>Première connexion</h3><p>Saisissez l’identifiant, le code d’accès personnel et le mot de passe transmis par le Super Admin. Respectez les majuscules et les minuscules du code et du mot de passe.</p>
 <h3>Accès perdu ou bloqué</h3><p>Contactez le Super Admin de votre plateforme. Il peut réactiver le compte, renouveler le code ou définir un nouveau mot de passe. Ne communiquez jamais votre mot de passe actuel.</p>
 <button class="btn primary" onclick="closeModal()">Retour à la connexion</button></div>`,475)
}
function loginPage(demo){
 document.title='Connexion · ImmoVia'
 const input=(name,label,placeholder,symbol,hidden=true)=>`<div class="loginField"><label for="login-${name}">${label}</label>
 <div>${icon(symbol,19)}<input id="login-${name}" type="${hidden?'password':'text'}" placeholder="${placeholder}" autocomplete="${name==='login'?'username':name==='password'?'current-password':'off'}" autocapitalize="none" spellcheck="false" name="${name}" maxlength="${hidden?256:100}" required>
 ${hidden?`<button class="reveal" type="button" aria-label="Afficher · ${label}" aria-pressed="false">${icon('eye',19)}</button>`:''}</div></div>`
 el('login').innerHTML=`<section class="loginPanel">
 <div class="loginTop"><div class="brand"><img src="/mark.svg" width="40" alt="">Immo<span>Via</span></div><button type="button" onclick="loginHelp()">${icon('help',17)} Besoin d’aide ?</button></div>
 <form id="signIn">
 <h1>Connexion</h1>
 <p>Accédez à votre espace de gestion immobilière.</p>
 ${input('login','Identifiant','Votre identifiant','user',false)}
 ${input('code','Code d’accès','Votre code d’accès unique','key')}
 ${input('password','Mot de passe','Votre mot de passe','lock')}
 <details class="mfa-login"><summary>Double authentification</summary>
 <label>Code temporaire ou de secours<input name="otp" type="text" autocomplete="one-time-code" autocapitalize="none" spellcheck="false" placeholder="Code à 6 chiffres ou code de secours" maxlength="32"></label>
 <small>Si vous avez activé cette option, utilisez un nouveau code à chaque connexion. Un code de secours valide désactive cette option.</small></details>
 <div role="alert" id="loginError"  hidden></div>
 <button type="submit" class="btn primary loginSubmit">Se connecter ${icon('arrow',20)}</button>
 ${demo?`<div class="loginOr">Explorer la démo</div><div class="demoTypes"><button type="button" id="demoAgency" class="btn">${icon('building',18)} Agence</button><button type="button" id="demoButton" class="btn">${icon('admin',18)} Super Admin</button></div>`:''}
 </form>
 <div class="loginFoot">${icon('shield',16)} Accès réservé aux utilisateurs autorisés</div></section>
 <div class="loginArt"><img src="/abidjan.webp" alt="Illustration d’une résidence face à la lagune à Abidjan" fetchpriority="high"><span>${icon('pin',17)} Abidjan, Côte d’Ivoire</span></div>`
 const form=el('signIn')
 for(const btn of form.querySelectorAll('.reveal')){
 btn.onclick=()=>{
 const input=btn.previousElementSibling
 const show=input.type==='password'
 input.type=show?'text':'password'
 btn.setAttribute('aria-pressed',String(show))
 btn.setAttribute('aria-label',(show?'Masquer':'Afficher')+' · '+input.labels[0].textContent)
 btn.innerHTML=icon(show?'hidden':'eye',19)
 }
 }
 async function submit(values){
 const message=el('loginError')
 message.hidden=true
 const buttons=form.querySelectorAll('button')
 buttons.forEach(b=>b.disabled=true)
 try{
 const result=await api('auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(values)})
 form.reset()
 await openApp(result.user)
 }catch(error){
 message.textContent=error.message
 message.hidden=false
 buttons.forEach(b=>b.disabled=false)
 }
 }
 form.onsubmit=e=>{e.preventDefault();submit(Object.fromEntries(new FormData(form)))}
 if(demo)el('demoAgency').onclick=()=>submit({otp:form.elements.otp.value,login:'agence',code:'AGENCE-DEMO-2026',password:'EssaiAgence!2026'})
 if(demo)el('demoButton').onclick=()=>submit({otp:form.elements.otp.value,login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026'})
}
async function boot(){
 try{
 const {user,demo}=await api('auth/me')
 if(user)await openApp(user)
 else loginPage(demo)
 }catch{
 el('login').innerHTML='<div class="stack loginRetry">Impossible de charger votre espace.<button class="btn" onclick="location.reload()">Réessayer</button></div>'
 }
}
async function openApp(user){
 sessionUser=user
 if(user.role==='superadmin'){
   const {enabled,available}=await api('auth/mfa/status')
   if(!available||!enabled){requireMfaSetup(available);return}
 }
 mfaEnrollmentRequired=false
 await start()
 el('login').replaceChildren()
 document.body.classList.remove('locked')
 if(page==='dashboard')drawGraph()
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})

async function mfaProfile(){
 const endpoint='auth/mfa/'
 const title='Double authentification'
 try {
   const {enabled,available}=await api(endpoint+'status')
   if(!available)return modal(title,'<p>Configuration indisponible. Contactez l’exploitant pour configurer la clé de chiffrement du service.</p>')
   if(enabled&&isAdmin())return modal(title,'<div class="stack"><p>La double authentification est obligatoire pour le compte Super Admin.</p><p>Pour remplacer votre appareil, déconnectez-vous et utilisez votre code de secours lors de la prochaine connexion, puis inscrivez le nouvel appareil. Conservez toujours ce code séparément.</p></div>')
   const otp='<label>Code temporaire<input name="otp" required pattern="[0-9]{6}" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="6 chiffres"></label>'
   function step(action,body,button){
     const node=modal(title,`<form class="stack">${body}<p class="mfa-error" role="alert" hidden></p><button class="btn primary">${button}</button></form>`,460)
     const form=node.querySelector('form')
     form.onsubmit=async e=>{
       e.preventDefault()
       form.querySelector('button').disabled=true
       try{
         const data=Object.fromEntries(new FormData(form))
         const result=await api(endpoint+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
         if(!form.isConnected||!el('dialog').open)return
         if(result.secret)step('enable',`<p>Ajoutez manuellement un compte <b>ImmoVia · ${esc(sessionUser.login)}</b> dans votre application d’authentification. Choisissez une clé basée sur le temps (TOTP, 30 secondes, SHA-1).</p>
           <label>Clé secrète<input class="mfa-key" readonly autocomplete="off" onclick="this.select()" value="${esc(result.secret)}"></label>
           <small>Ne partagez jamais cette clé. Confirmez sous 10 minutes avec le code de l’application.</small>${otp}`,'Confirmer l’activation')
         else if(result.recovery){
           const recoveryModal=modal(title,`<div class="stack"><h3>Protection activée</h3><label>Code de secours à usage unique<input class="mfa-key" readonly autocomplete="off" onclick="this.select()" value="${esc(result.recovery)}"></label>
             <p>Conservez ce code dans un coffre séparé. Il ne sera plus affiché. En cas de perte du téléphone, saisissez-le à la place du code temporaire pour retirer la protection.</p>
             <p>Les autres sessions ont été fermées. Attendez le prochain code avant de vous reconnecter.</p>
             <button type="button" class="btn primary" data-mfa-finish>J’ai enregistré le code</button></div>`,460)
         recoveryModal.querySelector('[data-mfa-finish]').onclick=async()=>{
           const required=mfaEnrollmentRequired
           const user=sessionUser
           mfaEnrollmentRequired=false
           closeModal()
           if(required)try{await openApp(user)}catch(error){requireMfaSetup(false);toast(error.message,'error')}
         }
         }else{closeModal();toast('Double authentification désactivée')}
       }catch(error){
         const message=form.querySelector('[role=alert]')
         message.textContent=error.message
         message.hidden=false
         form.querySelector('button').disabled=false
       }
     }
   }
   step(enabled?'disable':'start',`<p>${enabled?'Votre compte est protégé. Pour retirer la protection, saisissez votre mot de passe et un code temporaire neuf.':'Protégez votre compte avec un code à six chiffres fourni par une application d’authentification. Munissez-vous de votre téléphone.'}</p>
     <label>Mot de passe actuel<input name="password" type="password" required autocomplete="current-password"></label>${enabled?otp:''}`,enabled?'Désactiver la protection':'Configurer l’application')
 }catch(error){toast(error.message,'error')}
}
document.getElementById('dialog').addEventListener('close',()=>{
 if(el('modalBody').querySelector('.mfa-key'))el('modalBody').replaceChildren()
})
