const encoder=new TextEncoder()
async function digest(value){
 return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value)))))
}
async function derive(password,salt){
 const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits'])
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode(salt),iterations:100000,hash:'SHA-256'},key,256)
 return btoa(String.fromCharCode(...new Uint8Array(bits)))
}
function equal(a,b){
 if(a.length!==b.length)return false
 let diff=0
 for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i)
 return diff===0
}
const mime={txt:'text/plain; charset=utf-8',xml:'application/xml; charset=utf-8',mp3:'audio/mpeg',html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',json:'application/json',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg'}
const bytes=s=>{
 const raw=atob(s),out=new Uint8Array(raw.length)
 for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i)
 return out
}
let fcmCache
async function fcmAuth(secret){
 const fingerprint=await digest(secret)
 if(fcmCache?.key===fingerprint&&fcmCache.until>now())return fcmCache
 const {client_email,private_key,project_id}=JSON.parse(secret)
 if(!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project_id)||!client_email||!private_key)throw Error('Firebase setup incomplete')
 const key=await crypto.subtle.importKey('pkcs8',bytes(private_key.replace(/-----[^-]+-----|\s/g,'')),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign'])
 const aud='https://oauth2.googleapis.com/token',iat=Math.floor(now()/1000)
 const encode=x=>b64url(encoder.encode(JSON.stringify(x)))
 const unsigned=encode({alg:'RS256',typ:'JWT'})+'.'+encode({iss:client_email,scope:'https://www.googleapis.com/auth/firebase.messaging',aud,iat,exp:iat+3600})
 const assertion=unsigned+'.'+b64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,encoder.encode(unsigned)))
 const res=await fetch(aud,{method:'POST',redirect:'error',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion})})
 if(!res.ok)throw Error('Firebase authorization failed')
 const oauth=await res.json()
 if(!oauth.access_token)throw Error('Firebase authorization failed')
 return fcmCache={key:fingerprint,project:project_id,bearer:oauth.access_token,until:now()+Math.max(0,Number(oauth.expires_in)-120)*1000}
}
const compiled=new Map()
const now=Date.now,id=()=>crypto.randomUUID()
function clean(v,max=4000){return typeof v==='string'?v.trim().slice(0,max):''}
function fail(code,message){throw Object.assign(Error(message),{code})}
function json(_,x){return Response.json(x,{headers:{'cache-control':'no-store','x-robots-tag':'noindex'}})}
function publicUser(u){return {id:u.id,name:u.name,handle:u.handle,about:u.about,photo:u.photo,online:now()-u.seen<25000}}
function b64url(data){
 return btoa(String.fromCharCode(...new Uint8Array(data))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
}
function vapidPublic(jwk){
 const decode=s=>bytes(s.replaceAll('-','+').replaceAll('_','/'))
 return b64url([4,...decode(jwk.x),...decode(jwk.y)])
}
function validPush(endpoint){
 try{
  const u=new URL(endpoint)
  if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash||u.pathname.length<5||endpoint.length>2048)return false
  return ['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com','notify.windows.com'].includes(u.hostname)||u.hostname.endsWith('.push.apple.com')||u.hostname.endsWith('.notify.windows.com')
 }catch{return false}
}
async function wake(endpoint,secret,origin){
 if(!validPush(endpoint))return 410
 const jwk=JSON.parse(secret)
 const key=await crypto.subtle.importKey('jwk',jwk,{name:'ECDSA',namedCurve:'P-256'},false,['sign'])
 const encode=x=>b64url(encoder.encode(JSON.stringify(x)))
 const content=encode({typ:'JWT',alg:'ES256'})+'.'+encode({aud:new URL(endpoint).origin,exp:Math.floor(now()/1000)+3600,sub:origin+'/'})
 const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,encoder.encode(content))
 const response=await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),headers:{
  Authorization:'vapid t='+content+'.'+b64url(signature)+', k='+vapidPublic(jwk),TTL:'40',Urgency:'high',Topic:'connectchat-ring'
 },body:new Uint8Array(0)})
 await response.body?.cancel()
 return response.status
}

let googleKeys
async function verifyGoogle(token,audience,nonce){
 try{
  if(typeof token!=='string'||token.length>10000)throw Error()
  const parts=token.split('.')
  if(parts.length!==3)throw Error()
  const decode=s=>bytes(s.replaceAll('-','+').replaceAll('_','/'))
  const parse=s=>JSON.parse(new TextDecoder().decode(decode(s)))
  const header=parse(parts[0])
  if(header.alg!=='RS256'||typeof header.kid!=='string')throw Error()
  if(!googleKeys||googleKeys.until<=now()){
   const response=await fetch('https://www.googleapis.com/oauth2/v3/certs',{redirect:'error',signal:AbortSignal.timeout(7000)})
   if(!response.ok)throw Error()
   const age=Number(response.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1]??300)
   googleKeys={keys:(await response.json()).keys,until:now()+Math.min(3600,age)*1000}
  }
  const jwk=googleKeys.keys.find(k=>k.kid===header.kid&&k.kty==='RSA'&&k.use==='sig'&&k.alg==='RS256')
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify'])
  if(!await crypto.subtle.verify(key.algorithm.name,key,decode(parts[2]),encoder.encode(parts[0]+'.'+parts[1])))throw Error()
  const x=parse(parts[1]),t=now()/1000
  if(!['accounts.google.com','https://accounts.google.com'].includes(x.iss)||x.aud!==audience||
    (x.azp&&x.azp!==audience)||x.nonce!==nonce||!Number.isFinite(x.exp)||x.exp<=t||
    !Number.isFinite(x.iat)||x.iat>t+60||x.iat<t-360||x.email_verified!==true||
    typeof x.sub!=='string'||!x.sub||x.sub.length>255||typeof x.email!=='string'||x.email.length>320||!x.email.includes('@'))throw Error()
  return x
 }catch{fail(401,'Google verification failed. Restart sign-in.')}
}
export default {async fetch(request,env,ctx){
try{
const url=new URL(request.url),p=url.pathname,method=request.method,post=method==='POST',res=null,ok=x=>json(null,x)
if(p==='/android-release.json'){
 if(method!=='GET'&&method!=='HEAD')return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}})
 return new Response(method==='HEAD'?null:JSON.stringify(releaseInfo),{headers:{'content-type':'application/json','cache-control':'no-store','x-robots-tag':'noindex'}})
}
if(p==='/download/ConnectChat-5.6.3.apk'||p==='/download/Vynk-5.7.0.apk'||p==='/download/Vynk-5.7.1.apk'||p==='/download/Vynk-5.7.2.apk'||p==='/download/Vynk-5.7.3.apk'||p==='/download/Vynk-5.8.0.apk'||p==='/download/Vynk-5.8.1.apk'||p==='/download/Vynk-5.8.2.apk'||p==='/download/Vynk-5.8.3.apk'||p==='/download/Vynk-5.9.0.apk'||p==='/download/Vynk-5.9.1.apk'||p==='/download/Vynk-5.9.2.apk'||p==='/download/Vynk-5.9.3.apk'||p==='/download/Vynk-5.10.0.apk'||p==='/download/Vynk-5.11.0.apk'||p==='/download/Vynk-5.12.0.apk'||p==='/download/Vynk-5.13.0.apk'||p==='/download/Vynk-5.14.0.apk'||p==='/download/Vynk-5.15.0.apk'||p==='/download/Vynk-5.15.1.apk'||p==='/download/Vynk-5.16.0.apk'||p==='/download/Vynk-5.16.1.apk'||p==='/download/Vynk-5.16.2.apk'||p==='/download/Vynk-5.17.0.apk'||p==='/download/Vynk-5.18.0.apk'||p==='/download/Vynk-5.18.1.apk'||p==='/download/Vynk-5.18.2.apk'||p==='/download/Vynk-5.18.3.apk'||p==='/download/Vynk-5.18.4.apk'||p==='/download/Vynk-5.19.0.apk')return Response.redirect(new URL('/download/Vynk-5.20.0.apk',url),302)
if(p==='/download/Vynk-5.20.0.apk'){
 if(method!=='GET'&&method!=='HEAD')return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}})
 const headers={'content-type':'application/vnd.android.package-archive','content-disposition':'attachment; filename="Vynk-5.20.0.apk"','cache-control':'public, max-age=31536000, immutable','x-content-type-options':'nosniff','x-robots-tag':'noindex'}
 return new Response(method==='HEAD'?null:bytes(androidRelease),{headers})
}
if(!p.startsWith('/api/')){
 if(p==='/.well-known/assetlinks.json')return Response.json([{"relation": ["delegate_permission/common.get_login_creds"], "target": {"namespace": "android_app", "package_name": "in.connectchat.stable", "sha256_cert_fingerprints": ["9B:8E:49:BC:00:F7:D3:A1:B3:DB:A9:7A:6D:41:9D:BB:38:53:4C:A9:6C:CB:7C:E9:D8:B9:4A:DA:BD:7B:64:13"]}}],{headers:{'cache-control':'public, max-age=3600'}})
 const key=p==='/'||p==='/index.html'?'web.html':p==='/about'?'about.html':p.slice(1)
 if(Object.hasOwn(bundles,key)){
  const js=key.endsWith('.js')
  const compressed=bundles[key][0]+'.gz'
  const gzip=!!assets[compressed]&&(request.headers.get('accept-encoding')||'').split(',').some(part=>{
   const match=/^gzip(?:\s*;\s*q\s*=\s*([01](?:\.\d{0,3})?))?$/i.exec(part.trim())
   const quality=Number(match?.[1]??1)
   return match&&quality>0&&quality<=1
  })
  const cacheKey=gzip?compressed:key
  if(!compiled.has(cacheKey)){
   const chunks=gzip?[bytes(assets[compressed])]:bundles[key].flatMap(file=>[bytes(assets[file]),js?'\n;\n':'\n'])
   compiled.set(cacheKey,new Blob(chunks))
  }
  return new Response(compiled.get(cacheKey),{encodeBody:'manual',headers:{vary:'Accept-Encoding',...(gzip?{'content-encoding':'gzip'}:{}),'content-type':js?mime.js:mime.css,'cache-control':'public, max-age=31536000, immutable','x-content-type-options':'nosniff'}})
 }
 if(!Object.hasOwn(assets,key))return new Response('Missing',{status:404})
 let content=bytes(assets[key])
 if(key==='web.html'){
  const cookie=(request.headers.get('cookie')||'').match(/(?:^|;\s*)__Host-cc_session=([^;]+)/)?.[1]?.split('~')[0]
  if(cookie){
   const tag=await digest('vynk-preview-1:'+cookie)
   content=new TextDecoder().decode(content).replace('<head>','<head><meta name="vynk-cache" content="'+tag+'"><script>'+prime+'</script>')
  }
 }
 return new Response(content,{headers:{...(['google.html','web.html','about.html'].includes(key)&&!['/','/about'].includes(p)?{'x-robots-tag':'noindex'}:{}),'cache-control':key==='fast-worker.js'&&url.searchParams.get('v')===fastRevision?'public, max-age=31536000, immutable':['vynk-192.png','vynk-512.png','icon-192.png','bubbles.svg','ripple.svg','qr.js'].includes(key)?'public, max-age=86400':'no-store','referrer-policy':key==='google.html'?'strict-origin-when-cross-origin':'no-referrer','content-type':mime[key.split('.').pop()],'x-content-type-options':'nosniff','cross-origin-opener-policy':'same-origin-allow-popups','content-security-policy':key==='fill-worker.js'?"default-src 'none'; script-src blob: 'wasm-unsafe-eval'; connect-src blob: https://huggingface.co/andraniksargsyan/migan/ https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ https://*.hf.co; frame-ancestors 'none'":key==='indic-worker.js'?"default-src 'none'; script-src blob: 'wasm-unsafe-eval'; connect-src blob: https://huggingface.co/sachinmallick/openflow-odia-asr-int8/ https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/ https://huggingface.co/trysem/indicconformer-120m-onnx/ https://*.hf.co; frame-ancestors 'none'":key==='speech-worker.js'?"default-src 'none'; script-src blob: 'unsafe-eval'; worker-src blob:; connect-src https://cdn.jsdelivr.net/npm/vosk-browser@0.0.8/dist/vosk.js https://ccoreilly.github.io/vosk-browser/models/; frame-ancestors 'none'":key==='google.html'?"default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; connect-src 'self' https://accounts.google.com/gsi/; frame-src https://accounts.google.com/gsi/; object-src 'none'; base-uri 'none'; frame-ancestors 'none'":"default-src 'self'; script-src 'self' 'sha256-"+primeHash+"'; style-src 'self' 'unsafe-inline'; frame-src https://www.openstreetmap.org/export/embed.html; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"}})
}
const musicUpload=post&&p==='/api/status/music'
const videoUpload=post&&p==='/api/status/video',videoMax=16*1024*1024
const binary=musicUpload||videoUpload
if(musicUpload&&request.headers.get('x-status-media')!=='1')fail(400,'Missing media header')
if(post&&!binary&&Number(request.headers.get('content-length'))>14500000)fail(413,'Maximum upload is 10 MB');if(post&&(!binary&&!request.headers.get('content-type')?.startsWith('application/json')||request.headers.get('origin')&&request.headers.get('origin')!==url.origin))fail(403,'Invalid request')
if(!post&&method!=='GET')fail(405,'Method not allowed')
const b=post&&!binary?await request.json():{}
if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'Invalid request')
const db=env.DB,stmt=(sql,...a)=>a.length?db.prepare(sql).bind(...a):db.prepare(sql),one=(...a)=>stmt(...a).first(),q=async(...a)=>(await stmt(...a).all()).results,run=async(...a)=>(await stmt(...a).run()).meta
const [session,second=""]=((request.headers.get('cookie')||'').match(/(?:^|;\s*)__Host-cc_session=([^;]+)/)?.[1]||'').split('~')
const sessionHash=await digest(session)
const sessionUser=async token=>token&&await one("SELECT u.id,u.name,u.handle FROM sessions s JOIN users u ON u.id=s.uid WHERE s.token=? AND s.expires>? AND u.pass<>'disabled'",await digest(token),now())
const expectedUser=request.headers.get('x-vynk-user')
if(expectedUser&&(await sessionUser(session))?.id!==expectedUser)fail(409,'Account changed. Reload Vynk.')

