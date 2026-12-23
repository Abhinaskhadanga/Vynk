const assert=require('node:assert/strict'),{chromium}=require('playwright')
;(async()=>{
 const app=(await import('../dist/server/index.js')).default,entry=(await import('../public-link/entry.mjs')).default
 const env=(await import('./db.mjs')).database()
 const old='connectchat-akh-7ed05.prajwal-9637.chatgpt.site',alias='vynk.prajwal-9637.chatgpt.site'
 // Optional upgrade check uses the packaged WebView assets in the same browser profile.
 const previous=process.env.PREVIOUS_APK, next=process.env.TEST_APK
 assert.equal(!!previous,!!next)
 const loaded=new Set()
 let installed=previous
 const extract=(apk,path)=>require('node:child_process').execFileSync('unzip',['-p',apk,'assets/'+path],{maxBuffer:8000000})
 const fs=require('node:fs')
 const profile=next?fs.mkdtempSync('/tmp/vynk-upgrade-'):null
 let browser,profileBrowser,photoStyle,archive
 const secret=require('node:crypto').randomUUID()
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  async function signup(name,reopen=false){
   let p
   if(profile&&name==='bob_74'){
    profileBrowser=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROMIUM_PATH,serviceWorkers:'block'})
    p=await profileBrowser.newPage()
   }else p=await browser.newPage({serviceWorkers:'block'})
   p.setDefaultTimeout(90000)
   p.on('pageerror',e=>console.error(e.message))
   const session=await p.context().newCDPSession(p)
   await session.send('Fetch.enable',{patterns:[{urlPattern:'*'}]})
   session.on('Fetch.requestPaused',async({requestId,request})=>{
    try{
     const url=new URL(request.url)
     if(![old,alias].includes(url.host))return await session.send('Fetch.failRequest',{requestId,errorReason:'Aborted'})
     if(installed&&name==='bob_74'&&url.host===old&&request.method==='GET'&&(url.pathname==='/'||/^\/[a-zA-Z0-9_.-]+\.(?:js|css|png|svg|html|json|mp3)$/.test(url.pathname))){
      const file=url.pathname==='/'?'index.html':url.pathname.slice(1)
      const mime={html:'text/html; charset=utf-8',css:'text/css',js:'application/javascript',png:'image/png',svg:'image/svg+xml',json:'application/json',mp3:'audio/mpeg'}
      const data=extract(installed,file)
      loaded.add(installed+':'+file)
      return await session.send('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'content-type',value:mime[file.split('.').pop()]},{name:'cache-control',value:'no-store'}],body:data.toString('base64')})
     }
     const headers=new Headers(request.headers)
     const cookies=await p.context().cookies(request.url)
     if(cookies.length)headers.set('cookie',cookies.map(c=>c.name+'='+c.value).join('; '))
     const response=await (url.host===old?app:entry).fetch(new Request(request.url,{headers,method:request.method,body:request.postData}),env)
     await session.send('Fetch.fulfillRequest',{requestId,responseCode:response.status,responseHeaders:Array.from(response.headers,([name,value])=>({name,value})),body:Buffer.from(await response.arrayBuffer()).toString('base64')})
    }catch(e){if(!p.isClosed())console.error(e.message)}
   })
   if(reopen)return p
   await p.goto('https://'+old+'/')
   await p.click('#signupTab');await p.fill('#authName',name);await p.fill('#authHandle',name);await p.fill('#authPassword','local-test-9000')
   await p.click('#authSubmit');await p.waitForSelector('#app:visible')
   await p.waitForFunction(()=>!!ccIdentity)
   return p
  }
  const a=await signup('alice_74');let b=await signup('bob_74')
  await a.evaluate(()=>inviteDialog())
  const link=await a.locator('#dialog input[readonly]').first().inputValue()
  assert.ok(link.startsWith('https://'+alias+'/#join='))
  const info=await b.evaluate(()=>{localStorage.setItem('cc-theme','amoled');localStorage.setItem('cc-route','relay');localStorage.setItem(styleKey(),JSON.stringify({wall:'Dusk',sent:'#30477a'}));return [user.id,ccIdentity.device]})
  for(const url of [link,link.replace(alias,old)]){
   await b.goto('about:blank')
   await b.goto(url)
   await b.waitForSelector('#dialog[open] .primary')
   assert.equal(new URL(b.url()).host,old)
   assert.match(await b.locator('#dialog').innerText(),/alice_74/)
   await b.waitForFunction(()=>!!ccIdentity)
   assert.deepEqual(await b.evaluate(()=>[user.id,ccIdentity.device]),info)
   assert.ok(await b.evaluate(()=>document.body.classList.contains('amoled')))
   assert.deepEqual(await b.evaluate(()=>[readChatStyle().wall,readChatStyle().sent]),['Dusk','#30477a'])
   await b.getByRole('button',{name:'Start chat',exact:true}).click()
   await b.waitForSelector('#message:visible')
   if(url===link){
    photoStyle=await b.evaluate(async()=>{
     const canvas=document.createElement('canvas')
     canvas.width=canvas.height=16
     const style={wall:'Photo',photo:canvas.toDataURL('image/jpeg'),dim:25,received:'#a3c9f2'}
     await individualStyle(user.id,active,style)
     await restoreChatStyle() // Use the same persistence and repaint sequence as the Settings action.
     return style
    })
    await b.fill('#message','Vynk history check')
    await b.press('#message','Enter')
   }
   await b.locator('#messages').getByText('Vynk history check',{exact:true}).first().waitFor()
   if(url===link&&profile){
    await b.waitForFunction(()=>document.querySelector('.bubble.mine')?.innerText.includes('Vynk history check'))
    await b.evaluate(()=>backupDialog())
    await b.locator('#dialog').getByText('Create backup',{exact:true}).click()
    await b.locator('#dialog input[type=password]').first().fill(secret)
    await b.locator('#dialog input[type=password]').last().fill(secret)
    const download=b.waitForEvent('download',{timeout:45000})
    await b.locator('.backup-submit').click()
    archive=fs.readFileSync(await (await download).path())
    assert.equal(archive.subarray(0,8).toString(),'CCBACK02')
    console.log('PASS pre-upgrade encrypted backup created')
    await profileBrowser.close()
    installed=next
    b=await signup('bob_74',true)
   }else{
    assert.deepEqual(await b.evaluate(()=>individualStyle(user.id,active)),photoStyle)
    assert.equal(await b.evaluate(()=>localStorage.getItem('cc-route')),'relay')
    await b.waitForFunction(()=>document.querySelector('#messages').style.background.includes('data:image/jpeg'))
    console.log('PASS per-chat JPEG wallpaper, colour, dimming and call route')
   }
  }
  if(next)for(const version of [previous,next])for(const file of ['app.js','ui.js','index.html','crypto-client.js'])assert.ok(loaded.has(version+':'+file))
  await b.goto('https://'+alias+'/')
  await b.waitForSelector('#app:visible')
  await b.waitForFunction(()=>!!ccIdentity)
  assert.deepEqual(await b.evaluate(()=>[user.id,ccIdentity.device]),info)
  await b.evaluate(()=>openChat(chats.find(c=>c.other?.handle==='alice_74').id))
  await b.locator('#messages').getByText('Vynk history check',{exact:true}).first().waitFor()
  await b.evaluate(()=>setTab('settings'))
  await b.locator('#list').getByText('Check saved data',{exact:true}).click({timeout:15000})
  const chooser=b.getByLabel('Wallpaper to check')
  await chooser.waitFor({timeout:10000})
  await b.getByText('Device encryption key loaded',{exact:true}).waitFor({timeout:10000})
  await chooser.selectOption('0')
  await b.getByText('Individual chat · Photo wallpaper',{exact:true}).waitFor({timeout:15000})
  await b.getByRole('button',{name:'Open selected chat',exact:true}).click()
  await b.locator('#messages').getByText('Vynk history check',{exact:true}).first().waitFor()
  await b.evaluate(()=>checkSavedData())
  await b.locator('#dialog').getByText('Backup & restore',{exact:true}).click()
  await b.locator('#dialog').getByText('Create backup',{exact:true}).waitFor({timeout:10000})
  console.log('PASS saved data screen, decoded photo, chat reopen and backup shortcut')
  if(archive){
   const dialog=b.locator('#dialog')
   async function compare(wrong=false){
    await b.evaluate(()=>backupDialog())
    await dialog.getByText('Compare with backup',{exact:true}).click()
    await dialog.locator('input[type=file]').setInputFiles({name:'before.ccb',mimeType:'application/octet-stream',buffer:archive})
    await dialog.locator('input[type=password]').fill(wrong?secret+'x':secret)
    await dialog.locator('.backup-submit').click()
    if(wrong){await dialog.getByText(/Incorrect backup password/).waitFor({timeout:30000});return}
    await dialog.locator('.backup-check').first().waitFor({timeout:45000})
    assert.equal(await dialog.getByText('Restore now',{exact:true}).count(),0)
    return dialog.locator('.backup-check strong').allTextContents()
   }
   await compare(true)
   const good=await compare()
   assert.deepEqual(good,Array(7).fill('1 / 1'))
   await b.evaluate(()=>localStorage.setItem('cc-route','direct'))
   const changed=await compare()
   assert.equal(changed[5],'0 / 1')
   assert.equal(await b.evaluate(()=>localStorage.getItem('cc-route')),'direct')
   assert.deepEqual(await b.evaluate(()=>individualStyle(user.id,active)),photoStyle)
   console.log('PASS read-only backup comparison, wrong password, all seven categories, changed preference retained')
  }
  if(next)console.log('PASS upgrade with both APK asset sets, theme, wallpaper and bubble colour')
  console.log('PASS Vynk and original invites, session, device key identity, AMOLED and message history after redirect')
 }finally{await profileBrowser?.close();await browser?.close();if(profile)fs.rmSync(profile,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1})
