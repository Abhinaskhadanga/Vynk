'use strict'
self.onmessage=async e=>{
 try{
  const r=await fetch('https://cdn.jsdelivr.net/npm/vosk-browser@0.0.8/dist/vosk.js',{credentials:'omit',integrity:'sha384-nqyY8clHf93uBYFkgkACShMTuvE3U57yXSJaf0Ws+XgzcoUe6OB/1BiOfHqKOWeg'})
  if(!r.ok)throw Error('Speech engine unavailable.')
  const url=URL.createObjectURL(await r.blob())
  try{importScripts(url)}finally{URL.revokeObjectURL(url)}
  const model=await Vosk.createModel('https://ccoreilly.github.io/vosk-browser/models/vosk-model-small-en-us-0.15.tar.gz',-1)
  postMessage({progress:true})
  const text=await recognize(model,e.data)
  model.terminate()
  postMessage({text})
 }catch(error){postMessage({error:'Unable to load the English speech model or recognize this recording. Check your network and available storage.'})}
}
function recognize(model,samples){
 const rec=new model.KaldiRecognizer(16000)
 return new Promise((resolve,reject)=>{
  const words=[];let offset=0,final=false
  const next=()=>{
   if(offset>=samples.length){final=true;rec.retrieveFinalResult();return}
   rec.acceptWaveformFloat(samples.slice(offset,offset+16000),16000);offset+=16000
  }
  rec.on('partialresult',()=>next())
  rec.on('result',x=>{
   if(x.result?.text)words.push(x.result.text)
   if(final)resolve(words.join(' '));else next()
  })
  rec.on('error',()=>reject(Error('Audio could not be transcribed.')))
  next()
 })
}
