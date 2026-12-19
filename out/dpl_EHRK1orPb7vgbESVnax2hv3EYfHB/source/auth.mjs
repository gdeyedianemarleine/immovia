import {platformStore} from './platform-store.mjs'
import { DatabaseSync } from 'node:sqlite'
import { createHmac, createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual, scrypt } from 'node:crypto'
import { promisify } from 'node:util'

const derive=promisify(scrypt)
const lifetime=8*60*60
const digest=value=>createHash('sha256').update(value).digest('hex')
const random=n=>randomBytes(n).toString('base64url')
const same=(a,b)=>timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'))
const publicUser=u=>u ? {id:u.id,name:u.name,login:u.login,role:u.role,agencyId:u.agencyId,active:!!u.active} : null
const publicAgency=a=>a ? {id:a.id,name:a.name,active:!!a.active} : null
const deny='Accès refusé. Vérifiez vos identifiants et, si activée, la double authentification. Utilisez un code temporaire neuf.'
function check(ok,message,status=422) {
  if (!ok) throw Object.assign(Error(message),{status})
}
function name(value) {
  check(typeof value==='string' && value.trim() && value.trim().length<=150,'Nom requis, limité à 150 caractères.')
  return value.trim()
}
function login(value) {
  check(typeof value==='string' && /^[a-zA-Z0-9_.@+-]{3,100}$/.test(value.trim()),'Identifiant invalide. Utilisez 3 à 100 lettres non accentuées, chiffres ou caractères ._@+-.')
  return value.trim().toLowerCase()
}
function role(value) {
  check(['manager','agent','viewer'].includes(value),'Rôle non autorisé.')
  return value
}
function bool(value) {
  check(typeof value==='boolean','Valeur booléenne attendue.')
  return Number(value)
}
function keys(data,allowed) {
  check(Object.keys(data).length && Object.keys(data).every(k=>allowed.includes(k)),'Champ manquant ou modification interdite.')
}
function codeHash(code) {
  check(typeof code==='string' && code.trim().length>=8 && code.trim().length<=256,'ADMIN_CODE requis, entre 8 et 256 caractères.')
  return digest(code.trim())
}
async function hashPassword(password,salt=random(16)) {
  check(typeof password==='string' && password.trim().length>=12 && password.length<=256,'Mot de passe requis, entre 12 et 256 caractères.')
  const key=await derive(password,salt,32,{N:32768,r:8,p:3,maxmem:64*1024*1024})
  return {salt,hash:key.toString('hex')}
}

