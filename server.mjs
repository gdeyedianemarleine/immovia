import {financeSchema,validateFinance} from './finance.mjs'
import {createConformite} from './conformite.mjs'
import {validateTarifs} from './tarifs.mjs'
import {verifyPaystack} from './paystack.mjs'
import { createBackupService } from './backup.mjs'
import {createRgpd} from './rgpd.mjs'
import {existsSync} from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { createAuth } from './auth.mjs'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { seed } from './seed.mjs'

const production = process.env.NODE_ENV === 'production'
const {DB_PATH = production ? 'agency.sqlite' : 'data.sqlite', HOST = '127.0.0.1', PORT = 5173} = process.env
process.umask(0o077)
function check(ok, message, status = 422) {
  if (!ok) throw Object.assign(Error(message), {status})
}
async function body(req,kind) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    check(size <= (kind==='inspections' ? 6*1024 : 128) * 1024, 'Requête trop volumineuse.', 413)
    chunks.push(chunk)
  }
  let value
  try { value = JSON.parse(Buffer.concat(chunks).toString()) } catch {}
  check(value && typeof value === 'object' && !Array.isArray(value), 'Objet JSON requis.', 400)
  return value
}
const types = {
  '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.mjs':'text/javascript',
  '.json':'application/json', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg',
  '.jpeg':'image/jpeg', '.webp':'image/webp', '.woff':'font/woff', '.woff2':'font/woff2', '.ico':'image/x-icon',
  '.webmanifest':'application/manifest+json', '.pdf':'application/pdf'
}
async function serveFile(res, path) {
  const file = path === '/' ? '/index.html' : path
  check(/^\/[\w./-]+$/.test(file) && !file.includes('..') && Object.hasOwn(types, extname(file)), 'Page introuvable.',404)
  const data = await readFile(new URL('./public' + file, import.meta.url))
  res.setHeader('Content-Type', types[extname(file)])
  res.setHeader('Cache-Control','no-cache')
  res.end(data)
}

