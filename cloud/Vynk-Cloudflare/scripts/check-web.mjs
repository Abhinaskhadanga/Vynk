import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import server from '../dist/server/index.js'
import {database} from './db.mjs'
const env=database()
for (const origin of ['https://vynk.abhinas-apps.workers.dev','https://example.test']){
  const get=path=>server.fetch(new Request(origin+path),env)
  const html=await (await get('/')).text()
  assert(html.includes('rel="canonical" href="'+origin+'/"'))
  assert(!html.includes('__VYNK_ORIGIN__'))
  const paths=[...html.matchAll(/(\/shell-[0-9a-f]+\.(js|css))/g)].map(m=>m[1])
  assert.equal(paths.length,2)
  for(const path of paths){
    const text=readFileSync('dist/client'+path,'utf8')
    assert(text.length>10000)
    assert(!text.includes('.chatgpt.site'))
    if(path.endsWith('.js')){
      assert(text.includes('const origin=location.origin'))
      assert(text.includes('apk-offer'))
    }
  }
  const latest='/download/Vynk-Cloud.apk',feed='/android-release.json'
  for(const page of [html,await (await get('/about')).text()]){
    assert(page.includes('href="'+latest+'" download'))
    assert(page.includes('Download APK'))
    assert(!page.includes('__APK_'))
  }
  const response=await get(feed)
  assert.equal(response.status,200)
  assert.equal(response.headers.get('cache-control'),'no-store')
  const release=await response.json()
  assert.equal(release.packageName,'in.vynk.cloud')
  assert.equal(release.path,'/download/Vynk-Cloud-'+release.version+'.apk')
  assert(release.versionCode>=702)
  assert(html.includes('Android 8+ · v'+release.version))
  const link=await get(latest)
  assert.equal(link.status,302)
  assert.equal(link.headers.get('location'),release.path)
  assert.equal(link.headers.get('cache-control'),'no-store')
  const apk=await get(release.path)
  assert.equal(apk.status,200)
  assert.equal(apk.headers.get('content-type'),'application/vnd.android.package-archive')
  assert(apk.headers.get('content-disposition').includes('attachment; filename="Vynk-Cloud-'+release.version+'.apk"'))
  const buffer=Buffer.from(await apk.arrayBuffer())
  assert.equal(buffer.length,release.bytes)
  assert.equal(createHash('sha256').update(buffer).digest('hex'),release.sha256)
  for(const path of [latest,release.path,feed]){
    const head=await server.fetch(new Request(origin+path,{method:'HEAD'}),env)
    assert.equal(head.status,path===latest?302:200)
    assert.equal(await head.text(),'')
    assert.equal((await server.fetch(new Request(origin+path,{method:'POST'}),env)).status,405)
  }
  for(const url of ['/download/Vynk-5.20.0.apk','/download/Vynk-Cloud-5.20.1.apk','/release/android.json','/private/Vynk-Cloud-Release.p12','/Vynk-Cloud-Key-Password.txt','/.well-known/assetlinks.json','/.env','/wrangler.jsonc','/worker/index.js']){
    assert.equal((await get(url)).status,404)
  }
}
console.log('PASS same-origin web app, APK download, current release metadata, hash, access rules and excluded files')
