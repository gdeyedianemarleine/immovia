import test from 'node:test'
import assert from 'node:assert/strict'
import {verifyPaystack} from './paystack.mjs'

const secret='sk_test_unit_test_secret'
const input={amount:1000,reference:'rent-2026.12-1'}
const transaction={
  status:'success',
  domain:'test',
  reference:input.reference,
  currency:'XOF',
  amount:100000,
  id:'12345678901234567890',
  paid_at:'2026-12-15T12:30:00.000Z'
}
const response=(data,status=200)=>new Response(JSON.stringify(data),{
  status,
  headers:{'content-type':'application/json'}
})
const payload=data=>({status:true,data:{...transaction,...data}})
const verify=(data=transaction,options={})=>verifyPaystack(input,{
  secret,
  production:false,
  fetchImpl:async()=>response(payload(data)),
  ...options
})

test('confirme un paiement XOF vérifié et conserve le grand identifiant',async()=>{
  const result=await verify()
  assert.equal(result.provider,'Paystack')
  assert.equal(result.amount,1000)
  assert.equal(result.currency,'XOF')
  assert.equal(result.transactionId,transaction.id)
  assert.equal(result.paidAt,'2026-12-15T12:30:00.000Z')
})

test('rejette les références malformées sans appeler Paystack',async()=>{
  let called=false
  await assert.rejects(verifyPaystack({...input,reference:'../secret'},{
    secret,production:false,fetchImpl:async()=>{called=true;return response(payload({}))}
  }),{status:422})
  assert.equal(called,false)
})

test('rejette les montants non positifs, décimaux ou non représentables',async()=>{
  for(const amount of [0,-1,1.5,Number.MAX_SAFE_INTEGER]){
    await assert.rejects(verifyPaystack({...input,amount},{
      secret,production:false,fetchImpl:async()=>response(payload({}))
    }),{status:422})
  }
})

test('échoue en mode fermé si la clé ne correspond pas à l’environnement',async()=>{
  await assert.rejects(verifyPaystack(input,{
    secret:'sk_live_unit_test_secret',production:false,
    fetchImpl:async()=>response(payload({}))
  }),{status:503})
})

test('refuse une devise, un montant, un domaine ou une référence incohérents',async t=>{
  for(const [name,override] of [
    ['devise',{currency:'USD'}],
    ['montant',{amount:99900}],
    ['domaine',{domain:'live'}],
    ['référence',{reference:'another-payment'}]
  ]){
    await t.test(name,async()=>assert.rejects(verify(override),{status:409}))
  }
})

test('refuse une réponse non confirmée et les erreurs réseau sans créer de paiement',async t=>{
  await t.test('statut échoué',async()=>assert.rejects(verify({status:'failed'}),{status:409}))
  await t.test('réseau indisponible',async()=>assert.rejects(verify(transaction,{
    fetchImpl:async()=>{throw Error('network unavailable')}
  }),{status:502}))
})
