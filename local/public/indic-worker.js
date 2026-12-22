'use strict'
// AI4Bharat IndicConformer CTC, trysem ONNX export, CC BY 4.0.
// All feature extraction and inference happen here. No message data goes into requests.
const hindi='https://huggingface.co/trysem/indicconformer-120m-onnx/resolve/2ac405dd8149db2f0fe3ee5354163e85a15f09af/'
const odia='https://huggingface.co/sachinmallick/openflow-odia-asr-int8/resolve/eee9033d4c4b4b3a7548b1ac70671ce5126707b0/'
const runtime='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/'
const hashes={
 hi:'fb362cae38fd183546d92a614bab2dcb6098702d53efb8e2f6fe850cda43e0d1',
 or:'c6a4a6cae413ca50f679b325fafd7cbb9347952505230f4f0d8b6ea3c5adcc2e',
 vocab:'69fb197067f139f7961e70fed986274f366c7d1c26f777aada635f6237b75d43'
}
async function asset(url,digest){
 const cached=await caches.open('cc-speech-v1').catch(()=>null)
 let r=await cached?.match(url)
 const fresh=!r
 if(!r)r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer'})
 if(!r.ok)throw Error('Language download failed. Check Wi-Fi or try again later.')
 const size=url.includes('/or/')?197021597:493060285
 let bytes
 if(url.endsWith('.onnx')){
  const reader=r.body.getReader()
  bytes=new Uint8Array(size)
  let pos=0,shown=-1
  for(;;){
   const {value,done}=await reader.read()
   if(done)break
   bytes.set(value,pos);pos+=value.length
   const pct=Math.floor(pos*100/size)
   if(shown!==pct){postMessage({progress:(fresh?'Downloading':'Loading')+' language model · '+pct+'%'});shown=pct}
  }
  if(pos!==size)throw Error('Incomplete model download.')
 }else bytes=new Uint8Array(await r.arrayBuffer())
 const sum=new Uint8Array(await crypto.subtle.digest(digest.length===64&&/^[a-f0-9]+$/.test(digest)?'SHA-256':'SHA-384',bytes))
 const actual=sum.length===32?Array.from(sum,b=>b.toString(16).padStart(2,'0')).join(''):btoa(String.fromCharCode(...sum))
 if(actual!==digest){await cached?.delete(url);throw Error('Language file failed verification.')}
 if(fresh&&cached)await cached.put(url,new Response(bytes)).catch(()=>{})
 return bytes
}
function features(x){
 const n=Math.floor(x.length/160)+1,out=new Float32Array(80*n)
 const hz=m=>m<15?m*200/3:1000*Math.exp((m-15)*Math.log(6.4)/27)
 const edges=Array.from({length:82},(_,i)=>hz(i*(15+27*Math.log(8)/Math.log(6.4))/81))
 const filters=Array.from({length:80},(_,i)=>{
  const [a,b,c]=edges.slice(i,i+3),f=[]
  for(let j=0;j<=256;j++){
   const h=j*16000/512,w=Math.min((h-a)/(b-a),(c-h)/(c-b))
   if(w>0)f.push([j,2*w/(c-a)])
  }
  return f
 })
 const re=new Float64Array(512),im=new Float64Array(512),window=new Float64Array(400)
 for(let j=0;j<400;j++)window[j]=.5-.5*Math.cos(2*Math.PI*j/400)
 const rev=Array.from({length:512},(_,i)=>parseInt(i.toString(2).padStart(9,'0').split('').reverse().join(''),2))
 for(let t=0;t<n;t++){
  re.fill(0);im.fill(0)
  for(let j=0;j<400;j++){
   const k=t*160+j-200
   if(k>=0&&k<x.length)re[rev[j+56]]=(x[k]-.97*(x[k-1]||0))*window[j]
  }
  for(let len=2;len<=512;len*=2){
   const a=Math.cos(2*Math.PI/len),b=-Math.sin(2*Math.PI/len)
   for(let i=0;i<512;i+=len){
    let u=1,v=0
    for(let j=i;j<i+len/2;j++){
     const k=j+len/2,p=re[k]*u-im[k]*v,q=im[k]*u+re[k]*v
     re[k]=re[j]-p;im[k]=im[j]-q;re[j]+=p;im[j]+=q
     const next=u*a-v*b;v=u*b+v*a;u=next
    }
   }
  }
  for(let i=0;i<=256;i++)re[i]=re[i]*re[i]+im[i]*im[i]
  for(let i=0;i<80;i++){
   let sum=2**-24
   for(const [k,w] of filters[i])sum+=w*re[k]
   out[i*n+t]=Math.log(sum)
  }
 }
 for(let i=0;i<80;i++){
  const row=out.subarray(i*n,i*n+n)
  let mean=0,sq=0
  for(const y of row)mean+=y/n
  for(const y of row)sq+=(y-mean)**2
  const scale=Math.sqrt(sq/Math.max(n-1,1))+1e-5
  for(let j=0;j<n;j++)row[j]=(row[j]-mean)/scale
 }
 return {n,out}
}
function decode(tensor,vocab){
 const stride=tensor.dims.at(-1),scores=tensor.data
 let last=-1,s=''
 for(let i=0;i<scores.length;i+=stride){
  let best=0
  for(let j=1;j<stride;j++)if(scores[i+j]>scores[i+best])best=j
  if(best!==last&&best>0&&best<vocab.length)s+=vocab[best]
  last=best
 }
 return s.replaceAll('▁',' ').trim()
}
self.onmessage=async({data:{samples,language}})=>{
 if(!['hi','or'].includes(language))return
 try{
  const js=async(name,digest)=>URL.createObjectURL(new Blob([await asset(runtime+name,digest)],{type:'text/javascript'}))
  importScripts(await js('ort.wasm.min.js','epp8GDQUoLKx5qHa6SoDHKv7fSHILsEYk4uEsHdPRBztXEIVWCe/lhhrQJUBMZcf'))
  ort.env.wasm.numThreads=1;ort.env.wasm.initTimeout=20000
  ort.env.wasm.wasmPaths={wasm:runtime+'ort-wasm-simd-threaded.wasm',mjs:await js('ort-wasm-simd-threaded.mjs','LXMGGJ76ujT3yGw+OWQZVB6vBmJ7lqTO957Fh6ov3385aw3EncleBNFfYFAl3vXW')}
  ort.env.wasm.wasmPaths.wasm=URL.createObjectURL(new Blob([await asset(runtime+'ort-wasm-simd-threaded.wasm','Eu/XUdOA62yl+TueG792KtrQlAGAMW3g10sY4G3LBYyYZUtM126Z4Gr3ljTlXUGG')],{type:'application/wasm'}))
  const base=language==='or'?odia:hindi
  const vocab=JSON.parse(new TextDecoder().decode(await asset(base+language+'/vocab.json',hashes.vocab)))
  let model=await asset(base+language+'/model.onnx',hashes[language])
  postMessage({progress:'Starting on-device recognition…'})
  const session=await ort.InferenceSession.create(model,{executionProviders:['wasm'],graphOptimizationLevel:'disabled',enableCpuMemArena:false,enableMemPattern:false})
  model=null
  const lines=[]
  for(let pos=0;pos<samples.length;){
   let end=Math.min(samples.length,pos+16*16000)
   if(end<samples.length){
    let quiet=Infinity
    for(let j=end-48000;j<pos+16*16000;j+=800){
     let energy=0
     for(let k=j;k<j+800;k++)energy+=samples[k]**2
     if(energy<quiet){quiet=energy;end=j+400}
    }
   }
   postMessage({progress:'Transcribing on this device · '+Math.round(pos/samples.length*100)+'%'})
   const {n,out}=features(samples.subarray(pos,end))
   const result=await session.run({audio_signal:new ort.Tensor('float32',out,[1,80,n]),length:new ort.Tensor('int64',BigInt64Array.of(BigInt(n)),[1])})
   lines.push(decode(result[session.outputNames[0]],vocab))
   pos=end
  }
  await session.release()
  postMessage({text:lines.join(' ').trim()})
 }catch(e){postMessage({error:String(e.message||e).slice(0,180)})}
}
