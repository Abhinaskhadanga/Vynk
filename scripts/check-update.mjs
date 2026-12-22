import app from '../dist/server/index.js'
import assert from 'node:assert/strict'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
const request=(path,method='GET')=>app.fetch(new Request('https://vynk.test'+path,{method}),{})
const res=await request('/android-release.json')
assert.equal(res.status,200)
assert.equal(res.headers.get('cache-control'),'no-store')
const r=await res.json()
assert.equal(r.version,JSON.parse(readFileSync('package.json')).version)
assert.equal((await request('/android-release.json','POST')).status,405)
assert.equal(await (await request('/android-release.json','HEAD')).text(),'')
const name='Vynk-'+r.version+'.apk'
const file=readFileSync('release/'+name)
assert.equal(r.bytes,file.length)
assert.equal(r.sha256,createHash('sha256').update(file).digest('hex'))
assert.deepEqual(Buffer.from(await (await request('/download/'+name)).arrayBuffer()),file)
assert.equal((await request('/download/Vynk-5.17.0.apk')).headers.get('location'),'https://vynk.test/download/'+name)
console.log('PASS release metadata, old link, download and digest')
if(process.env.ANDROID_UPDATE_TEST){
 const out=mkdtempSync('/tmp/vynk-update-')
 try{
  execFileSync('java',['-m','jdk.compiler/com.sun.tools.javac.Main','-d',out,'android/src/in/connectchat/stable/ReleaseCheck.java','android/tests/ReleaseCheckTest.java'],{stdio:'inherit'})
  execFileSync('java',['-cp',out,'in.connectchat.stable.ReleaseCheckTest','release/'+name,r.version,String(r.versionCode),String(r.bytes),r.sha256],{stdio:'inherit'})
 }finally{rmSync(out,{recursive:true,force:true})}
}
