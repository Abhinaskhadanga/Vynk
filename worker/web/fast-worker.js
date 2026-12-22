// crypto-client.js is prepended by the release build. No cache keys leave this origin.
'use strict'
const utf8=new TextEncoder()
const dbReady=new Promise((ok,no)=>{
 const r=indexedDB.open('vynk-launch-v1',1)
 r.onupgradeneeded=()=>r.result.createObjectStore('preview')
 r.onsuccess=()=>ok(r.result)
 r.onerror=r.onblocked=()=>no(Error('Cache unavailable'))
})
dbReady.catch(()=>{})
async function access(op,write=false){
 const db=await dbReady
 return new Promise((ok,no)=>{
  const tx=db.transaction('preview',write?'readwrite':'readonly'),store=tx.objectStore('preview')
  const req=op(store)
  tx.oncomplete=()=>ok(req?.result)
  tx.onabort=()=>no(tx.error)
 })
}
let serial=Promise.resolve()
async function cache({op,tag,data}){
 if(!tag)return null
 if(op==='erase')return access(store=>store.delete(tag),true)
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf8.encode(tag)},key,utf8.encode(JSON.stringify(data)))
 await access(store=>{store.clear();return store.put({iv,key,bytes},tag)},true)
}
onmessage=async({data:m})=>{
 const {id}=m
 try{
  let value
  if(m.op==='open')value=await CCrypto.open(m.body,m.identity,m.cid)
  else if(m.op==='state'){
   // Same-origin, read-only sync. Mutations still use the foreground account guard.
   const path=new URL(m.path,self.location.origin)
   if(path.origin!==self.location.origin||path.pathname!=='/api/state')throw Error('Unknown request')
   const r=await fetch(path,{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(12000)})
   value={status:r.status,body:await r.json()}
  }else{
   serial=serial.catch(()=>{}).then(()=>cache(m))
   value=await serial
  }
  postMessage({id,value})
 }catch{postMessage({id,failed:true})}
}
