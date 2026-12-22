'use strict';
// Experimental envelope encryption, not Signal Protocol. The hosted client also seals attachment keys and poll content.
const CCrypto=(()=>{const sub=()=>crypto.subtle,enc=new TextEncoder(),dec=new TextDecoder(),b64=b=>{let a=new Uint8Array(b),s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s)},un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function aes(key,mode,iv,data,aad){return sub()[mode]({name:'AES-GCM',iv,additionalData:enc.encode(aad)},key,data)}
async function shared(priv,pub){let key=await sub().importKey('jwk',pub,{name:'ECDH',namedCurve:'P-256'},false,[]);let bits=await sub().deriveBits({name:'ECDH',public:key},priv,256);let material=await sub().importKey('raw',bits,'HKDF',false,['deriveKey']);return sub().deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode('ConnectChat-v2-envelope'),info:enc.encode('message-key-wrap')},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function identity(uid){let db=await new Promise((res,rej)=>{let r=indexedDB.open('connectchat-keys',1);r.onupgradeneeded=()=>r.result.createObjectStore('identities');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});try{let old=await new Promise((res,rej)=>{let r=db.transaction('identities').objectStore('identities').get(uid);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});if(old)return old;let pair=await sub().generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveBits']),value={device:crypto.randomUUID(),privateKey:pair.privateKey,jwk:await sub().exportKey('jwk',pair.publicKey)};await new Promise((res,rej)=>{let t=db.transaction('identities','readwrite');t.objectStore('identities').add(value,uid);t.oncomplete=res;t.onerror=()=>rej(t.error)});return value}finally{db.close()}}
async function seal(text,keys,cid,liveKey){let eph=await sub().generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveBits']),raw=liveKey||crypto.getRandomValues(new Uint8Array(32)),cek=await sub().importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']),iv=crypto.getRandomValues(new Uint8Array(12)),cipher=await aes(cek,'encrypt',iv,enc.encode(text),cid),wraps=[];for(let k of keys){let w=await shared(eph.privateKey,k.jwk),n=crypto.getRandomValues(new Uint8Array(12));wraps.push({d:k.device,n:b64(n),v:b64(await aes(w,'encrypt',n,raw,cid+':'+k.device))})}return 'CC2:'+JSON.stringify({e:await sub().exportKey('jwk',eph.publicKey),n:b64(iv),c:b64(cipher),w:wraps})}
async function open(text,identity,cid){if(!text?.startsWith('CC2:'))return text;try{let x=JSON.parse(text.slice(4)),w=x.w.find(k=>k.d===identity.device);if(!w)throw Error();let sharedKey=await shared(identity.privateKey,x.e),raw=await aes(sharedKey,'decrypt',un(w.n),un(w.v),cid+':'+identity.device),cek=await sub().importKey('raw',raw,'AES-GCM',false,['decrypt']);return dec.decode(await aes(cek,'decrypt',un(x.n),un(x.c),cid))}catch{return '[Encrypted message unavailable on this device]'}}
async function pack(data,cid){
 const raw=crypto.getRandomValues(new Uint8Array(32)),iv=crypto.getRandomValues(new Uint8Array(12))
 const key=await sub().importKey('raw',raw,'AES-GCM',false,['encrypt'])
 return {key:b64(raw),iv:b64(iv),data:b64(await aes(key,'encrypt',iv,un(data),'attachment:'+cid))}
}
async function unpack(data,file,cid,type){
 const key=await sub().importKey('raw',un(file.key),'AES-GCM',false,['decrypt'])
 return new Blob([await aes(key,'decrypt',un(file.iv),data,'attachment:'+cid)],{type})
}
return {identity,seal,open,pack,unpack};})();
if(typeof module!=='undefined')module.exports=CCrypto;
