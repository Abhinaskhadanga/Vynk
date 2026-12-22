// Local-only browser benchmark. One encrypted self-chat and a persistent browser context per profile.
const {chromium}=require('playwright'),http=require('node:http'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url')
;(async()=>{
 const {database}=await import('./db.mjs')
 const app=(await import(pathToFileURL(process.argv[2]||'dist/server/index.js'))).default
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-gpu']})
 try{
 for(const [profile,latency,mbps] of [['wifi',20,40],['mobile',120,8]]){
  const env=database()
  let base,block=false,unblock,wait
  const server=http.createServer(async(req,res)=>{
   if(block&&req.url.startsWith('/api/state'))await wait
   const body=[]
   for await(const chunk of req)body.push(chunk)
   const r=await app.fetch(new Request(base+req.url,{method:req.method,headers:req.headers,body:body.length?Buffer.concat(body):undefined}),env)
   res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))
  })
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  base='http://127.0.0.1:'+server.address().port
  const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:844}})
  try{
   const p=await ctx.newPage()
   p.on('pageerror',e=>console.error('page',e.message))
   const cdp=await ctx.newCDPSession(p)
   await cdp.send('Network.enable')
   const shape=(latency,mbps)=>cdp.send('Network.emulateNetworkConditions',{offline:false,latency,downloadThroughput:mbps*125000,uploadThroughput:mbps*62500})
   await shape(latency,mbps)
   await p.addInitScript(()=>{
    const check=()=>{
     if(document.querySelector('#list .chat-row')?.offsetWidth&&!window.listMs)window.listMs=Math.round(performance.now())
     if(document.querySelector('#messages .bubble')?.offsetWidth&&document.getElementById('messages').textContent.includes('bench-hello')){
      window.msgMs=Math.round(performance.now());return
     }
     requestAnimationFrame(check)
    };requestAnimationFrame(check)
   })
   await p.goto(base)
   const cold=await p.evaluate(()=>Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd))
   await p.waitForTimeout(450)
   await p.click('#signupTab');await p.fill('#authName','Local Tester');await p.fill('#authHandle','tester_bench')
   await p.fill('#authPassword','LocalDemo12345');await p.click('#authSubmit')
   await p.waitForFunction(()=>!!window.hostedChat&&user&&ccIdentity&&!polling)
   await p.evaluate(()=>openSelfChat())
   await p.fill('#message','bench-hello');await p.click('.send')
   await p.waitForFunction(()=>msgs.some(m=>m.body==='bench-hello')&&!polling)
   await p.waitForTimeout(900)
   const runs=[]
   for(let i=0;i<3;i++){
    await p.goto(base,{waitUntil:'domcontentloaded'})
    await p.waitForFunction(()=>window.listMs)
    await p.evaluate(()=>{window.start=performance.now();document.querySelector('#list .chat-row').click()})
    await p.waitForFunction(()=>window.msgMs)
    const r=await p.evaluate(()=>({list:window.listMs,open:Math.max(0,Math.round(window.msgMs-window.start)),preview:!!document.querySelector('.v-local')}))
    await p.waitForFunction(()=>user&&ccIdentity&&!polling&&msgs.some(m=>m.body==='bench-hello'))
    await p.waitForTimeout(300)
    await p.evaluate(()=>{$('back').click();window.msgMs=0;window.start=performance.now();document.querySelector('#list .chat-row').click()
     const check=()=>{if($('messages').textContent.includes('bench-hello'))window.msgMs=performance.now();else requestAnimationFrame(check)};requestAnimationFrame(check)})
    await p.waitForFunction(()=>window.msgMs)
    r.reopen=await p.evaluate(()=>Math.round(window.msgMs-window.start))
    runs.push(r);await p.waitForFunction(()=>!polling);await p.waitForTimeout(350)
   }
   console.log(JSON.stringify({profile,latency,mbps,cold,runs}))
   if(process.env.CACHE_CHECK){
    wait=new Promise(resolve=>unblock=resolve);block=true
    await p.goto(base);await p.waitForFunction(()=>window.listMs,null,{timeout:6500})
    await p.evaluate(()=>document.querySelector('#list .chat-row').click())
    await p.waitForFunction(()=>window.msgMs,null,{timeout:4500})
    assert(await p.evaluate(()=>!user&&document.querySelector('#compose').hidden&&!!document.querySelector('.v-local')))
    block=false;unblock()
    await p.waitForFunction(()=>user&&!polling&&msgs.some(m=>m.body==='bench-hello'))
    await p.evaluate(()=>api('logout',{}))
    await p.goto(base);await p.waitForTimeout(550)
    assert(await p.evaluate(()=>!user&&!$('list').children.length&&!document.body.innerText.includes('bench-hello')))
    console.log('PASS cached list and message before state, then logout isolation')
   }
  }finally{unblock?.();await ctx.close();server.closeAllConnections();server.close()}
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
