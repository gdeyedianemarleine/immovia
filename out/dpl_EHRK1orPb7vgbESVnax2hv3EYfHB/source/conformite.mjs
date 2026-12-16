// The database handle is bound by createStore to one authenticated agency.
const categories=['Activité immobilière','Contrats','Dépôts et restitutions','Données personnelles','Fiscalité','Foncier','Consommation','Autre']
const statuses=['À traiter','En cours','Réalisée','Non applicable']
function check(test,message,status=422) {
  if (!test) throw Object.assign(Error(message),{status})
}
function validate(data) {
  check(data && typeof data==='object' && !Array.isArray(data),'Fiche obligatoire.')
  function text(key,label,max=180,required=true){
    const value=data[key]??''
    check(typeof value==='string' && value.length<=max && (!required||value.trim()),label+' à renseigner ('+max+' caractères maximum).')
    return value.trim()
  }
  const category=text('category','Domaine')
  const status=text('status','Statut')
  check(categories.includes(category)&&statuses.includes(status),'Domaine ou statut inconnu.')
  const due=text('due','Échéance')
  check(/^\d{4}-\d{2}-\d{2}$/.test(due)&&due>='1900-01-01'&&Number.isFinite(Date.parse(due))&&new Date(due).toISOString().startsWith(due),'Échéance invalide.')
  const reminder=data.reminder
  check(Number.isInteger(reminder)&&reminder>=0&&reminder<=365,'Délai de rappel entre 0 et 365 jours.')
  return {
    category,status,due,reminder,title:text('title','Obligation'),assignee:text('assignee','Responsable'),
    scope:text('scope','Dossier'),source:text('source','Fondement ou consigne',400),
    evidence:text('evidence','Référence du justificatif',300,status==='Réalisée'||status==='Non applicable'),
    notes:text('notes','Motif ou observations',1500,status==='Non applicable')
  }
}

export function createConformite(db){
  db.exec(`CREATE TABLE IF NOT EXISTS conformite (
    id INTEGER NOT NULL, revision INTEGER NOT NULL, data TEXT NOT NULL,
    actor TEXT NOT NULL, at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(id,revision)
  )`)
  const getHistory=db.prepare('SELECT * FROM conformite WHERE id=? ORDER BY revision DESC')
  const list=db.prepare(`SELECT c.* FROM conformite c JOIN
    (SELECT id,MAX(revision) AS revision FROM conformite GROUP BY id) USING(id,revision) ORDER BY id DESC`)
  const decode=({data,...metadata})=>({...JSON.parse(data),...metadata})
  return (method,id,data,user)=>{
    check(['manager','superadmin'].includes(user?.role),'Registre réservé aux responsables.',403)
    if(id!==undefined)check(/^[1-9]\d*$/.test(String(id))&&Number.isSafeInteger(+id),'Référence inconnue.',404)
    if(method==='GET'){
      if(!id)return {rows:list.all().map(decode)}
      const history=getHistory.all(+id).map(decode)
      check(history.length,'Obligation introuvable.',404)
      return {row:history[0],history}
    }
    check(id?method==='PUT':method==='POST','Méthode non autorisée.',405)
    const payload=validate(data)
    db.exec('BEGIN IMMEDIATE')
    try {
      const key=id?+id:db.prepare('SELECT COALESCE(MAX(id),0)+1 AS id FROM conformite').get().id
      const previous=id?getHistory.get(key):null
      if(id){
        check(previous,'Obligation introuvable.',404)
        check(previous.revision===data.revision,'Fiche modifiée entre-temps. Rouvrez la dernière version.',409)
      }
      const revision=(previous?.revision||0)+1
      db.prepare('INSERT INTO conformite(id,revision,data,actor) VALUES(?,?,?,?)')
        .run(key,revision,JSON.stringify(payload),user.login)
      db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)')
        .run(id?'update':'create','conformite',String(key),user.login)
      const saved=decode(getHistory.get(key))
      db.exec('COMMIT')
      return saved
    } catch(error){db.exec('ROLLBACK');throw error}
  }
}
