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
await api(3,'login',{handle:'test_0',password:'wrong-answer'},401)
assert.equal((await api(1,'users')).length,0)
assert.equal((await api(1,'users?q=test_0'))[0].id,users[0])
const {token}=await api(0,'invite',{})
const contact=await api(1,'resolve',{token})
assert.equal(contact.id,users[0])
const {id:cid}=await api(1,'chat',{people:[contact.id],invite:token})
const action='start',label='CC2:label',point='CC2:fix',minutes=15
const start={action,label,point,minutes,cid,members:users.slice(0,2)}
const post=(i,data,status=200)=>api(i,'live-location',data,status)
const read=(i,mid,status=200)=>api(i,'live-location?mid='+mid,null,status)
await post(0,{...start,point:'12.23,45.67'},400)
await post(0,{...start,minutes:999},400)
await post(0,{...start,members:[users[0]]},400)
await post(2,start,403)
const {id}=await post(0,start)
assert.equal((await read(1,id)).point,point)
await read(2,id,403)
await post(1,{action:'update',point,mid:id},403)
await post(1,{action:'stop',mid:id})
assert.equal((await read(1,id)).point,point)
await post(0,{action:'update',point:'CC2:move',mid:id})
assert.equal((await read(1,id)).point,'CC2:move')
await post(0,{action:'stop',mid:id})
await read(1,id,410)
await post(0,{action:'update',point,mid:id},410)
for(const test of ['until_ms','updated']){
 const x=await post(0,start)
 await env.DB.prepare('UPDATE live_locations SET '+test+'=0').bind().run()
 await read(1,x.id,410)
}
const e=await post(0,start)
await api(1,'block',{other:users[0],value:true})
await read(1,e.id,403)
await post(0,start,403)
await api(1,'block',{other:users[0],value:false})
const group=await api(0,'chat',{kind:'group',title:'Location check',people:[users[1]]})
const g=await post(0,{...start,cid:group.id})
assert.equal((await read(1,g.id)).point,point)
await api(0,'group',{cid:group.id,action:'add',target:users[2]})
await read(2,g.id,403)
await read(0,g.id,410)
console.log('PASS live location membership, identity, encrypted point requirement, stop, expiry, staleness, blocks and group change')