function authResult(token){
 return Response.json({ok:true},{headers:{'cache-control':'no-store','set-cookie':'__Host-cc_session='+token+'; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age='+(token?604800:0)}})
}
async function limit(key,max,period=60000){
 const bucket=key+':'+Math.floor(now()/period)
 const count=await one('INSERT INTO limits(bucket,hits,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits',bucket,now()+period*2)
 if(count.hits>max)fail(429,'Too many attempts. Please try again later.')
}
// Runs in the same request scope as the password login handlers.
if(p.startsWith('/api/recovery/')){
 const op=p.slice('/api/recovery/'.length)
 if(!post)fail(405,'POST required')
 const rand=()=>b64url(crypto.getRandomValues(new Uint8Array(32)))
 const ip=await digest(request.headers.get('cf-connecting-ip')||'shared')
 await limit('recover:'+ip,op==='poll'?180:60)
 const invalid=()=>fail(400,'Unable to verify. Check your method or start again.')
 const decode=s=>{
  if(typeof s!=='string'||!s.length||s.length>4096||!/^[\w-]+$/.test(s))invalid()
  try{return bytes(s.replaceAll('-','+').replaceAll('_','/'))}catch{invalid()}
 }
 const account=session&&await one("SELECT u.id,u.handle,u.pass FROM users u JOIN sessions s ON s.uid=u.id WHERE s.token=? AND s.expires>? AND u.pass<>'disabled'",sessionHash,now())
 const requestTicket=async(purpose,uid=null,detail=null,ttl=180000)=>{
  const ticket=rand()
  await run('DELETE FROM recovery_requests WHERE expires<=?',now())
  await run('INSERT INTO recovery_requests VALUES(?,?,?,?,?)',await digest(ticket),purpose,uid,detail,now()+ttl)
  return ticket
 }
 async function take(ticket,purpose){
  const row=await one('DELETE FROM recovery_requests WHERE ticket=? AND purpose=? AND expires>? RETURNING *',await digest(clean(ticket,100)),purpose,now())
  if(!row)invalid()
  return row
 }
 async function verified(uid){
  const owner=await one("SELECT handle,pass FROM users WHERE id=? AND pass<>'disabled'",uid)
  if(!owner)invalid()
  const salt=rand(),ticket=await requestTicket('verified',uid,salt+':'+await digest(owner.pass+salt))
  return ok({ticket,handle:owner.handle})
 }
 async function password(){
  if(!account)fail(401,'Sign in first')
  await limit('confirm:'+account.id,8)
  const [salt,expected]=account.pass.split(':')
  if(typeof b.password!=='string'||b.password.length>128||!equal(await derive(b.password,salt),expected))fail(403,'Check your current password.')
 }
 if(op==='status'){
  if(!account)fail(401,'Sign in first')
  return ok({methods:await q('SELECT kind,count(*) AS total FROM recovery_methods WHERE uid=? GROUP BY kind',account.id),
   sessions:await q('SELECT expires,token=? AS current FROM sessions WHERE uid=? AND expires>? ORDER BY expires DESC',sessionHash,account.id,now())})
 }
 if(op==='others'){
  await password()
  await db.batch([stmt('DELETE FROM call_devices WHERE uid=? AND session_hash<>?',account.id,sessionHash),stmt('DELETE FROM sessions WHERE uid=? AND token<>?',account.id,sessionHash),stmt('DELETE FROM recovery_requests WHERE uid=?',account.id)])
  return ok({ok:true})
 }
 if(op==='remove'){
  await password()
  await db.batch([stmt('DELETE FROM recovery_methods WHERE uid=? AND kind=?',account.id,clean(b.kind,24)),stmt('DELETE FROM recovery_requests WHERE uid=?',account.id)])
  return ok({ok:true})
 }
 if(op==='codes'){
  await password()
  const codes=Array.from({length:10},()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('').match(/.{8}/g).join('-'))
  const rows=await Promise.all(codes.map(async code=>stmt("INSERT INTO recovery_methods(kind,key_id,uid,material,created) VALUES('code',?,?,'',?)",await digest(code.replaceAll('-','')),account.id,now())))
  await db.batch([stmt("DELETE FROM recovery_methods WHERE uid=? AND kind='code'",account.id),...rows])
  return ok({codes})
 }
 if(op==='code'){
  const hash=await digest(clean(b.code,80).replace(/[-\s]/g,'').toLowerCase())
  const row=await one("DELETE FROM recovery_methods WHERE kind='code' AND key_id=? RETURNING uid",hash)
  if(!row)invalid()
  return verified(row.uid)
 }
 if(op==='pin-set'||op==='pin'){
  if(typeof b.pin!=='string'||!/^\d{6}$/.test(b.pin))fail(400,'Enter six digits.')
  if(op==='pin-set'){
   await password()
   const device=rand(),salt=rand()
   await db.batch([stmt("DELETE FROM recovery_methods WHERE uid=? AND kind='pin'",account.id),
    stmt("INSERT INTO recovery_methods(kind,key_id,uid,material,created) VALUES('pin',?,?,?,?)",await digest(device),account.id,salt+':'+await derive(device+b.pin,salt),now())])
   return ok({device})
  }
  const device=clean(b.device,88),key=await digest(device)
  const row=await one("UPDATE recovery_methods SET failures=failures+1 WHERE kind='pin' AND key_id=? AND failures<5 RETURNING *",key)
  if(!row)fail(403,'This device is unavailable or locked. Use another method and set a new PIN.')
  const [salt,expected]=row.material.split(':')
  if(!equal(await derive(device+b.pin,salt),expected))invalid()
  await run("UPDATE recovery_methods SET failures=0 WHERE kind='pin' AND key_id=?",key)
  return verified(row.uid)
 }
 if(op==='pair'){
  await limit('pair:'+ip,10)
  const code=Array.from(crypto.getRandomValues(new Uint16Array(4)),i=>String(i%1000).padStart(3,'0')).join('')
  return ok({code,ticket:await requestTicket('pair',null,await digest('pair:'+code),120000)})
 }
 if(op==='approve'){
  if(!account)fail(401,'Sign in on a trusted device.')
  await limit('approve:'+account.id,8)
  const hash=await digest('pair:'+clean(b.code,32).replace(/\s/g,''))
  const update=await run("UPDATE recovery_requests SET uid=? WHERE purpose='pair' AND detail=? AND expires>? AND uid IS NULL",account.id,hash,now())
  if(!update.changes)invalid()
  return ok({ok:true})
 }
 if(op==='poll'){
  const key=await digest(clean(b.ticket,88))
  const row=await one("DELETE FROM recovery_requests WHERE ticket=? AND purpose='pair' AND uid IS NOT NULL AND expires>? RETURNING uid",key,now())
  if(row)return verified(row.uid)
  if(!await one("SELECT ticket FROM recovery_requests WHERE ticket=? AND purpose='pair' AND expires>?",key,now()))invalid()
  return ok({pending:true})
 }
 if(op==='finish'){
  const reset=b.reset===true
  if(reset&&(typeof b.password!=='string'||b.password.length<8||b.password.length>128))fail(400,'Use 8–128 characters.')
  const row=await take(b.ticket,'verified')
  const owner=await one("SELECT pass FROM users WHERE id=? AND pass<>'disabled'",row.uid)
  const [salt,tag]=row.detail.split(':')
  if(!owner||!equal(await digest(owner.pass+salt),tag))invalid()
  const token=id()+id(),hash=await digest(token),steps=[]
  let current=owner.pass
  if(reset){
   const s=id()
   current=s+':'+await derive(b.password,s)
   steps.push(stmt('UPDATE users SET pass=? WHERE id=? AND pass=?',current,row.uid,owner.pass))
   for(const table of ['call_devices','sessions','recovery_requests'])steps.push(stmt('DELETE FROM '+table+' WHERE uid=? AND EXISTS(SELECT 1 FROM users WHERE id=? AND pass=?)',row.uid,row.uid,current))
  }
  steps.push(stmt('INSERT INTO sessions SELECT ?,id,? FROM users WHERE id=? AND pass=?',hash,now()+604800000,row.uid,current))
  const result=await db.batch(steps)
  if(!result.at(-1).meta.changes)invalid()
  return authResult(token)
 }
 const kind=b.kind
 if(!['passkey','platform','android'].includes(kind))invalid()
 const native=kind==='android'
 if(op==='challenge'){
  const enrolling=b.enroll===true
  if(enrolling)await password()
  const test=b.test===true
  if(test&&(!account||enrolling))invalid()
  const challenge=await requestTicket((enrolling?'register:':test?'test:':'login:')+kind,enrolling||test?account.id:null)
  return ok({challenge,rp:url.hostname})
 }
 if(op==='register'||op==='assert'){
  const enroll=op==='register',challenge=clean(b.challenge,88)
  const test=b.test===true
  if(test&&(enroll||!account))invalid()
  const req=await take(challenge,(enroll?'register:':test?'test:':'login:')+kind)
  if(test&&req.uid!==account.id)invalid()
  if(enroll&&(!account||account.id!==req.uid))invalid()
  const keyId=clean(b.keyId,2048)
  if(!keyId||keyId!==b.keyId||decode(keyId).length<8)invalid()
  const alg={name:'ECDSA',namedCurve:'P-256'}
  let signed=encoder.encode('ConnectChat recovery '+challenge)
  if(!native){
   const client=decode(b.client),auth=decode(b.auth)
   let x
   try{x=JSON.parse(new TextDecoder().decode(client))}catch{invalid()}
   const appOrigin=kind==='passkey'&&url.origin==='https://connectchat-akh-7ed05.prajwal-9637.chatgpt.site'&&x.origin==='android:apk-key-hash:m45JvAD306Gz26l6bUGduzhTTKlsy3zp2LlK2r17ZBM'
   if(x.type!==(enroll?'webauthn.create':'webauthn.get')||(!appOrigin&&x.origin!==url.origin)||x.crossOrigin||x.challenge!==challenge)invalid()
   if(auth.length<37||(auth[32]&5)!==5||btoa(String.fromCharCode(...auth.slice(0,32)))!==await digest(url.hostname))invalid()
   signed=new Uint8Array([...auth,...new Uint8Array(await crypto.subtle.digest('SHA-256',client))])
  }
  const keyHash=await digest(keyId)
  const saved=enroll?null:await one('SELECT uid,material FROM recovery_methods WHERE key_id=? AND kind=?',keyHash,kind)
  if(!enroll&&!saved)invalid()
  try{
   const pub=await crypto.subtle.importKey('spki',decode(enroll?b.publicKey:saved.material),alg,false,['verify'])
   if(!enroll||native){
    // Convert ASN.1 DER (WebAuthn and Android) to Web Crypto P1363.
    const sig=decode(b.signature)
    if(sig[0]!==48||sig[1]!==sig.length-2)invalid()
    const raw=new Uint8Array(64)
    let pos=2
    for(const offset of [0,32]){
     if(sig[pos++]!==2)invalid()
     const len=sig[pos++]
     if(!len||len>33||pos+len>sig.length||(sig[pos]&128)||(len===33&&sig[pos]!==0))invalid()
     raw.set(sig.slice(pos,pos+len).slice(-32),offset+32-Math.min(len,32))
     pos+=len
    }
    if(pos!==sig.length||!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},pub,raw,signed))invalid()
   }
  }catch{invalid()}
  if(test){
   if(saved.uid!==account.id)invalid()
   return ok({checked:true})
  }
  if(!enroll)return verified(saved.uid)
  const result=await run('INSERT OR IGNORE INTO recovery_methods(kind,key_id,uid,material,created) VALUES(?,?,?,?,?)',kind,keyHash,account.id,b.publicKey,now())
  if(!result.changes)fail(409,'Already enrolled.')
  return ok({ok:true})
 }
 invalid()
}
const client=env.GOOGLE_CLIENT_ID||''
const enabled=/^[0-9]+-[A-Za-z0-9_-]+[.]apps[.]googleusercontent[.]com$/.test(client)
if(p==='/api/google/config'&&!post)return ok({enabled})
async function googleTicket(purpose,consume){
 const code=clean(b.code,100)
 const key=await digest(code)
 const sql=consume?'DELETE FROM google_tickets WHERE ':'SELECT * FROM google_tickets WHERE '
 const row=await one(sql+'ticket=? AND purpose=? AND expires>?'+(consume?' RETURNING *':''),key,purpose,now())
 if(!row)fail(400,'Invalid or expired code. Start again.')
 return row
}
if(p.startsWith('/api/google/')){
 if(!enabled)fail(503,'Google sign-in has not been enabled.')
 if(post)await limit('google:'+await digest(request.headers.get('cf-connecting-ip')||'shared'),30)
 if(p==='/api/google/start'&&post){
  if(!['link','login'].includes(b.purpose))fail(400,'Choose login or link')
  const nonce=id()+id()
  await run('DELETE FROM google_tickets WHERE expires<=?',now())
  await run('INSERT INTO google_tickets(ticket,purpose,expires) VALUES(?,?,?)',await digest(nonce),'nonce:'+b.purpose,now()+300000)
  return ok({client,nonce})
 }
 if(p==='/api/google/verify'&&post){
  const ticket=await one("DELETE FROM google_tickets WHERE ticket=? AND purpose IN ('nonce:login','nonce:link') AND expires>? RETURNING purpose",await digest(clean(b.nonce,80)),now())
  if(!ticket)fail(400,'Restart Google sign-in.')
  const g=await verifyGoogle(b.credential,client,b.nonce)
  const purpose=ticket.purpose.slice(6)
  if(purpose==='login'&&!await one('SELECT uid FROM google_links WHERE subject=?',g.sub))fail(403,'This Google account is not linked. Sign in with your username and link it in Settings first.')
  const code=b64url(crypto.getRandomValues(new Uint8Array(24)))
  await run('INSERT INTO google_tickets VALUES(?,?,?,?,?)',await digest(code),purpose,g.sub,g.email,now()+120000)
  return ok({code,email:g.email,purpose})
 }
 if(p==='/api/google/login'&&post){
  const proof=await googleTicket('login',true)
  const token=id()+id()
  const result=await run("INSERT INTO sessions SELECT ?,u.id,? FROM users u JOIN google_links g ON g.uid=u.id WHERE g.subject=? AND u.pass<>'disabled'",await digest(token),now()+604800000,proof.subject)
  if(!result.changes)fail(401,'Google account unavailable')
  return authResult(token)
 }
}
if(post&&(p==='/api/signup'||p==='/api/login')){
 if(b.addAccount===true&&p!=='/api/login')fail(400,'Use an existing account')
 const handle=clean(b.handle,33).toLowerCase(),name=clean(b.name,60)
 const ip=await digest(request.headers.get('cf-connecting-ip')||'shared')
 await limit('auth:'+ip,30)
 if(!/^[a-z0-9_]{3,32}$/.test(handle))fail(400,'Username must have 3–32 letters A–Z, numbers or underscores. No spaces or @.')
 if(typeof b.password!=='string'||b.password.length<8||b.password.length>128)fail(400,'Password must have 8–128 characters.')
 await limit('handle:'+handle,10)
 await run('DELETE FROM limits WHERE expires<?',now())
 await run('DELETE FROM sessions WHERE expires<?',now())
 const token=id()+id(),hash=await digest(token)
 let uid
 if(p==='/api/signup'){
  if(!name)fail(400,'Enter a display name')
  await limit('signup:'+ip,12,3600000)
  const salt=id(),pass=salt+':'+await derive(b.password,salt)
  uid=id()
  const created=await run('INSERT OR IGNORE INTO users(id,name,handle,pass,seen) VALUES(?,?,?,?,?)',uid,name,handle,pass,now())
  if(!created.changes)fail(409,'Username unavailable. Choose another.')
 }else{
  const row=await one("SELECT id,pass FROM users WHERE handle=? AND pass<>'disabled'",handle)
  const [salt,expected]=(row?.pass||'invalid:invalid').split(':')
  const actual=await derive(b.password,salt)
  if(!row||!equal(actual,expected))fail(401,'Incorrect username or password')
  uid=row.id
 }
 if(b.addAccount===true){
  const current=await sessionUser(session)
  if(!current||current.id!==b.owner||p!=='/api/login')fail(403,'Sign in again')
  if(second&&await sessionUser(second))fail(409,'Remove the other account first.')
  if(uid===current.id)fail(400,'This account is already signed in.')
  await run('INSERT INTO sessions VALUES(?,?,?)',hash,uid,now()+604800000)
  return authResult(session+'~'+token)
 }
 await run('INSERT INTO sessions VALUES(?,?,?)',hash,uid,now()+604800000)
 return authResult(token)
}
if(post&&p==='/api/logout'){
 if(second){
  const parked=await digest(second)
  await run('DELETE FROM call_devices WHERE session_hash=?',parked)
  await run('DELETE FROM sessions WHERE token=?',parked)
 }
 await run('DELETE FROM call_devices WHERE session_hash=?',sessionHash)
 await run('DELETE FROM sessions WHERE token=?',sessionHash)
 return authResult('')
}
if(!session)fail(401,'Sign in required')
const knownDevice=p==='/api/state'?url.searchParams.get('device'):''
const u=await one("SELECT u.id,u.name,u.handle,u.about,u.photo,u.seen,s.expires AS sessionEnds,(SELECT device FROM device_keys WHERE uid=u.id AND device=?) AS registeredDevice FROM sessions s JOIN users u ON u.id=s.uid WHERE s.token=? AND s.expires>? AND u.pass<>'disabled'",knownDevice||'',sessionHash,now())
if(!u)fail(401,'Sign in required')
const uid=u.id,registeredDevice=u.registeredDevice
if(p==='/api/keys/register'&&b.owner&&b.owner!==uid)fail(409,'Account changed. Reload Vynk.')
const sessionEnds=u.sessionEnds;delete u.sessionEnds;delete u.registeredDevice
if(p==='/api/accounts'){
 const other=second?await sessionUser(second):null
 if(!post)return ok({other:other||null})
 if(!other||b.owner!==uid||b.other!==other.id)fail(409,'Account expired or changed. Reopen Accounts.')
 if(b.action==='switch'){
  await run('DELETE FROM call_devices WHERE session_hash=?',sessionHash)
  return authResult(second+'~'+session)
 }
 if(b.action==='remove'){
  const parked=await digest(second)
  await run('DELETE FROM call_devices WHERE session_hash=?',parked)
  await run('DELETE FROM sessions WHERE token=?',parked)
  return authResult(session)
 }
 fail(400,'Invalid account action')
}

