import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
export function database(){
 const db=new DatabaseSync(':memory:'),files=new Map()
 for(const f of fs.readdirSync('drizzle').sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'))
 return {DB:{prepare(sql){return{bind(...args){
 const s=db.prepare(sql)
 return {first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>{let r=s.run(...args);return {meta:{changes:r.changes,last_row_id:r.lastInsertRowid}}}}
 }}},batch:steps=>steps.map(s=>s.run())},ASSETS:{fetch(req){
  const file=new URL(req.url).pathname
  return new Response(fs.readFileSync('dist/client'+file),{headers:{'content-type':file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.mp3')?'audio/mpeg':'application/octet-stream'}})
 }},MEDIA:{
  get:key=>files.get(key)??null,
  put:(key,body)=>files.set(key,body.slice().buffer),
  delete:key=>files.delete(key)
 }}
}
