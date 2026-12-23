import assert from 'node:assert/strict'
import {database} from './db.mjs'
import app from '../dist/server/index.js'
const env=database(),cookies=[]
async function call(i,path,data,status=200,expected){
 const headers={'content-type':'application/json',cookie:cookies[i]||''}
 if(expected)headers['x-vynk-user']=expected
 const response=await app.fetch(new Request('https://chat.test/api/'+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined}),env)
 assert.equal(response.status,status,path)
 if(response.headers.has('set-cookie')){
  const value=response.headers.get('set-cookie')
  assert.match(value,/HttpOnly; Secure; SameSite=Lax/)
  cookies[i]=value.split(';')[0]
 }
 return response.json()
}
const accounts=['home_01','work_02'].map(handle=>({handle,name:handle,password:'syntheticFixture123'}))
for(const [i,data] of accounts.entries())await call(i,'signup',data)
const first=(await call(0,'state')).user.id,second=(await call(1,'state')).user.id
const add={...accounts[1],owner:first,addAccount:true}
await call(0,'login',{...add,password:'invalidFixturePassword'},401)
await call(0,'login',{...add,owner:second},403)
await call(0,'login',{...add,handle:accounts[0].handle},400)
await call(0,'login',add)
await call(0,'login',add,409)
assert.equal((await call(0,'accounts')).other.id,second)
const swap={owner:first,other:second,action:'switch'}
await call(0,'accounts',{...swap,other:first},409)
await call(0,'accounts',swap)
assert.equal((await call(0,'state')).user.id,second)
await call(0,'accounts',swap,409,first)
await call(0,'keys/register',{owner:first},409)
cookies[2]=cookies[0]
await call(0,'logout',{})
await call(2,'state',undefined,401)
cookies[2]=cookies[2].split('=')[0]+'='+cookies[2].split('~')[1]
await call(2,'state',undefined,401)
assert.equal((await call(1,'state')).user.id,second)
console.log('PASS account credentials, stale requests, two-session logout and independent login')