if(p==='/api/google/status'&&!post)return ok({email:(await one('SELECT email FROM google_links WHERE uid=?',uid))?.email||null})
if(p==='/api/google/preview'&&post)return ok({email:(await googleTicket('link',false)).email})
if(post&&(p==='/api/google/link'||p==='/api/google/unlink')){
 await limit('google-link:'+uid,8)
 const {pass}=await one('SELECT pass FROM users WHERE id=?',uid)
 const [salt,expected]=pass.split(':')
 if(typeof b.password!=='string'||b.password.length>128||!equal(await derive(b.password,salt),expected))fail(403,'Incorrect Vynk password')
 if(p==='/api/google/unlink'){
  await run('DELETE FROM google_links WHERE uid=?',uid)
  return ok({ok:true})
 }
 const g=await googleTicket('link',true)
 if(b.email!==g.email)fail(400,'Confirm this Google address first.')
 const result=await run('INSERT OR IGNORE INTO google_links VALUES(?,?,?)',uid,g.subject,g.email)
 if(!result.changes)fail(409,'An account is already linked. Unlink it first.')
 return ok({ok:true})
}
if(!post&&p==='/api/music/india')return ok({links:[]})
if(!post&&p==='/api/music/search'){
 const words=clean(url.searchParams.get('q')||'',80).normalize('NFC').toLowerCase().split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean)
 // Scores of traditional and classical melodies, plus original loops.
 const tunes=[
 ['Baraat Beats','Bollywood style · Dance · Original',222,'8 8 A C 8 A C D C A 9 8 6 8 9 A C C D F D C A C 9 8 6 5 6 8 - -','बारात शादी पार्टी bollywood बॉलीवुड बॉलीवुड शादी wedding hindi हिन्दी हिंदी'],
 ['Dil Ki Dhoop','Bollywood style · Love · Original',149,'8 9 A - C A 9 8 6 8 9 - 8 6 5 - 5 6 8 9 A C D - C A 9 8 9 6 8 -','दिल की धूप प्यार bollywood बॉलीवुड romantic hindi हिन्दी हिंदी'],
 ['Mumbai Nights','Bollywood style · Party · Original',212,'6 6 A 6 C A 9 6 5 5 9 5 C 9 8 5 4 4 8 4 B 8 6 4 5 6 8 9 A 9 6 -','मुंबई bollywood बॉलीवुड hindi हिन्दी हिंदी'],
 ['Sawan Ki Bansuri','Hindi style · Flute · Original',136,'5 8 9 A 9 8 6 - 5 6 8 A C A 9 - A C D - C A 9 8 6 5 6 8 9 8 - -','सावन की बांसुरी बारिश hindi हिन्दी हिंदी rain monsoon'],
 ['Chaand Ka Safar','Hindi style · Romantic · Original',118,'6 - 9 A C - A 9 8 9 6 - 5 - - - 6 8 9 A C D F - D C A 9 8 6 - -','चाँद का सफर चांद प्यार hindi हिन्दी हिंदी love'],
 ['Ganga Aarti','Hindi style · Bells · Original',108,'8 8 9 8 5 6 5 - 8 9 A 9 8 6 8 - C C D C A 9 A - 8 9 6 5 6 8 - -','गंगा आरती भजन hindi हिन्दी हिंदी devotional bhajan'],
 ['Mahanadi Sandhya','Odia style · Flute · Original',142,'5 6 8 9 6 8 5 - 6 8 A C A 9 8 - D C A C 9 8 6 5 6 9 8 6 5 - - -','ମହାନଦୀ ସନ୍ଧ୍ୟା ଓଡ଼ିଆ ଓଡିଆ ଓଡ଼ିଶା ଓଡିଶା oriya odisha odia calm'],
 ['Sambalpuri Jhumar','Odia style · Dance · Original',234,'8 6 8 C 9 8 6 5 6 8 9 A 9 6 8 - C D C A 9 A C 9 8 6 5 6 9 8 8 -','ସମ୍ବଲପୁରୀ ଝୁମର ଓଡ଼ିଆ ଓଡିଆ ଓଡ଼ିଶା ଓଡିଶା sambalpuri oriya odisha odia folk party'],
 ['Puri Sakala','Odia style · Bells · Original',128,'8 - 5 6 8 9 8 - A 9 8 6 5 6 5 - 8 9 A C A C D - C A 9 8 6 8 - -','ପୁରୀ ସକାଳ ଭଜନ ଓଡ଼ିଆ ଓଡିଆ ଓଡ଼ିଶା ଓଡିଶା oriya odisha odia devotional bhajan'],
 ['Happy Birthday','Party · Bells',100,'5 5 6 - 5 - 8 - 7 - - - 5 5 6 - 5 - 9 - 8 - - - 5 5 C - A - 8 - 7 - 6 - B B A - 8 - 9 - 8 - - -'],
 ['Ode to Joy','Beethoven · Piano',120,'A A B C C B A 9 8 8 9 A A - 9 - A A B C C B A 9 8 8 9 A 9 - 8 -'],
 ['Twinkle Twinkle Little Star','Lullaby · Bells',98,'8 8 C C D D C - B B A A 9 9 8 - C C B B A A 9 - C C B B A A 9 - 8 8 C C D D C - B B A A 9 9 8 -'],
 ['Jingle Bells','Christmas · Bells',138,'A A A - A A A - A C 8 9 A - - - B B B B B A A A A 9 9 A 9 - C - A A A - A A A - A C 8 9 A - - - B B B B B A A A C C B 9 8 - - -'],
 ['Monsoon Chai','Chill · Rain · Piano',148,'6 8 9 A C A 9 8 5 6 8 9 A 8 6 5 6 8 9 A D C A 9 8 6 5 3 5 6 - -'],
 ['Evening Raga','Indian · Calm · Plucked',166,'8 9 A C D C A 9 8 6 5 6 8 - - - 9 A C D F D C A 9 A 9 8 6 8 - -'],
 ['Wedding Lights','Indian · Dance · Party',208,'8 8 C 8 A C D C A 9 8 9 6 5 6 5 8 8 C 8 A C D F D C A C 9 8 6 8'],
 ['Moonlit Walk','Love · Romantic · Piano',96,'6 8 A C A 8 6 - 4 6 8 B 8 6 4 - 5 7 9 C 9 7 5 - 6 8 A D C A 8 -'],
 ['Coastal Drive','Travel · Happy · Guitar',174,'8 A C A 8 9 A 8 6 8 A C D C A 8 4 6 8 A B A 8 6 5 7 9 C 9 7 5 7'],
 ['After the Rain','Sad · Soft · Piano',86,'A 9 8 6 5 6 8 - 9 8 6 5 4 5 6 - 8 6 5 3 2 3 5 - 6 5 3 2 1 - - -'],
 ['Neon Skyline','Workout · Dance · Synth',220,'6 C 6 A 6 C 6 D 4 B 4 8 4 B 4 C 5 C 5 9 5 C 5 D 6 A C D F D C A'],
 ['Sunday Sunrise','Morning · Peaceful · Bells',126,'8 - A C D - C A 9 - A B C - A 9 8 - 9 A C - D F D - C A 9 - 8 -']
 ]
 const matches=fields=>words.every(w=>fields.join(' ').normalize('NFC').toLowerCase().includes(w))
 const tracks=tunes.filter(([name,tag,,,aliases])=>matches([name,tag,aliases])).map(([name,tag,bpm,score])=>({name,tag,bpm,score}))
 const recordings=[
  {file:'hindi.mp3',name:'Binbataye',tag:'Hindi pop · Gadadharadas',words:'bin bataye बिन बताए बिनबताये हिंदी हिन्दी',by:'Gadadharadas',source:'Binbataye_Hindi_pop.oga',license:'3.0'},
  {file:'odia.mp3',name:'Dhumpa Sangitare Bali',tag:'Odia folk · Gadadhara Dhumpa Parisada',words:'ଓଡ଼ିଆ ଓଡିଆ ଢୁମ୍ପା ଧୁମ୍ପା ସଙ୍ଗୀତ ଗୀତ ଓଡ଼ିଶା odisha oriya odissi Khandapada Prateek Pattanaik',by:'Gadadhara Dhumpa Parisada, recorded by Prateek Pattanaik',source:'Dhumpa_Sangita_of_Khandapada,_Odisha_by_Gadadhara_Dhumpa_Parisada.ogg',license:'4.0'},
  {file:'bollywood.mp3',name:'Dhol Ki Raat',tag:'Bollywood style · Original instrumental',words:'बॉलीवुड ढोल की रात dance wedding party hindi हिंदी हिन्दी'}
 ]
 const clips=recordings.filter(t=>matches([t.name,t.tag,t.words]))
 return ok({tracks:[...clips,...tracks],links:[]})
}
if(!post&&(p==='/api/music/commons'||p==='/api/music/audio')){
 await limit('catalog:'+uid,24)
 const audio=p.endsWith('/audio'),id=url.searchParams.get('id')||''
 const query=clean(url.searchParams.get('q')||'',80).replace(/[^\p{L}\p{N}\p{M} ]/gu,' ').trim()
 if(audio?!/^[1-9]\d{0,10}$/.test(id):!query)fail(400,'Enter a song title.')
 const params=new URLSearchParams({action:'query',format:'json',formatversion:'2',prop:'imageinfo',iiprop:'url|size|mime|extmetadata',iiextmetadatafilter:'LicenseShortName',...(audio?{pageids:id}:{generator:'search',gsrnamespace:'6',gsrlimit:'25',gsrsearch:query+' filetype:audio hastemplate:cc-zero'})})
 const headers={'User-Agent':'Vynk/5.20.0 (https://connectchat-akh-7ed05.prajwal-9637.chatgpt.site/)'}
 async function remote(target){
  try{
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000)
   try{
    const r=await fetch(target,{headers,redirect:'error',signal:controller.signal})
    if(r.ok&&Number(r.headers.get('content-length')||0)<=12582912)return r
   }finally{clearTimeout(timer)}
  }catch{}
  fail(503,'Commons is temporarily unavailable.')
 }
 const response=await remote('https://commons.wikimedia.org/w/api.php?'+params)
 const result=await response.json()
 if(result.error)fail(503,'Search unavailable.')
 const tracks=[]
 for(const page of result.query?.pages||[]){
  const f=page.imageinfo?.[0]
  if(page.ns!==6||!/^CC0(?: 1\.0)?$/i.test(f?.extmetadata?.LicenseShortName?.value||'')||!/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\//.test(f.url)||!/^audio\/(mpeg|ogg|wav|x-wav|flac|webm)$/.test(f.mime)||!(f.size>0&&f.size<=12582912))continue
  if(audio&&String(page.pageid)===id){
   const stream=await remote(f.url)
   return new Response(stream.body,{headers:{'content-type':f.mime,'cache-control':'private, max-age=300','x-content-type-options':'nosniff'}})
  }
  tracks.push({id:page.pageid,name:page.title.slice(5).replace(/\.[^.]+$/,''),tag:'Commons · CC0 · '+(f.size/1048576).toFixed(1)+' MB'})
 }
 if(audio)fail(404,'Recording unavailable.')
 return ok({tracks})
}
if(post){
 if(p==='/api/media')await limit('media:'+uid,360);else await limit('write:'+uid,180)
 if(p==='/api/message'&&b.attachment)await limit('upload:'+uid,30,3600000)
 if(p==='/api/chat')await limit('create:'+uid,20)

}
if(p==='/api/state'&&now()-u.seen>12000){
 const stale=await q('SELECT id,photo,video,music FROM status WHERE created<=? LIMIT 12',now()-86400000)
 for(const item of stale){
  if(item.music)try{await env.BUCKET.delete(item.music)}catch{continue}
  if(item.photo||item.video)try{await env.BUCKET.delete(item.photo||item.video)}catch{continue}
  await run('DELETE FROM status WHERE id=?',item.id)
 }
 await run('DELETE FROM live_locations WHERE updated<=? OR until_ms<=?',now()-60000,now())
 await run('DELETE FROM media_window WHERE created<?',now()-10000)
 await run("UPDATE calls SET state='missed' WHERE state='ringing' AND created<? AND (caller=? OR callee=?)",now()-60000,uid,uid)
}
const member=async(cid,user)=>{if(!await one('SELECT 1 FROM members WHERE cid=? AND uid=?',cid,user))fail(403,'Conversation unavailable')}
const blocked=(a,d)=>one('SELECT 1 FROM blocks WHERE (uid=? AND other=?) OR (uid=? AND other=?)',a,d,d,a)
// The message contains only an encrypted label. Store a single replaceable encrypted fix.
if(p==='/api/live-location'){
 const mid=Number(post?b.mid:url.searchParams.get('mid'))
 const t=now()
 if(post&&b.action==='stop'){
  if(!Number.isSafeInteger(mid))fail(400,'Missing message')
  await run('DELETE FROM live_locations WHERE mid=? AND owner=?',mid,uid)
  return ok({stopped:true})
 }
 const starting=post&&b.action==='start'
 if(!starting&&!Number.isSafeInteger(mid))fail(400,'Invalid message')
 const share=starting?null:await one(`SELECT l.* FROM live_locations l JOIN messages m ON m.id=l.mid
 WHERE l.mid=? AND m.deleted=0 AND m.edited=0 AND m.sender=l.owner AND m.cid=l.cid
 AND l.until_ms>? AND l.updated>? AND NOT EXISTS(SELECT 1 FROM expiring WHERE mid=l.mid AND expires<=?)`,mid,t,t-60000,t)
 if(!starting&&!share)fail(410,'Live location ended')
 const cid=starting?clean(b.cid,80):share.cid,owner=starting?uid:share.owner
 if(post&&owner!==uid)fail(403,'Only the sender can update')
 await member(cid,uid)
 const room=await one('SELECT kind FROM chats WHERE id=?',cid)
 if(!['direct','group'].includes(room?.kind))fail(403,'Use a chat or group')
 const people=(await q('SELECT uid FROM members WHERE cid=? ORDER BY uid',cid)).map(x=>x.uid)
 const audience=JSON.stringify(people)
 const conflict=await one('SELECT 1 FROM blocks b JOIN members m ON m.cid=? AND ((b.uid=? AND b.other=m.uid) OR (b.other=? AND b.uid=m.uid)) LIMIT 1',cid,owner,owner)
 if(conflict||!people.includes(owner)||people.length<2||(!starting&&share.audience!==audience)){
  if(share)await run('DELETE FROM live_locations WHERE mid=?',mid)
  fail(403,'Sharing unavailable. Check chat membership and blocked contacts.')
 }
 if(!post)return ok({point:share.point,updated:share.updated,until:share.until_ms,now:t})
 const envelope=x=>typeof x==='string'&&x.startsWith('CC2:')&&x.length<=160000
 if(!envelope(b.point))fail(400,'Encrypted point required')
 if(starting){
  if(![15,60,480].includes(b.minutes)||!envelope(b.label)||!Array.isArray(b.members)||JSON.stringify(b.members.slice().sort())!==audience)fail(400,'Check duration and participants')
  const expiry=await one('SELECT seconds FROM expiry WHERE cid=?',cid)
  const until=t+Math.min(b.minutes*60,expiry?.seconds||Infinity)*1000
  const r=await run("INSERT INTO messages(cid,sender,body,kind,created) VALUES(?,?,?,'text',?)",cid,uid,b.label,t)
  const id=Number(r.last_row_id)
  if(expiry?.seconds)await run('INSERT INTO expiring VALUES(?,?)',id,t+expiry.seconds*1000)
  await run('INSERT OR REPLACE INTO live_locations(mid,cid,owner,audience,point,updated,until_ms) VALUES(?,?,?,?,?,?,?)',id,cid,uid,audience,b.point,t,until)
  return ok({id,until,now:t})
 }
 if(b.action!=='update')fail(400,'Unknown action')
 const changed=await run('UPDATE live_locations SET point=?,updated=? WHERE mid=? AND owner=? AND until_ms>? AND updated>?',b.point,t,mid,uid,t,t-60000)
 if(!changed.changes)fail(410,'Live location ended')
 return ok({until:share.until_ms,now:t})
}
// The phone checks the authenticated unread endpoint before displaying anything.
const fcmSecret=env.FCM_ANDROID_CLIENT&&env.FCM_SERVICE_ACCOUNT
if(p==='/api/push-config'&&!post)return ok({client:fcmSecret?env.FCM_ANDROID_CLIENT||'':''})
async function sendWake(device,seconds){
 const auth=await fcmAuth(fcmSecret)
 const message={token:device.token,data:device.challenge?{event:'unread',challenge:device.challenge}:{event:'unread'},android:{priority:'HIGH',ttl:seconds+'s',collapse_key:'unread',restricted_package_name:'in.connectchat.stable'}}
 const response=await fetch('https://fcm.googleapis.com/v1/projects/'+auth.project+'/messages:send',{
  method:'POST',redirect:'error',headers:{Authorization:'Bearer '+auth.bearer,'content-type':'application/json'},body:JSON.stringify({message})
 })
 if(response.ok)return true
 if(response.status===401)fcmCache=null
 if(response.status===404){
  const data=await response.json()
  if(data.error?.details?.some(x=>x.errorCode==='UNREGISTERED'))
   await run('DELETE FROM fcm_devices WHERE token=? AND session_hash=?',device.token,device.session_hash)
 }
 return false
}
if(p==='/api/android-push'&&post){
 if(b.disable===true){
  await run('DELETE FROM fcm_devices WHERE session_hash=?',sessionHash)
  return ok({enabled:false})
 }
 if(!fcmSecret)return ok({enabled:false})
 await limit('android-push:'+uid,12)
 if(typeof b.token!=='string'||!/^[-A-Za-z0-9_:.]{40,4096}$/.test(b.token))fail(400,'Invalid notification token')
 const device={token:b.token,session_hash:sessionHash,challenge:typeof b.challenge==='string'&&/^[a-f0-9-]{36}$/.test(b.challenge)?b.challenge:null}
 const accepted=await sendWake(device,30).catch(()=>false)
 if(!accepted)fail(503,'Push registration unavailable')
 await run('INSERT OR REPLACE INTO fcm_devices(token,session_hash,created) VALUES(?,?,?)',device.token,sessionHash,now())
 return ok({enabled:true})
}
async function notifyAndroid(cid,mid,ttl){
 const devices=await q(`SELECT d.token,d.session_hash FROM members a
 JOIN sessions s ON s.uid=a.uid JOIN fcm_devices d ON d.session_hash=s.token
 JOIN messages m ON m.id=? AND m.cid=a.cid
 WHERE a.cid=? AND a.uid<>m.sender AND a.muted=0 AND a.archived=0 AND a.lastread<m.id AND m.deleted=0
 AND s.expires>? AND NOT EXISTS(SELECT 1 FROM blocks WHERE (uid=a.uid AND other=m.sender) OR (uid=m.sender AND other=a.uid))
 ORDER BY d.created DESC`,mid,cid,now())
 if(!devices.length)return
 await fcmAuth(fcmSecret)
 for(let i=0;i<devices.length;i+=5)
  await Promise.allSettled(devices.slice(i,i+5).map(d=>sendWake(d,Math.min(300,ttl||300))))
}
const pushKey=env.CALL_VAPID_JWK
async function notifyContact(target){
 if(!pushKey)return
 const devices=await q('SELECT d.endpoint FROM call_devices d JOIN sessions s ON s.token=d.session_hash AND d.uid=s.uid WHERE d.uid=? AND s.expires>? ORDER BY d.created DESC LIMIT 5',target,now())
 await Promise.allSettled(devices.map(async d=>{
  const status=await wake(d.endpoint,pushKey,url.origin)
  if([404,410].includes(status))await run('DELETE FROM call_devices WHERE endpoint=? AND uid=?',d.endpoint,target)
 }))
}
// ExpressTURN free accounts supply a host, ICE username and password.
let expressRelay
if(env.EXPRESS_TURN){
 try{
  const config=JSON.parse(env.EXPRESS_TURN)
  if(Array.isArray(config)&&config.length===3&&config.every(v=>typeof v==='string'&&v.length>0&&v.length<=256)){
   const [host,username,credential]=config
   if(/^(?:[a-z0-9-]{1,63}\.)+expressturn\.com$/i.test(host))
    expressRelay={username,credential,urls:['turn:'+host+':3478?transport=udp','turn:'+host+':3478?transport=tcp']}
  }
 }catch{}
}
let relayPair
if(env.METERED_ICE_PAIR){
 try{
  const pair=JSON.parse(env.METERED_ICE_PAIR)
  if(Array.isArray(pair)&&pair.length===2&&pair.every(v=>typeof v==='string'&&v.length>0&&v.length<=256))relayPair=pair
 }catch{}
}
const metered=!!relayPair||typeof env.METERED_API_KEY==='string'&&env.METERED_API_KEY.length>0&&/^[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$/i.test(env.METERED_APP||'')
const selfHosted=env.TURN_SHARED_SECRET?.length>=32&&/^[a-z0-9.-]+$/i.test(env.TURN_HOST||'')
if(p==='/api/call-settings'&&!post){
 return ok({key:pushKey?vapidPublic(JSON.parse(pushKey)):null,enabled:!!await one('SELECT 1 FROM call_devices WHERE session_hash=? AND uid=?',sessionHash,uid),relayService:[expressRelay&&'ExpressTURN',selfHosted?'Private relay':metered?'Metered':env.TURN_KEY_ID&&env.TURN_API_TOKEN?'Cloudflare':null].filter(Boolean).join(' + ')||null,turn:!!(expressRelay||metered||(env.TURN_KEY_ID&&env.TURN_API_TOKEN)||selfHosted)})
}
if(p==='/api/call-alerts'&&post){
 if(b.disable){await run('DELETE FROM call_devices WHERE session_hash=?',sessionHash);return ok({enabled:false})}
 if(!pushKey)fail(503,'Call notifications are unavailable on this server.')
 if(b.test){
  await limit('test:'+uid,3)
  const d=await one('SELECT endpoint FROM call_devices WHERE session_hash=? AND uid=?',sessionHash,uid)
  if(!d)fail(400,'Enable alerts on this device first.')
  const status=await wake(d.endpoint,pushKey,url.origin).catch(()=>0)
  if(status<200||status>=300)fail(502,'Push delivery failed. Disable and enable alerts, then retry.')
  return ok({sent:true})
 }
 if(typeof b.endpoint!=='string'||!validPush(b.endpoint))fail(400,'Unsupported push service')
 await db.batch([stmt('DELETE FROM call_devices WHERE session_hash=? OR session_hash NOT IN (SELECT token FROM sessions WHERE expires>?)',sessionHash,now()),stmt('INSERT OR REPLACE INTO call_devices VALUES(?,?,?,?)',b.endpoint,uid,sessionHash,now())])
 return ok({enabled:true})
}
if(p==='/api/ringing'&&!post){
 const call=await one("SELECT c.id,c.kind,c.created,c.caller FROM calls c WHERE callee=? AND state='ringing' AND created>? AND NOT EXISTS (SELECT 1 FROM blocks WHERE (uid=c.callee AND other=c.caller) OR (uid=c.caller AND other=c.callee)) ORDER BY created DESC LIMIT 1",uid,now()-55000)
 const result={call:call||null,serverTime:now()}
 if(url.searchParams.get('messages')==='1'){
  const latest=await one(`SELECT m.id,m.created,(SELECT expires FROM expiring WHERE mid=m.id) deadline FROM members a JOIN messages m ON m.cid=a.cid
    WHERE a.uid=? AND a.muted=0 AND a.archived=0 AND m.sender<>a.uid AND m.deleted=0
    AND m.id>a.lastread AND m.created>? AND NOT EXISTS(SELECT 1 FROM expiring WHERE mid=m.id AND expires<=?)
    AND NOT EXISTS(SELECT 1 FROM blocks WHERE (uid=a.uid AND other=m.sender) OR (uid=m.sender AND other=a.uid))
    ORDER BY m.id DESC LIMIT 1`,uid,now()-86400000,now())
  result.messageOwner=uid
  result.messageId=latest?.id||0
  result.messageAgeMs=latest?Math.max(0,now()-latest.created):0
  result.messageTTL=latest?Math.max(0,Math.min(latest.created+86400000,latest.deadline??Infinity)-now()):0
 }
 return ok(result)
}
if(p==='/api/ice'&&post){
 const servers=[{urls:'stun:stun.l.google.com:19302'}]
 if(!expressRelay&&!selfHosted&&!metered&&(!env.TURN_KEY_ID||!env.TURN_API_TOKEN))return ok({servers})
 // A probe checks account eligibility without guessing the first contact or exposing a block.
 const probe=b.probe===true&&b.target===undefined
 const contact=clean(b.target,80)
 const eligible=await one(`SELECT 1 FROM members a JOIN members b ON a.cid=b.cid
  JOIN chats c ON c.id=a.cid WHERE c.kind='direct' AND a.uid=? AND b.uid<>a.uid
  AND (?=1 OR b.uid=?) AND NOT EXISTS(SELECT 1 FROM blocks x
   WHERE (x.uid=a.uid AND x.other=b.uid) OR (x.uid=b.uid AND x.other=a.uid)) LIMIT 1`,uid,probe?1:0,contact)
 if(!eligible){
  if(probe)return ok({servers,relayStatus:'no-contact'})
  fail(403,'Contact unavailable')
 }
 await limit((probe?'turnCheck:':'turn:')+uid,probe?4:8,3600000)
 if(expressRelay)servers.push(expressRelay)
 if(selfHosted){
  const host=env.TURN_HOST
  const username=(Math.floor(now()/1000)+7200)+':'+uid
  const key=await crypto.subtle.importKey('raw',encoder.encode(env.TURN_SHARED_SECRET),{name:'HMAC',hash:'SHA-1'},false,['sign'])
  const credential=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(username)))))
  servers.push({urls:['turn:'+host+':3478?transport=udp','turn:'+host+':3478?transport=tcp','turns:'+host+':5349?transport=tcp'],username,credential})
  return ok({servers})
 }
 // When explicitly configured, use the dashboard's ICE credential directly.
 // Never send the REST key, and only return ICE details after all access checks above.
 if(relayPair){
  const [username,credential]=relayPair
  for(const host of ['global.relay.metered.ca','standard.relay.metered.ca']){
   servers.push({username,credential,urls:['turns:'+host+':443?transport=tcp','turn:'+host+':443','turn:'+host+':80?transport=tcp','turn:'+host+':80']})
  }
  return ok({servers,relayStatus:'ready'})
 }
 if(expressRelay)return ok({servers,relayStatus:'ready'})
 if(metered){
  try{
   const endpoint=new URL('https://'+env.METERED_APP+'.metered.live/api/v1/turn/credentials')
   endpoint.searchParams.set('apiKey',env.METERED_API_KEY)
   const r=await fetch(endpoint,{redirect:'error',signal:AbortSignal.timeout(6500),cache:'no-store'})
   if(r.status===401||r.status===403)return ok({servers,relayStatus:'provider-denied'})
   if(r.status===429)return ok({servers,relayStatus:'provider-limit'})
   if(r.ok){
    const entries=await r.json()
    for(const entry of Array.isArray(entries)?entries.slice(0,16):[]){
     if(!entry?.username||!entry.credential||typeof entry.username!=='string'||typeof entry.credential!=='string')continue
     const urls=[entry.urls].flat().filter(u=>typeof u==='string'&&/^turns?:[a-z0-9.-]+[.]metered[.](ca|live)(:[0-9]{1,5})?([?]transport=(tcp|udp))?$/i.test(u))
     // Retain the issued global endpoints and include Metered's documented free tier host.
     for(const url of [...urls]){
      if(/^turns?:global[.]relay[.]metered[.]ca:(80|443)([?]|$)/i.test(url))
       urls.push(url.replace(/global[.]relay[.]/i,'standard.relay.'))
     }
     if(urls.length)servers.push({urls:[...new Set(urls)],username:entry.username,credential:entry.credential})
    }
   }
  }catch{}
  return ok({servers,relayStatus:servers.length>1?'ready':'unavailable'})
 }
 try{
  const r=await fetch('https://rtc.live.cloudflare.com/v1/turn/keys/'+encodeURIComponent(env.TURN_KEY_ID)+'/credentials/generate-ice-servers',{method:'POST',redirect:'error',signal:AbortSignal.timeout(3500),headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.TURN_API_TOKEN},body:JSON.stringify({ttl:3600})})
  if(r.ok){
   const result=await r.json()
   for(const s of [result.iceServers].flat())if(s?.urls){
    const urls=[s.urls].flat().filter(x=>/^turns?:/.test(x)&&!x.includes(':53?'))
    if(urls.length)servers.push({urls,username:s.username,credential:s.credential})
   }
  }
 }catch{}
 return ok({servers})
}
if(p==='/api/media'&&post){
 const {callId,packet,seq,after}=b
 if(typeof packet!=='string'||packet.length>76000||packet.length<40||!Number.isSafeInteger(seq)||seq<1||!Number.isSafeInteger(after)||after<0)fail(400,'Bad media packet')
 const c=await one("SELECT caller,callee FROM calls WHERE id=? AND state='answered' AND (caller=? OR callee=?) AND created>?",callId,uid,uid,now()-7200000)
 if(!c)fail(403,'Inactive call')
 const other=c.caller===uid?c.callee:c.caller
 if(await blocked(uid,other))fail(403,'Call ended')
 const t=now()
 await run('INSERT INTO media_window VALUES(?,?,?,?,?,?) ON CONFLICT(call_id,sender,slot) DO UPDATE SET seq=excluded.seq,packet=excluded.packet,created=excluded.created WHERE excluded.seq>media_window.seq',callId,uid,seq%6,seq,packet,t)
 const packets=await q('SELECT seq,packet FROM media_window WHERE call_id=? AND sender=? AND created>? AND seq>? ORDER BY seq LIMIT 6',callId,other,t-3000,after)
 return ok({packets})
}

