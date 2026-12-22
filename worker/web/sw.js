self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('push',event=>event.waitUntil((async()=>{
 let call
 try{
  const res=await fetch('/api/ringing',{credentials:'same-origin',cache:'no-store'})
  if(res.ok)call=(await res.json()).call
 }catch{}
 const title=call?'Incoming '+(call.kind==='video'?'video':'voice')+' call':'Vynk'
 await self.registration.showNotification(title,{
  body:call?'Tap to open and answer.':'Call alert received. Open to check your calls.',
  tag:'cc-call',icon:'/icon-192.png',badge:'/icon-192.png',renotify:true,
  vibrate:[300,150,300,150,300],data:{callId:call?.id||null}
 })
})()))
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil((async()=>{
  const windows=await clients.matchAll({type:'window',includeUncontrolled:true})
  const existing=windows.find(w=>new URL(w.url).origin===self.location.origin)
  if(existing){existing.postMessage({type:'check-calls'});return existing.focus()}
  return clients.openWindow('/?calls=1')
 })())
})
