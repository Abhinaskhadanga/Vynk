import {createServer} from 'node:http'
import {database} from './db.mjs'
import app from '../dist/server/index.js'
const env=database()
if(process.env.GOOGLE_CLIENT_ID)env.GOOGLE_CLIENT_ID=process.env.GOOGLE_CLIENT_ID
if(process.env.CALL_QA==="1"&&process.env.QA_TURN_SECRET){env.TURN_HOST="127.0.0.1";env.TURN_SHARED_SECRET=process.env.QA_TURN_SECRET}
const qa=process.env.CALL_QA==='1'?await (await import('./qa/dev.mjs')).fixture(app,env):null
createServer(async(req,res)=>{
if(qa?.(req,res))return
const data=[]
for await(const chunk of req)data.push(chunk)
const response=await app.fetch(new Request((req.headers.origin||'http://localhost')+req.url,{method:req.method,headers:req.headers,body:data.length?Buffer.concat(data):undefined}),env)
res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()))
}).listen(Number(process.argv[process.argv.indexOf('--port')+1])||Number(process.env.PORT)||3000,'127.0.0.1')
