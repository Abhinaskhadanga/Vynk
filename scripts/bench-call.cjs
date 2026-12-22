// Called by the two-peer test. Only media exchanges have an added link delay.
// Feed hardware-independent test video via Chromium's built-in 60 fps candidate camera.
module.exports=async function benchmark(page,other){
 const assert=require('node:assert/strict')
 for(const p of [page,other])await p.evaluate(()=>{
  const frame=receivedFrame,request=window.fetch
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
  const meter=window.vMeter={render:[],latency:[],rtt:[],ms:0,mbps:40}
  receivedFrame=(...args)=>{meter.render.push(Date.now());return frame(...args)}
  window.fetch=async(url,init)=>{
   if(url!=='/api/media')return request(url,init)
   const t=performance.now()
   await delay(meter.ms/2+init.body.length/(125*meter.mbps))
   const response=await request(url,init)
   await delay(meter.ms/2+Number(response.headers.get('content-length')||0)/(125*meter.mbps))
   meter.rtt.push({t:Date.now(),value:performance.now()-t})
   return response
  }
 })
 for(const [profile,ms,mbps] of [['wifi',20,40],['mobile',120,8]]){
  for(const p of [page,other])await p.evaluate(([ms,mbps])=>Object.assign(vMeter,{ms,mbps})&&true,[ms,mbps])
  await page.waitForTimeout(2300)
  const [a,b]=await Promise.all([page,other].map(p=>p.evaluate(async()=>{
   const track=call.stream.getVideoTracks()[0]
   const local=$('localVideo')
   const start=Date.now(),before=local.getVideoPlaybackQuality().totalVideoFrames
   await new Promise(resolve=>setTimeout(resolve,8000))
   const counts=Array.from({length:8},(_,i)=>vMeter.render.filter(t=>t>=start+1000*i&&t<start+1000*(i+1)).length)
   const ms=vMeter.rtt.filter(x=>x.t>=start).map(x=>x.value).sort((a,b)=>a-b)
   return {counts,source:Math.round((local.getVideoPlaybackQuality().totalVideoFrames-before)*8000/(Date.now()-start)),camera:track.getSettings().frameRate,codec:call.senderMovie?'VP8':'JPEG',rtt:ms.map(Math.round),audio:call.stream.getAudioTracks()[0].readyState}
  })))
  const counts=a.counts.concat(b.counts),total=counts.reduce((s,v)=>s+v,0),source=a.source+b.source
  const rtt=a.rtt.concat(b.rtt).sort((x,y)=>x-y)
  console.log(JSON.stringify({profile,ms,mbps,codec:a.codec,camera:a.camera,min:Math.min(...counts),avg:total/16,max:Math.max(...counts),source,received:total,frameShortfallPct:source?Math.round((1-total/source)*1000)/10:null,medianExchangeMs:rtt[Math.floor(rtt.length*.5)],p95ExchangeMs:rtt[Math.floor(rtt.length*.95)],counts}))
  assert.equal(a.audio,'live');assert.equal(b.audio,'live');assert(total>0&&rtt.length)
 }
}
