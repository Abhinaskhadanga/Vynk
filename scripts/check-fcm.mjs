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
await api(0,'state?as=p0',null,401)
const users=[]
for(let i=0;i<3;i++){
 await api(i,'signup',{name:'Test '+i,handle:'test_'+i,password:'example-password'+i})
 const state=await api(i,'state')
 assert.equal(state.chats.length,0)
 assert(!state.user.pass)
 users.push(state.user.id)
}
const {token:invite}=await api(0,'invite',{})
const contact=await api(1,'resolve',{token:invite})
assert.equal(contact.id,users[0])
const {id:cid}=await api(1,'chat',{people:[contact.id],invite})
const token='fixture'.repeat(24)
assert.equal((await api(1,'android-push',{token})).enabled,false)
const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify'])
env.FCM_SERVICE_ACCOUNT=JSON.stringify({client_email:'fixture@example.invalid',project_id:'vynk-demo',private_key:Buffer.from(await crypto.subtle.exportKey('pkcs8',pair.privateKey)).toString('base64')})
assert.deepEqual(await api(1,'push-config'),{client:''})
env.FCM_ANDROID_CLIENT='test-only'
assert.deepEqual(await api(1,'push-config'),{client:'test-only'})
await api(8,'push-config',null,401)
let requests=[],invalid=false,grants=0
globalThis.fetch=async(url,init)=>{
 if(url==='https://oauth2.googleapis.com/token'){
  const [h,p,s]=init.body.get('assertion').split('.')
  assert(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',pair.publicKey,Buffer.from(s,'base64url'),Buffer.from(h+'.'+p)))
  grants++
  return Response.json({access_token:'fixture',expires_in:3600})
 }
 assert.equal(url,'https://fcm.googleapis.com/v1/projects/vynk-demo/messages:send')
 assert.equal(init.headers.Authorization,'Bearer fixture')
 requests.push(JSON.parse(init.body).message)
 return invalid?Response.json({error:{details:[{errorCode:'UNREGISTERED'}]}},{status:404}):Response.json({name:'ok'})
}
await api(8,'android-push',{token},401)
await api(1,'android-push',{token:'bad'},400)
const challenge=crypto.randomUUID()
assert.equal((await api(1,'android-push',{token,challenge})).enabled,true)
assert.deepEqual(requests[0].data,{event:'unread',challenge})
requests=[]
const send=()=>api(0,'message',{cid,body:'never put in a push'})
await send()
assert.equal(requests.length,1)
assert.deepEqual(requests[0].data,{event:'unread'})
assert.equal(requests[0].token,token)
assert.equal(requests[0].android.priority,'HIGH')
await api(1,'chatpref',{key:'muted',cid,value:true})
await send()
assert.equal(requests.length,1)
await api(1,'chatpref',{key:'muted',cid,value:false})
await api(1,'android-push',{disable:true})
await send()
assert.equal(requests.length,1)
await api(1,'android-push',{token})
invalid=true
await send()
await send()
assert.equal(requests.length,3)
assert.equal(grants,1)
console.log('PASS mocked FCM authorization, private wake, mute, opt-out and token removal')
invalid=false
await api(3,'login',{handle:'test_1',password:'example-password1'})
const token2=token+'2'
await api(1,'android-push',{token})
await api(3,'android-push',{token:token2})
requests=[]
await send()
assert.deepEqual(requests.map(r=>r.token).sort(),[token,token2])
await api(3,'logout',{})
requests=[]
await send()
assert.deepEqual(requests.map(r=>r.token),[token])
console.log('PASS independent device tokens and logout isolation with simulated FCM')