function createStore(path, agencyName, demo, binding) {
const exists=path!==':memory:'&&existsSync(path)
check(binding && !(binding.initialized===1 && !exists),'Base liée introuvable. Vérifiez la restauration.',503)
const db = new DatabaseSync(path)
const linkedFile=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='agency_binding'").get()
if(linkedFile){
  const saved=db.prepare("SELECT * FROM agency_binding").get()
  check(saved?.agencyId===binding.agencyId&&saved.uuid===binding.uuid,'L’identité de la base ne correspond pas à cette agence.',503)
}else{
  check(binding.initialized!==1&&(!exists||binding.initialized===-1),'Fichier non associé à cette agence.',503)
}
db.exec(`
 PRAGMA busy_timeout = 5000;
 PRAGMA journal_mode = WAL;
 PRAGMA synchronous = FULL;
 CREATE TABLE IF NOT EXISTS records (
   kind TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL CHECK(json_valid(data)),
   PRIMARY KEY(kind, id)
 );
 CREATE TABLE IF NOT EXISTS receipts (
   seq INTEGER PRIMARY KEY AUTOINCREMENT, token TEXT UNIQUE, payload TEXT, paymentId TEXT UNIQUE NOT NULL
 );
 CREATE TABLE IF NOT EXISTS audit (
   seq INTEGER PRIMARY KEY, at TEXT DEFAULT CURRENT_TIMESTAMP, action TEXT, kind TEXT, id TEXT
 );
`)

if(!db.prepare("PRAGMA table_info(audit)").all().some(c=>c.name==='actor'))
  db.exec('ALTER TABLE audit ADD COLUMN actor TEXT')

function transaction(fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
const selectAll = db.prepare('SELECT data FROM records WHERE kind=? ORDER BY rowid')
const selectById = db.prepare('SELECT data FROM records WHERE kind=? AND id=?')
const save = db.prepare('INSERT INTO records VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET data=excluded.data')
const list = kind => selectAll.all(kind).map(r => JSON.parse(r.data))
function get(kind, id) {
  const result = selectById.get(kind,String(id))
  check(result, 'Enregistrement introuvable.', 404)
  return JSON.parse(result.data)
}
const state = () => Object.fromEntries(kinds.map(k => [k, list(k)]))

const workflow = {
  visits:'propertyId clientId leaseId? date time duration type status agent notes?',
  inspections:'leaseId type date agent notes? water? electricity? keys status items',
  quotes:'leaseId date agent status notes? items',
  deposits:'leaseId date amount method reference agent',
  settlements:'leaseId date amount reference notes? agent',
  returns:'leaseId date method reference agent'
}
const schema = {
  contacts:'name role phone email? address? identity?',
  properties:'name type address city rooms area? rent ownerId',
  leases:'propertyId tenantId start end rent deposit advance dueDay notes?',
  mandates:'propertyId start end commission notes?',
  developments:'name city reference? area ownerId',
  lots:'developmentId number area price status clientId? reference?',
  payments:'leaseId month amount date method reference? agent',
  agency:'name phone address email agent license? tarifs?',
  ...financeSchema,
  ...workflow
}
const kinds = Object.keys(schema)

const R = { read: 1, write: 0, del: 0 }
const W = { read: 1, write: 1, del: 0 }
const F = { read: 1, write: 1, del: 1 }

const rolePermissions = {
  superadmin: Object.fromEntries(kinds.map(k => [k, F])),
  manager: Object.fromEntries(kinds.map(k => [k, F])),
  agent: Object.assign(Object.fromEntries(kinds.map(k => [k, W])), { agency: R }),
  viewer: Object.fromEntries(kinds.map(k => [k, R])),
  comptable: (function() {
    const base = Object.fromEntries(kinds.map(k => [k, R]))
    const writeKinds = ['payments', 'reconciliations']
    for (const k of kinds) if (writeKinds.includes(k)) base[k] = W
    base['agency'] = R
    base['mandates'] = R
    base['properties'] = Object.assign({}, W, { del: 0 })
    return base
  })(),
  caisse: (function() {
    const base = Object.fromEntries(kinds.map(k => [k, R]))
    const writeKinds = ['payments', 'deposits', 'settlements', 'returns']
    for (const k of kinds) if (writeKinds.includes(k)) base[k] = W
    base['agency'] = R
    base['mandates'] = R
    base['properties'] = Object.assign({}, W, { del: 0 })
    return base
  })(),
  juriste: (function() {
    const base = {}
    for (const k of kinds) {
      if (['mandates', 'properties', 'lots', 'developments'].includes(k)) {
        base[k] = W
      } else if (['inspections', 'quotes', 'deposits', 'settlements', 'returns'].includes(k)) {
        base[k] = R
      } else {
        base[k] = R
      }
    }
    base['agency'] = R
    return base
  })(),
  foncier: (function() {
    const base = {}
    for (const k of kinds) {
      if (['properties', 'lots', 'developments', 'mandates'].includes(k)) {
        base[k] = F
      } else if (['contacts', 'leases'].includes(k)) {
        base[k] = W
      } else {
        base[k] = R
      }
    }
    base['agency'] = R
    return base
  })(),
  inspecteur: (function() {
    const base = {}
    for (const k of kinds) {
      if (['inspections', 'visits'].includes(k)) {
        base[k] = F
      } else if (k === 'contacts') {
        base[k] = R
      } else {
        base[k] = R
      }
    }
    base['agency'] = R
    return base
  })()
}

function can(kind, perm, user) {
  const perms = rolePermissions[user.role] || {}
  const p = perms[kind]
  return p ? p[perm] || 0 : 0
}

const choices = {
  role:['Locataire','Propriétaire','Prospect'],
  'properties.type':['Appartement','Villa','Studio','Commerce','Maison','Immeuble'],
  'lots.status':['Disponible','Réservé','Vendu'],
  'payments.method':['Espèces','Wave','Orange Money','MTN Money','Moov Money','Paystack','Virement','Chèque'],
  'visits.type':['Visite commerciale','Entrée','Pré-état des lieux','Sortie','Contrôle','Travaux'],
  'visits.status':['Planifiée','Effectuée','Annulée'],
  'inspections.type':['Entrée','Sortie'],
  'inspections.status':['Brouillon','Validé'],
  'quotes.status':['Brouillon','Validé']
}
const refs = {ownerId:'contacts',tenantId:'contacts',clientId:'contacts',propertyId:'properties',developmentId:'developments',leaseId:'leases'}
const numeric = ['paymentId','area','rooms','commission','rent','deposit','advance','dueDay','price','amount','keys','duration',...Object.keys(refs)]
function fields(kind,id,source) {
  const row = {id}
  for (const spec of schema[kind].split(' ')) {
    const field = spec.replace('?','')
    let v = source[field]
    if (typeof v === 'string') v = v.trim()
    if (v == null || v === '') {
      check(spec.endsWith('?'), 'Tous les champs obligatoires doivent être renseignés.')
      continue
    }
    if(field==='tarifs') v=validateTarifs(v); else if (field==='items') {
      check(Array.isArray(v),'Liste de lignes requise.')
    } else if (numeric.includes(field)) {
      check(typeof v === 'number' || typeof v === 'string', 'Nombre attendu.')
      v = Number(v)
      check(Number.isFinite(v) && v <= Number.MAX_SAFE_INTEGER && v >= 0 &&
        (['area','commission'].includes(field) || Number.isSafeInteger(v)), 'Nombre invalide ou négatif.')
      if (refs[field]) get(refs[field],v)
      if (['rent','rooms','area'].includes(field) || (kind==='payments' && field==='amount')) check(v>0, 'Valeur positive requise.')
    } else {
      check(typeof v === 'string' && v.length <= (field === 'notes' ? 8000 : 500), 'Texte invalide ou trop long.')
      const options=choices[kind+'.'+field] ?? choices[field]
      if (options) check(options.includes(v), 'Option invalide.')
      if (['start','end','date'].includes(field)) {
        check(/^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(Date.parse(v)) &&
          new Date(v).toISOString().slice(0,10) === v,'Date invalide.')
      }
      if (field === 'email') check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v),'Courriel invalide.')
    }
    row[field] = v
  }
  return row
}
function covers(lease,month) {
  return month >= lease.start.slice(0,7) && month <= lease.end.slice(0,7)
}
function validate(kind,r,old) {
  if (r.ownerId) check(get('contacts',r.ownerId).role === 'Propriétaire','Propriétaire requis.')
  if (r.tenantId) check(get('contacts',r.tenantId).role === 'Locataire','Locataire requis.')
  if (kind === 'contacts' && old && old.role !== r.role) {
    for (const k of ['properties','developments','leases'])
      check(!list(k).some(x=>x.ownerId===r.id || x.tenantId===r.id),'Ce contact est déjà lié à un dossier.')
  }
  if (kind === 'leases' || kind === 'mandates') {
    check(r.start < r.end,'La fin doit suivre la date de début.')
    check(!list(kind).some(x=>x.id !== r.id && x.propertyId === r.propertyId &&
      x.start <= r.end && x.end >= r.start),'Un contrat existe déjà sur cette période pour ce bien.')
  }
  if (kind === 'leases') {
    if (old && (old.tenantId!==r.tenantId || old.propertyId!==r.propertyId)) {
      for (const k of Object.keys(workflow)) check(!linked(k,r.id),'Ce bail a des dossiers associés. Le bien et le locataire sont verrouillés.',409)
    }
    const deposit = linked('deposits',r.id)
    if (deposit) check(r.deposit>=deposit.amount,'Dépôt inférieur au montant déjà reçu.',409)
    check(r.dueDay >= 1 && r.dueDay <= 28, 'Échéance du 1 au 28.')
    if (get('properties',r.propertyId).type !== 'Commerce') {
      check(r.deposit <= 2*r.rent && r.advance <= 2*r.rent,'Dépôt et avance limités chacun à deux mois de loyer.')
    }
    if (old) for (const p of list('payments')) if (p.leaseId === r.id)
      check(old.tenantId === r.tenantId && old.rent === r.rent && old.propertyId === r.propertyId && covers(r,p.month),
        'Modification incompatible avec les reçus déjà émis.')
  }
  if (kind==='mandates') check(r.commission<=100,'Commission supérieure à 100 %.')
  if(kind==='properties'&&old&&old.ownerId!==r.ownerId){
    check(!['leases','mandates'].some(k=>list(k).some(x=>x.propertyId===r.id)),
      'Changement de propriétaire impossible tant qu’un bail ou un mandat reste associé, même échu.',409)
  }
  if (kind==='lots') {
    if(r.status==='Vendu')check(r.price>0&&r.clientId&&r.reference,'Une vente exige un acheteur, un prix positif et une référence foncière.')

    const others = list(kind).filter(x=>x.developmentId===r.developmentId && x.id!==r.id)
    check(!others.some(x=>x.number.toUpperCase()===r.number.toUpperCase()),'Ce numéro de lot existe déjà.')
    check(others.reduce((total,x)=>total+x.area,r.area) <= get('developments',r.developmentId).area + 1e-6,'La superficie totale dépasse celle du lotissement.')
  }
  if (kind==='developments') check(list('lots').filter(l=>l.developmentId===r.id).reduce((s,l)=>s+l.area,0)<=r.area+1e-6,'Superficie inférieure à celle des lots.')
}
function receive(r,token,payload) {
  check(get('agency',1).phone,'Renseignez les coordonnées de votre agence dans les paramètres avant le premier encaissement.')
  const lease = get('leases',r.leaseId)
  check(/^\d{4}-(0[1-9]|1[0-2])$/.test(r.month) && covers(lease,r.month),'Mois hors de la période du bail.')
  check(r.date <= new Date().toISOString().slice(0,10),'Date de paiement future.')
  const property = get('properties',lease.propertyId)
  if(r.reference&&['Wave','Orange Money','MTN Money','Moov Money','Paystack','Virement'].includes(r.method)){
    const fold=v=>v.trim().toUpperCase()
    check(!list('payments').some(p=>p.method===r.method&&p.reference&&fold(p.reference)===fold(r.reference)),
      'Référence déjà enregistrée pour ce mode de paiement. Vérifiez le reçu existant.',409)
  }
  const paid = list('payments').filter(p=>p.leaseId===r.leaseId && p.month===r.month).reduce((s,p)=>s+p.amount,0)
  const balance = lease.rent - paid - r.amount
  check(balance>=0,'Le montant dépasse le solde de ce mois.',409)
  const mandate = list("mandates").find(m=>m.propertyId===property.id && m.start<=r.date && m.end>=r.date) ?? null
  r.snapshot = {lease,property,mandate,balance,agency:get('agency',1),owner:get('contacts',property.ownerId),tenant:get('contacts',lease.tenantId)}
  const seq = db.prepare('INSERT INTO receipts(token,payload,paymentId) VALUES(?,?,?)').run(token,payload,String(r.id)).lastInsertRowid
  r.receipt = 'RL-' + r.date.slice(0,4) + '-' + String(seq).padStart(6,'0')
}
function mutate(kind,id,data,key,actor) {
  const old = id ? get(kind,id) : null
  if(Object.hasOwn(financeSchema,kind))check(!old&&data,'Écriture financière définitive.',405)
  check(kind!=='payments'|| !old,'Les reçus émis sont définitifs.',405)
  check(kind!=='agency'|| (old && data),'Agence unique.',405)
  if (old && workflow[kind]) guardChange(kind,old,data)
  let row = old
  if (!data) {
    for (const [fk,target] of Object.entries(refs)) if (kind===target) {
      for (const k of kinds) if (schema[k].includes(fk))
        check(!list(k).some(x=>x[fk]===old.id),'Ce dossier est encore utilisé.',409)
    }
    db.prepare('DELETE FROM records WHERE kind=? AND id=?').run(kind,id)
  } else {
    const nextId = old?.id ?? db.prepare('UPDATE counters SET n=n+1 WHERE kind=? RETURNING n').get(kind).n
    row = fields(kind,nextId,{...old,...data})
    validate(kind,row,old)
    if(Object.hasOwn(financeSchema,kind))validateFinance(kind,row,{get,list,check,actor})
    if (workflow[kind]) validateWorkflow(kind,row,old,data)
    if (kind==='payments') {
      const token = key || null
      const payload = JSON.stringify({...row,id:undefined})
      if (token) {
        const existing = db.prepare('SELECT * FROM receipts WHERE token=?').get(token)
        if (existing) {
          check(existing.payload===payload,'Clé déjà utilisée pour un autre encaissement.',409)
          return {row:get(kind,existing.paymentId),replay:true}
        }
      }
      if(row.method==='Paystack')row.verification=data.proof
      receive(row,token,payload)
    }
    save.run(kind,String(row.id),JSON.stringify(row))
  }
  db.prepare('INSERT INTO audit(action,kind,id,actor) VALUES(?,?,?,?)').run(data ? old?'update':'create':'delete',kind,row.id,actor)
  return {row}
}
transaction(()=>{
  db.exec('CREATE TABLE IF NOT EXISTS counters(kind TEXT PRIMARY KEY, n INTEGER)')
  const mode = production ? 2 : 1
  const version = db.prepare('PRAGMA application_id').get().application_id
  check(!version || version===mode,'Base de données incompatible avec le mode de lancement.')
  if (!version) {
    if (production && list('agency').length) throw Error('Choisissez une nouvelle base de production via DB_PATH.')
    db.exec('PRAGMA application_id = ' + mode)
  }
  if(!linkedFile){
    db.exec('CREATE TABLE agency_binding(agencyId INTEGER PRIMARY KEY,uuid TEXT UNIQUE NOT NULL)')
    db.prepare('INSERT INTO agency_binding VALUES(?,?)').run(binding.agencyId,binding.uuid)
  }
  const agency = [{id:1,name:agencyName,agent:'Gestionnaire',address:'',phone:'',email:''}]
  const existing = new Set(db.prepare('SELECT kind FROM counters').all().map(r=>r.kind))
  const fresh = !existing.size
  const migrateDemo = demo && !fresh && !Object.keys(workflow).some(k=>existing.has(k)) &&
    ['agency','properties','contacts','leases'].every(k=>isDeepStrictEqual(list(k),seed[k]))
  for (const k of kinds) {
    if (existing.has(k)) continue
    let rows = list(k)
    if (!rows.length) {
      if (fresh && !demo && k==='agency') rows=agency
      if ((fresh && demo) || (migrateDemo && workflow[k])) rows=seed[k]??[]
      for (const record of rows) {
        const row={...record}
        if (workflow[k]) validateWorkflow(k,row,null,row)
        save.run(k,String(row.id),JSON.stringify(row))
      }
    }
    db.prepare('INSERT INTO counters VALUES (?,?)').run(k,rows.reduce((n,r)=>Math.max(n,r.id),0))
  }
})

