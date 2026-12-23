'use strict'
// MI-GAN, Picsart AI Research (MIT). Download fixed assets only. No user data in requests.
const runtime='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/'
const modelURL='https://huggingface.co/andraniksargsyan/migan/resolve/406830d0fa60666da0071c342ad2fbc8f30c5c64/migan.onnx'
async function asset(url,digest){
 let cached
 try{cached=await self.caches.open('vynk-fill-v1')}catch{}
 const label=url===modelURL?'photo model':'editor'
 const size=url===modelURL?29546882:url.endsWith('.wasm')?11210254:0
 async function verified(bytes){
  if(size&&bytes.length!==size)return false
  const sum=new Uint8Array(await crypto.subtle.digest(/^[a-f0-9]{64}$/.test(digest)?'SHA-256':'SHA-384',bytes))
  return (sum.length===32?Array.from(sum,b=>b.toString(16).padStart(2,'0')).join(''):btoa(String.fromCharCode(...sum)))===digest
 }
 if(cached){
  try{
   const hit=await cached.match(url)
   if(hit){
    const bytes=new Uint8Array(await hit.arrayBuffer())
    if(await verified(bytes))return bytes
    await cached.delete(url)
   }
  }catch{}
 }
 let bytes
 try{
  const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'})
  if(!r.ok)throw Error()
  if(size&&r.body?.getReader){
   const reader=r.body.getReader()
   bytes=new Uint8Array(size)
   let offset=0,last=-1
   for(;;){
    const {done,value}=await reader.read()
    if(done)break
    bytes.set(value,offset);offset+=value.length
    const percent=Math.floor(100*offset/size)
    if(percent!==last){postMessage({progress:'Downloading '+label+' · '+percent+'%'});last=percent}
   }
   if(offset!==size)throw Error()
  }else bytes=new Uint8Array(await r.arrayBuffer())
 }catch{throw Error('Download interrupted. Check your connection and retry.')}
 if(!await verified(bytes))throw Error('Download did not pass verification. Retry on a trusted network.')
 try{if(cached)await cached.put(url,new Response(bytes))}catch{}
 return bytes
}
self.onmessage=async({data:{pixels,mask}})=>{
 try{
  if(pixels.length!==512*512*4||mask.length!==512*512)throw Error('Invalid selection.')
  postMessage({progress:'Loading the editor…'})
  const js=async(name,digest)=>URL.createObjectURL(new Blob([await asset(runtime+name,digest)],{type:'text/javascript'}))
  importScripts(await js('ort.wasm.min.js','epp8GDQUoLKx5qHa6SoDHKv7fSHILsEYk4uEsHdPRBztXEIVWCe/lhhrQJUBMZcf'))
  ort.env.wasm.numThreads=1;ort.env.wasm.initTimeout=20000
  ort.env.wasm.wasmPaths={wasm:runtime+'ort-wasm-simd-threaded.wasm',mjs:await js('ort-wasm-simd-threaded.mjs','LXMGGJ76ujT3yGw+OWQZVB6vBmJ7lqTO957Fh6ov3385aw3EncleBNFfYFAl3vXW')}
  ort.env.wasm.wasmPaths.wasm=URL.createObjectURL(new Blob([await asset(runtime+'ort-wasm-simd-threaded.wasm','Eu/XUdOA62yl+TueG792KtrQlAGAMW3g10sY4G3LBYyYZUtM126Z4Gr3ljTlXUGG')],{type:'application/wasm'}))
  const model=await asset(modelURL,'593eba0b7e04730f1b61c0a3cbca68d97d8d6a7ff5c6a44a7b9d7fcd880fc5ae')
  postMessage({progress:'Generating new pixels on this device…'})
  const session=await ort.InferenceSession.create(model,{executionProviders:['wasm'],enableCpuMemArena:false,enableMemPattern:false})
  const n=mask.length,rgb=new Uint8Array(n*3)
  for(let i=0;i<n;i++)for(let c=0;c<3;c++)rgb[c*n+i]=pixels[i*4+c]
  const result=await session.run({image:new ort.Tensor('uint8',rgb,[1,3,512,512]),mask:new ort.Tensor('uint8',mask,[1,1,512,512])})
  const out=result.result.data
  if(out.length!==rgb.length)throw Error('Incorrect editor result.')
  for(let i=0;i<n;i++)for(let c=0;c<3;c++)pixels[4*i+c]=out[c*n+i]
  await session.release()
  postMessage({pixels},[pixels.buffer])
 }catch(err){postMessage({error:/^Download /.test(err?.message)?err.message:'Could not run the model. Close other apps and check Android System WebView.'})}
}
