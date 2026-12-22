// Only served by the loopback QA adapter. Uses actual signaling and media APIs.
const side=location.pathname.split('/').pop(),rawFetch=window.fetch
window.fetch=(path,opts={})=>rawFetch(path,{...opts,headers:{...opts.headers,'X-QA':side}})
window.encodeStats=[0,0]
if(window.VideoEncoder){
 const Encoder=VideoEncoder
 window.VideoEncoder=class extends Encoder{
  constructor(init){super({...init,output:(chunk,meta)=>{encodeStats[1]++;init.output(chunk,meta)}})}
  encode(frame,opts){encodeStats[0]++;super.encode(frame,opts)}
 }
}
let sourceAudio,sourceTone,testMode,paint,seenAudio=0,seenVideo=0
const nativeMedia=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
navigator.mediaDevices.getUserMedia=async options=>{
 const dest=sourceAudio.createMediaStreamDestination()
 sourceTone=sourceAudio.createOscillator();sourceTone.frequency.value=side==='a'?440:660
 const gain=sourceAudio.createGain();gain.gain.value=.025;sourceTone.connect(gain).connect(dest);sourceTone.start()
 if(options.video&&window.useFixture){
  const stream=await nativeMedia({video:options.video})
  dest.stream.addTrack(stream.getVideoTracks()[0])
 }else if(options.video){
  const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  let marker=0;ctx.scale(4,3);paint=setInterval(()=>{ctx.fillStyle=side==='a'?'#086':'#529';ctx.fillRect(0,0,320,240);ctx.fillStyle='#fff';ctx.font='32px sans-serif';ctx.fillText(side+' '+Date.now()%100000,40,80);ctx.fillRect(Date.now()/8%300,140,15,45)
   marker++
   for(let i=0;i<8;i++){ctx.fillStyle=marker&(1<<i)?'#fff':'#000';ctx.fillRect(i*20,0,20,20)}
  },33)
  dest.stream.addTrack(canvas.captureStream(60).getVideoTracks()[0])
 }
 return dest.stream
}
window.addEventListener('load',async()=>{
 const me=await api('state')
 await sync()
 await openChat(me.chats[0].id)
 window.pictures=[];window.batches=[]
 if(typeof drawMovie==='function'){
  const render=drawMovie
  drawMovie=(c,frame)=>{
   render(c,frame)
   if(window.quick){
    const rect={x:0,y:10,width:movie.width,height:2},buf=new Uint8Array(frame.allocationSize({rect}))
    const stamp=performance.now(),w=movie.width,h=movie.height
    frame.copyTo(buf,{rect}).then(layout=>{
     let marker=0
     for(let i=0;i<8;i++)if(buf[layout[0].offset+Math.floor((i+.5)*w/16)]>128)marker|=1<<i
     pictures.push([stamp,w,h,marker])
    })
    return
   }
   const row=movieCtx.getImageData(0,10,movie.width,1).data
   let marker=0
   for(let i=0;i<8;i++)if(row[4*Math.floor((i+.5)*movie.width/16)]>128)marker|=1<<i
   pictures.push([performance.now(),movie.width,movie.height,marker])
  }
 }
 relayScreen.addEventListener('load',()=>pictures.push([performance.now(),relayScreen.naturalWidth,relayScreen.naturalHeight]))
 window.qaReady=true
 const display=displayPacket
 displayPacket=(c,buffer)=>{
  const {pcm,image}=decodeFrame(buffer)
  if(image.length)batches.push(image[0]===86?image[1]:0)
  if(pcm.some(x=>Math.abs(x)>10))seenAudio++
  if(image.length>30)seenVideo++
  display(c,buffer)
 }
})
window.prepare=mode=>{
 testMode=mode;if(!window.verifyHTTPS)relayPreference=()=>testMode
 sourceAudio=new AudioContext();sourceAudio.resume();seenAudio=seenVideo=0
}
window.canAnswer=()=>!!call?.incoming
window.dial=kind=>startCall(kind)
window.answerTest=()=>$('acceptCall').onclick()
window.measure=async()=>{
 let audio=seenAudio,video=seenVideo
 if(call&&!call.relay&&call.pc){
  const stats=await call.pc.getStats()
  stats.forEach(x=>{if(x.type==='inbound-rtp'){
   if(x.kind==='audio'&&x.totalAudioEnergy>0)audio=x.packetsReceived
   if(x.kind==='video')video=x.framesDecoded
  }})
 }
 return {ice:call?.pc?.iceConnectionState,negotiated:!!call?.pc?.remoteDescription,path:call?.relay?'compat':call?.pc?.connectionState==='connected'?'direct':'waiting',audio,video}
}
window.finish=async()=>{
 if(call)await $('endCall').onclick()
 clearInterval(paint);sourceTone?.stop();sourceAudio?.close()
}
