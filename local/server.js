'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const root=__dirname, data=process.env.DATA_DIR||path.join(root,'data');fs.mkdirSync(data,{recursive:true});
const db=new DatabaseSync(path.join(data,'chat.db')); db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, name TEXT NOT NULL, handle TEXT UNIQUE NOT NULL, pass TEXT NOT NULL, about TEXT DEFAULT 'Available', seen INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, uid TEXT REFERENCES users(id), expires INTEGER);
CREATE TABLE IF NOT EXISTS chats(id TEXT PRIMARY KEY, title TEXT, kind TEXT NOT NULL, owner TEXT REFERENCES users(id), created INTEGER);
CREATE TABLE IF NOT EXISTS members(cid TEXT REFERENCES chats(id), uid TEXT REFERENCES users(id), lastread INTEGER DEFAULT 0, pinned INTEGER DEFAULT 0, muted INTEGER DEFAULT 0, archived INTEGER DEFAULT 0, PRIMARY KEY(cid,uid));
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT,cid TEXT REFERENCES chats(id),sender TEXT REFERENCES users(id),body TEXT NOT NULL, kind TEXT DEFAULT 'text', name TEXT, mime TEXT, attachment BLOB, reply INTEGER, created INTEGER, edited INTEGER DEFAULT 0, deleted INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS reactions(mid INTEGER REFERENCES messages(id), uid TEXT REFERENCES users(id), emoji TEXT, PRIMARY KEY(mid,uid));
CREATE TABLE IF NOT EXISTS stars(mid INTEGER REFERENCES messages(id),uid TEXT REFERENCES users(id),PRIMARY KEY(mid,uid));
CREATE TABLE IF NOT EXISTS status(id TEXT PRIMARY KEY,uid TEXT REFERENCES users(id),body TEXT,created INTEGER);
CREATE TABLE IF NOT EXISTS typing(cid TEXT,uid TEXT,until INTEGER,PRIMARY KEY(cid,uid));
CREATE TABLE IF NOT EXISTS signals(id INTEGER PRIMARY KEY AUTOINCREMENT, sender TEXT, target TEXT, payload TEXT, created INTEGER);
CREATE TABLE IF NOT EXISTS blocks(uid TEXT, other TEXT,PRIMARY KEY(uid,other));
CREATE TABLE IF NOT EXISTS calls(id TEXT PRIMARY KEY,caller TEXT,callee TEXT,kind TEXT,state TEXT,created INTEGER);
CREATE INDEX IF NOT EXISTS msg_chat ON messages(cid,id); CREATE INDEX IF NOT EXISTS sig_target ON signals(target,id);`);
const q=(s,...a)=>db.prepare(s).all(...a),one=(s,...a)=>db.prepare(s).get(...a),run=(s,...a)=>db.prepare(s).run(...a),id=()=>crypto.randomUUID(),now=()=>Date.now();
const secure=process.env.COOKIE_SECURE==='1'; const cookie=t=>`cc_session=${t}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${t?604800:0}${secure?'; Secure':''}`;
const hash=t=>crypto.createHash('sha256').update(t).digest('hex');
function password(p,s=crypto.randomBytes(16).toString('hex')){return s+':'+crypto.scryptSync(p,s,64).toString('hex')}
function verify(p,h){const [s,v]=h.split(':');return crypto.timingSafeEqual(Buffer.from(v,'hex'),Buffer.from(password(p,s).split(':')[1],'hex'))}
function fail(code,msg){throw Object.assign(new Error(msg),{code})}
function clean(v,max=4000){return typeof v==='string'?v.trim().slice(0,max):''}
function json(res,x,code=200){res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(x))}
function body(req){return new Promise((resolve,reject)=>{let chunks=[],size=0;req.on('data',c=>{size+=c.length;if(size>14*1024*1024){reject(Object.assign(new Error('Attachment too large'),{code:413}));req.destroy()}else chunks.push(c)});req.on('end',()=>{try{resolve(JSON.parse(Buffer.concat(chunks).toString()||'{}'))}catch{reject(Object.assign(new Error('Invalid JSON'),{code:400}))}});req.on('error',reject)})}
function user(req){const t=(req.headers.cookie||'').match(/(?:^|;\s*)cc_session=([^;]+)/)?.[1];return t?one('SELECT u.id,u.name,u.handle,u.about FROM sessions s JOIN users u ON s.uid=u.id WHERE s.token=? AND s.expires>?',hash(t),now()):null}
function login(res,u){const t=crypto.randomBytes(32).toString('hex');run('INSERT INTO sessions VALUES(?,?,?)',hash(t),u,now()+604800000);res.setHeader('Set-Cookie',cookie(t))}
function member(cid,uid){const m=one('SELECT * FROM members WHERE cid=? AND uid=?',cid,uid);if(!m)fail(403,'Conversation not available');return m}
function blocked(a,b){return !!one('SELECT 1 FROM blocks WHERE (uid=? AND other=?) OR (uid=? AND other=?)',a,b,b,a)}
function publicUser(u){return {id:u.id,name:u.name,handle:u.handle,about:u.about,online:now()-u.seen<25000}}
function chatlist(uid){return q(`SELECT c.*,m.lastread,m.pinned,m.muted,m.archived FROM chats c JOIN members m ON c.id=m.cid WHERE m.uid=?`,uid).map(c=>{const people=q('SELECT u.* FROM users u JOIN members m ON u.id=m.uid WHERE m.cid=?',c.id).map(publicUser);const other=people.find(p=>p.id!==uid);const last=one('SELECT id,body,kind,created,sender,deleted FROM messages WHERE cid=? ORDER BY id DESC LIMIT 1',c.id);const unread=one('SELECT count(*) n FROM messages WHERE cid=? AND id>? AND sender<>?',c.id,c.lastread,uid).n;return {...c,expiry:one('SELECT seconds FROM expiry WHERE cid=?',c.id)?.seconds||0,title:c.kind==='direct'?other?.name||'Chat':c.title,other:c.kind==="direct"?other:null,people,last,unread}}).sort((a,b)=>b.pinned-a.pinned||(b.last?.created||b.created)-(a.last?.created||a.created))}
function messages(cid,uid,before){member(cid,uid);return q(`SELECT m.id,m.cid,m.sender,u.name senderName,m.body,m.kind,m.name,m.photoQuality,length(m.attachment) photoBytes,m.mime,m.reply,m.created,m.edited,m.deleted FROM messages m JOIN users u ON u.id=m.sender WHERE m.cid=? AND m.id<? ORDER BY m.id DESC LIMIT 100`,cid,before||Number.MAX_SAFE_INTEGER).reverse().map(m=>({...m,expires:one('SELECT expires FROM expiring WHERE mid=?',m.id)?.expires||0,body:m.deleted?'This message was deleted':m.body,kind:m.deleted?'text':m.kind,reactions:q('SELECT emoji,uid FROM reactions WHERE mid=?',m.id),starred:!!one('SELECT 1 FROM stars WHERE mid=? AND uid=?',m.id,uid),read:!!one('SELECT 1 FROM members WHERE cid=? AND uid<>? AND lastread>=?',cid,uid,m.id)}))}
const attempts=new Map();
function rate(req){let key=req.socket.remoteAddress,t=now(),a=attempts.get(key)||[];a=a.filter(x=>t-x<60000);if(a.length>=15)fail(429,'Too many attempts. Try again in a minute.');a.push(t);attempts.set(key,a)}
const advanced=require("./advanced")({db,q,one,run,id,now,hash,fail,json,member,blocked,login,rate,clean});
setInterval(()=>advanced.purge(),30000).unref();
// Only the application shell is public. Keep DB, environment and server files private.
const publicShell=new Set([
 'advanced-client.js', 'app-lock.js', 'app.js', 'appearance.js', 'backup.js',
 'conversation.svg', 'conversations.js', 'crypto-client.js', 'google-flow.js', 'google-settings.js',
 'icon-192.png', 'icon-512.png', 'icon.svg', 'indic-worker.js', 'manifest.json',
 'photos.js', 'qr.js', 'recovery.js', 'shared-media.css', 'shared-media.js',
 'speech-worker.js', 'style.css', 'sw.js', 'timeline.js', 'ui.js',
 'vynk-192.png', 'vynk-512.png', 'vynk.webp'
])
if(!db.prepare('PRAGMA table_info(messages)').all().some(col=>col.name==='photoQuality')){
 db.exec('ALTER TABLE messages ADD COLUMN photoQuality TEXT')
}
const server=http.createServer(async(req,res)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");try{
const url=new URL(req.url,'http://localhost'),p=url.pathname,method=req.method;
if(!p.startsWith('/api/')){
 const file=p==='/'?'index.html':publicShell.has(p.slice(1))?p.slice(1):null
 if(!file)return json(res,{error:'Not found'},404);const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json',svg:'image/svg+xml',webp:'image/webp',png:'image/png'};res.writeHead(200,{'Content-Type':types[file.split('.').pop()]});return res.end(fs.readFileSync(path.join(root,'public',file)))}
if(method!=='GET'&&method!=='POST')fail(405,'Method not allowed');
if(method==='POST'){const origin=req.headers.origin;if(origin&&origin!==`${secure?'https':'http'}://${req.headers.host}`)fail(403,'Invalid origin');if(!String(req.headers['content-type']).startsWith('application/json'))fail(415,'JSON required')}
let b=method==='POST'?await body(req):{},u=user(req);
if(p==='/api/signup'&&method==='POST'){rate(req);let name=clean(b.name,60),handle=clean(b.handle,32).toLowerCase(),pass=b.password;if(!name||!/^[a-z0-9_]{3,32}$/.test(handle)||typeof pass!=='string'||pass.length<8||pass.length>128)fail(400,'Name, username (3–32 letters/numbers/underscore), and password (8+ characters) required');if(one('SELECT 1 FROM users WHERE handle=?',handle))fail(409,'Username already taken');let uid=id();run('INSERT INTO users(id,name,handle,pass,seen) VALUES(?,?,?,?,?)',uid,name,handle,password(pass),now());login(res,uid);return json(res,{ok:true})}
if(p==='/api/login'&&method==='POST'){rate(req);let found=one('SELECT * FROM users WHERE handle=?',clean(b.handle,32).toLowerCase());if(!found||typeof b.password!=='string'||b.password.length>128||!verify(b.password,found.pass))fail(401,'Incorrect username or password');login(res,found.id);return json(res,{ok:true})}
if(await advanced.route({p,method,b,u,req,res,url}))return;
if(!u)fail(401,'Sign in required');advanced.purge();const uid=u.id;run('UPDATE users SET seen=? WHERE id=?',now(),uid);
if(p==='/api/logout'&&method==='POST'){let t=(req.headers.cookie||'').match(/cc_session=([^;]+)/)?.[1];if(t)run('DELETE FROM sessions WHERE token=?',hash(t));res.setHeader('Set-Cookie',cookie(''));return json(res,{ok:true})}
if(p==='/api/collection'&&method==='GET'){
 const cid=url.searchParams.get('chat'),view=url.searchParams.get('view')
 if(cid)member(cid,uid)
 const before=Number(url.searchParams.get('before'))||Number.MAX_SAFE_INTEGER
 return json(res,q(`SELECT m.id,m.cid,m.sender,m.body,m.kind,m.name,m.photoQuality,length(m.attachment) photoBytes,m.created,u.name senderName FROM messages m
 JOIN members a ON m.cid=a.cid JOIN users u ON m.sender=u.id
 WHERE a.uid=? AND m.deleted=0 AND m.id<? AND (?='' OR m.cid=?)
 AND (${view==='media'?"m.kind<>'text'":'EXISTS(SELECT 1 FROM stars WHERE mid=m.id AND uid=a.uid)'})
 ORDER BY m.id DESC LIMIT 50`,uid,before,cid||'',cid||''))
}
if(p==='/api/group'&&method==='POST'){
 member(b.cid,uid)
 const room=one("SELECT * FROM chats WHERE id=? AND kind='group'",b.cid)
 if(!room||room.owner!==uid)fail(403,'Only the group owner can make changes')
 if(b.action==='rename'){
  let title=clean(b.title,80)
  if(!title)fail(400,'Enter a group name')
  run('UPDATE chats SET title=? WHERE id=?',title,b.cid)
 }else{
  const target=clean(b.target,80)
  if(target===uid||!one('SELECT id FROM users WHERE id=?',target))fail(400,'Invalid member')
  if(b.action==='add'){
   if(blocked(uid,target))fail(403,'Contact unavailable')
   if((one('SELECT count(*) n FROM members WHERE cid=?',b.cid)).n>=101)fail(400,'Group is full')
   run('INSERT OR IGNORE INTO members(cid,uid) VALUES(?,?)',b.cid,target)
  }else if(b.action==='remove'){
   run('DELETE FROM members WHERE cid=? AND uid=?',b.cid,target)
   run('DELETE FROM room_members WHERE uid=? AND room IN (SELECT id FROM group_rooms WHERE cid=?)',target,b.cid)
  }else fail(400,'Unknown action')
 }
 return json(res,{ok:true})
}
if(p==='/api/state'&&method==='GET'){const cid=url.searchParams.get('chat'),since=Math.max(0,Number(url.searchParams.get('signal'))||0);let msgs=null,typ=[];if(cid&&one('SELECT 1 FROM members WHERE cid=? AND uid=?',cid,uid)){msgs=messages(cid,uid);typ=q('SELECT u.name FROM typing t JOIN users u ON t.uid=u.id WHERE t.cid=? AND t.uid<>? AND t.until>?',cid,uid,now());}const sig=q('SELECT * FROM signals WHERE target=? AND id>? AND created>? ORDER BY id LIMIT 100',uid,since,now()-120000).map(s=>({...s,payload:JSON.parse(s.payload)}));return json(res,{user:u,chats:chatlist(uid),messages:msgs,typing:typ,signals:sig,status:q('SELECT s.*,u.name FROM status s JOIN users u ON s.uid=u.id WHERE s.created>? AND (s.uid=? OR s.uid IN (SELECT m2.uid FROM members m1 JOIN members m2 ON m1.cid=m2.cid WHERE m1.uid=?)) ORDER BY s.created DESC',now()-86400000,uid,uid),calls:q('SELECT c.*,a.name callerName,b.name calleeName FROM calls c JOIN users a ON a.id=c.caller JOIN users b ON b.id=c.callee WHERE caller=? OR callee=? ORDER BY c.created DESC LIMIT 40',uid,uid)})}
if(p==='/api/users'&&method==='GET'){let s=clean(url.searchParams.get('q'),50);return json(res,q('SELECT * FROM users WHERE id<>? AND (handle LIKE ? OR name LIKE ?) LIMIT 50',uid,'%'+s+'%','%'+s+'%').map(publicUser))}
if(p==='/api/chat'&&method==='POST'){let people=Array.isArray(b.people)?[...new Set(b.people.filter(x=>typeof x==='string'&&x!==uid))]:[];let group=['group','channel'].includes(b.kind);if(!people.length||people.length>100||(!group&&people.length!==1))fail(400,'Select participants');for(let x of people){if(!one('SELECT 1 FROM users WHERE id=?',x)||blocked(uid,x))fail(403,'Contact unavailable')}if(!group){let old=one("SELECT c.id FROM chats c JOIN members a ON c.id=a.cid JOIN members b ON c.id=b.cid WHERE c.kind='direct' AND a.uid=? AND b.uid=?",uid,people[0]);if(old)return json(res,old)}let cid=id(),title=clean(b.title,80);if(group&&!title)fail(400,'Group name required');db.exec('BEGIN');try{run('INSERT INTO chats VALUES(?,?,?,?,?)',cid,title,group?b.kind:'direct',uid,now());for(let x of [uid,...people])run('INSERT INTO members(cid,uid) VALUES(?,?)',cid,x);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}return json(res,{id:cid})}
if(p==='/api/message'&&method==='POST'){let cid=clean(b.cid,80);member(cid,uid);let c=one('SELECT kind,owner FROM chats WHERE id=?',cid);if(c.kind==='channel'&&c.owner!==uid)fail(403,'Only channel owner can post');if(c.kind==='direct'&&q('SELECT uid FROM members WHERE cid=? AND uid<>?',cid,uid).some(m=>blocked(uid,m.uid)))fail(403,'Contact blocked');let text=clean(b.body, /^CC[23]:/.test(b.body)?160000:4000),kind='text',name=null,mime=null,attachment=null;if(b.attachment){name=clean(b.attachment.name,180)||'attachment';mime=clean(b.attachment.mime,120)||'application/octet-stream';attachment=Buffer.from(String(b.attachment.data||''),'base64');if(!attachment.length||attachment.length>10*1024*1024+(text.startsWith('CC3:')?16:0))fail(400,'File must be 1 byte to 10 MB');kind=/^image\/(png|jpeg|gif|webp)$/.test(mime)?'image':/^audio\/(webm|ogg|mpeg|wav|mp4)(;.*)?$/.test(mime)?'audio':/^video\/(mp4|webm)$/.test(mime)?'video':'file'}if(!text&&!attachment)fail(400,'Message is empty');let reply=Number(b.reply)||null;if(reply&&!one('SELECT 1 FROM messages WHERE id=? AND cid=?',reply,cid))fail(400,'Invalid reply');const quality=kind==='image'&&['hd','standard'].includes(b.attachment.photo?.quality)?b.attachment.photo.quality:null
let r=run('INSERT INTO messages(cid,sender,body,kind,name,mime,attachment,reply,created,photoQuality) VALUES(?,?,?,?,?,?,?,?,?,?)',cid,uid,text,kind,name,mime,attachment,reply,now(),quality);run('DELETE FROM typing WHERE cid=? AND uid=?',cid,uid);advanced.onMessage(cid,Number(r.lastInsertRowid),uid);return json(res,{id:Number(r.lastInsertRowid)})}
if(p==='/api/history'&&method==='GET')return json(res,messages(url.searchParams.get('chat'),uid,Number(url.searchParams.get('before'))));
if(p.startsWith('/api/attachment/')&&method==='GET'){let m=one('SELECT * FROM messages WHERE id=?',Number(p.split('/').pop()));if(!m||!m.attachment||m.deleted)fail(404,'File unavailable');member(m.cid,uid);let safe=['image','video','audio'].includes(m.kind);res.writeHead(200,{'Content-Type':safe?m.mime:'application/octet-stream','Content-Disposition':`${safe?'inline':'attachment'}; filename*=UTF-8''${encodeURIComponent(m.name)}`,'Cache-Control':'private, no-store'});return res.end(m.attachment)}
if(p==='/api/read'&&method==='POST'){member(b.cid,uid);const through=Number.isSafeInteger(b.through)&&b.through>=0?b.through:Number.MAX_SAFE_INTEGER;
 run('UPDATE members SET lastread=max(lastread,COALESCE((SELECT max(id) FROM messages WHERE cid=? AND id<=?),0)) WHERE cid=? AND uid=?',b.cid,through,b.cid,uid);return json(res,{ok:true})}
