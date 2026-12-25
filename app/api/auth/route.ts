import { forbiddenOrigin, preflight, forClient } from '../map-origin'
import { scryptSync, timingSafeEqual } from 'node:crypto'
import { db, hash, random, sessionCookie, sessionDigest, age, sessionUser, isAdmin, rescueProof } from '../identity'
export const dynamic='force-dynamic'

function reply(data:object,status=200,cookie?:string){
 const headers=new Headers({'cache-control':'private, no-store','x-content-type-options':'nosniff'})
 if(cookie!==undefined)headers.set('set-cookie',sessionCookie(cookie))
 return Response.json(data,{status,headers})
}
const fail=(error:string,status=400)=>reply({error},status)
const frequent=()=>fail('操作过于频繁，请稍后再试',429)
async function allow(id:string,limit:number,seconds:number){
 const now=Date.now()
 const result=await db().prepare(`INSERT INTO throttle (id,count,expires) VALUES (?,1,?)
 ON CONFLICT(id) DO UPDATE SET count=CASE WHEN expires<=? THEN 1 ELSE count+1 END,
 expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END
 WHERE count<? OR expires<=?`).bind(id,now+seconds*1000,now,now,limit,now).run()
 return result.meta.changes===1
}

type Login={owner:string,salt:string,password_hash:string,recovery_hash:string}
function clean(input:unknown){
 return typeof input==='string'?input.normalize('NFKC').trim():''
}
function validEmail(email:string){
 const parts=email.split('@')
 return email.length<=254&&parts.length===2&&parts[0].length<=64&&
  !parts[0].startsWith('.')&&!parts[0].endsWith('.')&&!parts[0].includes('..')&&
  /^[a-z0-9.!#$%&'*+\/=?^_{|}~-]+$/.test(parts[0])&&
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(parts[1])
}
function derive(password:string,salt:string){
 return scryptSync(password,salt,32,{N:32768,r:8,p:3,maxmem:48*1024*1024})
}
async function issue(owner:string,proof:string,recovery?:string){
 const token=random(),now=Date.now()
 const [issued]=await db().batch([
  db().prepare('INSERT INTO sessions(digest,owner,expires) SELECT ?,owner,? FROM logins WHERE owner=? AND password_hash=?')
   .bind(hash(token),now+age*1000,owner,proof),
  db().prepare('DELETE FROM sessions WHERE expires<=?').bind(now),
  db().prepare('DELETE FROM throttle WHERE expires<=?').bind(now)
 ])
 return issued.meta.changes?reply({ok:true,recovery},200,token):fail('密码已变更，请重新登录',409)
}
// Reuse the challenge store, namespaced by owner. A request does not touch
// the current password, sessions, recovery code or an unexpired grant.
async function assistance(req:Request,data:any){
 const ip=hash(req.headers.get('cf-connecting-ip')||'shared')
 const now=Date.now()
 if(data.action==='requestHelp'){
  const email=clean(data.email).toLowerCase()
  if(!validEmail(email))return fail('请输入有效的注册邮箱')
  if(!await allow('help-ip:'+ip,15,3600))return frequent()
  if(await allow('help-id:'+hash(email),4,3600)){
   await db().prepare(`INSERT INTO challenges(phone_key,nonce,purpose,salt,proof,attempts,expires)
    SELECT 'help:'||owner,?,'pending',recovery_hash,'',0,? FROM logins WHERE email=?
    ON CONFLICT(phone_key) DO UPDATE SET nonce=excluded.nonce,purpose='pending',
    salt=excluded.salt,proof='',attempts=0,expires=excluded.expires
    WHERE challenges.expires<=? OR challenges.salt<>excluded.salt`)
    .bind(random(),now+86400000,email,now).run()
  }
  return reply({ok:true})
 }
 const me=await sessionUser(req)
 if(!me||!isAdmin(me.userId))return fail('需要管理员权限',403)
 if(data.action==='helpList'){
  const list=await db().prepare(`SELECT c.nonce AS id,l.username,c.expires FROM challenges c
   JOIN logins l ON c.phone_key='help:'||l.owner AND c.salt=l.recovery_hash
   WHERE c.purpose='pending' AND c.expires>? AND l.owner<>? ORDER BY c.expires LIMIT 100`)
   .bind(now,me.userId).all()
  return reply({requests:list.results})
 }
 if(!await allow('review:'+me.userId,10,600))return frequent()
 const admin=await db().prepare('SELECT salt,password_hash FROM logins WHERE owner=?').bind(me.userId).first<Login>()
 if(!admin||typeof data.password!=='string'||data.password.length>128||
  !timingSafeEqual(derive(data.password,admin.salt),Buffer.from(admin.password_hash,'hex')))return fail('管理员密码不正确',403)
 const id=clean(data.id)
 const target=await db().prepare(`SELECT l.owner,l.email,l.username FROM challenges c JOIN logins l
  ON c.phone_key='help:'||l.owner AND c.salt=l.recovery_hash
  WHERE c.nonce=? AND c.purpose='pending' AND c.expires>? AND l.owner<>?`)
  .bind(id,now,me.userId).first<{owner:string,email:string,username:string}>()
 if(!target)return fail('申请已处理或已过期',409)
 const code=random().slice(0,32),approve=data.action==='approveHelp'
 const result=await db().prepare(`UPDATE challenges SET purpose=?,proof=?,expires=?
  WHERE phone_key=? AND nonce=? AND purpose='pending' AND expires>?
  AND EXISTS(SELECT 1 FROM sessions WHERE digest=? AND owner=? AND expires>?)`)
  .bind(approve?'issued':'denied',approve?hash(code):'',approve?now+900000:now,'help:'+target.owner,id,now,sessionDigest(req),me.userId,now).run()
 if(!result.meta.changes)return fail('申请已变更，请刷新',409)
 return reply(approve?{code,email:target.email,username:target.username}:{ok:true})
}
async function processAuth(req:Request){
 if(req.headers.get('x-hushan')!=='map'||forbiddenOrigin(req)||
   req.headers.get('content-type')?.split(';')[0]!=='application/json')return fail('请从地图页面操作',403)
 if(!req.body||Number(req.headers.get('content-length'))>2048)return fail('请求格式错误')
 const reader=req.body.getReader(), decoder=new TextDecoder()
 let raw='',size=0
 for(;;){
  const chunk=await reader.read()
  if(chunk.done)break
  size+=chunk.value.length
  if(size>2048){await reader.cancel();return fail('请求过大',413)}
  raw+=decoder.decode(chunk.value,{stream:true})
 }
 let data
 try{data=JSON.parse(raw+decoder.decode())}catch{return fail('请求格式错误')}
 const {action,password}=data||{}
 if(action==='logout'){
  const digest=sessionDigest(req)
  if(digest)await db().prepare('DELETE FROM sessions WHERE digest=?').bind(digest).run()
  return reply({ok:true},200,'')
 }
 if(['requestHelp','approveHelp','denyHelp','helpList'].includes(action))return assistance(req,data)
 if(!['login','register','reset'].includes(action))return fail('请刷新页面后再试')
 if(typeof password!=='string'||password.length<10||password.length>128||!password.trim())
  return fail('密码需为 10 至 128 个字符')
 const ip=hash(req.headers.get('cf-connecting-ip')||'shared')
 if(!await allow('ip:'+ip,40,600))return frequent()
 const username=clean(data.username),key=username.toLowerCase()
 const email=clean(data.email).toLowerCase()
 if(action==='register'){
  if(!/^[\p{L}\p{N}_-]{2,24}$/u.test(username))return fail('用户名需为 2 至 24 个字，可用汉字、字母、数字、下划线或短横线')
  if(!validEmail(email))return fail('请输入有效的邮箱地址')
  if(!await allow('signup:'+ip,10,3600))return frequent()
  const owner=crypto.randomUUID(),salt=random(),recovery=random().slice(0,32)
  const proof=derive(password,salt).toString('hex')
  const created=await db().prepare('INSERT OR IGNORE INTO logins(owner,username,username_key,email,salt,password_hash,recovery_hash) VALUES(?,?,?,?,?,?,?)')
   .bind(owner,username,key,email,salt,proof,hash(recovery)).run()
  if(!created.meta.changes)return fail('用户名或邮箱已被使用，请更换或直接登录',409)
  return issue(owner,proof,recovery)
 }
 const id=action==='reset'?email:clean(data.identifier).toLowerCase()
 if(!id||id.length>254)return fail('请输入用户名或邮箱')
 if(!await allow(action+':'+hash(id),8,600))return frequent()
 const member=await db().prepare('SELECT owner,salt,password_hash,recovery_hash FROM logins WHERE username_key=? OR email=?')
  .bind(id,id).first<Login>()
 if(action==='login'){
  const proof=derive(password,member?.salt||random())
  if(!member||!timingSafeEqual(proof,Buffer.from(member.password_hash,'hex')))return fail('账号或密码不正确',401)
  return issue(member.owner,member.password_hash)
 }
 const code=clean(data.recovery).replace(/[\s-]/g,'').toLowerCase()
 const badCode=()=>fail('邮箱或重置凭证不正确，或已过期',401)
 if(!validEmail(email)||!member||!/^[0-9a-f]{32}$/.test(code))return badCode()
 const digest=hash(code),keyName='help:'+member.owner
 const regular=timingSafeEqual(Buffer.from(digest,'hex'),Buffer.from(member.recovery_hash,'hex'))
 let nonce='',purpose='',storedProof=''
 if(!regular){
  const challenge=await db().prepare('SELECT nonce,purpose,proof FROM challenges WHERE phone_key=? AND salt=? AND expires>?')
   .bind(keyName,member.recovery_hash,Date.now()).first<{nonce:string,purpose:string,proof:string}>()
  if(!challenge)return badCode()
  nonce=challenge.nonce;purpose=challenge.purpose;storedProof=challenge.proof
  const expected=purpose==='issued'?storedProof:purpose==='pending'?rescueProof(member.owner,nonce):''
  if(!expected||!timingSafeEqual(Buffer.from(digest,'hex'),Buffer.from(expected,'hex')))return badCode()
 }
 const salt=random(),recovery=random().slice(0,32)
 const proof=derive(password,salt).toString('hex')
 const [changed]=await db().batch([
  db().prepare(`UPDATE logins SET salt=?,password_hash=?,recovery_hash=? WHERE owner=? AND recovery_hash=?
    AND (?=1 OR EXISTS(SELECT 1 FROM challenges WHERE phone_key=? AND nonce=? AND purpose=? AND proof=? AND expires>?))`)
    .bind(salt,proof,hash(recovery),member.owner,member.recovery_hash,Number(regular),keyName,nonce,purpose,storedProof,Date.now()),
  db().prepare('DELETE FROM sessions WHERE owner=? AND EXISTS (SELECT 1 FROM logins WHERE owner=? AND password_hash=?)')
    .bind(member.owner,member.owner,proof),
  db().prepare('DELETE FROM challenges WHERE phone_key=? AND salt=? AND EXISTS (SELECT 1 FROM logins WHERE owner=? AND password_hash=?)')
    .bind(keyName,member.recovery_hash,member.owner,proof)
 ])
 if(!changed.meta.changes)return fail('恢复码已失效',409)
 return issue(member.owner,proof,recovery)
}
export async function POST(req:Request){
 try{return forClient(req,await processAuth(req))}
 catch{return forClient(req,fail('认证服务暂不可用，请稍后再试',503))}
}
export function OPTIONS(req:Request){return preflight(req,'POST')}