if(p==='/api/invite'&&post){
 if(b.reset===true)await run('DELETE FROM invites WHERE uid=?',uid)
 await run('INSERT OR IGNORE INTO invites VALUES(?,?)',uid,id())
 return ok(await one('SELECT token FROM invites WHERE uid=?',uid))
}
if(p==='/api/resolve'&&post){
 const contact=await one('SELECT u.name,u.id,u.handle FROM users u JOIN invites i ON u.id=i.uid WHERE i.token=?',clean(b.token,64))
 if(!contact||await blocked(uid,contact.id))fail(404,'This invite is unavailable. Ask for a fresh link.')
 if(contact.id===uid)fail(400,'This is your own link. Share it with another person.')
 return ok(contact)
}
if(p==='/api/state'&&now()-u.seen>12000)await run('UPDATE users SET seen=? WHERE id=?',now(),uid)
if(await one('SELECT mid FROM expiring WHERE expires<=? LIMIT 1',now())){
 const t=now(),expired=await q('SELECT attachment FROM messages JOIN expiring ON mid=id WHERE expires<=? AND attachment IS NOT NULL',t)
 await db.batch(['DELETE FROM device_history WHERE mid IN (SELECT mid FROM expiring WHERE expires<=?)','DELETE FROM poll_votes WHERE mid IN (SELECT mid FROM expiring WHERE expires<=?)','DELETE FROM reactions WHERE mid IN (SELECT mid FROM expiring WHERE expires<=?)','DELETE FROM stars WHERE mid IN (SELECT mid FROM expiring WHERE expires<=?)',"UPDATE messages SET deleted=1,body='',poll=NULL,attachment=NULL,mime=NULL,name=NULL WHERE id IN (SELECT mid FROM expiring WHERE expires<=?)",'DELETE FROM expiring WHERE expires<=?'].map(s=>stmt(s,t)))
 for(const x of expired)if(x.attachment!=='sample')await env.BUCKET.delete(x.attachment)
}
// A linked copy is separate from the sender's envelope. Never edit the original.
const receivingDevice=url.searchParams.get('device')||''
if(p==='/api/my-devices'&&!post){
 const keys=await q('SELECT device,jwk FROM device_keys WHERE uid=?',uid)
 return ok(keys.map(x=>({device:x.device,jwk:JSON.parse(x.jwk)})))
}
if(p==='/api/device-history'&&post){
 const {device,items}=b
 if(b.owner!==uid||typeof device!=='string'||!await one('SELECT 1 FROM device_keys WHERE uid=? AND device=?',uid,device))fail(403,'Sign in to the same account on both devices.')
 if(!Array.isArray(items)||!items.length||items.length>24||!items.every(i=>Number.isSafeInteger(i?.id)))fail(400,'Invalid history batch.')
 const rows=await q(`SELECT m.id,m.body FROM messages m JOIN members a ON m.cid=a.cid
 WHERE a.uid=? AND m.id IN (${items.map(()=>'?').join(',')}) AND m.deleted=0 AND m.once_kind IS NULL`,uid,...items.map(i=>i.id))
 const steps=[]
 for(const {id,payload,version} of items){
  const source=rows.find(r=>r.id===id)
  if(!source||!/^CC[23]:/.test(source.body)||await digest(source.body)!==version)continue
  if(typeof payload!=='string'||!payload.startsWith('CC2:')||payload.length>160000)fail(400,'Invalid history copy.')
  let copy,original
  try{copy=JSON.parse(payload.slice(4));original=JSON.parse(source.body.slice(4))}catch{fail(400,'Invalid encrypted record.')}
  if(copy?.w?.length!==1||copy.w[0]?.d!==device||typeof copy.c!=='string'||!copy.e||!copy.n)fail(400,'Wrong recipient.')
  if(!Array.isArray(original?.w)||original.w.some(w=>w.d===device))continue
  steps.push(stmt(`INSERT OR IGNORE INTO device_history(uid,device,mid,payload)
   SELECT ?,?,m.id,? FROM messages m JOIN members a ON a.cid=m.cid
   WHERE m.id=? AND a.uid=? AND m.body=? AND m.deleted=0 AND m.once_kind IS NULL`,uid,device,payload,id,uid,source.body))
 }
 const added=steps.length?(await db.batch(steps)).reduce((n,r)=>n+r.meta.changes,0):0
 return ok({added})
}
async function messages(cid,user,before,from=0,to=Number.MAX_SAFE_INTEGER){
 await member(cid,user)
 const rows=await q(`SELECT (SELECT h.payload FROM device_history h WHERE h.uid=? AND h.device=? AND h.mid=m.id AND m.deleted=0 AND m.once_kind IS NULL) linked,m.id,m.cid,m.once_kind onceKind,EXISTS(SELECT 1 FROM once_receipts o WHERE o.mid=m.id AND o.uid=?) opened,m.poll,m.sender,u.name senderName,CASE WHEN m.deleted THEN 'This message was deleted' ELSE m.body END body,m.kind,m.name,m.mime,m.reply,m.created,m.edited,m.deleted,e.expires,EXISTS(SELECT 1 FROM stars WHERE mid=m.id AND uid=?) starred,EXISTS(SELECT 1 FROM members WHERE cid=m.cid AND uid<>? AND lastread>=m.id) read FROM messages m JOIN users u ON m.sender=u.id LEFT JOIN expiring e ON e.mid=m.id WHERE m.cid=? AND m.id<? AND m.created>=? AND m.created<? AND (?=0 OR m.deleted=0) ORDER BY m.id DESC LIMIT 100`,uid,receivingDevice,uid,uid,uid,cid,before||Number.MAX_SAFE_INTEGER,from,to,from)
 const reacts=await q('SELECT mid,uid,emoji FROM reactions JOIN messages ON mid=id WHERE cid=? AND mid BETWEEN ? AND ?',cid,rows.at(-1)?.id||0,rows[0]?.id||0)
 if(rows.some(m=>m.poll)){
  const votes=await q('SELECT v.mid,v.uid,u.name,v.choices FROM poll_votes v JOIN messages m ON m.id=v.mid JOIN users u ON v.uid=u.id JOIN members a ON a.uid=v.uid AND a.cid=m.cid WHERE m.cid=? AND m.deleted=0 AND v.mid BETWEEN ? AND ? ORDER BY v.uid',cid,rows.at(-1).id,rows[0].id)
  for(const m of rows)if(m.poll)m.poll=m.deleted?null:{...JSON.parse(m.poll),votes:votes.filter(v=>v.mid===m.id).map(v=>({uid:v.uid,name:v.name,choices:JSON.parse(v.choices)}))}
 }
 return rows.reverse().map(m=>({...m,reactions:reacts.filter(r=>r.mid===m.id)}))
}
async function listsForUser(){
 const x=await one('SELECT revision,contents FROM chat_lists WHERE uid=?',uid)
 return x?{revision:x.revision,items:JSON.parse(x.contents)}:{revision:0,items:[]}
}
if(p==='/api/lists'&&post){
 if(!Number.isSafeInteger(b.revision)||b.revision<0||!Array.isArray(b.items)||b.items.length>21)fail(400,'Use up to 20 custom lists.')
 const rooms=new Set((await q('SELECT cid FROM members WHERE uid=?',uid)).map(x=>x.cid))
 const ids=new Set(),names=new Set(['all','groups','archived','unread','favorites'])
 const items=b.items.map(item=>{
  const key=clean(item?.key,64),name=clean(item?.name,41)
  if(ids.has(key)||!(key==='favorites'||/^[a-f0-9-]{36}$/.test(key)))fail(400,'Invalid list ID.')
  ids.add(key)
  if(key==='favorites'?name!=='Favorites':(!name||name.length>40||names.has(name.toLowerCase())))fail(400,'Choose a unique list name of up to 40 characters.')
  names.add(name.toLowerCase())
  if(!Array.isArray(item.rooms)||item.rooms.some(cid=>!rooms.has(cid)))fail(403,'Only your chats can be added.')
  return {key,name,rooms:[...new Set(item.rooms)]}
 })
 if(items.length>20&&!ids.has('favorites'))fail(400,'Use up to 20 custom lists.')
 const contents=JSON.stringify(items)
 if(contents.length>100000)fail(400,'Please select fewer chats.')
 const result=b.revision===0?await run('INSERT OR IGNORE INTO chat_lists(uid,revision,contents) VALUES(?,1,?)',uid,contents)
 :await run('UPDATE chat_lists SET contents=?,revision=revision+1 WHERE uid=? AND revision=?',contents,uid,b.revision)
 if(!result.changes)fail(409,'Lists changed on another device. Reopen the list and try again.')
 return ok({revision:b.revision+1,items})
}
if(p==='/api/vote'&&post){
 const mid=Number(b.mid)
 if(!Number.isSafeInteger(mid))fail(400,'Invalid poll.')
 const m=await one('SELECT m.cid,m.poll,e.expires FROM messages m JOIN members a ON a.cid=m.cid AND a.uid=? LEFT JOIN expiring e ON e.mid=m.id WHERE m.id=? AND m.deleted=0 AND m.poll IS NOT NULL',uid,mid)
 if(!m||m.expires&&m.expires<=now())fail(404,'Poll unavailable.')
 const other=await one("SELECT uid FROM members JOIN chats ON chats.id=cid WHERE cid=? AND kind='direct' AND uid<>?",m.cid,uid)
 if(other&&await blocked(uid,other.uid))fail(403,'Contact unavailable')
 const poll=JSON.parse(m.poll)
 if(!Array.isArray(b.choices)||b.choices.length>poll.options.length||b.choices.some(i=>!Number.isInteger(i)||i<0||i>=poll.options.length)||new Set(b.choices).size!==b.choices.length||(!poll.multi&&b.choices.length>1))fail(400,'Invalid vote.')
 if(!b.choices.length)await run('DELETE FROM poll_votes WHERE mid=? AND uid=?',mid,uid)
 else{
  const saved=await run('INSERT INTO poll_votes(mid,uid,choices) SELECT m.id,?,? FROM messages m JOIN members a ON a.cid=m.cid AND a.uid=? WHERE m.id=? AND m.deleted=0 AND m.once_kind IS NULL AND m.poll IS NOT NULL ON CONFLICT(mid,uid) DO UPDATE SET choices=excluded.choices',uid,JSON.stringify(b.choices),uid,mid)
  if(!saved.changes)fail(404,'Poll unavailable.')
 }
 return ok({ok:true})
}

