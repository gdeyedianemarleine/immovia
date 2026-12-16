import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {createAuth} from './auth.mjs'

function decodeBase32(value){
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const bits=[...value].map(char=>alphabet.indexOf(char).toString(2).padStart(5,'0')).join('')
  return Buffer.from(bits.match(/.{8}/g).map(byte=>parseInt(byte,2)))
}
function otpFor(secret){
  const counter=Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)))
  const digest=createHmac('sha1',decodeBase32(secret)).update(counter).digest()
  return String((digest.readUInt32BE(digest[19]&15)&0x7fffffff)%1000000).padStart(6,'0')
}

test('impose la MFA au Super Admin avant toute donnée ou route privilégiée',async()=>{
  const auth=await createAuth({path:':memory:',production:false,agencyName:'Agence de test'})
  const response={headers:{},setHeader(name,value){this.headers[name]=value}}
  try{
    const user=await auth.handle({
      method:'POST',headers:{},socket:{remoteAddress:'127.0.0.1'}
    },response,'/api/auth/login',{
      login:'admin',code:'IMMO-DEMO-2026',password:'ImmoVia!2026',otp:''
    })
    const cookie=response.headers['Set-Cookie'].split(';')[0]
    const request={method:'GET',headers:{cookie},socket:{remoteAddress:'127.0.0.1'}}
    assert.equal(user.user.role,'superadmin')
    assert.deepEqual(await auth.handle(request,response,'/api/auth/mfa/status'),{enabled:false,available:true})
    await assert.rejects(
      auth.handle(request,response,'/api/admin/overview'),
      error=>error.status===403&&/double authentification/i.test(error.message)
    )
    assert.equal(auth.mfaEnabled(user.user.id),false)

    const setup=await auth.handle({...request,method:'POST'},response,'/api/auth/mfa/start',{password:'ImmoVia!2026'})
    const enabled=await auth.handle({...request,method:'POST'},response,'/api/auth/mfa/enable',{otp:otpFor(setup.secret)})
    assert.equal(enabled.enabled,true)
    assert.equal(auth.mfaEnabled(user.user.id),true)
    assert.equal((await auth.handle(request,response,'/api/admin/overview')).users[0].role,'superadmin')
    await assert.rejects(
      auth.handle({...request,method:'POST'},response,'/api/auth/mfa/disable',{password:'ImmoVia!2026',otp:'000000'}),
      error=>error.status===403&&/obligatoire/i.test(error.message)
    )
  }finally{
    auth.close()
  }
})
