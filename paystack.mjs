// Vérification serveur uniquement. Cette fonction ne crée ni débit ni écriture comptable.
function failure(status,message){
  return Object.assign(new Error(message),{status})
}

async function payload(response){
  const limit=1024*1024
  const chunks=[]
  let length=0
  for await(const chunk of response.body){
    length+=chunk.byteLength
    if(length>limit)throw Error('Taille excessive')
    chunks.push(chunk)
  }
  // Les identifiants Paystack sont des entiers non signés sur 64 bits.
  return JSON.parse(Buffer.concat(chunks).toString('utf8'),(key,value,context)=>
    key==='id' && typeof value==='number' ? context.source : value)
}

export async function verifyPaystack({amount,reference},{
  secret=process.env.PAYSTACK_SECRET_KEY,
  production=process.env.NODE_ENV==='production',
  fetchImpl=globalThis.fetch
}={}){
  if(typeof reference!=='string'||!/^[a-zA-Z0-9.=-]{1,128}$/.test(reference)||reference==='.'||reference==='..')
    throw failure(422,'Référence de transaction Paystack invalide.')
  if(!Number.isSafeInteger(amount)||amount<=0||!Number.isSafeInteger(amount*100))
    throw failure(422,'Montant Paystack attendu en francs CFA entiers et positifs.')
  const domain=production?'live':'test'
  if(typeof secret!=='string'||!secret.startsWith('sk_'+domain+'_')||!/^sk_(test|live)_[a-zA-Z0-9_-]+$/.test(secret))
    throw failure(503,'Vérification Paystack indisponible pour cet environnement.')
  const signal=AbortSignal.timeout(8000)
  let response,result
  try{
    response=await fetchImpl('https://api.paystack.co/transaction/verify/'+encodeURIComponent(reference),{
      method:'GET',redirect:'error',signal,
      headers:{Authorization:'Bearer '+secret,Accept:'application/json'}
    })
    if(response.ok)result=await payload(response)
    else await response.body?.cancel()
  }catch(err){
    if(signal.aborted||err?.name==='TimeoutError'||err?.name==='AbortError')
      throw failure(504,'Délai de vérification Paystack dépassé. Vérifiez à nouveau avant de valider.')
    throw failure(502,'Réponse Paystack indisponible ou illisible.')
  }
  if([400,404].includes(response.status))throw failure(409,'Transaction Paystack introuvable. Vérifiez la référence.')
  if([401,403,429].includes(response.status))throw failure(503,'Vérification Paystack momentanément indisponible.')
  if(!response.ok||result?.status!==true||!result.data)
    throw failure(502,'Paystack n’a pas confirmé la vérification.')
  const tx=result.data
  if(tx.status!=='success')throw failure(409,'Paystack ne confirme pas le succès du paiement.')
  if(tx.domain!==domain)throw failure(409,'Environnement Paystack incohérent.')
  if(tx.reference!==reference)throw failure(409,'Référence Paystack différente de la référence saisie.')
  if(tx.currency!=='XOF')throw failure(409,'La transaction Paystack doit être en XOF.')
  // Paystack exige un facteur 100 même pour le XOF, qui ne comporte pas de centimes.
  if(tx.amount!==amount*100)throw failure(409,'Le montant Paystack diffère du montant saisi.')
  const paidAt=tx.paid_at??tx.paidAt
  if(typeof tx.id!=='string'||!/^[1-9]\d{0,19}$/.test(tx.id)||BigInt(tx.id)>18446744073709551615n||
    typeof paidAt!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(paidAt)||
    !Number.isFinite(Date.parse(paidAt)))
    throw failure(502,'Identifiant ou date de transaction Paystack invalide.')
  return {provider:'Paystack',reference,amount,currency:'XOF',status:'success',transactionId:tx.id,paidAt:new Date(paidAt).toISOString(),domain}
}