async function chatlist(){
 let rooms=await q(`SELECT c.*,a.lastread,a.pinned,a.muted,a.archived,e.seconds expiry,(SELECT count(*) FROM messages WHERE cid=c.id AND id>a.lastread AND sender<>a.uid) unread FROM chats c JOIN members a ON a.cid=c.id LEFT JOIN expiry e ON e.cid=c.id WHERE a.uid=?`,uid)
 let members=await q('SELECT m.cid,u.id,u.name,u.handle,u.seen,u.about,(SELECT tag FROM group_tags g WHERE g.cid=m.cid AND g.uid=m.uid) tag,CASE WHEN NOT EXISTS(SELECT 1 FROM blocks WHERE (uid=? AND other=u.id) OR (uid=u.id AND other=?)) THEN u.photo END AS photo FROM users u JOIN members m ON m.uid=u.id WHERE m.cid IN (SELECT cid FROM members WHERE uid=?)',uid,uid,uid)
 let last=await q(`SELECT (SELECT h.payload FROM device_history h WHERE h.uid=? AND h.device=? AND h.mid=m.id AND m.deleted=0 AND m.once_kind IS NULL) linked,cid,id,(SELECT expires FROM expiring WHERE mid=m.id) expires,once_kind onceKind,edited,CASE WHEN once_kind IS NULL THEN body ELSE '① View once' END body,CASE WHEN once_kind IS NULL THEN kind ELSE 'text' END kind,created,sender,deleted FROM messages m WHERE id IN (SELECT max(id) FROM messages WHERE cid IN (SELECT cid FROM members WHERE uid=?) GROUP BY cid)`,uid,receivingDevice,uid)
 return rooms.map(c=>{let people=members.filter(m=>m.cid===c.id).map(m=>({...publicUser(m),tag:c.kind==='group'?m.tag||'':''})),other=c.kind==='direct'?people.find(m=>m.id!==uid):null;return {...c,title:other?.name||c.title,people,other,last:last.find(m=>m.cid===c.id)}}).sort((a,b)=>b.pinned-a.pinned||(b.last?.created||b.created)-(a.last?.created||a.created))
}
if(p==='/api/open-once'&&post){
 const mid=Number(b.mid)
 if(!Number.isSafeInteger(mid))fail(400,'Invalid message')
 const m=await one('SELECT * FROM messages WHERE id=? AND once_kind IS NOT NULL AND deleted=0',mid)
 if(!m?.attachment)fail(404,'Message unavailable')
 await member(m.cid,uid)
 if(m.sender===uid||await blocked(uid,m.sender))fail(403,'Unavailable')
 if(await one('SELECT 1 FROM once_receipts WHERE mid=? AND uid=?',mid,uid))fail(410,'Already opened')
 const object=await env.BUCKET.get(m.attachment)
 if(!object)fail(410,'No longer available')
 // One atomic claim across every session belonging to this recipient.
 const claimed=await run(`INSERT OR IGNORE INTO once_receipts(mid,uid,opened)
 SELECT m.id,a.uid,? FROM messages m JOIN members a ON a.cid=m.cid
 JOIN expiring e ON e.mid=m.id WHERE m.id=? AND a.uid=? AND m.sender<>a.uid
 AND m.once_kind IS NOT NULL AND m.deleted=0 AND e.expires>?`,now(),mid,uid,now())
 if(!claimed.changes){await object.body?.cancel?.();fail(410,'Already opened or expired')}
 const payload=await new Response(object.body).arrayBuffer()
 // Keep only the receipt and encrypted placeholder after the final member has opened it.
 const left=await one(`SELECT 1 FROM members a WHERE cid=? AND uid<>? AND NOT EXISTS
 (SELECT 1 FROM once_receipts r WHERE r.mid=? AND r.uid=a.uid) LIMIT 1`,m.cid,m.sender,mid)
 if(!left)try{await env.BUCKET.delete(m.attachment)}catch{} // Expiry cleanup retries.
 return new Response(payload,{headers:{'content-type':'application/octet-stream','cache-control':'private, no-store','x-content-type-options':'nosniff'}})
}
if(p.startsWith('/api/attachment/')){
 const m=await one('SELECT * FROM messages WHERE id=?',Number(p.split('/').pop()))
 if(!m?.attachment||m.once_kind||m.deleted||m.attachment==='sample')fail(404,'File unavailable')
 await member(m.cid,uid)
 const safe=['image','audio','video'].includes(m.kind)
 const data=(await env.BUCKET.get(m.attachment))?.body
 if(!data)fail(404,'File unavailable')
 return new Response(data,{headers:{'content-type':safe?m.mime:'application/octet-stream','content-disposition':(safe?'inline':'attachment')+"; filename*=UTF-8''"+encodeURIComponent(m.name),'cache-control':'no-store','x-content-type-options':'nosniff'}})
}
if(p==='/api/collection'&&method==='GET'){
 const cid=url.searchParams.get('chat'),view=url.searchParams.get('view')
 if(cid)await member(cid,uid)
 const before=Number(url.searchParams.get('before'))||Number.MAX_SAFE_INTEGER
 return json(res,await q(`SELECT (SELECT h.payload FROM device_history h WHERE h.uid=? AND h.device=? AND h.mid=m.id AND m.deleted=0 AND m.once_kind IS NULL) linked,m.id,m.cid,m.sender,m.body,m.kind,m.name,m.created,u.name senderName FROM messages m
 JOIN members a ON m.cid=a.cid JOIN users u ON m.sender=u.id
 WHERE a.uid=? AND m.deleted=0 AND m.once_kind IS NULL AND m.id<? AND (?='' OR m.cid=?)
 AND (${view==='media'?"m.kind<>'text'":'EXISTS(SELECT 1 FROM stars WHERE mid=m.id AND uid=a.uid)'})
 ORDER BY m.id DESC LIMIT 50`,uid,receivingDevice,uid,before,cid||'',cid||''))
}
if(p==='/api/group-tag'&&post){
 await member(b.cid,uid)
 if(!await one("SELECT 1 FROM chats WHERE id=? AND kind='group'",b.cid))fail(400,'Choose a group')
 if(typeof b.tag!=='string'||[...b.tag].length>30||/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(b.tag))fail(400,'Use up to 30 visible characters')
 const tag=b.tag.trim()
 if(tag)await run('INSERT OR REPLACE INTO group_tags(cid,uid,tag) VALUES(?,?,?)',b.cid,uid,tag)
 else await run('DELETE FROM group_tags WHERE cid=? AND uid=?',b.cid,uid)
 return json(res,{ok:true})
}
if(p==='/api/group'&&method==='POST'){
 await member(b.cid,uid)
 const room=await one("SELECT * FROM chats WHERE id=? AND kind='group'",b.cid)
 if(!room||room.owner!==uid)fail(403,'Only the group owner can make changes')
 if(b.action==='rename'){
  let title=clean(b.title,80)
  if(!title)fail(400,'Enter a group name')
  await run('UPDATE chats SET title=? WHERE id=?',title,b.cid)
 }else{
  const target=clean(b.target,80)
  if(target===uid||!await one('SELECT id FROM users WHERE id=?',target))fail(400,'Invalid member')
  if(b.action==='add'){
   if(await blocked(uid,target))fail(403,'Contact unavailable')
   if((await one('SELECT count(*) n FROM members WHERE cid=?',b.cid)).n>=101)fail(400,'Group is full')
   await run('INSERT OR IGNORE INTO members(cid,uid) VALUES(?,?)',b.cid,target)
  }else if(b.action==='remove'){
   await run('DELETE FROM members WHERE cid=? AND uid=?',b.cid,target)
   await run('DELETE FROM room_members WHERE uid=? AND room IN (SELECT id FROM group_rooms WHERE cid=?)',target,b.cid)
  }else fail(400,'Unknown action')
 }
 return json(res,{ok:true})
}
if(p==='/api/message-pin'&&post){
 const mid=Number(b.mid),t=now()
 if(!Number.isSafeInteger(mid)||![0,1,7,30].includes(b.days))fail(400,'Choose a pin duration.')
 const m=await one('SELECT m.cid,c.kind,c.owner FROM messages m JOIN chats c ON c.id=m.cid JOIN members a ON a.cid=c.id AND a.uid=? WHERE m.id=? AND m.deleted=0 AND m.once_kind IS NULL',uid,mid)
 if(!m)fail(404,'Message unavailable')
 if(m.kind==='channel'&&m.owner!==uid)fail(403,'Only the channel owner can pin messages.')
 if(m.kind==='direct'){
  const other=await one('SELECT uid FROM members WHERE cid=? AND uid<>?',m.cid,uid)
  if(!other||await blocked(uid,other.uid))fail(403,'Contact unavailable')
 }
 if(!b.days){await run('DELETE FROM message_pins WHERE mid=?',mid);return ok({ok:true})}
 await run('DELETE FROM message_pins WHERE cid=? AND (until_ms<=? OR mid IN (SELECT id FROM messages WHERE cid=? AND deleted=1))',m.cid,t,m.cid)
 const result=await run(`INSERT INTO message_pins(mid,cid,created,until_ms)
 SELECT m.id,m.cid,?,? FROM messages m WHERE m.id=? AND m.deleted=0
 AND NOT EXISTS(SELECT 1 FROM expiring e WHERE e.mid=m.id AND e.expires<=?)
 AND (SELECT COUNT(*) FROM message_pins WHERE cid=m.cid AND mid<>m.id AND until_ms>?)<4
 ON CONFLICT(mid) DO UPDATE SET created=excluded.created,until_ms=excluded.until_ms`,t,t+b.days*86400000,mid,t,t)
 if(!result.changes)fail(409,'Message expired or four messages already pinned. Unpin one first.')
 return ok({ok:true})
}
async function pinnedMessages(cid){
 const t=now()
 return q(`SELECT (SELECT h.payload FROM device_history h WHERE h.uid=? AND h.device=? AND h.mid=m.id AND m.deleted=0 AND m.once_kind IS NULL) linked,m.id,m.cid,m.sender,u.name senderName,m.kind,m.body,m.name,m.created,
 MIN(p.until_ms,COALESCE(e.expires,p.until_ms)) pinUntil
 FROM message_pins p JOIN messages m ON m.id=p.mid JOIN users u ON u.id=m.sender
 LEFT JOIN expiring e ON e.mid=m.id WHERE p.cid=? AND m.deleted=0 AND p.until_ms>?
 AND (e.expires IS NULL OR e.expires>?) ORDER BY p.created DESC,p.mid DESC LIMIT 4`,uid,receivingDevice,cid,t,t)
}
if(p==='/api/state'&&method==='GET'){const cid=url.searchParams.get('chat'),since=Math.max(0,Number(url.searchParams.get('signal'))||0);let msgs=null,typ=[];if(cid&&await one('SELECT 1 FROM members WHERE cid=? AND uid=?',cid,uid)){msgs=await messages(cid,uid);typ=await q('SELECT u.name FROM typing t JOIN users u ON t.uid=u.id WHERE t.cid=? AND t.uid<>? AND t.until>?',cid,uid,now());}const sig=(await q('SELECT * FROM signals WHERE target=? AND id>? AND created>? AND NOT EXISTS (SELECT 1 FROM blocks WHERE (uid=target AND other=sender) OR (uid=sender AND other=target)) ORDER BY id LIMIT 100',uid,since,now()-60000)).map(s=>({...s,payload:JSON.parse(s.payload)}));return json(res,{serverTime:now(),sessionEnds,launchTag:await digest('vynk-preview-1:'+session),registeredDevice,user:u,lists:await listsForUser(),chats:await chatlist(uid),messages:msgs,pins:msgs?await pinnedMessages(cid):[],typing:typ,signals:sig,status:await q('SELECT s.*,u.name,COALESCE((SELECT liked FROM status_views WHERE sid=s.id AND viewer=?),0) AS liked,CASE WHEN s.uid=? THEN (SELECT COUNT(*) FROM status_views v WHERE v.sid=s.id AND NOT EXISTS(SELECT 1 FROM blocks WHERE (uid=s.uid AND other=v.viewer) OR (uid=v.viewer AND other=s.uid))) END AS viewCount FROM status s JOIN users u ON s.uid=u.id WHERE s.created>? AND s.uid NOT IN (SELECT other FROM blocks WHERE uid=? UNION SELECT uid FROM blocks WHERE other=?) AND (s.uid=? OR s.uid IN (SELECT m2.uid FROM members m1 JOIN members m2 ON m1.cid=m2.cid WHERE m1.uid=?)) ORDER BY s.created DESC',uid,uid,now()-86400000,uid,uid,uid,uid),calls:await q('SELECT c.*,a.name callerName,b.name calleeName FROM calls c JOIN users a ON a.id=c.caller JOIN users b ON b.id=c.callee WHERE caller=? OR callee=? ORDER BY c.created DESC LIMIT 40',uid,uid)})}
if(p==='/api/users'&&!post){
 await limit('find:'+uid,90)
 const term=clean(url.searchParams.get('q'),50).toLowerCase().replace(/^@/,'')
 return ok((await q(`SELECT id,name,handle,about,seen FROM users WHERE id<>? AND pass<>'disabled'
 AND (handle=? OR (id IN (SELECT b.uid FROM members a JOIN members b ON a.cid=b.cid WHERE a.uid=?) AND (instr(lower(name),?)>0 OR instr(handle,?)>0)))
 AND id NOT IN (SELECT other FROM blocks WHERE uid=? UNION SELECT uid FROM blocks WHERE other=?) LIMIT 50`,uid,term,uid,term,term,uid,uid)).map(publicUser))
}
if(p==='/api/self-chat'&&post){
 const cid=uid+'_'+uid
 await db.batch([stmt("INSERT OR IGNORE INTO chats VALUES(?,?,'direct',?,?)",cid,'Message yourself',uid,now()),stmt('INSERT OR IGNORE INTO members(cid,uid) VALUES(?,?)',cid,uid)])
 return ok({id:cid})
}
if(p==='/api/chat'&&method==='POST'){let people=Array.isArray(b.people)?[...new Set(b.people.filter(x=>typeof x==='string'&&x!==uid))]:[];let group=['group','channel'].includes(b.kind);if(!people.length||people.length>20||(!group&&people.length!==1))fail(400,'Select participants');for(let x of people){if(!await one('SELECT 1 FROM users WHERE pass<>\'disabled\' AND id=?',x)||await blocked(uid,x))fail(403,'Contact unavailable')}if(b.invite&&!await one('SELECT 1 FROM invites WHERE uid=? AND token=?',people[0],b.invite))fail(404,'Invite expired');if(!group){let old=await one("SELECT c.id FROM chats c JOIN members a ON c.id=a.cid JOIN members b ON c.id=b.cid WHERE c.kind='direct' AND a.uid=? AND b.uid=?",uid,people[0]);if(old)return json(res,old)}let cid=group?id():[uid,people[0]].sort().join('_'),title=clean(b.title,80);if(group&&!title)fail(400,'Group name required');await db.batch([stmt('INSERT OR IGNORE INTO chats VALUES(?,?,?,?,?)',cid,title,group?b.kind:'direct',uid,now()),...[uid,...people].map(x=>stmt('INSERT OR IGNORE INTO members(cid,uid) VALUES(?,?)',cid,x))]);return ok({id:cid})}
if(p==='/api/message'&&method==='POST'){if(b.attachment&&typeof b.attachment.data!=='string')fail(400,'Invalid attachment');let cid=clean(b.cid,80);await member(cid,uid);let c=await one('SELECT kind,owner FROM chats WHERE id=?',cid);if(c.kind==='channel'&&c.owner!==uid)fail(403,'Only channel owner can post');
const once=b.onceKind??null
if(once!==null&&(!['image','audio','video'].includes(once)||!b.attachment||!b.body?.startsWith('CC3:')||b.poll||!['direct','group'].includes(c.kind)))fail(400,'View once needs encrypted media in a chat or group.')
let poll=null
if(b.poll!==undefined){
 const opts=b.poll?.options,question=clean(b.poll?.question,241)
 const sealed=typeof b.body==='string'&&b.body.startsWith('CC3:')
 if(b.attachment||(b.body&&!sealed)||!question||question.length>240||!Array.isArray(opts)||opts.length<2||opts.length>12||opts.some(x=>typeof x!=='string'||!x.trim()||x.length>90))fail(400,'Use a question and 2–12 options.')
 const options=opts.map(x=>x.trim())
 if(new Set(options.map(x=>x.toLowerCase())).size!==options.length)fail(400,'Poll options must be different.')
 poll=JSON.stringify({question,options,multi:b.poll.multi===true})
 if(!sealed)b.body='Poll: '+question+'\n'+options.map((x,i)=>(i+1)+'. '+x).join('\n')
}
if(b.statusId!==undefined){
 const author=await one('SELECT s.uid FROM status s JOIN members m ON m.uid=s.uid WHERE s.id=? AND m.cid=? AND s.created>? AND s.uid<>?',clean(b.statusId,64),cid,now()-86400000,uid)
 if(c.kind!=='direct'||!author)fail(404,'Status unavailable')
}
if(c.kind==='direct'&&cid!==uid+'_'+uid&&await blocked(uid,(await one('SELECT uid FROM members WHERE cid=? AND uid<>?',cid,uid)).uid))fail(403,'Contact blocked');let text=clean(b.body, /^CC[23]:/.test(b.body)?160000:4000),kind='text',name=null,mime=null,attachment=null;if(b.attachment){name=clean(b.attachment.name,180)||'attachment';mime=clean(b.attachment.mime,120).replace(/[\r\n]/g,'')||'application/octet-stream';attachment=bytes(String(b.attachment.data||''));if(!attachment.length||attachment.length>10*1024*1024+(text.startsWith("CC3:")?16:0))fail(400,'File must be 1 byte to 10 MB');kind=/^image\/(png|jpeg|gif|webp)$/.test(mime)?'image':/^audio\/(webm|ogg|mpeg|wav|mp4)(;.*)?$/.test(mime)?'audio':/^video\/(mp4|webm)$/.test(mime)?'video':'file'}if(!text&&!attachment)fail(400,'Message is empty');let reply=Number(b.reply)||null;if(reply&&!await one('SELECT 1 FROM messages WHERE id=? AND cid=?',reply,cid))fail(400,'Invalid reply');if(attachment){const key=id();await env.BUCKET.put(key,attachment);attachment=key}let r=await run('INSERT INTO messages(cid,sender,body,kind,name,mime,attachment,reply,created,poll,once_kind) VALUES(?,?,?,?,?,?,?,?,?,?,?)',cid,uid,text,kind,name,mime,attachment,reply,now(),poll,once);await run('DELETE FROM typing WHERE cid=? AND uid=?',cid,uid);const expiry=await one('SELECT seconds FROM expiry WHERE cid=?',cid);const ttl=once?Math.min(expiry?.seconds||1209600,1209600):expiry?.seconds;if(ttl)await run('INSERT INTO expiring VALUES(?,?)',r.last_row_id,now()+ttl*1000);
if(fcmSecret){
 const wake=notifyAndroid(cid,r.last_row_id,ttl).catch(()=>{})
 if(ctx?.waitUntil)ctx.waitUntil(wake);else await wake
}
return json(res,{id:Number(r.last_row_id)})}
if(p==='/api/history'&&method==='GET'){
 const params=url.searchParams,from=Number(params.get('from')||0),to=Number(params.get('to')||Number.MAX_SAFE_INTEGER)
 if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<0||to<=from)fail(400,'Invalid dates.')
 return json(res,await messages(params.get('chat'),uid,Number(params.get('before')),from,to))
}
if(p==='/api/read'&&method==='POST'){await member(b.cid,uid);const through=Number.isSafeInteger(b.through)&&b.through>=0?b.through:Number.MAX_SAFE_INTEGER;
 await run('UPDATE members SET lastread=max(lastread,COALESCE((SELECT max(id) FROM messages WHERE cid=? AND id<=?),0)) WHERE cid=? AND uid=?',b.cid,through,b.cid,uid);return json(res,{ok:true})}
