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
const items=[{key:'favorites',name:'Favorites',rooms:[cid]},{key:crypto.randomUUID(),name:'Friends',rooms:[cid]}]
await api(0,'lists',{revision:0,items})
assert.deepEqual((await api(0,'state')).lists,{revision:1,items})
assert.deepEqual((await api(1,'state')).lists.items,[])
await api(2,'lists',{revision:0,items},403)
await api(0,'lists',{revision:0,items:[]},409)
await api(0,'lists',{revision:1,items:[]})
const poll={question:'When?',options:['Today','Tomorrow']}
await api(0,'message',{cid,poll:{...poll,options:['Same','same']}},400)
const {id:mid}=await api(0,'message',{cid,poll})
const vote=(as,choices,status)=>api(as,'vote',{mid,choices},status)
const read=async()=> (await api(0,'state?chat='+cid)).messages.at(-1).poll
await vote(2,[0],404)
await vote(1,[0,1],400)
await vote(1,[2],400)
await vote(1,[0])
await vote(1,[1])
assert.deepEqual((await read()).votes,[{uid:users[1],name:'Test 1',choices:[1]}])
await vote(1,[])
assert.deepEqual((await read()).votes,[])
await api(0,'action',{mid,action:'edit',body:'changed'},400)
await api(1,'block',{other:users[0],value:true})
await vote(1,[1],403)
await api(1,'block',{other:users[0],value:false})
await api(0,'action',{mid,action:'delete'})
await vote(1,[1],404)
assert.equal(await read(),null)
const {id}=await api(1,'message',{cid,poll:{...poll,multi:true}})
await api(0,'vote',{mid:id,choices:[0,0]},400)
await api(0,'vote',{mid:id,choices:[0,1]})
assert.deepEqual((await read()).votes[0].choices,[0,1])
console.log('PASS private lists, concurrent updates, single and multi polls, withdrawal, access, blocks and deletion')
env.DB.prepare('INSERT INTO expiring(mid,expires) VALUES(?,?)').bind(id,Date.now()-60000).run()
await api(0,'vote',{mid:id,choices:[0]},404)
assert.equal((await env.DB.prepare('SELECT COUNT(*) n FROM poll_votes WHERE mid=?').bind(id).first()).n,0)
const group=await api(0,'chat',{kind:'group',title:'Trip',people:[users[1]]})
await api(0,'group',{cid:group.id,action:'add',target:users[2]})
const shared=await api(1,'message',{cid:group.id,poll})
await api(2,'vote',{mid:shared.id,choices:[0]})
assert.equal((await api(0,'state?chat='+group.id)).messages.at(-1).poll.votes.length,1)
await api(0,'group',{cid:group.id,action:'remove',target:users[2]})
await api(2,'vote',{mid:shared.id,choices:[1]},404)
assert.equal((await api(0,'state?chat='+group.id)).messages.at(-1).poll.votes.length,0)
console.log('PASS expired votes cleaned up and removed group members excluded')