function linked(kind,leaseId,type) {
  const result=db.prepare(`SELECT data FROM records WHERE kind=? AND json_extract(data,'$.leaseId')=?
    AND (? IS NULL OR json_extract(data,'$.type')=?) LIMIT 1`).get(kind,leaseId,type??null,type??null)
  return result && JSON.parse(result.data)
}
function partySnapshot(lease) {
  const property=get('properties',lease.propertyId)
  return {lease,property,tenant:get('contacts',lease.tenantId),owner:get('contacts',property.ownerId),agency:get('agency',1)}
}
function rowText(value,required=false,max=500) {
  check(value==null || typeof value==='string','Texte attendu.')
  const text=value?.trim() ?? ''
  check(!required || text,'Ligne incomplète.')
  check(text.length<=max,'Texte trop long.')
  return text
}
function inspectionItem(item,final) {
  check(item && typeof item==='object' && !Array.isArray(item),'Élément invalide.')
  check(!item.hasPhoto,'Rechargez la fiche complète avec les photos avant de la modifier.')
  const room=rowText(item.room,final)
  const label=rowText(item.label,final)
  const notes=rowText(item.notes,false,8000)
  const condition=item.condition || 'À vérifier'
  check(['Bon','Usé','Dégradé','Manquant','À vérifier'].includes(condition),'État invalide.')
  check(!final || condition!=='À vérifier','Vérifiez chaque élément avant validation.')
  const result={room,label,notes,condition}
  if (item.photo!=null && item.photo!=='') {
    const prefix='data:image/jpeg;base64,'
    check(typeof item.photo==='string' && item.photo.startsWith(prefix),'Photo JPEG requise.')
    const src=item.photo.slice(prefix.length)
    check(src.length<=120*1024*4/3,'Chaque photo doit peser au maximum 120 Ko.')
    const bytes=Buffer.from(src,'base64')
    check(bytes.toString('base64')===src && bytes[0]===255 && bytes[1]===216 && bytes[2]===255 &&
      bytes.at(-2)===255 && bytes.at(-1)===217,'Photo JPEG invalide.')
    result.photo=item.photo
  }
  return result
}
function quoteItem(item,final,exit) {
  check(item && typeof item==='object' && !Array.isArray(item),'Ligne de devis invalide.')
  const {index,quantity,price,payer}=item
  check(Number.isInteger(index) && index>=0 && index<exit.items.length,'Élément absent de l’état des lieux de sortie.')
  check(Number.isSafeInteger(quantity) && quantity>0 && Number.isSafeInteger(price) && price>=0,'Prix ou quantité invalide.')
  check(['Locataire','Propriétaire','À déterminer'].includes(payer) && (!final || payer!=='À déterminer'),'Indiquez qui prend les travaux en charge.')
  const reason=rowText(item.reason,final && payer==='Locataire',8000)
  return {index,quantity,price,payer,reason,work:rowText(item.work,final)}
}
function guardChange(kind,old,data) {
  check(!['settlements','returns'].includes(kind) && old.status!=='Validé','Ce document définitif ne peut plus être modifié.',409)
  if (kind==='deposits') check(!linked('settlements',old.leaseId),'Décompte déjà établi.',409)
  if (kind==='inspections' && old.type==='Entrée') {
    check(linked('inspections',old.leaseId,'Sortie')?.status!=='Validé','Sortie déjà validée.',409)
  }
  if (data) check(old.revision===data.revision,'Cette fiche a changé. Rechargez-la avant de poursuivre.',409)
}
function validateWorkflow(kind,r,old,data) {
  r.revision=(old?.revision ?? 0)+1
  const lease=r.leaseId ? get('leases',r.leaseId) : null
  if (kind==='visits') {
    check(/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time),'Heure invalide.')
    check(r.duration>=5 && r.duration<=480,'Durée attendue entre 5 et 480 minutes.')
    check(!lease || (lease.propertyId===r.propertyId && lease.tenantId===r.clientId),'Le bien et le client doivent correspondre au bail.')
    return
  }
  const final=r.status!=='Brouillon'
  if (final) check(r.date<=new Date().toISOString().slice(0,10),'La date ne peut pas être future.')
  check(!old || (old.leaseId===r.leaseId && old.type===r.type),'Bail ou type incompatible avec la fiche existante.',409)
  const existing=linked(kind,r.leaseId,r.type)
  check(!existing || existing.id===r.id,'Ce dossier existe déjà pour ce bail.',409)
  if (kind==='deposits') {
    check(r.amount<=lease.deposit,'Le montant dépasse le dépôt prévu au bail.')
    return
  }
  if (kind==='returns') {
    const settlement=linked('settlements',r.leaseId)
    check(settlement && (settlement.refund>0 || settlement.extra>0),'Aucun montant à régler pour ce bail.')
    check(r.date>=settlement.date,'Le règlement précède le décompte.')
    r.amount=settlement.refund || settlement.extra
    r.type=settlement.refund ? 'Restitution' : 'Complément'
    return
  }
  if (final) r.snapshot=partySnapshot(lease)
  if (kind==='inspections') {
    if (r.type==='Entrée') {
      check(linked(kind,r.leaseId,'Sortie')?.status!=='Validé','Sortie déjà validée.',409)
    } else if (final) {
      const entry=linked(kind,r.leaseId,'Entrée')
      if (entry?.status==='Validé') check(r.date>=entry.date,'La sortie précède l’entrée.')
      else check(r.notes,'Justifiez l’absence d’état des lieux d’entrée validé.')
    }
    check(!final || r.items.length>0,'Ajoutez au moins un élément.')
    r.items=r.items.map(item=>inspectionItem(item,final))
    if(final){
      const key=i=>JSON.stringify([i.room.toLowerCase(),i.label.toLowerCase()])
      const present=new Set(r.items.map(key))
      check(present.size===r.items.length,'Précisez un nom unique pour chaque équipement de la pièce.')
      if(r.type==='Sortie'){
        const entry=linked(kind,r.leaseId,'Entrée')
        if(entry?.status==='Validé')check(entry.items.every(i=>present.has(key(i))),'Chaque équipement de l’entrée doit être vérifié à la sortie.')
      }
    }
    return
  }
  if (kind==='quotes') {
    const exit=linked('inspections',r.leaseId,'Sortie')
    check(exit?.status==='Validé','Validez d’abord l’état des lieux de sortie.')
    check(!final || r.date>=exit.date,'Le devis précède la sortie.')
    r.items=r.items.map(item=>quoteItem(item,final,exit))
    r.total=0
    r.tenantTotal=0
    for (const line of r.items) {
      const cost=line.quantity*line.price
      r.total+=cost
      if (line.payer==='Locataire') r.tenantTotal+=cost
    }
    check(Number.isSafeInteger(r.total),'Le montant total est trop élevé.')
    return
  }
  const deposit=linked('deposits',r.leaseId)
  const quote=linked('quotes',r.leaseId)
  check(deposit && quote?.status==='Validé','Enregistrez le dépôt et validez le devis avant le décompte.')
  check(data.depositRevision===undefined || data.depositRevision===deposit.revision,'Dépôt modifié entre-temps. Vérifiez les montants.',409)
  check(r.date>=deposit.date && r.date>=quote.date,'La date précède celle du dépôt ou du devis.')
  check(r.amount<=quote.tenantTotal,'Retenue supérieure à la part du locataire.')
  r.retained=Math.min(deposit.amount,r.amount)
  r.refund=deposit.amount-r.retained
  r.extra=r.amount-r.retained
  Object.assign(r.snapshot,{deposit,quote})
}

  const store = {db, state,list,get,kinds,close:()=>db.close(),conformite:createConformite(db),
    audit:()=>db.prepare("SELECT seq,at,action,kind,id,actor FROM audit ORDER BY seq DESC LIMIT 1000").all(),
    write:(...args)=>transaction(()=>mutate(...args))
  }
  store.rgpd = createRgpd(db, {get:list.get||get,list,get:store.get,check, audit:store.audit})
  return store
}
export async function application(DB_PATH,cloud=false){
const auth = await createAuth({
  path:DB_PATH===':memory:' ? DB_PATH : DB_PATH+'.auth.sqlite', production,
  agencyName:production?'Mon agence':seed.agency[0].name
})
const agencies=new Map()
function storeFor(user){
  const id=user.agencyId
  if(!agencies.has(id)){
    const path=DB_PATH===':memory:'||id===1 ? DB_PATH : DB_PATH+'.agency-'+id+'.sqlite'
    const store=createStore(path,auth.agency(id).name,id===1&&!production,auth.key(id))
    auth.mark(id)
    agencies.set(id,store)
  }
  return agencies.get(id)
}
storeFor({agencyId:1})
for(const {agencyId} of auth.unbound()){
  if(existsSync(DB_PATH+'.agency-'+agencyId+'.sqlite'))storeFor({agencyId})
  else auth.unused(agencyId)
}
const peers=new Map()
function broadcast(agencyId,event) {
  for(const [res,peer] of peers){
    if(event && peer.agencyId!==agencyId)continue
    if(!auth.session(peer.req)){
      res.end('event: expired\ndata: {}\n\n')
      peers.delete(res)
    }else res.write(event?'data: '+JSON.stringify(event)+'\n\n':': ping\n\n')
  }
}
if(!cloud)setInterval(()=>broadcast(),5000).unref()
async function respond(req,res){
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','same-origin')
  const url=new URL(req.url,'http://localhost')
  const {pathname}=url, method=req.method
  if(!pathname.startsWith('/api/'))return serveFile(res,pathname)
  res.setHeader('Content-Type','application/json; charset=utf-8')
  const json=data=>res.end(JSON.stringify(data))
  const [, ,kind,id,...rest]=pathname.split('/')
  if(method!=='GET'){
    const origin=req.headers.origin
    check(!origin || (origin!=='null' && (req.headers['sec-fetch-site']==='same-origin' || new URL(origin).host===req.headers.host)), 'Origine non autorisée.',403)
    check(!['cross-site','same-site'].includes(req.headers['sec-fetch-site']),'Origine non autorisée.',403)
    check(/^application\/json(?:;|$)/i.test(req.headers['content-type']||''),'Format JSON requis.',415)
  }
  if(kind==='admin'&&req.headers['x-user-id'])check(String(auth.session(req)?.id)===req.headers['x-user-id'],'Compte de session modifié.',401)
  if(kind==='auth'||kind==='admin'){
    const data=method==='GET'?undefined:await body(req,kind)
    const result=await auth.handle(req,res,pathname,data)
    if(method!=='GET')broadcast()
    return json(result)
  }
  const user=auth.session(req)
  check(user,'Authentification requise.',401)
  check(!req.headers['x-user-id'] || req.headers['x-user-id']===String(user.id),'Compte de session modifié.',401)
  const store=storeFor(user)

  if(Object.hasOwn(financeSchema,kind))check(can(kind,'read',user),'Réservé aux responsables.',403)

  if(kind==='backup'){
    check(can('backup','read',user),'Sauvegarde réservée aux responsables.',403)
    const backupSvc = createBackupService(store.db, {agencyName: store.get('agency', 1)?.name || 'Agence', agencyId: user.agencyId})

    if(method==='GET' && !rest.length){
      return json(await backupSvc.listBackups())
    }
    if(method==='GET' && rest.length===1){
      const backupDate = rest[0]
      return json(await backupSvc.restoreBackup(backupDate, {mode: 'dry-run'}))
    }
    if(method==='POST' && rest.length===0){
      const postData = await body(req, kind)
      check(auth.session(req)?.id===user.id,'Session expirée.',401)
      const { type='full', encrypt } = postData
      return json(await backupSvc.createBackup({ encryptPassphrase: encrypt || process.env.VAULT_KEY, type }))
    }
    if(method==='DELETE' && rest.length===1){
      check(can('backup','del',user),'Droits insuffisants.',403)
      const [, backupKey] = pathname.split('/')
      return json(await backupSvc.deleteBackup(backupKey))
    }
    check(false,'Action non supportée.',404)
  }
  if(kind==='conformite'){
    check(can('conformite','read',user),'Réservé aux responsables.',403)
    check(!rest.length,'Introuvable.',404)
    const data=method==='GET'?undefined:await body(req,kind)
    check(auth.session(req)?.id===user.id,'Session expirée.',401)
    const result=store.conformite(method,id,data,user)
    if(method!=='GET')broadcast(user.agencyId,{kind,method})
    return json(result)
  }
  if(kind==='rgpd'){
    check(can('rgpd','read',user),'Espace RGPD réservé aux responsables.',403)
    const data=method==='GET'?undefined:await body(req,kind)
    check(auth.session(req)?.id===user.id,'Session expirée.',401)
    const result=store.rgpd.handle(method, rest, data, user)
    if(method!=='GET')broadcast(user.agencyId,{kind,method})
    return json(result)
  }
  if(method==='GET'&&pathname==='/api/audit'){
    check(can('audit','read',user),'Journal réservé aux responsables.',403)
    return json({rows:store.audit()})
  }
  if (method === 'GET' && pathname === '/api/events') {
    res.writeHead(200, {'Content-Type':'text/event-stream','X-Accel-Buffering':'no'})
    res.write('retry: 3000\n\n')
    peers.set(res,{req,agencyId:user.agencyId})
    res.once('close', () => peers.delete(res))
    return
  }
  if (method === 'GET' && pathname === '/api/state') {
    const records=store.state()
    if(can('conformite','read',user))records.conformite=store.conformite('GET',undefined,undefined,user).rows
    else for(const k of Object.keys(financeSchema))delete records[k]
    if (new URL(req.url,'http://localhost').searchParams.get('photos')==='0') {
      for(const report of records.inspections) for(const item of report.items){
        if(item.photo){delete item.photo;item.hasPhoto=true}
      }
    }
    return json(records)
  }
  check(store.kinds.includes(kind) && !rest.length, 'Ressource introuvable.',404)
  if (method === 'GET') return json(id ? store.get(kind,id) : store.list(kind))
  check(id ? ['PUT','DELETE','PATCH'].includes(method) : method === 'POST', 'Méthode non autorisée.',405)
  if(method==='DELETE') check(can(kind,'del',user),'Droits insuffisants.',403)
  else check(can(kind,'write',user),'Droits insuffisants.',403)
  const data=method==='DELETE'?null:await body(req,kind)
  check(auth.session(req)?.id===user.id,'Session expirée.',401)
  if(data&&['payments','deposits','settlements','returns'].includes(kind))data.agent=user.name
  if(kind==='payments'&&data?.method==='Paystack'){
    check(can('payments','write',user),'Réservé aux responsables.',403)
    const secret=process.env['PAYSTACK_SECRET_KEY_'+user.agencyId]||(user.agencyId===1?process.env.PAYSTACK_SECRET_KEY:'')
    const proof=await verifyPaystack({reference:data.reference,amount:Number(data.amount)},{secret})
    check(proof.paidAt.slice(0,10)===data.date,'La date diffère de celle de Paystack.')
    check(auth.session(req)?.id===user.id,'Session expirée.',401)
    data.proof=proof
  }
  const result=store.write(kind,id,data,req.headers['idempotency-key'],user.login)
  if(!result.replay){
    broadcast(user.agencyId,{kind,id:result.row.id,method})
    if(method==='POST')res.statusCode=201
  }
  json(result.row)
}
return {respond,close(){for(const store of agencies.values())store.close();auth.close()}}
}
async function start() {
  const {respond}=await application(DB_PATH)
  createServer((req,res) => respond(req,res).catch(err => {
    if (res.headersSent) return res.end()
    const status = err.status || (err.code === 'ENOENT' ? 404 : 500)
    if (status === 500) console.error(err)
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
    res.end(JSON.stringify({error:err.status ? err.message : status === 404 ? 'Page introuvable.' : 'Erreur interne.'}))
  })).listen(Number(PORT), HOST, function () { console.log('http://' + HOST + ':' + this.address().port) })
}

if(!process.env.VERCEL && process.env.IMMOVIA_LIBRARY!=='1')await start()
