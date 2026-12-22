import fs from 'node:fs'
import assert from 'node:assert/strict'
import app from './entry.mjs'
const target='https://connectchat-akh-7ed05.prajwal-9637.chatgpt.site'
for(const path of ['/','/about','/download/Vynk-5.7.1.apk','/download/Vynk-5.7.2.apk','/download/Vynk-5.7.3.apk','/download/Vynk-5.8.1.apk','/download/Vynk-5.8.2.apk','/download/Vynk-5.8.3.apk','/download/Vynk-5.9.0.apk','/download/Vynk-5.9.1.apk','/download/Vynk-5.9.2.apk','/download/Vynk-5.9.3.apk','/download/Vynk-5.10.0.apk','/download/Vynk-5.11.0.apk','/download/Vynk-5.12.0.apk','/download/Vynk-5.13.0.apk','/download/Vynk-5.14.0.apk','/download/Vynk-5.15.0.apk','/download/Vynk-5.15.1.apk','/download/Vynk-5.16.0.apk','/download/Vynk-5.16.1.apk','/download/Vynk-5.16.2.apk','/download/Vynk-5.17.0.apk','/download/Vynk-5.18.0.apk','/download/Vynk-5.18.1.apk','/download/Vynk-5.18.2.apk','/download/Vynk-5.18.3.apk','/download/Vynk-5.18.4.apk','/download/Vynk-5.19.0.apk','/download/Vynk-5.20.0.apk']){
 const res=app.fetch(new Request('https://vynk.prajwal-9637.chatgpt.site'+path+'?next=https://example.com'))
 assert.equal(res.status,302)
 assert.equal(res.headers.get('location'),target+path)
 assert.ok(!res.headers.has('set-cookie'))
}
for(const path of ['/api/login','//example.com','/admin']){
 assert.equal(app.fetch(new Request('https://vynk.prajwal-9637.chatgpt.site'+path)).status,404)
}
assert.equal(app.fetch(new Request('https://vynk.prajwal-9637.chatgpt.site/',{method:'POST'})).status,405)
fs.mkdirSync('dist/server',{recursive:true})
fs.mkdirSync('dist/.openai',{recursive:true})
fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json')
fs.copyFileSync('entry.mjs','dist/server/index.js')
console.log('PASS fixed redirects, unknown paths and methods')
