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
const {token}=await api(0,'invite',{})
const contact=await api(1,'resolve',{token})
assert.equal(contact.id,users[0])
const {id:cid}=await api(1,'chat',{people:[contact.id],invite:token})
const check=(as=1)=>api(as,'ringing?messages=1')
await api(8,'ringing?messages=1',null,401)
const {id}=await api(0,'message',{cid,body:'sample text never shown'})
const state=await check()
assert.equal(state.messageOwner,users[1])
assert.equal(state.messageId,id)
assert(state.messageAgeMs>=0&&state.messageAgeMs<60000)
assert(state.messageTTL>60000&&state.messageTTL<=86400000)
assert(!JSON.stringify(state).includes('sample text'))
assert.equal((await check(0)).messageId,0)
assert.equal((await check(2)).messageId,0)
for(const key of ['muted','archived']){
 await api(1,'chatpref',{cid,key,value:true})
 assert.equal((await check()).messageId,0)
 await api(1,'chatpref',{cid,key,value:false})
}
await api(1,'block',{other:users[0],value:true})
assert.equal((await check()).messageId,0)
await api(1,'block',{other:users[0],value:false})
await api(1,'read',{cid,through:id})
assert.equal((await check()).messageId,0)
await api(0,'expiry',{cid,seconds:60})
const latest=await api(0,'message',{cid,body:'temporary'})
const callId=crypto.randomUUID()
await api(0,'signal',{target:users[1],payload:{callId,kind:'voice',type:'offer'}})
const both=await check()
assert.equal(both.call.id,callId)
assert.equal(both.messageId,latest.id)
assert(both.messageTTL>0&&both.messageTTL<=60000)
env.DB.prepare('UPDATE expiring SET expires=1 WHERE mid=?').bind(latest.id).run()
assert.equal((await check()).messageId,0)
console.log('PASS alert privacy, recipient, read, muted, archived, blocked, simultaneous call and expiry')