if(p==='/api/typing'&&method==='POST'){member(b.cid,uid);run('INSERT INTO typing VALUES(?,?,?) ON CONFLICT(cid,uid) DO UPDATE SET until=excluded.until',b.cid,uid,now()+4000);return json(res,{ok:true})}
if(p==='/api/action'&&method==='POST'){let m=one('SELECT * FROM messages WHERE id=?',Number(b.mid));if(!m)fail(404,'Message not found');member(m.cid,uid);if(b.action==='star'){if(one('SELECT 1 FROM stars WHERE mid=? AND uid=?',m.id,uid))run('DELETE FROM stars WHERE mid=? AND uid=?',m.id,uid);else run('INSERT INTO stars VALUES(?,?)',m.id,uid)}else if(b.action==='react'){let e=clean(b.emoji,16);if(!e)run('DELETE FROM reactions WHERE mid=? AND uid=?',m.id,uid);else run('INSERT INTO reactions VALUES(?,?,?) ON CONFLICT(mid,uid) DO UPDATE SET emoji=excluded.emoji',m.id,uid,e)}else if(b.action==='delete'||b.action==='edit'){if(m.sender!==uid||m.deleted)fail(403,'Only sender can edit or delete');if(b.action==='delete')run('UPDATE messages SET deleted=1,body=?,attachment=NULL WHERE id=?','',m.id);else{let text=clean(b.body,/^CC[23]:/.test(b.body)?160000:4000);if(!text)fail(400,'Text required');run('UPDATE messages SET body=?,edited=1 WHERE id=?',text,m.id)}}else fail(400,'Invalid action');return json(res,{ok:true})}
if(p==='/api/chatpref'&&method==='POST'){member(b.cid,uid);if(!['pinned','muted','archived'].includes(b.key))fail(400,'Invalid preference');run(`UPDATE members SET ${b.key}=? WHERE cid=? AND uid=?`,b.value?1:0,b.cid,uid);return json(res,{ok:true})}
if(p==='/api/status'&&method==='POST'){let text=clean(b.body,700);if(!text)fail(400,'Enter a status');run('INSERT INTO status VALUES(?,?,?,?)',id(),uid,text,now());return json(res,{ok:true})}
if(p==='/api/profile'&&method==='POST'){let name=clean(b.name,60);if(!name)fail(400,'Name required');run('UPDATE users SET name=?,about=? WHERE id=?',name,clean(b.about,140),uid);return json(res,{ok:true})}
if(p==='/api/block'&&method==='POST'){if(!one('SELECT 1 FROM users WHERE id=?',b.other)||b.other===uid)fail(400,'Invalid user');if(b.value)run('INSERT OR IGNORE INTO blocks VALUES(?,?)',uid,b.other);else run('DELETE FROM blocks WHERE uid=? AND other=?',uid,b.other);return json(res,{ok:true})}
if(p==='/api/signal'&&method==='POST'){let target=clean(b.target,80),v=b.payload;if(!target||!v||!['offer','answer','ice','hangup','decline'].includes(v.type)||!clean(v.callId,80))fail(400,'Invalid call signal');if(!one("SELECT 1 FROM members a JOIN members b ON a.cid=b.cid JOIN chats c ON c.id=a.cid WHERE a.uid=? AND b.uid=? AND c.kind='direct'",uid,target)||blocked(uid,target))fail(403,'Contact unavailable');if(v.type==='offer')run('INSERT OR IGNORE INTO calls VALUES(?,?,?,?,?,?)',v.callId,uid,target,v.kind==='video'?'video':'voice','ringing',now());let call=one('SELECT * FROM calls WHERE id=?',v.callId);if(!call||!((call.caller===uid&&call.callee===target)||(call.callee===uid&&call.caller===target)))fail(403,'Invalid call');if(v.type==='offer'&&call.caller!==uid)fail(403,'Invalid caller');if(v.type==='answer'&&call.callee!==uid)fail(403,'Invalid answer');if(v.type==='answer')run("UPDATE calls SET state='answered' WHERE id=?",v.callId);if(v.type==='hangup'||v.type==='decline')run('UPDATE calls SET state=? WHERE id=?',v.type==='decline'?'declined':'ended',v.callId);run('INSERT INTO signals(sender,target,payload,created) VALUES(?,?,?,?)',uid,target,JSON.stringify(v),now());run('DELETE FROM signals WHERE created<?',now()-180000);return json(res,{ok:true})}
fail(404,'Not found');}catch(e){if(!res.headersSent)json(res,{error:e.code&&typeof e.code==='number'?e.message:'Server error'},typeof e.code==='number'?e.code:500);if(typeof e.code!=='number')console.error(e)}});
server.listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1',()=>console.log('ConnectChat running on http://'+(process.env.HOST||'127.0.0.1')+':'+(process.env.PORT||3000)));