export async function createAuth({path,production,agencyName}) {
  const db=new DatabaseSync(path)
  db.exec(`
    PRAGMA busy_timeout=5000;
    PRAGMA foreign_keys=ON;
    PRAGMA journal_mode=WAL;
    PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS agencies(id INTEGER PRIMARY KEY,name TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS used_codes(hash TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS users(
      id INTEGER PRIMARY KEY,agencyId INTEGER NOT NULL REFERENCES agencies(id),
      login TEXT NOT NULL UNIQUE,name TEXT NOT NULL,role TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1, salt TEXT NOT NULL, hash TEXT NOT NULL,
      code TEXT UNIQUE NOT NULL REFERENCES used_codes(hash), version INTEGER DEFAULT 1 NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS sole_admin ON users(role) WHERE role='superadmin';
    CREATE TABLE IF NOT EXISTS sessions(
      token TEXT PRIMARY KEY,userId INTEGER NOT NULL REFERENCES users(id),expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_user ON sessions(userId);
    CREATE TABLE IF NOT EXISTS limits(bucket TEXT PRIMARY KEY,attempts INTEGER NOT NULL,until INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY,date TEXT NOT NULL,actor TEXT,action TEXT,target TEXT);
  `)
  function write(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result=fn()
      db.exec('COMMIT')
      return result
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }
  const log=(actor,action,target)=>db.prepare('INSERT INTO events(date,actor,action,target) VALUES(?,?,?,?)')
    .run(new Date().toISOString(),actor,action,target)
  const mode=production ? 2 : 1
  const currentMode=()=>db.prepare('PRAGMA application_id').get().application_id
  if (!currentMode()) {
    if(production){
      check(process.env.ADMIN_PASSWORD!=='ImmoVia!2026' && process.env.ADMIN_CODE!=='IMMO-DEMO-2026','Remplacez les secrets de démonstration.')
      check(process.env.ADMIN_PASSWORD!==process.env.ADMIN_CODE?.trim(),'Les deux secrets doivent être distincts.')
    }
    const admin=production ? login(process.env.ADMIN_LOGIN) : 'admin'
    const code=codeHash(production ? process.env.ADMIN_CODE : 'IMMO-DEMO-2026')
    const {salt,hash}=await hashPassword(production ? process.env.ADMIN_PASSWORD : 'ImmoVia!2026')
    write(()=>{
      if (currentMode()) return
      db.exec('PRAGMA application_id='+mode)
      db.prepare('INSERT INTO agencies(id,name) VALUES(1,?)').run(agencyName||'Mon agence')
      db.prepare('INSERT INTO used_codes VALUES(?)').run(code)
      db.prepare('INSERT INTO users(agencyId,login,name,role,salt,hash,code) VALUES(1,?,?,?,?,?,?)')
        .run(admin,'Administrateur','superadmin',salt,hash,code)
      log('Système','Création du compte administrateur',admin)
    })
  }
  check(currentMode()===mode,'Base d’authentification incompatible avec ce mode de lancement.')
  const agency=id=>publicAgency(db.prepare('SELECT * FROM agencies WHERE id=?').get(id))
  const user=id=>db.prepare('SELECT * FROM users WHERE id=?').get(id)
  const byLogin=id=>db.prepare('SELECT * FROM users WHERE login=?').get(id)
  const cookieName=production?'__Host-immovia':'immovia'
  const token=req=>{
    const part=req.headers.cookie?.split(';').map(v=>v.trim()).find(v=>v.startsWith(cookieName+'='))
    return part ? digest(part.slice(cookieName.length+1)) : null
  }
  function cookie(res,value) {
    res.setHeader('Set-Cookie',cookieName+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+
      (value?lifetime:0)+(production?'; Secure':''))
  }
  const findSession=db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id=s.userId
    JOIN agencies a ON a.id=u.agencyId WHERE s.token=? AND s.expires>? AND u.active=1 AND a.active=1`)
  const session=req=>publicUser(findSession.get(token(req),Date.now()))
  function requireAdmin(req) {
    const actor=session(req)
    check(actor,'Authentification requise.',401)
    check(actor.role==='superadmin','Accès réservé à l’administrateur.',403)
    check(factorFor(actor.id),'Activez la double authentification avant toute action d’administration.',403)
    return actor.login
  }
  function reserve(bucket,limit) {
    const now=Date.now()
    const row=db.prepare(`INSERT INTO limits VALUES(?,1,?)
      ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts`).get(bucket,now+60000)
    check(row.attempts<=limit,'Trop de tentatives. Réessayez dans une minute.',429)
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS factors(
      userId INTEGER PRIMARY KEY REFERENCES users(id),cipher BLOB NOT NULL,
      lastStep INTEGER NOT NULL,recovery TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS pending_factors(
      userId INTEGER PRIMARY KEY REFERENCES users(id),cipher BLOB NOT NULL,
      actor TEXT NOT NULL REFERENCES sessions(token) ON DELETE CASCADE,expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS demo_key(id INTEGER PRIMARY KEY,secret BLOB NOT NULL);
  `)
  let factorKey
  if (!production) {
    db.prepare('INSERT OR IGNORE INTO demo_key VALUES(1,?)').run(randomBytes(32))
    factorKey=db.prepare('SELECT secret FROM demo_key WHERE id=1').get().secret
  } else if (/^[a-f0-9]{64}$/i.test(process.env.MFA_KEY||'')) {
    factorKey=Buffer.from(process.env.MFA_KEY,'hex')
  }
  const factorFor=id=>db.prepare('SELECT * FROM factors WHERE userId=?').get(id)
  function encrypt(id,key) {
    const iv=randomBytes(12)
    const cipher=createCipheriv('aes-256-gcm',factorKey,iv)
    cipher.setAAD(Buffer.from(String(id)))
    return Buffer.concat([iv,cipher.update(key),cipher.final(),cipher.getAuthTag()])
  }
  function decrypt({userId,cipher}) {
    check(factorKey,'Clé de protection MFA indisponible. Contactez l’exploitant.',503)
    try {
      const decipher=createDecipheriv('aes-256-gcm',factorKey,cipher.slice(0,12))
      decipher.setAAD(Buffer.from(String(userId)))
      decipher.setAuthTag(cipher.slice(-16))
      return Buffer.concat([decipher.update(cipher.slice(12,-16)),decipher.final()])
    } catch {
      check(false,'Clé de protection MFA incorrecte. Contactez l’exploitant.',503)
    }
  }
  function consumeFactor(current,value) {
    const f=factorFor(current.id)
    if (!f) return true
    const input=typeof value==='string'?value.trim():''
    if (input && same(digest(input),f.recovery)) {
      resetFactor(current.id)
      log(current.login,'Récupération MFA utilisée, double authentification retirée',current.login)
      return true
    }
    const step=totpStep(decrypt(f),input,f.lastStep)
    if (!step) return false
    db.prepare('UPDATE factors SET lastStep=? WHERE userId=?').run(step,current.id)
    return true
  }
  function resetFactor(id,keep=null) {
    db.prepare('DELETE FROM factors WHERE userId=?').run(id)
    db.prepare('UPDATE users SET version=version+1 WHERE id=?').run(id)
    db.prepare('DELETE FROM sessions WHERE userId=? AND token IS NOT ?').run(id,keep)
    db.prepare('DELETE FROM pending_factors WHERE userId=?').run(id)
  }
  async function mfa(req,path,data) {
    const u=session(req)
    check(u,'Authentification requise.',401)
    check(!req.headers['x-user-id'] || String(u.id)===req.headers['x-user-id'],'Compte de session modifié.',401)
    if (req.method==='GET' && path==='status') return {enabled:!!factorFor(u.id),available:!!factorKey}
    check(req.method==='POST' && ['start','enable','disable'].includes(path),'Ressource inconnue.',404)
    if(path==='disable'&&u.role==='superadmin')
      check(false,'La double authentification est obligatoire pour le Super Admin. Utilisez un code de secours lors de la connexion pour la réinscrire.',403)
    check(factorKey,'L’exploitant doit configurer la clé MFA_KEY.',503)
    const now=Date.now()
    db.prepare('DELETE FROM pending_factors WHERE expires<=?').run(now)
    db.prepare('DELETE FROM limits WHERE until<=?').run(now)
    reserve('mfa:'+u.id,8)
    if(path!=='enable'){
      const account=user(u.id)
      const derived=await hashPassword(data.password,account.salt)
      check(same(derived.hash,account.hash),'Mot de passe incorrect.',403)
    }
    return write(()=>{
      check(session(req)?.id===u.id,'Session expirée.',401)
      const f=factorFor(u.id)
      const actor=token(req)
      if(path==='disable'){
        check(f && totpStep(decrypt(f),data.otp,f.lastStep),'Code invalide ou déjà utilisé.',422)
        resetFactor(u.id,actor)
        log(u.login,'Double authentification retirée',u.login)
        return {enabled:false}
      }
      check(!f,'Double authentification déjà activée.',409)
      if(path==='start'){
        const key=randomBytes(20)
        db.prepare('INSERT OR REPLACE INTO pending_factors VALUES(?,?,?,?)').run(u.id,encrypt(u.id,key),actor,Date.now()+600000)
        return {secret:base32(key)}
      }
      const p=db.prepare('SELECT * FROM pending_factors WHERE userId=?').get(u.id)
      check(p && p.actor===actor && p.expires>Date.now(),'Configuration expirée. Recommencez.',409)
      const step=totpStep(decrypt(p),data.otp,0)
      check(step,'Code incorrect. Vérifiez l’heure de votre téléphone.')
      const recovery=random(24)
      resetFactor(u.id,actor)
      db.prepare('INSERT INTO factors VALUES(?,?,?,?)').run(u.id,p.cipher,step,digest(recovery))
      log(u.login,'Double authentification activée',u.login)
      return {enabled:true,recovery}
    })
  }
  let running=0
  async function signIn(req,res,data) {
    const id=typeof data.login==='string'?data.login.trim().toLowerCase().slice(0,101):''
    const bucket='login:'+digest(id)
    db.prepare('DELETE FROM limits WHERE until<=?').run(Date.now())
    reserve('ip:'+digest(req.socket.remoteAddress||'local'),50)
    reserve(bucket,8)
    check(running<4,'Serveur occupé, veuillez réessayer.',429)
    const u=byLogin(id)
    const pwd=typeof data.password==='string'?data.password:''
    const valid=pwd.trim().length>=12 && pwd.length<=256
    const input=typeof data.code==='string' && data.code.length<=256 ? data.code.trim() : ''
    const candidate=u??user(1)
    let derived
    running++
    try {derived=await hashPassword(valid?pwd:'invalid-entry',candidate.salt)}
    finally {running--}
    const passwordOK=same(derived.hash,candidate.hash)
    const codeOK=same(digest(input),candidate.code)
    const secret=random(32)
    const authenticated=write(()=>{
      const current=u && user(u.id)
      if (!passwordOK || !codeOK || !valid || !current?.active || current.version!==u.version || !agency(current.agencyId)?.active) {
        log('Système','Connexion refusée',u?.login??'Compte inconnu')
        return null
      }
      if (!consumeFactor(current,data.otp)) {
        log('Système','Vérification MFA refusée',current.login)
        return null
      }
      db.prepare('DELETE FROM limits WHERE bucket=?').run(bucket)
      db.prepare('DELETE FROM sessions WHERE token=? OR expires<=?').run(token(req),Date.now())
      db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(secret),u.id,Date.now()+lifetime*1000)
      log(u.login,'Connexion',u.login)
      return publicUser(current)
    })
    check(authenticated,deny,401)
    cookie(res,secret)
    return {user:authenticated}
  }
  function registerCode() {
    const code=random(18)
    db.prepare('INSERT INTO used_codes VALUES(?)').run(digest(code))
    return code
  }
  function addUser(actor,data,credentials) {
    keys(data,['login','name','role','agencyId','password'])
    const id=login(data.login)
    check(!byLogin(id),'Cet identifiant existe déjà.',409)
    check(Number.isSafeInteger(data.agencyId) && agency(data.agencyId)?.active,'Agence absente ou suspendue.')
    const code=registerCode()
    const result=db.prepare('INSERT INTO users(agencyId,login,name,role,salt,hash,code) VALUES(?,?,?,?,?,?,?)')
      .run(data.agencyId,id,name(data.name),role(data.role),credentials.salt,credentials.hash,digest(code))
    log(actor,'Création du compte',id)
    return {user:publicUser(user(result.lastInsertRowid)),code}
  }
  const platform=platformStore(db,{write,log,agency,production})
  // Only populate an untouched demo. No seed data in existing customer registries.
  if(!production && db.prepare('SELECT COUNT(*) n FROM agencies').get().n===1 &&
     db.prepare('SELECT COUNT(*) n FROM users').get().n===1 && !db.prepare('SELECT 1 FROM subscriptions').get()){
    const credentials=await hashPassword('EssaiAgence!2026')
    write(()=>{
      const demoCode=codeHash('AGENCE-DEMO-2026')
      db.prepare('INSERT INTO used_codes VALUES(?)').run(demoCode)
      db.prepare('INSERT INTO users(agencyId,login,name,role,salt,hash,code) VALUES(1,?,?,?,?,?,?)')
        .run('agence','Aminata Koné','manager',credentials.salt,credentials.hash,demoCode)
      const examples=[
        [null,'Pro',45000,'Actif',12,4],['Ivoire Habitat','Essentiel',25000,'Actif',2,4],
        ['Abidjan Résidences','Pro',45000,'Actif',6,8],['Kora Immobilier','Essentiel',25000,'Essai',4,2],
        ['Ébène Gestion','Pro',45000,'Actif',-3,5],['Savanes Immobilier','Essentiel',25000,'Actif',24,3],
        ['Azur Foncier','Pro',45000,'Essai',10,1]]
      for(const [label,plan,amount,status,offset,n] of examples){
        const id=label?db.prepare('INSERT INTO agencies(name) VALUES(?)').run(label).lastInsertRowid:1
        if(label)platform.register(id)
        const renewal=new Date(Date.now()+offset*86400000).toISOString().slice(0,10)
        platform.record('Démonstration',id,{plan,amount,status,renewal,revision:0})
        for(let i=0;i<n;i++)addUser('Démonstration',{name:'Compte démo '+id+'-'+(i+1),agencyId:id,
          login:'exemple-'+id+'-'+i,role:i===0?'manager':i%3?'agent':'viewer'},
          {salt:random(16),hash:randomBytes(32).toString('hex')})
      }
    })
  }
  function updateUser(actor,id,data,credentials) {
    keys(data,['name','role','active','password','rotateCode','revoke'])
    const u=user(id)
    check(u,'Compte introuvable.',404)
    check(actor!==u.login || (data.active!==false && (!Object.hasOwn(data,'role') || data.role===u.role)),
      'Impossible de désactiver ou rétrograder votre propre compte.',409)
    const changes=[]
    if (Object.hasOwn(data,'active')) {
      u.active=bool(data.active)
      changes.push(u.active?'Activation':'Suspension')
    }
    if (Object.hasOwn(data,'role') && data.role!==u.role) {
      u.role=role(data.role)
      changes.push('Rôle '+u.role)
    }
    if (Object.hasOwn(data,'name')) {
      u.name=name(data.name)
      changes.push('Nom actualisé')
    }
    if (credentials) {
      Object.assign(u,credentials)
      changes.push('Mot de passe réinitialisé')
    }
    let code
    if (Object.hasOwn(data,'rotateCode') && bool(data.rotateCode)) {
      code=registerCode()
      u.code=digest(code)
      changes.push('Code renouvelé')
    }
    if (Object.hasOwn(data,'revoke') && bool(data.revoke)) changes.push('Sessions révoquées')
    check(changes.length,'Aucun changement demandé.')
    db.prepare('UPDATE users SET name=?,role=?,active=?,salt=?,hash=?,code=?,version=version+1 WHERE id=?')
      .run(u.name,u.role,u.active,u.salt,u.hash,u.code,id)
    db.prepare('DELETE FROM sessions WHERE userId=?').run(id)
    log(actor,changes.join(' · '),u.login)
    return {user:publicUser(u),...(code?{code}:{})}
  }
  async function handle(req,res,pathname,data={}) {
    const method=req.method
    if (pathname.startsWith('/api/auth/mfa/')) return mfa(req,pathname.slice('/api/auth/mfa/'.length),data)
    if (pathname==='/api/auth/me' && method==='GET') return {user:session(req),demo:!production}
    if (pathname==='/api/auth/login' && method==='POST') return signIn(req,res,data)
    if (pathname==='/api/auth/logout' && method==='POST') {
      const u=session(req)
      db.prepare('DELETE FROM sessions WHERE token=?').run(token(req))
      if (u) log(u.login,'Déconnexion',u.login)
      cookie(res,'')
      return {ok:true}
    }
    check(pathname.startsWith('/api/admin/'),'Ressource introuvable.',404)
    const actor=requireAdmin(req)
    if(pathname==='/api/admin/dashboard'||pathname.startsWith('/api/admin/subscriptions/'))
      return platform.route(pathname,method,actor,data)
    if (pathname==='/api/admin/overview' && method==='GET') return {
      users:db.prepare('SELECT * FROM users ORDER BY id').all().map(publicUser),
      agencies:db.prepare('SELECT * FROM agencies ORDER BY id').all().map(publicAgency),
      events:db.prepare('SELECT date,actor,action,target FROM events ORDER BY seq DESC LIMIT 200').all()
    }
    const match=pathname.match(/^\/api\/admin\/(agencies|users)(?:\/([1-9]\d*))?$/)
    check(match,'Ressource introuvable.',404)
    const id=Number(match[2]||0)
    check(Number.isSafeInteger(id),'Identifiant invalide.')
    check(method===(id?'PUT':'POST'),'Méthode non autorisée.',405)
    if (match[1]==='agencies') return write(()=>{
      if (!id) {
        keys(data,['name'])
        const label=name(data.name)
        const result=db.prepare('INSERT INTO agencies(name) VALUES(?)').run(label)
        platform.register(result.lastInsertRowid)
        log(actor,'Création de l’agence',label)
        return agency(result.lastInsertRowid)
      }
      keys(data,['active'])
      check(agency(id),'Agence introuvable.',404)
      check(id!==1,'Agence principale protégée.',409)
      const active=bool(data.active)
      db.prepare('UPDATE agencies SET active=? WHERE id=?').run(active,id)
      if (!active) {
        db.prepare('UPDATE users SET version=version+1 WHERE agencyId=?').run(id)
        db.prepare('DELETE FROM sessions WHERE userId IN (SELECT id FROM users WHERE agencyId=?)').run(id)
      }
      const result=agency(id)
      log(actor,active?'Réactivation de l’agence':'Suspension de l’agence',result.name)
      return result
    })
    const credentials=!id || Object.hasOwn(data,'password') ? await hashPassword(data.password) : null
    return write(()=>{
      // Recheck the actor after asynchronous password derivation.
      requireAdmin(req)
      return id ? updateUser(actor,id,data,credentials) : addUser(actor,data,credentials)
    })
  }
  const unbound=()=>db.prepare('SELECT agencyId FROM agency_keys WHERE initialized=-1').all()
  const unused=id=>db.prepare('UPDATE agency_keys SET initialized=0 WHERE agencyId=? AND initialized=-1').run(id)
  return {handle,session,agency,mfaEnabled:id=>!!factorFor(id),close:()=>db.close(),unbound,unused,key:platform.key,mark:platform.mark}
}

