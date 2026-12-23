import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const src=readFileSync('worker/web/calls.js','utf8')
const scope={Uint8Array,DataView}
runInNewContext(src.slice(src.indexOf('function motionBatch'),src.indexOf('function playMotion')),scope)
for(let count=2;count<=5;count++){
 const size=Math.floor(35988/count)
 const frames=Array.from({length:count},(_,i)=>{
  const j=new Uint8Array(size).fill(i)
  j.set([255,216]);return j
 })
 const packed=scope.motionBatch(frames)
 assert.ok(packed.length<=36000)
 assert.ok(Math.ceil((packed.length+19200+4+28)/3)*4<=76000)
 const decoded=scope.motionFrames(packed)
 assert.equal(decoded.length,count)
 decoded.forEach((v,i)=>assert.deepEqual(v,frames[i]))
 for(const cut of [1,2,3,5,packed.length-1])assert.equal(scope.motionFrames(packed.slice(0,cut)).length,0)
 packed[1]=7
 assert.equal(scope.motionFrames(packed).length,0)
}
console.log('PASS motion batch round trip, limits, malformed input and audio reservation')
runInNewContext(src.slice(src.indexOf('function moviePacket'),src.indexOf('function startMovie')),scope)
const key=new Uint8Array([0,0,0,157,1,42,128,2,104,1])
const delta=new Uint8Array([1,0,0])
const sample=scope.moviePacket([key,...Array(8).fill(delta)])
assert.equal(scope.splitMovie(sample).length,9)
assert.equal(scope.moviePacket([delta]),undefined)
assert.equal(scope.moviePacket([key,new Uint8Array(36000)]),undefined)
for(let i=0;i<sample.length;i++)assert.equal(scope.splitMovie(sample.slice(0,i)).length,0)
sample[11]=6
assert.equal(scope.splitMovie(sample).length,0)
console.log('PASS VP8 packet bounds, keyframe, truncation and oversized dimensions')
for(const [w,h] of [[1280,720],[720,1280],[1281,720],[720,1281],[1280,721],[900,900]]){
 const data=key.slice(),view=new DataView(data.buffer)
 view.setUint16(6,w,true);view.setUint16(8,h,true)
 const packet=scope.moviePacket([data,delta])
 assert.equal(scope.splitMovie(packet,false).length,0)
 assert.equal(scope.splitMovie(packet,true).length,w*h===921600?2:0)
}
scope.vpOptions={width:640,height:360}
scope.hdOptions={width:1280,height:720}
for(const [w,h,hd,x,y] of [[1280,720,true,1280,720],[720,1280,true,720,1280],[1920,1080,true,1280,720],[1280,720,false,640,360],[320,240,true,320,240],[640,480,true,640,480]]){
 const profile=scope.cameraProfile(w,h,hd)
 assert.deepEqual([profile.width,profile.height],[x,y])
}
console.log('PASS negotiated HD, portrait, older peers, no upscaling and dimension limits')

// Exercise the actual worklet with one second of synthetic microphone input.
for(const rate of [44100,48000]){
 let Processor
 const blocks=[]
 runInNewContext(readFileSync('worker/web/audio.js','utf8'),{
  sampleRate:rate,AudioWorkletProcessor:class{port={postMessage:x=>blocks.push(x)}},
  registerProcessor:(name,ctor)=>{assert.equal(name,'call-pcm');Processor=ctor}
 })
 const capture=new Processor()
 for(let i=0;i<rate;i+=128)capture.process([[new Float32Array(Math.min(128,rate-i)).fill(.5)]])
 assert.equal(blocks.length,50)
 assert(blocks.every(x=>x.length===320&&x.every(sample=>sample===16384)))
 console.log('PASS',rate,'Hz input, 50 blocks of 20 ms, 16000 output samples')
}

const tuning={}
runInNewContext(src.slice(src.indexOf('function videoPlan'),src.indexOf('function watchBandwidth')),tuning)
const {videoPlan,bandwidthStep}=tuning
assert(videoPlan(60,0).maxBitrate>videoPlan(30,0).maxBitrate)
// A healthy 5 Mbps loopback previously collapsed to level 3 within 7.5 s.
for(const [rate,expected] of [[5116000,0],[0,1],[120000,3]]){
 let level=0,good=0
 for(let i=0;i<8;i++)[level,good]=bandwidthStep(level,good,rate,0,.03,'bandwidth',videoPlan(60,level).maxBitrate)
 assert.equal(level,expected)
}
for(const fps of [24,30,60]){
 for(let level=0;level<4;level++){
  const plan=videoPlan(fps,level)
  assert.equal(plan.maxFramerate,Math.min(fps,[60,30,24,15][level]))
  for(const stress of [[0,.10,.05,'none'],[0,0,.5,'none'],[0,0,.05,'cpu'],[plan.maxBitrate*.4,0,.02,'none']]){
   const [next]=bandwidthStep(level,0,...stress,plan.maxBitrate)
   assert.equal(next,Math.min(3,level+1))
   assert(videoPlan(fps,next).scaleResolutionDownBy>=plan.scaleResolutionDownBy)
  }
  let step=level,n=0
  for(let i=0;i<3;i++) [step,n]=bandwidthStep(step,n,9000000,0,.03,'none',plan.maxBitrate)
  assert.equal(step,Math.max(0,level-1))
 }
}
console.log('PASS adaptive camera budget, CPU pressure, link loss, delay and recovery thresholds')
