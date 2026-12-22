import {generateKeyPairSync,sign,createHash,randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {database} from './db.mjs'
import app from '../dist/server/index.js'
const env=database()
const host='connectchat-akh-7ed05.prajwal-9637.chatgpt.site'
const base='https://'+host
const cert=Buffer.from(readFileSync('android/signer.sha256','utf8').trim(),'hex')
const origin='android:apk-key-hash:'+cert.toString('base64url')
const r=await app.fetch(new Request(base+'/.well-known/assetlinks.json'),env)
assert.equal(r.status,200)
assert.match(r.headers.get('content-type'),/^application\/json/)
const [link]=await r.json()
assert.equal(link.target.package_name,'in.connectchat.stable')
assert.equal(link.target.sha256_cert_fingerprints[0],cert.toString('hex').match(/../g).join(':').toUpperCase())
assert.ok(link.relation.includes('delegate_permission/common.get_login_creds'))
const cookies=[]
async function api(i,path,body,status=200){
 const req=new Request(base+'/api/'+path,{method:'POST',headers:{cookie:cookies[i]||'',origin:base,'content-type':'application/json'},body:JSON.stringify(body)})
 const res=await app.fetch(req,env)
 assert.equal(res.status,status,path)
 if(res.headers.has('set-cookie'))cookies[i]=res.headers.get('set-cookie').split(';')[0]
 return res.json()
}
const password='test-fixture.42'
for(const i of [0,1])await api(i,'signup',{name:'Test',handle:'fixture_'+i,password})
const rec=(i,path,...args)=>api(i,'recovery/'+path,...args)
const hash=x=>createHash('sha256').update(x).digest()
for(const kind of ['android','passkey']){
 const kp=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
 const keyId=randomBytes(32).toString('base64url')
 async function signed(i,enroll,test,src=origin,flags=5){
  const {challenge,rp}=await rec(i,'challenge',{kind,enroll,test,...(enroll?{password}:{})})
  assert.equal(rp,host)
  const client=Buffer.from(JSON.stringify({type:enroll?'webauthn.create':'webauthn.get',origin:src,challenge}))
  const auth=Buffer.concat([hash(rp),Buffer.from([flags,0,0,0,1])])
  const data=kind==='android'?Buffer.from('ConnectChat recovery '+challenge):Buffer.concat([auth,hash(client)])
  return {kind,enroll,keyId,test,challenge,client:client.toString('base64url'),auth:auth.toString('base64url'),publicKey:kp.publicKey.export({type:'spki',format:'der'}).toString('base64url'),signature:sign('sha256',data,kp.privateKey).toString('base64url')}
 }
 await rec(0,'register',await signed(0,true,false))
 const check=await signed(0,false,true)
 assert.deepEqual(await rec(0,'assert',check),{checked:true})
 await rec(0,'assert',check,400)
 await rec(1,'assert',await signed(1,false,true),400)
 await rec(2,'assert',{...await signed(0,false,true),test:false},400)
 if(kind==='passkey'){
  await rec(2,'assert',await signed(2,false,false,'android:apk-key-hash:wrong'),400)
  await rec(2,'assert',await signed(2,false,false,origin,1),400)
  assert.equal((await rec(2,'assert',await signed(2,false,false,base))).handle,'fixture_0')
 }
 const login=await rec(2,'assert',await signed(2,false,false))
 await rec(2,'finish',{ticket:login.ticket})
 assert.ok(cookies[2])
 await api(2,'logout',{})
}
console.log('PASS Android association, expected signing origin, wrong origin rejection, user verification and isolated device tests')
