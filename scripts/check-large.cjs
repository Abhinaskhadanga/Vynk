// Run against a fresh local dev server on port 3398 with Playwright installed.
const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined})
 const errors=[]
 try{
 async function signup(width,name){
 const page=await browser.newPage({viewport:{width,height:740}})
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 page.setDefaultTimeout(6500)
 await page.goto('http://127.0.0.1:3398')
 await page.fill('#authName',name)
 await page.fill('#authHandle','sample_'+width)
 await page.fill('#authPassword','fooPhoto!0123')
 await page.click('#authSubmit')
 await page.waitForSelector('#app:visible')
 return page
 }
 const a=await signup(360,'First Person'),b=await signup(1280,'Second Person')
 const id=await a.evaluate(()=>user.id)
 await b.evaluate(id=>api('chat',{people:[id]}),id)
 const pw='Test pass phrase 382!';const fs=require('node:fs')

 a.setDefaultTimeout(120000)
 await a.waitForFunction(()=>chats.length===1)
 const hashes=await a.evaluate(async()=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1050
  const ctx=canvas.getContext('2d'),img=ctx.createImageData(1050,1050)
  for(let i=0;i<img.data.length;i+=65536)crypto.getRandomValues(img.data.subarray(i,i+65536))
  for(let i=3;i<img.data.length;i+=4)img.data[i]=255
  ctx.putImageData(img,0,0)
  const expected=[]
  for(let i=0;i<8;i++){
   ctx.fillRect(i,0,1,1)
   const data=canvas.toDataURL().split(',')[1]
   const png=new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))])
   expected.push(Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await png.arrayBuffer()))))
   await api('message',{cid:chats[0].id,attachment:{name:'photo'+i+'.png',mime:'image/png',data}})
  }
  return expected
 })
 async function menu(p){
  await p.locator('[data-tab="settings"]:visible').first().click()
  await p.click('.setting:has-text("Backup & restore")')
 }
 const submit=p=>p.click('.backup-submit')
 await menu(a)
 await a.getByText('Create backup',{exact:true}).click()
 await a.fill('[placeholder="Backup password"]',pw)
 await a.fill('[placeholder="Repeat backup password"]',pw)
 const [download]=await Promise.all([a.waitForEvent('download'),submit(a)])

 const path=await download.path(),size=fs.statSync(path).size
 console.log('Encrypted backup bytes',size)
 assert(size>24*1024*1024)
 await a.click('.dialog-top button');await menu(a)
 await a.getByText('Restore from file',{exact:true}).click()
 await a.setInputFiles('#dialog input[type=file]',path)
 await a.fill('[placeholder="Backup password"]',pw);await submit(a)
 await a.click('.backup-review .primary');await a.waitForSelector('text=Open Second Person')
 const recovered=await a.evaluate(async()=>{
  const db=await Backup.dbOpen(),rows=await Timeline.read(db,user.id,chats[0].id);db.close()
  return Promise.all(rows.map(async m=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await Timeline.mediaBytes(m))))))
 })
 assert.deepEqual(recovered,hashes)
 assert.deepEqual(errors,[])
 console.log('PASS large restore, eight SHA-256 matches')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
