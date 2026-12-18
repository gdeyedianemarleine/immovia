import {randomUUID} from 'node:crypto'

function requireValue(ok,message,status=422){
 if(!ok)throw Object.assign(Error(message),{status})
}

// Plans SaaS par défaut (configurables par Super Admin)
export const DEFAULT_SAAS_PLANS = {
  'Essentiel': { amount: 25000, currency: 'XOF', period: 'monthly', features: ['Contacts, biens, baux', 'Paiements & quittances', 'Visites & états des lieux', 'Journaux d\'audit', 'Support email'] },
  'Pro': { amount: 45000, currency: 'XOF', period: 'monthly', features: ['Tout Essentiel +', 'Rapprochements bancaires', 'Reversements propriétaires', 'Conformité ARTCI', 'Comptabilité SYSCOHADA', 'Devis & réparations', 'Garanties (dépôts/retours)', 'Support prioritaire'] },
  'Entreprise': { amount: null, currency: 'XOF', period: 'custom', features: ['Tout Pro +', 'Multi-agences illimité', 'API & webhooks', 'SSO / SAML', 'SLA garanti', 'Formation incluse', 'Account manager dédié'] }
}

export function platformStore(db,{write,log,agency,production,day}){
 db.exec(`
 CREATE TABLE IF NOT EXISTS agency_keys(agencyId INTEGER PRIMARY KEY REFERENCES agencies(id),uuid TEXT UNIQUE NOT NULL,initialized INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS subscriptions(
  agencyId INTEGER PRIMARY KEY REFERENCES agencies(id),plan TEXT NOT NULL,amount INTEGER NOT NULL,
  status TEXT NOT NULL,renewal TEXT NOT NULL,revision INTEGER NOT NULL,
  suspendedAt TEXT);
 CREATE TABLE IF NOT EXISTS agence_suspendre(
  agencyId INTEGER PRIMARY KEY REFERENCES agencies(id),suspendAt TEXT NOT NULL
 );
 CREATE TABLE IF NOT EXISTS subscription_history(
  agencyId INTEGER NOT NULL,revision INTEGER NOT NULL,actor TEXT NOT NULL,at TEXT DEFAULT CURRENT_TIMESTAMP,
  details TEXT NOT NULL,PRIMARY KEY(agencyId,revision));
 CREATE INDEX IF NOT EXISTS events_activity ON events(action,date);
 `)
 const key=id=>db.prepare('SELECT * FROM agency_keys WHERE agencyId=?').get(id)
 const register=(id,legacy=false)=>db.prepare('INSERT INTO agency_keys VALUES(?,?,?)').run(id,randomUUID(),legacy?-1:0)
 write(()=>{
   for(const a of db.prepare('SELECT id FROM agencies').all())if(!key(a.id))register(a.id,true)
 })
 const mark=id=>db.prepare('UPDATE agency_keys SET initialized=1 WHERE agencyId=?').run(id)
 const current=id=>db.prepare('SELECT * FROM subscriptions WHERE agencyId=?').get(id)
 const record=(actor,id,{plan,amount,status,renewal,revision,suspendedAt})=>{
   requireValue(agency(id),'Agence introuvable.',404)
   requireValue(revision===(current(id)?.revision??0),'Abonnement modifié entre-temps. Actualisez la liste.',409)
   requireValue(typeof plan==='string'&&plan.trim()&&plan.length<=80,'Indiquez une formule de 80 caractères maximum.')
   requireValue(['Actif','Essai','Résilié'].includes(status),'Statut incorrect.')
   requireValue(Number.isSafeInteger(amount)&&amount>=0&&amount<=1e10,'Tarif mensuel invalide.')
   requireValue(typeof renewal==='string'&&/^\d{4}-\d\d-\d\d$/.test(renewal)&&Number.isFinite(Date.parse(renewal))&&day(renewal)===renewal,'Date incorrecte.')
   db.prepare('INSERT OR REPLACE INTO subscriptions VALUES(?,?,?,?,?,?,?)').run(id,plan.trim(),amount,status,renewal,revision+1,suspendedAt||null)
   const result=current(id)
   db.prepare('INSERT INTO subscription_history(agencyId,revision,actor,details) VALUES(?,?,?,?)').run(id,revision+1,actor,JSON.stringify(result))
   log(actor,'Abonnement · '+status,agency(id).name)
   return result
 }
 const syncOverdue=(actor, overdueDays=15)=>{
   const today = day(Date.now())
   const overdueSubs = db.prepare(`
     SELECT s.*, a.name as agencyName
     FROM subscriptions s
     JOIN agencies a ON s.agencyId = a.id
     WHERE s.status IN ('Actif','Essai')
     AND s.renewal < ?
     AND (julianday('now') - julianday(s.renewal)) >= ?
   `).all(today, overdueDays)
   const results = []
   for(const sub of overdueSubs){
     write(()=>{
       const ag = agency(sub.agencyId)
       const suspendedAt = day(Date.now())
       db.prepare('UPDATE agencies SET active=0 WHERE id=?').run(sub.agencyId)
       db.prepare('INSERT OR REPLACE INTO subscriptions VALUES(?,?,?,?,?,?,?)').run(
         sub.agencyId, sub.plan, sub.amount, 'Échu', sub.renewal, sub.revision+1, suspendedAt
       )
       db.prepare('INSERT OR REPLACE INTO agence_suspendre(agencyId,suspendAt) VALUES(?,?)').run(sub.agencyId, suspendedAt)
       db.prepare('UPDATE users SET version=version+1 WHERE agencyId=?').run(sub.agencyId)
       db.prepare('DELETE FROM sessions WHERE userId IN (SELECT id FROM users WHERE agencyId=?)').run(sub.agencyId)
       log(actor,'Suspension automatique - abonnement Échu',`${ag.name} (échéance: ${sub.renewal})`)
     })
     results.push({agencyId: sub.agencyId, agencyName: sub.agencyName, renewal: sub.renewal})
   }
   return results
 }
 const unsuspendAgency=(actor,id)=>{
   const ag = agency(id)
   if(!ag)throw Object.assign(Error('Agence introuvable.'),{status:404})
   const susp = db.prepare('SELECT * FROM agence_suspendre WHERE agencyId=?').get(id)
   if(!susp)throw Object.assign(Error('Agence pas suspendue ou réactivation manuelle autorisée.'),{status:403})
   const suspendedAt = new Date(susp.suspendAt)
   const now = Date.now()
   const retention = 90*24*60*60*1000 // 90 jours en ms
   if(now - suspendedAt > retention){
     throw Object.assign(Error('Période de rétention (90 jours) écoulée. Suppression définitive nécessaire.'),{status:410})
   }
   write(()=>{
     db.prepare('UPDATE agencies SET active=1 WHERE id=?').run(id)
     db.prepare('DELETE FROM agence_suspendre WHERE agencyId=?').run(id)
     log(actor,'Réactivation',ag.name)
   })
   return {agencyId: id, agencyName: ag.name}
 }
 function overview(){
   const rows=db.prepare(`SELECT a.id,a.name,a.active,count(u.id) AS members,
     coalesce(sum(u.active),0) AS enabled,coalesce(sum(u.active AND u.role IN ('manager','superadmin')),0) AS managers
     FROM agencies a LEFT JOIN users u ON a.id=u.agencyId GROUP BY a.id ORDER BY a.id`).all()
   const subscriptions=new Map(db.prepare('SELECT * FROM subscriptions').all().map(s=>[s.agencyId,s]))
   const since=new Date(Date.now()-86400000).toISOString()
   const failures=db.prepare("SELECT count(*) AS n FROM events WHERE action='Connexion refusée' AND date>=?").get(since).n
   const sessions=db.prepare('SELECT count(DISTINCT userId) AS n FROM sessions WHERE expires>?').get(Date.now()).n
   return {demo:!production,asOf:day(Date.now()),failures,sessions,
     agencies:rows.map(a=>({...a,active:!!a.active,subscription:subscriptions.get(a.id)||null})),
     events:db.prepare('SELECT date,actor,action,target FROM events ORDER BY seq DESC LIMIT 6').all()}
 }
 function route(path,method,actor,data){
   if(path==='/api/admin/dashboard'&&method==='GET')return overview()
   if(path==='/api/admin/saas-plans'&&method==='GET')return {plans: DEFAULT_SAAS_PLANS}
   if(path==='/api/admin/subscriptions/sync'&&method==='POST')return syncOverdue(actor)
   const unsuspendMatch=path.match(/^\/api\/admin\/agencies\/([1-9]\d*)\/unsuspend$/)
   if(unsuspendMatch){
     requireValue(method==='POST','Méthode non autorisée.',405)
     const aid=Number(unsuspendMatch[1])
     requireValue(Number.isSafeInteger(aid)&&agency(aid),'Agence introuvable.',404)
     return unsuspendAgency(actor,aid)
   }
   const match=path.match(/^\/api\/admin\/subscriptions\/([1-9]\d*)$/)
   requireValue(match,'Ressource introuvable.',404)
   const id=Number(match[1])
   requireValue(Number.isSafeInteger(id)&&agency(id),'Agence introuvable.',404)
   if(method==='GET')return {history:db.prepare('SELECT * FROM subscription_history WHERE agencyId=? ORDER BY revision DESC').all(id).map(r=>({...JSON.parse(r.details),at:r.at,actor:r.actor}))}
   requireValue(method==='PUT','Méthode non autorisée.',405)
   return write(()=>record(actor,id,data))
 }
 return {route,key,mark,register,record,current,syncOverdue,unsuspendAgency}
}