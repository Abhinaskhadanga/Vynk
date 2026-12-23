import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const {parts,href,dimensions}=runInNewContext(readFileSync('local/public/shared-media.js','utf8')+'\n;({...ChatLinks,...ChatPhotos})',{URL})
for(const [message,expected] of [
 ['✨See (https://example.org/a_(b)?a=1&b=2#yes), http://example.org! www.test.io.',['https://example.org/a_(b)?a=1&b=2#yes','http://example.org','www.test.io']],
 ['example.co.in/hello👋www.example.org，пример.рф',['example.co.in/hello','www.example.org','пример.рф']],
 ['https://a.com,https://b.org 😃 apple.com/path?x=1#top…',['https://a.com','https://b.org','apple.com/path?x=1#top']],
 ['HTTP://localhost:3000/x [https://[::1]:8080/chat]',['HTTP://localhost:3000/x','https://[::1]:8080/chat']],
 ['<img onerror="alert(1)"> a@sample.org chapter.js 1.0.2 foo.png',[]],
 ['javascript:alert("https://evil.com") file://example.net data:text/html,www.test.com mailto:foo@evil.com ftp://bad.com',[]],
 ['https://a.com@evil.com https://evil.com:99999 bad.com\\test https://bad..org',[]],
 ['example.com:443/photo?lang=hi, ‘www.test.dev’',['example.com:443/photo?lang=hi','www.test.dev']]
]){
 const nodes=Array.from(parts(message))
 assert.equal(nodes.map(v=>v.text).join(''),message)
 assert.deepEqual(nodes.filter(v=>v.url).map(v=>v.text),expected,message)
 for(const n of nodes)if(n.url)assert.match(n.url,/^https?:\/\//)
}
for(const bad of ['javascript:alert(1)','javascript://x.org','data:text/html,a','intent://x.org','file:///sdcard/p.jpg','//bad.com','http:evil.tld','https://bad.org\\x','https://bad.org@evil.net','https://example.org/\u202Efoo','http://x.org/\nfoo'])assert.equal(href(bad),null,bad)
assert.equal(href('example.co.in'),'https://example.co.in/')
assert.equal(href('www.Example.com/a?x=2&b=3'),'https://www.example.com/a?x=2&b=3')
for(const [w,h,x,y] of [[4000,3000,1600,1200],[1000,4000,400,1600],[16,20,16,20],[1600,1,1600,1]])assert.deepEqual(Array.from(dimensions(w,h)),[x,y])
for(const dims of [[0,1],[9000,9000],[20000,1]])assert.throws(()=>dimensions(...dims))
console.log('PASS preserved text, safe HTTP links, balanced punctuation, Unicode, credentials and unsafe schemes, bounded photo dimensions')

const src=readFileSync('local/public/app.js','utf8')
const added=[],c={pc:{addIceCandidate:async x=>added.push(x)},inIce:[],outIce:[]}
const {applyCallIce,flush}=runInNewContext(src.slice(src.indexOf('async function applyCallIce'),src.indexOf('async function startCall('))+'\n;({applyCallIce,flush})',{call:c})
for(let i=0;i<260;i++)await applyCallIce(c,i)
assert.equal(c.inIce.length,256);assert.equal(added.length,0)
c.pc.remoteDescription={type:'answer'}
await flush(c)
assert.deepEqual(added,Array.from({length:256},(_,i)=>i))
c.waitingForRestart=true
await applyCallIce(c,300);await flush(c)
assert.equal(added.length,256)
c.waitingForRestart=false;await flush(c)
assert.equal(added.at(-1),300)
c.ending=true;await applyCallIce(c,301)
assert.equal(added.length,257)
console.log('PASS ICE queue bound, ordered drain, delay while restart pending and ignore after teardown')

if(!process.env.ANDROID_BUNDLE_ONLY){
 const {gunzipSync}=await import('node:zlib')
 const {default:app}=await import('../dist/server/index.js')
 const get=(path,encoding='identity')=>app.fetch(new Request('https://example.org'+path,{headers:{'accept-encoding':encoding}}),{})
 const paths=[...(await (await get('/')).text()).matchAll(/\/shell-[\da-f]+\.(js|css)/g)]
 assert.equal(paths.length,2)
 for(const [path] of paths){
  const raw=Buffer.from(await (await get(path)).arrayBuffer())
  for(const [encoding,yes] of [['br, gzip',true],['gzip;q=0',false],['gzip;q=0.5',true],['br',false],['gzip;q=0.00',false]]){
   const response=await get(path,encoding)
   assert.equal(response.headers.get('vary'),'Accept-Encoding')
   assert.equal(response.headers.get('content-encoding'),yes?'gzip':null)
   const data=Buffer.from(await response.arrayBuffer())
   if(yes)assert.ok(data.length<raw.length)
   assert.deepEqual(yes?gunzipSync(data):data,raw)
  }
 }
 console.log('PASS both web bundles negotiate compression and preserve decoded bytes')
}
