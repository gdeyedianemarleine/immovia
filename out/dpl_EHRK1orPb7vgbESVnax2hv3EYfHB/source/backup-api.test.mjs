import test,{before,after} from 'node:test'
import assert from 'node:assert/strict'
import {createCipheriv,randomBytes} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {Readable} from 'node:stream'
import {DatabaseSync} from 'node:sqlite'
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {BlobNotFoundError as MissingBlob,BlobPreconditionFailedError as BlobConflict} from '@vercel/blob'
const originalVercel=process.env.VERCEL
process.env.VERCEL='1'
const {dispatch,open}=await import('./api/index.mjs')
if(originalVercel===undefined)delete process.env.VERCEL
else process.env.VERCEL=originalVercel

const key=Buffer.alloc(32,7)
const cronSecret='unit-test-cron-secret'
let fixtureArchive
let fixtureDirectory
function encryptedArchive(files){
  const iv=randomBytes(12)
  const cipher=createCipheriv('aes-256-gcm',key,iv)
  const ciphertext=Buffer.concat([cipher.update(gzipSync(Buffer.from(JSON.stringify(files)))),cipher.final()])
  return Buffer.concat([iv,ciphertext,cipher.getAuthTag()])
}
before(async()=>{
  fixtureDirectory=await mkdtemp(join(tmpdir(),'immovia-backup-fixture-'))
  const files={}
  for(const name of ['agency.sqlite','agency.sqlite.auth.sqlite']){
    const filename=join(fixtureDirectory,name)
    const database=new DatabaseSync(filename)
    database.exec("CREATE TABLE restore_probe(value TEXT NOT NULL); INSERT INTO restore_probe VALUES ('integrity-ok')")
    database.close()
    files[name]=(await readFile(filename)).toString('base64')
  }
  fixtureArchive=encryptedArchive(files)
})
after(async()=>rm(fixtureDirectory,{recursive:true,force:true}))
function memoryStorage({current=fixtureArchive,backups=[]}={}){
  const objects=new Map([['immovia/v1.bin',Buffer.from(current)]])
  for(const [pathname,value] of backups)objects.set(pathname,Buffer.from(value))
  const deleted=[]
  return {
    objects,deleted,
    get:async pathname=>{
      const value=objects.get(pathname)
      return value?{stream:Readable.from([value]),blob:{etag:'current-etag'}}:null
    },
    head:async pathname=>{
      if(!objects.has(pathname))throw new MissingBlob()
      return {pathname,etag:'snapshot-etag'}
    },
    put:async(pathname,value)=>{
      if(objects.has(pathname))throw new BlobConflict()
      objects.set(pathname,Buffer.from(value))
      return {pathname}
    },
    list:async({prefix})=>({
      blobs:[...objects.keys()].filter(pathname=>pathname.startsWith(prefix)).map(pathname=>({pathname})),
      hasMore:false
    }),
    del:async pathname=>{deleted.push(pathname);objects.delete(pathname)}
  }
}
async function call(storage,{method='GET',authorization=`Bearer ${cronSecret}`}={}){
  const previous={
    NODE_ENV:process.env.NODE_ENV,
    VAULT_KEY:process.env.VAULT_KEY,
    MFA_KEY:process.env.MFA_KEY,
    BLOB_READ_WRITE_TOKEN:process.env.BLOB_READ_WRITE_TOKEN,
    CRON_SECRET:process.env.CRON_SECRET
  }
  Object.assign(process.env,{
    NODE_ENV:'production',
    VAULT_KEY:key.toString('hex'),
    MFA_KEY:'1'.repeat(64),
    BLOB_READ_WRITE_TOKEN:'unit-test-token',
    CRON_SECRET:cronSecret
  })
  const result={headers:{},statusCode:200,body:'',setHeader(name,value){this.headers[name]=value},end(body){this.body=body}}
  try{
    await dispatch({
      method,
      url:'/api/index?route=internal/backup',
      headers:authorization===null?{}:{authorization},
      socket:{remoteAddress:'127.0.0.1'}
    },result,storage)
    return result
  }finally{
    for(const [name,value] of Object.entries(previous)){
      if(value===undefined)delete process.env[name]
      else process.env[name]=value
    }
  }
}

test('restaure une archive dans des fichiers SQLite isolés et vérifie leur intégrité',async()=>{
  const files=open(fixtureArchive,key)
  const directory=await mkdtemp(join(tmpdir(),'immovia-restore-test-'))
  try{
    for(const [name,contents] of Object.entries(files))
      await writeFile(join(directory,name),Buffer.from(contents,'base64'),{mode:0o600})
    for(const name of Object.keys(files)){
      const database=new DatabaseSync(join(directory,name),{readOnly:true})
      assert.equal(database.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
      assert.equal(database.prepare('SELECT value FROM restore_probe').get().value,'integrity-ok')
      database.close()
    }
  }finally{
    await rm(directory,{recursive:true,force:true})
  }
})

test('refuse une requête de sauvegarde sans le secret Cron',async()=>{
  let reads=0
  const storage=memoryStorage()
  const get=storage.get
  storage.get=async(...args)=>{reads++;return get(...args)}
  const result=await call(storage,{authorization:'Bearer incorrect'})
  assert.equal(result.statusCode,401)
  assert.equal(reads,0)
})

test('refuse les méthodes autres que GET pour la tâche Vercel Cron',async()=>{
  const result=await call(memoryStorage(),{method:'POST'})
  assert.equal(result.statusCode,405)
})

test('crée un snapshot chiffré, purge les archives échues et reste idempotent',async()=>{
  const day=new Date().toISOString().slice(0,10)
  const oldDay=new Date(Date.now()-100*24*60*60*1000).toISOString().slice(0,10)
  const oldPath=`immovia/backups/${oldDay}.bin`
  const prior=Buffer.from('old snapshot')
  const storage=memoryStorage({backups:[[oldPath,prior]]})
  const current=Buffer.from(storage.objects.get('immovia/v1.bin'))
  const first=await call(storage)
  assert.equal(first.statusCode,200)
  assert.deepEqual(JSON.parse(first.body),{ok:true,backup:'created',removed:1})
  assert.deepEqual(storage.objects.get(`immovia/backups/${day}.bin`),current)
  assert.deepEqual(storage.deleted,[oldPath])

  const sameDay=Buffer.from('keep existing snapshot')
  storage.objects.set(`immovia/backups/${day}.bin`,sameDay)
  const second=await call(storage)
  assert.equal(second.statusCode,200)
  assert.deepEqual(JSON.parse(second.body),{ok:true,backup:'already-exists',removed:0})
  assert.deepEqual(storage.objects.get(`immovia/backups/${day}.bin`),sameDay)
})
