import assert from 'node:assert/strict'
import {database} from './db.mjs'
import app from '../dist/server/index.js'
const env=database(),cookies=[]
async function api(as,route,data,status=200){
 const headers={'content-type':'application/json',cookie:cookies[as]||''}
 const response=await app.fetch(new Request('https://chat.test/api/'+route,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined}),env)
 assert.equal(response.status,status,route+' '+response.status)
 if(response.headers.has('set-cookie'))cookies[as]=response.headers.get('set-cookie').split(';')[0]
 return route.startsWith('photo/')&&status===200?response.arrayBuffer():route.startsWith('attachment')?response.text():response.json()
}
assert.equal((await api(0,'google/config')).enabled,false)
await api(0,'google/start',{purpose:'login'},503)
env.GOOGLE_CLIENT_ID='123456789-example.apps.googleusercontent.com'
const password='sample login 456'
await api(0,'signup',{handle:'example_123',name:'Example',password})
await api(1,'signup',{handle:'other_456',name:'Other',password})
const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify'])
globalThis.fetch=async url=>{
 assert.equal(url,'https://www.googleapis.com/oauth2/v3/certs')
 return Response.json({keys:[{...await crypto.subtle.exportKey('jwk',pair.publicKey),kid:'fixture',use:'sig'}]})
}
const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
const email='sample@example.com'
async function proof(purpose,overrides={},status=200){
 const {nonce,client}=await api(2,'google/start',{purpose})
 const iat=Math.floor(Date.now()/1000)
 const input=enc({alg:'RS256',kid:'fixture'})+'.'+enc({sub:'11223344',email,email_verified:true,iat,exp:iat+3600,iss:'https://accounts.google.com',aud:client,nonce,...overrides})
 const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,Buffer.from(input))
 const payload={nonce,credential:input+'.'+Buffer.from(signature).toString('base64url')}
 const result=await api(2,'google/verify',payload,status)
 if(purpose==='link'&&status===200)await api(2,'google/verify',payload,400)
 return result.code
}
await proof('login',{},403)
await proof('link',{email_verified:false},401)
await proof('login',{aud:'wrong'},401)
await proof('login',{nonce:'wrong'},401)
await proof('login',{exp:1},401)
const code=await proof('link')
await api(2,'google/login',{code},400)
assert.equal((await api(0,'google/preview',{code})).email,email)
await api(0,'google/link',{code,email,password:'incorrect'},403)
await api(0,'google/link',{code,email,password})
assert.equal((await api(0,'google/status')).email,email)
await api(1,'google/link',{code:await proof('link'),email,password},409)
await proof('login',{sub:'88888888'},403)
const login=await proof('login')
await api(2,'google/login',{code:login})
await api(3,'google/login',{code:login},400)
assert.equal((await api(2,'google/status')).email,email)
await api(0,'google/unlink',{password})
await proof('login',{},403)
console.log('Passed simulated Google linking, password, audience, expiry, nonce, verified email, identity isolation, code replay, session, unlink')
