import test from 'node:test'
import assert from 'node:assert/strict'
import {pruneExpiredSnapshots,snapshotPathForDate} from './backups.mjs'

function store(paths){
  const deleted=[]
  const pages=[{blobs:paths.map(pathname=>({pathname})),hasMore:false}]
  return {
    deleted,
    list:async()=>pages.shift()||{blobs:[],hasMore:false},
    del:async pathname=>deleted.push(pathname)
  }
}

test('nomme une sauvegarde avec une date UTC stricte',()=>{
  assert.equal(snapshotPathForDate('2026-12-16'),'immovia/backups/2026-12-16.bin')
  assert.throws(()=>snapshotPathForDate('2026-02-30'),/invalide/)
  assert.throws(()=>snapshotPathForDate('../2026-12-16'),/invalide/)
})

test('conserve les 30 dates quotidiennes et purge uniquement les plus anciennes',async()=>{
  const storage=store([
    'immovia/backups/2026-11-16.bin',
    'immovia/backups/2026-11-17.bin',
    'immovia/backups/2026-12-16.bin',
    'immovia/backups/not-a-date.bin',
    'immovia/other.bin'
  ])
  const removed=await pruneExpiredSnapshots(storage,'2026-12-16',30)
  assert.equal(removed,1)
  assert.deepEqual(storage.deleted,['immovia/backups/2026-11-16.bin'])
})

test('parcourt les pages avant de terminer la purge',async()=>{
  const requests=[]
  const deleted=[]
  const storage={
    list:async options=>{
      requests.push(options)
      return requests.length===1
        ?{blobs:[{pathname:'immovia/backups/2026-01-01.bin'}],cursor:'page-2',hasMore:true}
        :{blobs:[{pathname:'immovia/backups/2026-01-02.bin'}],hasMore:false}
    },
    del:async pathname=>deleted.push(pathname)
  }
  const removed=await pruneExpiredSnapshots(storage,'2026-12-16',30)
  assert.equal(removed,2)
  assert.equal(requests[1].cursor,'page-2')
  assert.equal(deleted.length,2)
})

test('rejette les dates et politiques de rétention invalides',async()=>{
  const storage=store([])
  await assert.rejects(pruneExpiredSnapshots(storage,'2026-02-30'),/invalide/)
  await assert.rejects(pruneExpiredSnapshots(storage,'2026-12-16',0),/invalide/)
  await assert.rejects(pruneExpiredSnapshots(storage,'2026-12-16',366),/invalide/)
})
