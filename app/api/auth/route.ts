import { scryptSync, timingSafeEqual } from 'node:crypto'
import { db, hash, mac, random, settings, smsReady, sessionCookie, sessionDigest, age } from '../identity'
import { verifyPhone } from '../aliyun'
export const dynamic='force-dynamic'

function reply(data:object,status=200,cookie?:string){
 const headers=new Headers({'cache-control':'private, no-store','x-content-type-options':'nosniff'})
 if(cookie!==undefined)headers.set('set-cookie',sessionCookie(cookie))
 return Response.json(data,{status,headers})
}
const fail=(error:string,status=400)=>reply({error},status)
const frequent=()=>fail('操作过于频繁，请稍后再试',429)
const invalid=()=>fail('验证码无效或已过期，请重新核对',401)
async function allow(id:string,limit:number,seconds:number){
 const now=Date.now()
 const result=await db().prepare(`INSERT INTO throttle (id,count,expires) VALUES (?,1,?)
 ON CONFLICT(id) DO UPDATE SET count=CASE WHEN expires<=? THEN 1 ELSE count+1 END,
 expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END
 WHERE count<? OR expires<=?`).bind(id,now+seconds*1000,now,now,limit,now).run()
 return result.meta.changes===1
}
type Member={owner:string,password_hash:string,salt:string}
type Challenge={purpose:string,salt:string,proof:string}
async function newSession(key:string,proof:string){
 const token=random()
 const issued=await db().prepare(`INSERT INTO sessions(digest,owner,expires)
  SELECT ?,owner,? FROM members WHERE phone_key=? AND password_hash=?`)
  .bind(hash(token),Date.now()+age*1000,key,proof).run()
 return issued.meta.changes?reply({ok:true},200,token):fail('密码已变更，请重新登录',409)
}
async function processAuth(req:Request){
 if(req.headers.get('x-hushan')!=='map'||req.headers.get('sec-fetch-site')==='cross-site'||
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
 const {action,phone,password,purpose,code,ticket}=data||{}
 if(action==='logout'){
  const digest=sessionDigest(req)
  if(digest)await db().prepare('DELETE FROM sessions WHERE digest=?').bind(digest).run()
  return reply({ok:true},200,'')
 }
 if(!settings.AUTH_PHONE_KEY||settings.AUTH_PHONE_KEY.length<32)return fail('账号服务暂不可用',503)
 if(action!=='login'&&!smsReady())return fail('短信服务尚未开通，暂时无法注册或找回密码',503)
 if(typeof phone!=='string'||!/^1[3-9][0-9]{9}$/.test(phone))return fail('请输入中国大陆手机号')
 const key=mac(settings.AUTH_PHONE_KEY!,'86:'+phone)
 const ip=mac(settings.AUTH_PHONE_KEY!,'ip:'+(req.headers.get('cf-connecting-ip')||'shared'))
 if(action==='login'||action==='send'){
  if(action==='send'&&!['register','reset'].includes(purpose))return fail('请选择注册或找回密码')
  if(typeof password!=='string'||password.length<10||
    password.length>128||!password.trim()||password===phone)return fail('密码需为 10 至 128 个字符，不能与手机号相同')
  if(!await allow('attempt-ip:'+ip,30,600)||!await allow('attempt:'+key,8,600))return frequent()
  const member=await db().prepare('SELECT owner,password_hash,salt FROM members WHERE phone_key=?').bind(key).first<Member>()
  const salt=action==='login'&&member?member.salt:random()
  const proof=scryptSync(password,salt,32,{N:32768,r:8,p:3,maxmem:48*1024*1024})
  if(action==='login'){
   if(!member||!timingSafeEqual(proof,Buffer.from(member.password_hash,'hex')))
    return fail('手机号或密码不正确',401)
   return newSession(key,member.password_hash)
  }
  if((purpose==='register')===Boolean(member))return fail('请检查手机号和所选操作，已注册的账号可直接登录或找回密码')
  if(!await allow('cooldown:'+key,1,60)||!await allow('daily:'+key,8,86400)||
    !await allow('ip:'+ip,12,3600)||!await allow('total',100,86400))return frequent()
  const token=random(),nonce=hash(token).slice(0,32)
  await verifyPhone(phone,nonce)
  const now=Date.now()
  await db().batch([
   db().prepare('DELETE FROM sessions WHERE expires<=?').bind(now),
   db().prepare('DELETE FROM challenges WHERE expires<=?').bind(now),
   db().prepare('DELETE FROM throttle WHERE expires<=?').bind(now),
   db().prepare('INSERT OR REPLACE INTO challenges(phone_key,nonce,purpose,salt,proof,attempts,expires) VALUES(?,?,?,?,?,0,?)')
    .bind(key,nonce,purpose,salt,proof.toString('hex'),now+300000)
  ])
  return reply({ticket:token})
 }
 if(action!=='verify'||typeof code!=='string'||!/^\d{6}$/.test(code)||
  typeof ticket!=='string'||!/^[a-f0-9]{64}$/.test(ticket))return invalid()
 const nonce=hash(ticket).slice(0,32)
 const current=await db().prepare(`UPDATE challenges SET attempts=attempts+1 WHERE phone_key=? AND nonce=?
  AND attempts<5 AND expires>? RETURNING purpose,salt,proof`).bind(key,nonce,Date.now()).first<Challenge>()
 if(!current||!await verifyPhone(phone,nonce,code))return invalid()
 const consumed=await db().prepare('DELETE FROM challenges WHERE phone_key=? AND nonce=? AND expires>?')
  .bind(key,nonce,Date.now()).run()
 if(!consumed.meta.changes)return invalid()
 if(current.purpose==='register'){
  const owner=crypto.randomUUID()
  const created=await db().prepare('INSERT OR IGNORE INTO members(phone_key,owner,salt,password_hash) VALUES(?,?,?,?)')
   .bind(key,owner,current.salt,current.proof).run()
  if(!created.meta.changes)return fail('请重新登录',409)
 }else if(current.purpose==='reset'){
  const [updated]=await db().batch([
   db().prepare('UPDATE members SET salt=?,password_hash=? WHERE phone_key=?').bind(current.salt,current.proof,key),
   db().prepare('DELETE FROM sessions WHERE owner=(SELECT owner FROM members WHERE phone_key=?)').bind(key)
  ])
  if(!updated.meta.changes)return invalid()
 }else return invalid()
 return newSession(key,current.proof)
}
export async function POST(req:Request){
 try{return await processAuth(req)}
 catch{return fail('认证服务暂不可用，请稍后再试',503)}
}
