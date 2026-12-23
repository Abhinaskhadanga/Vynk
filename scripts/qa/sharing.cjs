// Run against a loopback CALL_QA=1 server with two disposable accounts.
const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/chromium'})
 try{
 const errors=[],requests=[]
 const [a,b]=await Promise.all(['a','b'].map(async side=>{
  const p=await browser.newPage({serviceWorkers:'block',viewport:{width:375,height:740}})
  p.setDefaultTimeout(8000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/api/**',r=>{
   if(r.request().url().endsWith('/api/message'))requests.push(r.request().postDataJSON())
   return r.continue({headers:{...r.request().headers(),'x-qa':side}})
  })
  await p.goto('http://127.0.0.1:'+process.env.PORT+'/qa/'+side)
  await p.waitForFunction(()=>window.qaReady&&user&&chat()?.other)
  return p
 }))
 const message='Hi 👋 (https://example.org/a_(b)?x=5&y=1), www.example.net! x.co.in/汉字📷 <b> javascript:alert(1)'
 await a.evaluate(async body=>{await api('message',{cid:active,body});await sync()},message)
 await b.evaluate(()=>sync());await b.waitForSelector('.bubble .body a')
 const links=b.locator('.bubble .body a')
 assert.equal(await links.count(),3)
 assert.equal(await b.locator('.bubble .body').first().textContent(),message)
 assert.deepEqual(await links.evaluateAll(els=>els.map(a=>[a.href,a.target,a.rel])),['https://example.org/a_(b)?x=5&y=1','https://www.example.net/','https://x.co.in/%E6%B1%89%E5%AD%97'].map(x=>[x,'_blank','noopener noreferrer']))
 await b.context().route('https://example.org/**',r=>r.fulfill({contentType:'text/html',body:'Test target'}))
 const popup=b.waitForEvent('popup')
 await links.first().click()
 const tab=await popup;await tab.waitForURL('https://example.org/**')
 assert.deepEqual(await tab.evaluate(()=>[!!opener,document.referrer]),[false,''])
 await tab.close()
 await b.evaluate(()=>{window.open=()=>null});await links.first().click()
 assert.match(await b.locator('#toast').textContent(),/Could not open/)
 console.log('PASS encrypted text, Unicode links, safe external tab and popup denial')
 const press=async(p,label)=>p.getByRole('button',{name:label,exact:true}).click()
 await a.locator('#back').click();await a.locator('[title="Settings"][data-tab="settings"]').click()
 await a.locator('[data-setting="Data/Media"]').click()
 await press(a,'HD · Original')
 await a.evaluate(()=>{closeDialog();setTab('chats')})
 assert.equal(await a.evaluate(()=>ChatPhotos.preferred()),'hd')
 await a.reload()
 await a.waitForFunction(()=>window.qaReady&&user&&chat()?.other)
 assert.equal(await a.evaluate(()=>ChatPhotos.preferred()),'hd')
 console.log('PASS preference survives reload')
 const orientation=await a.evaluate(async()=>{
  const c=el('canvas');c.width=320;c.height=180
  const raw=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg'))
  // JPEG APP1 with little-endian EXIF orientation 6, 90 degrees clockwise.
  const exif=new Uint8Array([255,225,0,34,69,120,105,102,0,0,73,73,42,0,8,0,0,0,1,0,18,1,3,0,1,0,0,0,6,0,0,0,0,0,0,0])
  const f=new File([raw.slice(0,2),exif,raw.slice(2)],'rotate.jpg',{type:'image/jpeg'})
  const img=el('img'),url=img.src=URL.createObjectURL(f)
  try{
   await img.decode()
   const standard=await ChatPhotos.prepare(f,img,'standard'),hd=await ChatPhotos.prepare(f,img,'hd')
   const pixels=await createImageBitmap(standard.file)
   const result=[pixels.width,pixels.height,hd.file===f]
   pixels.close();return result
  }finally{URL.revokeObjectURL(url)}
 })
 assert.deepEqual(orientation,[180,320,true])
 console.log('PASS EXIF rotation baked into Standard, original preserved in HD')
 await a.evaluate(()=>{
  window.uploadEvents=[]
  const set=Object.getOwnPropertyDescriptor(HTMLProgressElement.prototype,'value')
  Object.defineProperty(HTMLProgressElement.prototype,'value',{...set,set(n){uploadEvents.push(n);set.set.call(this,n)}})
 })
 const file=await a.evaluate(async()=>{
  const canvas=el('canvas');canvas.width=2100;canvas.height=1200
  const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(2100,1200)
  for(let i=0;i<pixels.data.length;i+=4){pixels.data[i]=(i*17^(i>>13))&255;pixels.data[i+1]=i>>16&255;pixels.data[i+2]=i*i>>10&255;pixels.data[i+3]=255}
  ctx.putImageData(pixels,0,0)
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
  window.photoInput=new File([blob],'sample.png',{type:'image/png'})
  window.digest=async file=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))).join('-')
  return [blob.size,await digest(blob)]
 })
 console.log('fixture bytes',file[0])
 assert(file[0]>262144&&file[0]<10485760)
 for(const mode of ['standard','hd']){
  await a.evaluate(async()=>{ $('message').value='photo www.example.com';await sendFile(photoInput)})
  assert.equal(await a.locator('.photo-quality [aria-pressed=true]').innerText().then(t=>t.trim()),'HD')
  if(mode==='standard')await press(a,'Standard')
  await a.waitForFunction(()=>!document.querySelector('.send-photo').disabled)
  assert.match(await a.locator('.transfer-state').innerText(),mode==='hd'?/2100 × 1200/:/1600 × 914/)
  await press(a,'Send photo')
  await a.waitForFunction(()=>!$('dialog').open,null,{timeout:15000}).catch(async e=>{console.log(await a.locator('.transfer-state').innerText());throw e})
  await b.evaluate(()=>sync());await b.waitForFunction(mode=>msgs.some(m=>m.fileKey?.photo?.quality===mode),mode)
  assert.equal(await a.evaluate(()=>ChatPhotos.preferred()),'hd')
  const data=await b.evaluate(async mode=>{
   const m=msgs.find(m=>m.fileKey?.photo?.quality===mode),progress=[]
   const blob=await sealedBlob(m,n=>progress.push(n))
   const image=await createImageBitmap(blob),data=[image.width,image.height,blob.size,Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))).join('-'),progress.at(-1)]
   image.close();return data
  },mode)
  if(mode==='hd')assert.deepEqual(data,[2100,1200,...file,100])
  else{assert.deepEqual(data.slice(0,2),[1600,914]);assert(data[2]<file[0]);assert.equal(data[4],100)}
  assert.equal(requests.at(-1).attachment.name,'encrypted.bin')
  assert(!JSON.stringify(requests.at(-1)).includes('sample.png'))
  const badge=b.locator('.photo-badge').last()
  assert.match(await badge.textContent(),mode==='hd'?/HD/:/Standard/)
  const photo=b.locator('.chat-photo').last()
  if(mode==='hd')assert(await photo.getAttribute('data-thumbnail'))
  await photo.click()
  await b.waitForFunction(()=>document.querySelector('.zoom-panel img')?.naturalWidth>0)
  await press(b,'+')
  assert.equal(await b.locator('.zoom-panel img').evaluate(i=>i.style.width),'150%')
  if(mode==='hd'){
   const event=b.waitForEvent('download')
   await press(b,'Save photo')
   const download=await event
   assert.equal(download.suggestedFilename(),'sample.png')
   assert.equal(require('fs').statSync(await download.path()).size,file[0])
  }
  await b.evaluate(()=>closeDialog())
  console.log('PASS',mode,'encrypted send, receive, quality badge, zoom and bytes',data.slice(0,3))
 }
 await a.evaluate(async()=>{await sendFile(new File([photoInput,new Uint8Array(10485761)],'big.png',{type:'image/png'}))})
 assert.match(await a.locator('.transfer-state').textContent(),/10 MB/)
 assert(await a.locator('.send-photo').isDisabled())
 await press(a,'Standard')
 await a.waitForFunction(()=>!document.querySelector('.send-photo').disabled)
 await a.evaluate(()=>closeDialog())
 console.log('PASS oversize HD blocked, Standard retry accepted')
 assert(uploadEventsComplete(await a.evaluate(()=>uploadEvents)))
 function uploadEventsComplete(events){return events.filter(n=>n===100).length>=2}
 await a.evaluate(async()=>{await sendOnce(photoInput,active)})
 await press(a,'Send for one view')
 await a.waitForFunction(()=>!$('dialog').open)
 await b.evaluate(()=>sync())
 await b.waitForFunction(()=>msgs.some(m=>m.onceKind==='image'))
 assert(await b.evaluate(()=>{const m=msgs.find(m=>m.onceKind==='image');return m.fileKey.photo.quality==='hd'&&!m.fileKey.photo.thumb}))
 console.log('PASS measured upload progress and one-view image without preview leakage')
 await b.evaluate(()=>{
  Object.defineProperty(navigator,'userAgent',{value:navigator.userAgent+' VynkLinks/1'})
  window.prompt=(operation,value)=>{window.openedLink=[operation,value];return 'ok'}
 })
 await links.first().click()
 assert.deepEqual(await b.evaluate(()=>openedLink),['ConnectChat.link','https://example.org/a_(b)?x=5&y=1'])
 console.log('PASS Android link bridge simulation')
 assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
