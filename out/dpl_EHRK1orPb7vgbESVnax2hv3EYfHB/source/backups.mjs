const prefix='immovia/backups/'
const dayPattern=/^\d{4}-\d{2}-\d{2}$/
const dayMs=24*60*60*1000

function validDay(value){
  if(typeof value!=='string'||!dayPattern.test(value))throw new TypeError('Date de sauvegarde invalide.')
  const parsed=new Date(`${value}T00:00:00.000Z`)
  if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==value)
    throw new TypeError('Date de sauvegarde invalide.')
  return parsed
}

export function snapshotPathForDate(day){
  validDay(day)
  return `${prefix}${day}.bin`
}

export async function pruneExpiredSnapshots(storage,day,retentionDays=30){
  const current=validDay(day)
  if(!Number.isSafeInteger(retentionDays)||retentionDays<1||retentionDays>365)
    throw new RangeError('Durée de conservation invalide.')
  const cutoff=new Date(current.getTime()-(retentionDays-1)*dayMs).toISOString().slice(0,10)
  let cursor
  let removed=0
  do{
    const page=await storage.list({prefix,limit:1000,...(cursor?{cursor}:{})})
    if(!page||!Array.isArray(page.blobs))throw new Error('Liste de sauvegardes invalide.')
    for(const blob of page.blobs){
      const match=typeof blob.pathname==='string'&&blob.pathname.match(/^immovia\/backups\/(\d{4}-\d{2}-\d{2})\.bin$/)
      if(match&&match[1]<cutoff){
        await storage.del(blob.pathname)
        removed++
      }
    }
    if(!page.hasMore)break
    if(typeof page.cursor!=='string'||!page.cursor||page.cursor===cursor)
      throw new Error('Pagination des sauvegardes invalide.')
    cursor=page.cursor
  }while(true)
  return removed
}
