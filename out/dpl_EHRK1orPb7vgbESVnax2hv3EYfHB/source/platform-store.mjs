import {randomUUID} from 'node:crypto'

const day=ms=>new Date(ms).toISOString().slice(0,10)
function requireValue(ok,message,status=422){
 if(!ok)throw Object.assign(Error(message),{status})
}

export function platformStore(db,{write,log,agency,production}){
 db.exec(`
 CREATE TABLE IF NOT EXISTS agency_keys(agencyId INTEGER PRIMARY KEY REFERENCES agencies(id),uuid TEXT UNIQUE NOT NULL,initialized INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS subscriptions(
 agencyId INTEGER PRIMARY KEY REFERENCES agencies(id),plan TEXT NOT NULL,amount INTEGER NOT NULL,
 status TEXT NOT NULL,renewal TEXT NOT NULL,revision INTEGER NOT NULL);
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
 const record=(actor,id,{plan,amount,status,renewal,revision})=>{
   requireValue(agency(id),'Agence introuvable.',404)
   requireValue(revision===(current(id)?.revision??0),'Abonnement modifié entre-temps. Actualisez la liste.',409)
   requireValue(typeof plan==='string'&&plan.trim()&&plan.length<=80,'Indiquez une formule de 80 caractères maximum.')
   requireValue(['Actif','Essai','Résilié'].includes(status),'Statut incorrect.')
   requireValue(Number.isSafeInteger(amount)&&amount>=0&&amount<=1e10,'Tarif mensuel invalide.')
   requireValue(typeof renewal==='string'&&/^\d{4}-\d\d-\d\d$/.test(renewal)&&Number.isFinite(Date.parse(renewal))&&day(renewal)===renewal,'Date incorrecte.')
   db.prepare('INSERT OR REPLACE INTO subscriptions VALUES(?,?,?,?,?,?)').run(id,plan.trim(),amount,status,renewal,revision+1)
   const result=current(id)
   db.prepare('INSERT INTO subscription_history(agencyId,revision,actor,details) VALUES(?,?,?,?)').run(id,revision+1,actor,JSON.stringify(result))
   log(actor,'Abonnement · '+status,agency(id).name)
   return result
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
   const match=path.match(/^\/api\/admin\/subscriptions\/([1-9]\d*)$/)
   requireValue(match,'Ressource introuvable.',404)
   const id=Number(match[1])
   requireValue(Number.isSafeInteger(id)&&agency(id),'Agence introuvable.',404)
   if(method==='GET')return {history:db.prepare('SELECT * FROM subscription_history WHERE agencyId=? ORDER BY revision DESC').all(id).map(r=>({...JSON.parse(r.details),at:r.at,actor:r.actor}))}
   requireValue(method==='PUT','Méthode non autorisée.',405)
   return write(()=>record(actor,id,data))
 }
 return {route,key,mark,register,record}
}
