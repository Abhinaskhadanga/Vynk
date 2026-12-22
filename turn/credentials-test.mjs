// Runs against the disposable database only. Only used by test-local.sh.
import {database} from '../scripts/db.mjs'
import app from '../dist/server/index.js'
const env=database()
env.TURN_HOST='turn.example.org'
env.TURN_SHARED_SECRET=process.env.TEST_SECRET
let cookie=''
async function request(route,body){
 const response=await app.fetch(new Request('https://localhost/api/'+route,{method:body?'POST':'GET',headers:{'content-type':'application/json',cookie},body:body?JSON.stringify(body):undefined}),env)
 if(!response.ok)throw new Error('Fixture failed for '+route)
 if(response.headers.has('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0]
 return response.json()
}
for(const handle of ['guest','caller'])await request('signup',{handle,name:handle,password:crypto.randomUUID()})
const target=(await request('users?q=guest'))[0].id
await request('chat',{people:[target]})
const {servers}=await request('ice',{target})
process.stdout.write(servers[1].username+' '+servers[1].credential+'\n')
