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
async function add(onceKind,chat=cid){
 return (await api(0,'message',{cid:chat,onceKind,body:'CC3:opaque',attachment:{name:'encrypted.bin',mime:'application/octet-stream',data:'YWJj'}})).id
}
async function read(as,mid){
 const r=await app.fetch(new Request('https://chat.test/api/open-once',{method:'POST',headers:{cookie:cookies[as],'content-type':'application/json'},body:JSON.stringify({mid})}),env)
 if(r.ok){assert.equal(await r.text(),'abc');assert.match(r.headers.get('cache-control'),/no-store/)}
 return r.status
}
for(const kind of ['image','video','audio']){
 const mid=await add(kind)
 assert.equal(await read(0,mid),403)
 assert.equal(await read(2,mid),403)
 await api(1,'attachment/'+mid,null,404)
 await api(1,'message-pin',{mid,days:1},404)
 await api(1,'action',{mid,action:'star'},403)
 assert.equal((await api(1,'collection?view=media&chat='+cid)).length,0)
 assert.deepEqual((await Promise.all([read(1,mid),read(1,mid)])).sort(),[200,410])
 assert.equal(await read(1,mid),410)
 const m=(await api(1,'state?chat='+cid)).messages.at(-1)
 assert.equal(m.onceKind,kind);assert.equal(m.opened,1)
 assert(m.expires>Date.now())
}
const group=(await api(0,'chat',{kind:'group',title:'Test chat',people:users.slice(1)})).id
const mid=await add('audio',group)
assert.equal(await read(1,mid),200);assert.equal(await read(2,mid),200)
assert.equal(await read(2,mid),410)
const expired=await add('image')
await env.DB.prepare('UPDATE expiring SET expires=0 WHERE mid=?').bind(expired).run()
assert.equal(await read(1,expired),404)
console.log('PASS three media types, concurrent claims, per-user groups, expiry and alternate access checks')
