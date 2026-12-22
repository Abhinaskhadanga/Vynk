import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
export function database(){
 const db=new DatabaseSync(':memory:'),files=new Map()
 for(const f of fs.readdirSync('drizzle').sort())db.exec(fs.readFileSync('drizzle/'+f,'utf8'))
 return {DB:{prepare(sql){return{bind(...args){
 const s=db.prepare(sql)
 return {first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>{let r=s.run(...args);return {meta:{changes:r.changes,last_row_id:r.lastInsertRowid}}}}
 }}},batch:steps=>steps.map(s=>s.run())},BUCKET:{head:key=>files.has(key)?{size:files.get(key).body.length}:null,get:(key,options)=>{
 const range=options?.range,item=files.get(key)
 return range&&item?{body:item.body.slice(range.offset,range.offset+range.length)}:item
 },put:(key,body)=>files.set(key,{body}),delete:key=>files.delete(key)}}
}
