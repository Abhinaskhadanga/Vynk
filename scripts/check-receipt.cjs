const assert=require('node:assert/strict')
const src=require('node:fs').readFileSync('worker/web/location.js','utf8')
const begin=require('node:vm').runInNewContext('('+src.slice(src.indexOf('function beginCheck'),src.indexOf('function finishView'))+')')
const start=1000000
function scenario(interval,stopAt){
 const record=begin(start,start-1000)
 let result
 for(let i=0;i<=120;i+=5){
  result=record(start+i*1000,start+Math.floor(Math.min(i,stopAt)/interval)*interval*1000)
 }
 return result
}
assert.equal(scenario(12,120).count,10)
assert.equal(scenario(12,120).steady,true)
assert.equal(scenario(12,0).count,0)
assert.equal(scenario(12,84).steady,false)
assert.equal(scenario(30,120).steady,false)
console.log('PASS receiver check, duplicate rejection, dropouts and irregular delivery')
