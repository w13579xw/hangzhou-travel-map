import { forbiddenOrigin, preflight, forClient } from '../map-origin'
import {env} from 'cloudflare:workers'
import {sessionUser,isAdmin,privateBase} from '../identity'
import names from './spots.json'
export const dynamic='force-dynamic'
const spots=new Set(names)
const json=(obj:unknown,status=200)=>Response.json(obj,{status,headers:{'cache-control':'private,no-store','x-content-type-options':'nosniff'}})
const fail=(error:string,status=400)=>json({error},status)
const db=()=>env.DB!
// Optional R2 binding. Without R2, keep image data in a separate D1 database.
const photoDB=()=> env.PHOTOS_DB!
const chunkSize=512*1024
async function readImage(id:string){
 if(env.BUCKET)return (await env.BUCKET.get(file(id)))?.body
 const {results}=await photoDB().prepare('SELECT part, data FROM photo_parts WHERE id=? ORDER BY part').bind(id).all<{part:number,data:ArrayBuffer|number[]}>()
 if(!results.length||results.some((r,i)=>r.part!==i))return null
 return new Blob(results.map(r=>new Uint8Array(r.data)),{type:'image/jpeg'})
}
async function saveImage(id:string,clean:Uint8Array){
 if(env.BUCKET)return env.BUCKET.put(file(id),clean,{httpMetadata:{contentType:'image/jpeg'}})
 const store=photoDB()
 const insert=store.prepare('INSERT INTO photo_parts (id,part,data) VALUES (?,?,?)')
 const parts=[]
 for(let i=0;i<clean.length;i+=chunkSize)parts.push(insert.bind(id,i/chunkSize,clean.slice(i,i+chunkSize)))
 await store.batch(parts)
}
async function deleteImage(id:string){
 if(env.BUCKET)return env.BUCKET.delete(file(id))
 await photoDB().prepare('DELETE FROM photo_parts WHERE id=?').bind(id).run()
}
const file=(id:string)=>'gallery/'+id+'.jpg'
const validId=(s:string)=>/^[a-f0-9-]{36}$/.test(s)
async function account(owner:string){
 return db().prepare('SELECT nickname,library,revision FROM accounts WHERE owner=?').bind(owner).first<{nickname:string|null,library:string,revision:number}>()
}
async function read(req:Request){
 const q=new URL(req.url).searchParams
 const id=q.get('image')
 if(id){
  if(!validId(id)||!(await db().prepare('SELECT id FROM photos WHERE id=?').bind(id).first()))return fail('照片不存在',404)
  const obj=await readImage(id)
  return obj?new Response(obj,{headers:{'content-type':'image/jpeg','x-content-type-options':'nosniff','cache-control':'no-store','content-security-policy':"default-src 'none'"}}):fail('照片不存在',404)
 }
 const u=await sessionUser(req)
 const spot=q.get('spot')
 if(spot){
  if(!spots.has(spot))return fail('未知地点')
  const rows=await db().prepare('SELECT p.id,a.nickname,p.owner=? AS mine FROM photos p JOIN accounts a ON a.owner=p.owner WHERE p.spot=? ORDER BY p.created DESC,p.id DESC LIMIT 120').bind(u?.userId||'',spot).all()
  return json({photos:rows.results})
 }
 if(!u)return json({logged:false})
 const info=await account(u.userId)
 const library=JSON.parse(info?.library||'{}')
 const base=library.keepPrivate===false?null:privateBase(u.userId)
 if(base&&library.baseKey===undefined)library.baseKey='@private'
 return json({logged:true,admin:isAdmin(u.userId),privateBase:base,owner:u.userId,username:u.username,nickname:info?.nickname||'',library,revision:info?.revision||0})
}
function checkTrip(t:any){
 const p=(v:any)=>v&&typeof v.name==='string'&&v.name.length<=64&&Number.isFinite(v.lon)&&Number.isFinite(v.lat)&&v.lon>=118.1&&v.lon<=120.9&&v.lat>=29&&v.lat<=30.8
 return t&&typeof t.title==='string'&&t.title.length<=60&&['car','walk','bus','motor','ride'].includes(t.travel)&&p(t.origin)&&Array.isArray(t.stops)&&t.stops.length>0&&t.stops.length<=500&&t.stops.every(p)
}
// Strip optional camera and color metadata before publishing browser JPEGs.
function jpeg(b:Uint8Array){
 if(b.length<100||b[0]!==255||b[1]!==216||b.at(-1)!==217||b.at(-2)!==255)return false
 let size=false,write=2
 for(let i=2;i+9<b.length;){
  const start=i
  if(b[i++]!==255)return false
  const t=b[i++],n=b[i]*256+b[i+1]
  if(n<2||i+n>=b.length)return false
  if(t===218){
   if(!size)return false
   b.copyWithin(write,start)
   return b.slice(0,write+b.length-start)
  }
  if(t>=224&&t<=239||t===254){i+=n;continue}
  if(t===192||t===194){
   let h=b[i+3]*256+b[i+4],w=b[i+5]*256+b[i+6]
   if(!w||!h||w>2048||h>2048)return false
   size=true
  }else if(![219,196,221].includes(t))return false
  i+=n
  b.copyWithin(write,start,i);write+=i-start
 }
 return false
}
async function change(req:Request){
 if(req.headers.get('x-hushan')!=='map'||forbiddenOrigin(req))return fail('请从地图页面操作',403)
 const u=await sessionUser(req)
 if(!u)return fail('请先登录',401)
 const owner=u.userId
 if(req.headers.get('x-account')!==encodeURIComponent(owner))return fail('账号已切换，请刷新',409)
 const q=new URL(req.url).searchParams
 if(req.method==='DELETE'){
  const id=q.get('image')||''
  if(!validId(id))return fail('无效照片')
  const result=await db().prepare('DELETE FROM photos WHERE id=? AND owner=?').bind(id,owner).run()
  if(!result.meta.changes)return fail('没有这张照片的删除权限',403)
  await deleteImage(id)
  return json({ok:true})
 }
 const spot=q.get('spot')
 const type=req.headers.get('content-type')?.split(';')[0]
 const max=spot?5*1024*1024:700000
 if(Number(req.headers.get('content-length'))>max)return fail('文件过大',413)
 if(!req.body)return fail('没有内容')
 const reader=req.body.getReader(),chunks:Uint8Array[]=[]
 let length=0
 for(;;){
  const {done,value}=await reader.read()
  if(done)break
  length+=value.length
  if(length>max){await reader.cancel();return fail('文件过大',413)}
  chunks.push(value)
 }
 const buf=new Uint8Array(length)
 let i=0;for(const b of chunks){buf.set(b,i);i+=b.length}
 if(spot){
  const clean=jpeg(buf)
  if(!spots.has(spot)||type!=='image/jpeg'||!clean)return fail('请上传有效的照片')
  const profile=await account(owner)
  if(!profile?.nickname)return fail('请先设置公开昵称')
  const id=crypto.randomUUID(),now=Date.now()
  const result=await db().prepare('INSERT INTO photos(id,owner,spot,created) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM photos WHERE owner=? AND created>?)<50 AND (SELECT COUNT(*) FROM photos WHERE spot=? AND owner=?)<30').bind(id,owner,spot,now,owner,now-86400000,spot,owner).run()
  if(!result.meta.changes)return fail('已达上传限额，请稍后再试',429)
  try{await saveImage(id,clean)}
  catch{await db().prepare('DELETE FROM photos WHERE id=?').bind(id).run();return fail('照片未保存，请重试',503)}
  return json({id})
 }
 if(type!=='application/json')return fail('格式不正确')
 let data:any
 try{data=JSON.parse(new TextDecoder().decode(buf))}catch{return fail('格式不正确')}
 if(typeof data?.nickname==='string'){
  const name=data.nickname.trim()
  if(!/^[\p{L}\p{N}_· -]{1,16}$/u.test(name))return fail('昵称限 1 至 16 个字，可用汉字、字母、数字、空格和短横线')
  await db().prepare('INSERT INTO accounts(owner,nickname) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET nickname=excluded.nickname').bind(owner,name).run()
  return json({nickname:name})
 }
 const a=data?.library,v=data?.revision
 if(!Number.isSafeInteger(v)||v<0||!a||!['wish','visited','want'].every(k=>Array.isArray(a[k])&&a[k].length<=spots.size&&a[k].every((n:string)=>spots.has(n)))||!Array.isArray(a.trips)||a.trips.length>500||!a.trips.every(checkTrip))return fail('收藏数据格式或数量有误')
 const old=JSON.parse((await account(owner))?.library||'{}')
 const keepPrivate=(a.keepPrivate??old.keepPrivate)!==false&&!!privateBase(owner)
 const baseKey=a.baseKey??old.baseKey??(keepPrivate?'@private':'')
 if(typeof baseKey!=='string'||(baseKey&&!a.wish.includes(baseKey)&&!(baseKey==='@private'&&keepPrivate)))return fail('请从收藏中选择起点')
 const payload=JSON.stringify({wish:a.wish,visited:a.visited,want:a.want,trips:a.trips,baseKey,keepPrivate})
 if(v===0)await db().prepare('INSERT OR IGNORE INTO accounts(owner) VALUES(?)').bind(owner).run()
 const result=await db().prepare('UPDATE accounts SET library=?, revision=revision+1 WHERE owner=? AND revision=?').bind(payload,owner,v).run()
 if(!result.meta.changes)return fail('收藏已在其他窗口更改，请刷新后重试',409)
 return json({revision:v+1})
}
export async function POST(req:Request){return forClient(req,await change(req))}
export async function DELETE(req:Request){return forClient(req,await change(req))}
export async function GET(req:Request){return forClient(req,await read(req))}
export function OPTIONS(req:Request){return preflight(req,'GET, POST, DELETE')}