// Cette fonction ne fait partie d’aucune route HTTP.
export async function recoverAdmin(path,production,identifier,input,password) {
  const id=login(identifier),code=codeHash(input)
  check(input.trim()!==password,'Les deux secrets doivent être distincts.')
  const {salt,hash}=await hashPassword(password)
  const db=new DatabaseSync(path,{readOnly:true})
  try {
    check(db.prepare('PRAGMA application_id').get().application_id===(production?2:1),'Mode incompatible.')
    check(db.prepare("SELECT 1 FROM users WHERE role='superadmin' AND login=?").get(id),'Super Admin introuvable.')
  } finally {db.close()}
  const store=new DatabaseSync(path)
  try {
    store.exec('PRAGMA foreign_keys=ON; BEGIN IMMEDIATE')
    const admin=store.prepare("SELECT * FROM users WHERE login=? AND role='superadmin'").get(id)
    check(admin,'Super Admin introuvable.')
    check(!store.prepare('SELECT 1 FROM used_codes WHERE hash=?').get(code),'Utilisez un nouveau code.')
    store.prepare('INSERT INTO used_codes VALUES(?)').run(code)
    store.prepare('UPDATE users SET salt=?,hash=?,code=?,version=version+1 WHERE id=?').run(salt,hash,code,admin.id)
    if (store.prepare("SELECT 1 FROM sqlite_master WHERE name='factors'").get())
      store.prepare('DELETE FROM factors WHERE userId=?').run(admin.id)
    store.prepare('DELETE FROM sessions WHERE userId=?').run(admin.id)
    store.prepare('DELETE FROM limits WHERE bucket=?').run('login:'+digest(id))
    store.prepare('INSERT INTO events(date,actor,action,target) VALUES(?,?,?,?)').run(new Date().toISOString(),'Système','Récupération locale du compte',id)
    store.exec('COMMIT')
  } finally {store.close()}
}

// RFC 4648 Base32. A 160-bit secret fits exactly in 32 symbols.
function base32(secret) {
  const bits=Array.from(secret,n=>n.toString(2).padStart(8,'0')).join('')
  return bits.match(/.{5}/g).map(part=>'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'[parseInt(part,2)]).join('')
}
// RFC 6238 TOTP, SHA-1, 30 seconds, six digits. Reject previously accepted steps.
function totpStep(key,value,last) {
  if(typeof value!=='string' || !/^\d{6}$/.test(value))return null
  const current=Math.floor(Date.now()/30000)
  for(const step of [current,current-1,current+1]){
    if(step<=last)continue
    const bytes=Buffer.alloc(8)
    bytes.writeBigUInt64BE(BigInt(step))
    const h=createHmac('sha1',key).update(bytes).digest()
    const digits=String((h.readUInt32BE(h[19]&15)&0x7fffffff)%1000000).padStart(6,'0')
    if(timingSafeEqual(Buffer.from(value),Buffer.from(digits)))return step
  }
  return null
}
