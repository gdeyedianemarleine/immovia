import {get,put,head,BlobNotFoundError,BlobPreconditionFailedError} from '@vercel/blob'
import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto'
import {mkdtemp,readFile,writeFile,readdir,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Readable} from 'node:stream'
import {gzipSync,gunzipSync} from 'node:zlib'
import {application} from '../server.mjs'

const path='immovia/v1.bin'
const filename=/^agency\.sqlite(?:\.(?:auth|agency-\d+)\.sqlite)?$/
const max=32*1024*1024
function seal(files,key){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv)
 const raw=Buffer.from(JSON.stringify(files))
 if(raw.length>max)throw Object.assign(Error('Limite du pilote atteinte.'),{status:413})
 const data=cipher.update(gzipSync(raw))
 return Buffer.concat([iv,data,cipher.final(),cipher.getAuthTag()])
}
function open(bytes,key){
 const cipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12))
 cipher.setAuthTag(bytes.subarray(-16))
 const files=JSON.parse(gunzipSync(Buffer.concat([cipher.update(bytes.subarray(12,-16)),cipher.final()]),{maxOutputLength:max}))
 if(!files['agency.sqlite.auth.sqlite']||!files['agency.sqlite']||Object.keys(files).some(n=>!filename.test(n)))throw Error('Invalid archive')
 return files
}
export async function dispatch(req,res,storage={get,put,head}){
 res.setHeader('Content-Type','application/json; charset=utf-8')
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('X-ImmoVia-Sync','poll')
 function fail(status,error){res.statusCode=status;res.end(JSON.stringify({error}))}
 if(process.env.NODE_ENV!=='production'||!process.env.VAULT_KEY||!process.env.MFA_KEY||!process.env.BLOB_READ_WRITE_TOKEN)return fail(503,'Configuration privée incomplète.')
 const url=new URL(req.url,'https://localhost')
 if(url.pathname==='/api/index'||url.pathname==='/api')url.pathname='/api/'+(url.searchParams.get('route')||'')
 if(!url.pathname.startsWith('/api/')||url.pathname==='/api/events')return fail(404,'Route inconnue.')
 if(req.method==='GET'&&url.pathname==='/api/health')return res.end(JSON.stringify({ok:true,status:'healthy',mode:'production'}))
 const key=Buffer.from(process.env.VAULT_KEY,'hex')
 let dir,app
 try{
  let prior
  if(req.method!=='GET'&&storage.head){
   try{prior=await storage.head(path)}
   catch(e){if(!(e instanceof BlobNotFoundError))throw e}
  }
  const saved=await storage.get(path,{access:'private',useCache:false})
  if(prior&&!saved)return fail(409,'État indisponible. Réessayez.')
  if(saved&&!saved.blob?.etag)throw Error('Missing ETag')
  if(!saved&&req.method==='GET'&&url.pathname==='/api/auth/me')return res.end(JSON.stringify({user:null,demo:false}))
  if(!saved&&url.pathname!=='/api/auth/login')return fail(401,'Authentification requise.')
  dir=await mkdtemp(join(tmpdir(),'immovia-'))
  if(saved){
   const files=open(Buffer.from(await new Response(saved.stream).arrayBuffer()),key)
   for(const [name,data] of Object.entries(files))await writeFile(join(dir,name),Buffer.from(data,'base64'),{mode:0o600})
  }
  app=await application(join(dir,'agency.sqlite'),true)
  const headers=new Map()
  let payload
  const response={statusCode:200,setHeader:(k,v)=>headers.set(k,v),end:v=>{payload=v}}
  const body=req.body
  const input=body===undefined?req:Readable.from([Buffer.from(Buffer.isBuffer(body)||typeof body==='string'?body:JSON.stringify(body))])
  const request={headers:req.headers,method:req.method,url:url.pathname+url.search,socket:req.socket,[Symbol.asyncIterator]:()=>input[Symbol.asyncIterator]()}
  try{await app.respond(request,response)}
  catch(e){
   if(!e.status)throw e
   response.statusCode=e.status
   payload=JSON.stringify({error:e.message})
  }
  app.close();app=null
  if(req.method!=='GET' && (response.statusCode<400||url.pathname.startsWith('/api/auth/'))){
   const files={}
   for(const name of await readdir(dir)){
    if(!filename.test(name))throw Error('SQLite checkpoint incomplete')
    files[name]=(await readFile(join(dir,name))).toString('base64')
   }
   await storage.put(path,seal(files,key),{access:'private',addRandomSuffix:false,allowOverwrite:!!saved,...(saved?{ifMatch:prior?.etag||saved.blob.etag.replace(/^"|"$/g,'')}:{})})
  }
  for(const [k,v] of headers)res.setHeader(k,v)
  res.statusCode=response.statusCode
  res.end(payload)
 }catch(e){
  if(e instanceof BlobPreconditionFailedError)return fail(409,'Modification simultanée. Actualisez avant de réessayer.')
  console.error('ImmoVia storage',e.name,e.code||'')
  fail(e.status===413?413:503,e.status===413?e.message:'Service indisponible. Vérifiez l’historique avant de réessayer.')
 }finally{
  app?.close()
  if(dir)await rm(dir,{recursive:true,force:true})
 }
}
export default async function handler(req,res){return dispatch(req,res)}
