const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--disable-gpu']})
 try{
 for(const file of [process.env.BASELINE_WORKER,'dist/server/index.js'].filter(Boolean)){
  const {default:app}=await import(pathToFileURL(file))
  const server=http.createServer(async(req,res)=>{
   if(req.url.startsWith('/api/')){res.writeHead(401,{'Content-Type':'application/json'});res.end('{"error":"Sign in required"}');return}
   const r=await app.fetch(new Request('http://localhost'+req.url,{headers:req.headers}),{})
   res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))
  })
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  try{
   const context=await browser.newContext({serviceWorkers:'block',viewport:{width:390,height:770}})
   const page=await context.newPage()
   const client=await context.newCDPSession(page)
   await client.send('Network.enable')
   await client.send('Network.emulateNetworkConditions',{offline:false,latency:120,downloadThroughput:1250000,uploadThroughput:625000})
   for(const phase of ['cold','repeat']){
    await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'load'})
    await page.waitForSelector('#authSubmit')
    const stats=await page.evaluate(()=>{
     const files=performance.getEntriesByType('resource').filter(x=>/\.(css|js)$/.test(x.name))
     return {ms:Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd),requests:files.length,network:files.filter(x=>x.transferSize).length}
    })
    console.log(file,phase,stats)
    if(file==='dist/server/index.js'){
     assert.equal(stats.requests,2)
     if(phase==='repeat')assert.equal(stats.network,0)
    }
   }
   await context.close()
  }finally{server.close()}
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
