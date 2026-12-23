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
import {generateKeyPairSync,sign,createHash,randomBytes} from 'node:crypto'
const password='Example-password9',handle='account_41'
const rec=(i,op,b={},status=200)=>api(i,'recovery/'+op,b,status)
await api(0,'signup',{name:'One',handle,password})
await api(1,'signup',{name:'Two',handle:'other_41',password})
const user=(await api(0,'state')).user
const {id:cid}=await api(1,'chat',{people:[user.id]})
const {id:mid}=await api(0,'message',{cid,body:'Still here'})
await rec(2,'codes',{password},401)
await rec(0,'codes',{password:'invalid'},403)
const {codes}=await rec(0,'codes',{password})
assert.equal(new Set(codes).size,10)
const proof=await rec(2,'code',{code:codes[0]})
assert.equal(proof.handle,handle)
await rec(2,'code',{code:codes[0]},400)
await rec(2,'finish',{ticket:proof.ticket})
await rec(3,'finish',{ticket:proof.ticket},400)
assert.equal((await api(2,'state')).user.id,user.id)
const {device}=await rec(0,'pin-set',{pin:'382173',password})
await rec(2,'pin',{device:'x',pin:'382173'},403)
assert.equal((await rec(3,'pin',{device,pin:'382173'})).handle,handle)
for(let i=0;i<5;i++)await rec(3,'pin',{device,pin:'111111'},400)
await rec(3,'pin',{device,pin:'382173'},403)
const pair=await rec(3,'pair')
await rec(3,'approve',{code:pair.code},401)
assert.equal((await rec(3,'poll',pair)).pending,true)
await rec(0,'approve',{code:pair.code})
await rec(1,'approve',{code:pair.code},400)
const pending=await rec(3,'poll',pair)
assert.equal(pending.handle,handle)
await rec(3,'poll',pair,400)
console.log('PASS 10 single-use codes, PIN device binding and lockout, QR trusted approval and single use')
const hash=x=>createHash('sha256').update(x).digest()
for(const kind of ['android','platform','passkey']){
 const keys=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
 const keyId=randomBytes(32).toString('base64url')
 const publicKey=keys.publicKey.export({type:'spki',format:'der'}).toString('base64url')
 async function make(enroll,origin='https://chat.test'){
  const {challenge}=await rec(enroll?0:3,'challenge',{kind,enroll,password:enroll?password:null})
  const client=Buffer.from(JSON.stringify({challenge,origin,type:enroll?'webauthn.create':'webauthn.get'}))
  const auth=Buffer.concat([hash('chat.test'),Buffer.from([5,0,0,0,1])])
  const data=kind==='android'?Buffer.from('ConnectChat recovery '+challenge):Buffer.concat([auth,hash(client)])
  return {kind,keyId,challenge,publicKey,auth:auth.toString('base64url'),client:client.toString('base64url'),signature:sign('sha256',data,keys.privateKey).toString('base64url')}
 }
 await rec(0,'register',await make(true))
 if(kind!=='android')await rec(3,'assert',await make(false,'https://other.test'),400)
 const bad=await make(false)
 await rec(3,'assert',{...bad,signature:'bad'},400)
 const valid=await make(false)
 const ok=await rec(3,'assert',valid)
 assert.equal(ok.handle,handle)
 await rec(3,'assert',valid,400)
 console.log('PASS signed challenge, replay rejection and recovery for',kind)
}
await rec(3,'finish',{ticket:pending.ticket,reset:true,password:'short'},400)
const updated='different-password1'
await rec(3,'finish',{ticket:pending.ticket,reset:true,password:updated})
for(const i of [0,2])await api(i,'state',null,401)
await api(4,'login',{handle,password},401)
await api(4,'login',{handle,password:updated})
const state=await api(4,'state?chat='+cid)
assert.equal(state.user.id,user.id)
assert.ok(state.messages.some(m=>m.id===mid&&m.body==='Still here'))
assert.equal((await rec(4,'status')).sessions.length,2)
await rec(4,'others',{password:updated})
await api(3,'state',null,401)
assert.equal((await api(1,'state')).user.handle,'other_41')
console.log('PASS reset keeps account and messages, revokes prior sessions, rejects old password, preserves other account')