if(p==='/api/typing'&&method==='POST'){await member(b.cid,uid);
 const direct=await one("SELECT uid FROM members JOIN chats ON chats.id=cid WHERE cid=? AND kind='direct' AND uid<>?",b.cid,uid)
 if(direct&&await blocked(uid,direct.uid))return ok({ok:true})
await run('INSERT INTO typing VALUES(?,?,?) ON CONFLICT(cid,uid) DO UPDATE SET until=excluded.until',b.cid,uid,now()+4000);return json(res,{ok:true})}
if(p==='/api/action'&&method==='POST'){let m=await one('SELECT * FROM messages WHERE id=?',Number(b.mid));if(!m||m.deleted)fail(404,'Message not found');await member(m.cid,uid);if(m.once_kind&&b.action!=='delete')fail(403,'View once');if((m.poll||m.body?.startsWith('CC3:'))&&b.action==='edit')fail(400,'Polls cannot be edited.');if(b.action==='star'){if(await one('SELECT 1 FROM stars WHERE mid=? AND uid=?',m.id,uid))await run('DELETE FROM stars WHERE mid=? AND uid=?',m.id,uid);else await run('INSERT INTO stars VALUES(?,?)',m.id,uid)}else if(b.action==='react'){let e=clean(b.emoji,16);if(!e)await run('DELETE FROM reactions WHERE mid=? AND uid=?',m.id,uid);else await run('INSERT INTO reactions VALUES(?,?,?) ON CONFLICT(mid,uid) DO UPDATE SET emoji=excluded.emoji',m.id,uid,e)}else if(b.action==='delete'||b.action==='edit'){if(m.sender!==uid||m.deleted)fail(403,'Only sender can edit or delete');if(b.action==='delete'&&m.attachment&&m.attachment!=='sample')await env.BUCKET.delete(m.attachment);if(b.action==='delete')await db.batch([stmt("UPDATE messages SET deleted=1,body='',poll=NULL,attachment=NULL WHERE id=?",m.id),stmt('DELETE FROM poll_votes WHERE mid=?',m.id),stmt('DELETE FROM device_history WHERE mid=?',m.id)]);else{let text=clean(b.body,/^CC[23]:/.test(b.body)?160000:4000);if(!text)fail(400,'Text required');await db.batch([stmt('UPDATE messages SET body=?,edited=1 WHERE id=?',text,m.id),stmt('DELETE FROM device_history WHERE mid=?',m.id)])}}else fail(400,'Invalid action');return json(res,{ok:true})}
if(p==='/api/chatpref'&&method==='POST'){await member(b.cid,uid);if(!['pinned','muted','archived'].includes(b.key))fail(400,'Invalid preference');await run(`UPDATE members SET ${b.key}=? WHERE cid=? AND uid=?`,b.value?1:0,b.cid,uid);return json(res,{ok:true})}
if(p==='/api/block'&&method==='POST'){if(!await one('SELECT 1 FROM users WHERE pass<>\'disabled\' AND id=?',b.other)||b.other===uid)fail(400,'Invalid user');if(b.value)await run('INSERT OR IGNORE INTO blocks VALUES(?,?)',uid,b.other);else await run('DELETE FROM blocks WHERE uid=? AND other=?',uid,b.other);return json(res,{ok:true})}
async function storePhoto(kind){
 if(typeof b.photo!=='string'||b.photo.length>2800000)fail(400,'Choose a smaller photo.')
 await limit('photo:'+uid,40,3600000)
 let data
 try{data=bytes(b.photo)}catch{fail(400,'Invalid image data.')}
 if(data.length<32||data[0]!==255||data[1]!==216||data[2]!==255||data.at(-2)!==255||data.at(-1)!==217)fail(400,'Choose a valid photo.')
 const key=kind+'/'+id()
 await env.BUCKET.put(key,data)
 return key
}
async function discard(key){
 if(key)try{await env.BUCKET.delete(key)}catch{console.warn("Photo cleanup failed")}
}
if(method==='GET'&&p.startsWith('/api/photo/')){
 const key=p.slice(11)
 if(!/^(avatar|status)\/[0-9a-f-]{36}$/.test(key))fail(404,'Photo unavailable')
 const owner=key.startsWith('avatar/')?await one('SELECT id AS uid FROM users WHERE photo=?',key):await one('SELECT uid FROM status WHERE photo=? AND created>?',key,now()-86400000)
 if(!owner||owner.uid!==uid&&(await blocked(uid,owner.uid)||!await one('SELECT 1 FROM members a JOIN members b ON a.cid=b.cid WHERE a.uid=? AND b.uid=?',uid,owner.uid)))fail(404,'Photo unavailable')
 const object=await env.BUCKET.get(key)
 if(!object)fail(404,'Photo unavailable')
 return new Response(object.body,{headers:{'Content-Type':'image/jpeg','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}})
}
if(videoUpload||musicUpload){
 await limit('status-video:'+uid,30,3600000)
 const size=Number(request.headers.get('content-length'))
 if(!Number.isSafeInteger(size)||size<32||size>videoMax+(musicUpload?1500000:0))fail(413,'Choose a smaller file.')
 let type=request.headers.get('content-type')?.split(';')[0],caption,data,sound
 if(musicUpload){
  if(type!=='multipart/form-data')fail(400,'Expected media and audio.')
  const form=await request.formData()
  const file=form.get('media'),audio=form.get('clip')
  if(!file?.size||!audio?.size||audio.size>1440044||audio.size<46)fail(400,'Invalid music clip.')
  type=file.type;caption=clean(String(form.get('caption')||'').replace(/\r\n/g,'\n'),700)
  sound=new Uint8Array(await audio.arrayBuffer())
  const v=new DataView(sound.buffer),tag=i=>String.fromCharCode(...sound.subarray(i,i+4))
  if(tag(0)!=='RIFF'||tag(8)!=='WAVE'||tag(12)!=='fmt '||tag(36)!=='data'||v.getUint32(4,true)!==sound.length-8||v.getUint32(16,true)!==16||v.getUint16(20,true)!==1||v.getUint16(22,true)!==1||v.getUint32(24,true)!==24000||v.getUint32(28,true)!==48000||v.getUint16(32,true)!==2||v.getUint16(34,true)!==16||v.getUint32(40,true)!==sound.length-44||sound.length%2)fail(400,'Invalid music clip.')
  data=new Uint8Array(await file.arrayBuffer())
 }else{
  try{caption=clean(decodeURIComponent(request.headers.get('x-caption')||''),700)}catch{fail(400,'Invalid caption')}
  data=new Uint8Array(await request.arrayBuffer())
 }
 const image=musicUpload&&type==='image/jpeg'
 if(!image&&!['video/mp4','video/webm'].includes(type))fail(415,'Choose an MP4 or WebM video.')
 const mp4=type==='video/mp4'
 if(data.length<32||data.length>(image?2100000:videoMax))fail(413,'Invalid media size.')
 if(image){
  if(data[0]!==255||data[1]!==216||data[2]!==255||data.at(-2)!==255||data.at(-1)!==217)fail(400,'Invalid photo.')
 }else if(!(mp4?String.fromCharCode(...data.slice(4,8))==='ftyp':data[0]===26&&data[1]===69&&data[2]===223&&data[3]===163&&new TextDecoder().decode(data.slice(0,128)).includes('webm')))fail(400,'Invalid MP4 or WebM video.')
 const sid=id(),key=image?'status/'+sid:'video/'+sid+(mp4?'.mp4':'.webm'),music=sound?'music/'+sid+'.wav':null
 await env.BUCKET.put(key,data)
 try{
  if(music)await env.BUCKET.put(music,sound)
  await run('INSERT INTO status(id,uid,body,created,video,photo,music) VALUES(?,?,?,?,?,?,?)',sid,uid,caption,now(),image?null:key,image?key:null,music)
 }catch(e){await discard(key);await discard(music);throw e}
 return ok({id:sid})
}
if((post&&['/api/status/view','/api/status/like'].includes(p))||(!post&&['/api/status/viewers','/api/status/video','/api/status/music'].includes(p))){
 const sid=clean(post?b.id:url.searchParams.get('id'),64)
 const story=await one('SELECT uid,video,music FROM status WHERE id=? AND created>?',sid,now()-86400000)
 if(!story)fail(404,'Status unavailable')
 const mine=story.uid===uid
 if(p==='/api/status/viewers'){
  if(!mine)fail(403,'Only the author can see viewers.')
  const viewers=await q('SELECT u.name,u.handle,v.viewed,v.liked FROM status_views v JOIN users u ON u.id=v.viewer WHERE v.sid=? AND NOT EXISTS(SELECT 1 FROM blocks WHERE (uid=? AND other=v.viewer) OR (uid=v.viewer AND other=?)) ORDER BY v.viewed DESC',sid,uid,uid)
  return ok({viewers})
 }
 if(!mine&&(await blocked(uid,story.uid)||!await one('SELECT 1 FROM members a JOIN members b ON a.cid=b.cid WHERE a.uid=? AND b.uid=?',uid,story.uid)))fail(404,'Status unavailable')
 if(p==='/api/status/like'){
  if(mine||typeof b.liked!=='boolean')fail(400,'Invalid like')
  if(b.liked){
   await run('INSERT INTO status_views(sid,viewer,viewed,liked) SELECT id,?,?,1 FROM status WHERE id=? AND created>? ON CONFLICT(sid,viewer) DO UPDATE SET liked=1',uid,now(),sid,now()-86400000)
  }else await run('UPDATE status_views SET liked=0 WHERE sid=? AND viewer=?',sid,uid)
  return ok({liked:b.liked})
 }
 if(post){
  if(!mine)await run('INSERT OR IGNORE INTO status_views(sid,viewer,viewed) SELECT id,?,? FROM status WHERE id=? AND created>?',uid,now(),sid,now()-86400000)
  return ok({ok:true})
 }
 const audio=p==='/api/status/music',key=audio?story.music:story.video
 if(!key)fail(404,'Media unavailable')
 const meta=await env.BUCKET.head(key)
 if(!meta)fail(404,'Video unavailable')
 const total=meta.size,range=request.headers.get('range')
 const headers={'Content-Type':audio?'audio/wav':key.endsWith('.mp4')?'video/mp4':'video/webm','Accept-Ranges':'bytes','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}
 let start=0,end=total-1
 if(range){
  const m=/^bytes=(\d*)-(\d*)$/.exec(range)
  if(m&&m[1]){start=Number(m[1]);if(m[2])end=Math.min(end,Number(m[2]))}
  else if(m&&m[2])start=Math.max(0,total-Number(m[2]))
  else start=total
  if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+total}})
  headers['Content-Range']='bytes '+start+'-'+end+'/'+total
 }
 const length=end-start+1
 const file=await env.BUCKET.get(key,{range:{offset:start,length}})
 if(!file)fail(404,'Video unavailable')
 headers['Content-Length']=String(length)
 return new Response(file.body,{status:range?206:200,headers})
}
if(p==='/api/status'&&post){
 const text=clean(b.body,700)
 if(!text&&!b.photo)fail(400,'Write a status or add a photo.')
 const photo=b.photo?await storePhoto('status'):null
 try{await run('INSERT INTO status(id,uid,body,created,photo) VALUES(?,?,?,?,?)',id(),uid,text,now(),photo)}
 catch(e){await discard(photo);throw e}
 return ok({ok:true})
}
if(p==='/api/status/delete'&&post){
 const sid=clean(b.id,64),s=await one('SELECT photo,video,music FROM status WHERE id=? AND uid=?',sid,uid)
 if(!s)fail(404,'Status unavailable')
 await run('DELETE FROM status WHERE id=? AND uid=?',sid,uid)
 await discard(s.photo||s.video);await discard(s.music)
 return ok({ok:true})
}
if(p==='/api/profile'&&post){
 const name=clean(b.name,60),about=clean(b.about,140)
 if(!name)fail(400,'Name required')
 if(b.photo===undefined)await run('UPDATE users SET name=?,about=? WHERE id=?',name,about,uid)
 else{
  const photo=b.photo===null?null:await storePhoto('avatar')
  try{
   const r=await run('UPDATE users SET name=?,about=?,photo=? WHERE id=? AND photo IS ?',name,about,photo,uid,u.photo)
   if(!r.changes)fail(409,'Your profile changed. Reopen it and try again.')
  }catch(e){await discard(photo);throw e}
  await discard(u.photo)
 }
 return ok({ok:true})
}
if(p==='/api/signal'&&method==='POST'){let target=clean(b.target,80),v=b.payload;if(JSON.stringify(v||{}).length>65536)fail(400,'Signal too large');if(!target||!v||!['offer','answer','ice','hangup','decline','fallback','restart-request','restart-offer','restart-answer'].includes(v.type)||!clean(v.callId,80))fail(400,'Invalid call signal');if(!await one("SELECT 1 FROM members a JOIN members b ON a.cid=b.cid JOIN chats c ON c.id=a.cid WHERE a.uid=? AND b.uid=? AND c.kind='direct'",uid,target)||await blocked(uid,target))fail(403,'Contact unavailable')
// Only the same participant repeating the exact accepted setup request may recover its acknowledgement.
if((v.type==='offer'||v.type==='answer')&&typeof v.attempt==='string'&&/^[a-f0-9-]{36}$/.test(v.attempt)){
 const current=await one('SELECT caller,callee,state,created FROM calls WHERE id=?',v.callId)
 if(current&&current.created>now()-60000&&
   (v.type==='offer'?current.caller===uid&&current.callee===target&&['ringing','answered'].includes(current.state):
    current.callee===uid&&current.caller===target&&current.state==='answered')&&
   await one('SELECT 1 FROM signals WHERE sender=? AND target=? AND created>? AND payload=? LIMIT 1',uid,target,now()-60000,JSON.stringify(v))){
  return ok({ok:true,recovered:true})
 }
}
if(v.type==='offer'){
 await limit('ring:'+uid,6)
if(!['voice','video'].includes(v.kind)||!/^[-a-zA-Z0-9_]{8,80}$/.test(v.callId))fail(400,'Invalid call');const added=await run('INSERT OR IGNORE INTO calls VALUES(?,?,?,?,?,?)',v.callId,uid,target,v.kind,'ringing',now());if(!added.changes)fail(409,'Call already exists')}let call=await one('SELECT * FROM calls WHERE id=?',v.callId);if(!call||!((call.caller===uid&&call.callee===target)||(call.callee===uid&&call.caller===target)))fail(403,'Invalid call');if(v.type==='offer'&&call.caller!==uid)fail(403,'Invalid caller');if(['answer','decline'].includes(v.type)&&call.callee!==uid)fail(403,'Invalid answer');if(['ended','declined','missed'].includes(call.state))fail(409,'Call ended');if(v.type==='answer'){
 const result=await run("UPDATE calls SET state='answered' WHERE id=? AND state='ringing' AND created>?",v.callId,now()-60000)
 if(!result.changes)fail(409,'Call expired or already answered')
}
if(v.type.startsWith('restart-')){
 if(call.state!=='answered')fail(409,'Accept the call first')
 const offer=v.type==='restart-offer'
 if((offer?call.caller:call.callee)!==uid)fail(403,'Invalid restart sender')
 const id=v.type==='restart-request'?v.previous:v.round
 if(!(v.type==='restart-request'&&id==='')&&(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)))fail(400,'Invalid restart generation')
 if(v.type!=='restart-request'&&(v.sdp?.type!==(offer?'offer':'answer')||typeof v.sdp.sdp!=='string'||!v.sdp.sdp.startsWith('v=0')))fail(400,'Invalid restart description')
 await limit('restart:'+uid,12)
}
if(v.type==='fallback'&&call.state!=='answered')fail(409,'Accept the call first')
if(v.type==='decline'&&call.state!=='ringing')fail(409,'Already answered')
if(v.type==='hangup'||v.type==='decline'){
 const result=v.type==='decline'
  ? await run("UPDATE calls SET state='declined' WHERE id=? AND state='ringing' AND callee=?",v.callId,uid)
  : await run("UPDATE calls SET state=CASE WHEN state='ringing' THEN 'missed' ELSE 'ended' END WHERE id=? AND state IN ('ringing','answered')",v.callId)
 if(!result.changes)fail(409,'Call already handled')
 await run('DELETE FROM media_window WHERE call_id=?',v.callId)
}
await run('INSERT INTO signals(sender,target,payload,created) VALUES(?,?,?,?)',uid,target,JSON.stringify(v),now())
await run('DELETE FROM signals WHERE created<?',now()-180000)
if(v.type==='offer'&&pushKey){
 const notification=notifyContact(target).catch(()=>{})
 if(ctx?.waitUntil)ctx.waitUntil(notification);else await notification
}
return ok({ok:true})}
if(p==='/api/keys/register'&&post){let device=clean(b.device,80),k=b.jwk;if(!device||!k||k.kty!=='EC'||k.crv!=='P-256'||!/^[-_\w]{43}$/.test(k.x)||!/^[-_\w]{43}$/.test(k.y)||k.d)fail(400,'Invalid public key');try{await crypto.subtle.importKey('jwk',{kty:k.kty,crv:k.crv,x:k.x,y:k.y},{name:'ECDH',namedCurve:'P-256'},false,[])}catch{fail(400,'Invalid key')};let old=await one('SELECT jwk FROM device_keys WHERE uid=? AND device=?',uid,device);let jwk=JSON.stringify({kty:k.kty,crv:k.crv,x:k.x,y:k.y});if(old&&old.jwk!==jwk)fail(409,'Device key already registered');if(!old&&(await one('SELECT count(*) n FROM device_keys WHERE uid=?',uid)).n>=12)fail(400,'Device limit reached');await run('INSERT OR IGNORE INTO device_keys VALUES(?,?,?,?)',uid,device,jwk,now());return ok({ok:true})}
if(p==='/api/keys'&&!post){let cid=url.searchParams.get('cid');await member(cid,uid);
if(url.searchParams.get('complete')==='1'&&await one('SELECT 1 FROM members m WHERE m.cid=? AND NOT EXISTS(SELECT 1 FROM device_keys k WHERE k.uid=m.uid) LIMIT 1',cid))fail(409,'Every member must open Vynk to register a device first.')
return ok((await q('SELECT k.* FROM device_keys k JOIN members m ON m.uid=k.uid WHERE m.cid=?',cid)).map(k=>({...k,jwk:JSON.parse(k.jwk)})))}
if(p==='/api/expiry'&&post){await member(b.cid,uid);let c=await one('SELECT * FROM chats WHERE id=?',b.cid);if(c.kind!=='direct'&&c.owner!==uid)fail(403,'Only owner can set expiry');let seconds=Number(b.seconds);if(![0,60,86400,604800,7776000].includes(seconds))fail(400,'Invalid duration');await run('INSERT INTO expiry VALUES(?,?) ON CONFLICT(cid) DO UPDATE SET seconds=excluded.seconds',b.cid,seconds);return ok({ok:true})}
if(p==='/api/communities'&&!post)return ok(await Promise.all((await q('SELECT DISTINCT c.* FROM communities c LEFT JOIN community_chats cc ON c.id=cc.community LEFT JOIN members m ON m.cid=cc.cid WHERE c.owner=? OR m.uid=?',uid,uid)).map(async c=>({...c,chats:await q('SELECT ch.id,ch.title,ch.kind FROM community_chats cc JOIN chats ch ON ch.id=cc.cid JOIN members m ON m.cid=ch.id WHERE cc.community=? AND m.uid=?',c.id,uid)}))));
if(p==='/api/communities/create'&&post){let name=clean(b.name,80);if(!name)fail(400,'Name required');let cid=id();await run('INSERT INTO communities VALUES(?,?,?)',cid,name,uid);return ok({id:cid})}
if(p==='/api/communities/add'&&post){let c=await one('SELECT * FROM communities WHERE id=?',b.community),ch=await one('SELECT * FROM chats WHERE id=?',b.cid);if(c?.owner!==uid||ch?.owner!==uid||!['group','channel'].includes(ch.kind))fail(403,'Owner only');await run('INSERT OR REPLACE INTO community_chats VALUES(?,?)',c.id,ch.id);return ok({ok:true})}
if(p==='/api/room/join'&&post){await member(b.cid,uid);let c=await one('SELECT * FROM chats WHERE id=?',b.cid);if(c.kind!=='group')fail(400,'Group only');let room=await one('SELECT * FROM group_rooms WHERE cid=? AND created>? ORDER BY created DESC LIMIT 1',b.cid,now()-3600000);if(!room){room={id:id(),cid:b.cid};await run('INSERT INTO group_rooms VALUES(?,?,?,?)',room.id,b.cid,uid,now())}let people=(await q('SELECT uid FROM room_members WHERE room=? AND seen>? AND uid<>?',room.id,now()-30000,uid)).map(x=>x.uid);if(people.length>=5)fail(400,'Six participant limit');await run('INSERT OR REPLACE INTO room_members VALUES(?,?,?)',room.id,uid,now());return ok({room:room.id,people})}
if(p==='/api/room/pulse'&&post){let r=await one('SELECT * FROM group_rooms WHERE id=?',b.room);if(!r)fail(404,'Room not found');await member(r.cid,uid);if(!(await run('UPDATE room_members SET seen=? WHERE room=? AND uid=?',now(),r.id,uid)).changes)fail(403,'Join first');return ok({ok:true})}
if(p==='/api/room/leave'&&post){await run('DELETE FROM room_members WHERE room=? AND uid=?',b.room,uid);return ok({ok:true})}
if(p==='/api/room/signal'&&post){if(JSON.stringify(b).length>65536)fail(400,'Signal too large');let r=await one('SELECT * FROM group_rooms WHERE id=?',b.room),target=clean(b.target,80),v=b.payload;if(!r||!v||!['offer','answer','ice','leave'].includes(v.type)||target===uid||await blocked(uid,target))fail(403,'Invalid group signal');await member(r.cid,uid);await member(r.cid,target);for(let x of [uid,target])if(!await one('SELECT 1 FROM room_members WHERE room=? AND uid=? AND seen>?',r.id,x,now()-30000))fail(403,'Room participant unavailable');await run('INSERT INTO signals(sender,target,payload,created) VALUES(?,?,?,?)',uid,target,JSON.stringify({...v,type:'group-'+v.type,room:r.id}),now());return ok({ok:true})}
fail(404,'Unavailable in the private preview')
}catch(e){if(!Number.isInteger(e.code))console.error('Request failed',e.name);return Response.json({error:Number.isInteger(e.code)?e.message:'Could not process request'},{status:Number.isInteger(e.code)?e.code:500})}
}}
