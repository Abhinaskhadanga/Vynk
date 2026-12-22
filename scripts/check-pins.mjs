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
const ids=[]
for(let i=0;i<5;i++)ids.push((await api(0,'message',{cid,body:'pin '+i})).id)
const pin=(i,days,status=200,as=1)=>api(as,'message-pin',{mid:ids[i],days},status)
const list=async()=> (await api(0,'state?chat='+cid)).pins
await pin(0,2,400)
await pin(0,1,404,2)
for(let i=0;i<4;i++)await pin(i,[1,7,30,1][i])
assert.equal((await list()).length,4)
await pin(4,1,409)
await pin(0,30)
assert.ok((await list()).find(m=>m.id===ids[0]).pinUntil>Date.now()+29*86400000)
await pin(0,0)
await pin(4,7)
await api(0,'action',{mid:ids[4],action:'delete'})
assert.equal((await list()).length,3)
await env.DB.prepare('UPDATE message_pins SET until_ms=0').bind().run()
assert.equal((await list()).length,0)
assert.deepEqual((await api(2,'state?chat='+cid)).pins,[])
console.log('PASS member-only pinning, renewal, limit, deletion, unpin and expiry')
const stamp=(await api(0,'state?chat='+cid)).messages[0].created
const day=(from,to)=>'history?chat='+cid+'&from='+from+'&to='+to
assert.equal((await api(0,day(stamp-86400000,stamp))).length,0)
assert.equal((await api(1,day(stamp,stamp+86400000))).length,4)
await api(2,day(stamp,stamp+86400000),null,403)
await api(1,day(stamp,stamp),null,400)
console.log('PASS date bounds, deletion and membership')
