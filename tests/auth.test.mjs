import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { Miniflare } from 'miniflare'
import { build } from 'esbuild'

test('直接注册、用户名或邮箱登录、恢复码重置与收藏隔离',async t=>{
 const bundle=await build({entryPoints:['worker.ts'],bundle:true,format:'esm',platform:'node',external:['cloudflare:workers'],write:false})
 let external=0
 const mf=new Miniflare({
  compatibilityDate:'2026-05-01',compatibilityFlags:['nodejs_compat'],modules:true,
  bindings:{MAP_WEB_ORIGIN:'https://maps.example.org',MAP_ADMINS:'test-admin',MAP_PRIVATE_BASE:JSON.stringify({owner:'test-admin',name:'杭州站',lon:120.1,lat:30.2})},
  script:bundle.outputFiles[0].text,d1Databases:['DB','PHOTOS_DB'],
  outboundService:async()=>{external++;throw Error('不应调用外部服务')}
 })
 t.after(()=>mf.dispose())
 const db=await mf.getD1Database('DB')
 for(const name of readdirSync('drizzle').filter(x=>x.endsWith('.sql')).sort()){
  for(const sql of readFileSync('drizzle/'+name,'utf8').split('--> statement-breakpoint')){
   if(sql.trim())await db.prepare(sql.trim()).run()
  }
 }
 async function call(path,data,cookie='',account=''){
  const response=await mf.dispatchFetch('https://local.test/api/'+path,{
   method:data?'POST':'GET',headers:{'X-Hushan':'map','Content-Type':'application/json','Cookie':cookie,'X-Account':account},
   body:data?JSON.stringify(data):undefined})
  const body=await response.json()
  const header=response.headers.get('set-cookie')||''
  return {status:response.status,body,header,cookie:header.split(';')[0]}
 }
 const username='湖畔Walker',email='lake@example.com',password=randomBytes(18).toString('hex')
 const reg={action:'register',username,email,password}
 const auth=data=>call('auth',data)
 const current=async cookie=>(await call('cloud',null,cookie)).body
 assert.deepEqual(await current(''),{logged:false})
 assert.equal((await call('cloud',{nickname:'匿名'})).status,401)
 assert.equal((await auth({...reg,email:'invalid'})).status,400)
 assert.equal((await auth({...reg,username:'a@b'})).status,400)
 assert.equal((await auth({...reg,password:'short'})).status,400)
 const account=await auth(reg)
 assert.equal(account.status,200,account.body.error)
 assert.match(account.header,/HttpOnly; Secure; SameSite=Lax/)
 assert.equal((await auth({...reg,email:email.toUpperCase(),username:'其他用户'})).status,409)
 assert.equal((await auth({...reg,username:username.toLowerCase(),email:'other@example.org'})).status,409)
 const {recovery}=account.body
 assert.match(recovery,/^[a-f0-9]{32}$/)
 const self=await current(account.cookie)
 assert.equal(self.logged,true)
 assert.equal(self.username,username)
 assert(!JSON.stringify(self).includes(email))
 assert(!JSON.stringify(self).includes(recovery))
 const photoDB=await mf.getD1Database('PHOTOS_DB')
 await photoDB.prepare(readFileSync('photo-migrations/0001_photo_parts.sql','utf8')).run()
 assert.equal((await call('cloud',{nickname:'湖边'},account.cookie,self.owner)).status,200)
 const headers={'X-Hushan':'map','Content-Type':'image/jpeg',Cookie:account.cookie,'X-Account':self.owner}
 const api='https://local.test/api/cloud'
 const fixture=readFileSync('public/photo/leifeng1.jpg')
 const image=Buffer.concat([fixture.subarray(0,-2),Buffer.alloc(550000,1),fixture.subarray(-2)])
 const upload=await mf.dispatchFetch(api+'?spot='+encodeURIComponent('雷峰塔'),{method:'POST',headers,body:image})
 assert.equal(upload.status,200)
 const {id}=await upload.json()
 const link=api+'?image='+id
 const saved=await mf.dispatchFetch(link)
 assert.equal(saved.status,200)
 const buffer=Buffer.from(await saved.arrayBuffer())
 assert.ok(buffer.length>550000)
 assert.equal(buffer.readUInt16BE(buffer.length-2),0xffd9)
 assert.equal((await mf.dispatchFetch(link,{method:'DELETE',headers})).status,200)
 assert.equal((await mf.dispatchFetch(link)).status,404)
 assert.equal((await photoDB.prepare('SELECT count(*) AS n FROM photo_parts').first()).n,0)
 const library={wish:['鼓楼','云上·壹号驿站'],visited:['青山村'],want:['戴村仙女湖景区'],trips:[]}
 assert.equal((await call('cloud',{library,revision:0},account.cookie,self.owner)).status,200)
 await call('auth',{action:'logout'},account.cookie)
 assert.equal((await current(account.cookie)).logged,false)
 const login={action:'login',identifier:username.toLowerCase(),password}
 assert.equal((await auth({...login,password:'wrong password'})).status,401)
 const byName=await auth(login)
 const byMail=await auth({...login,identifier:email.toUpperCase()})
 for(const result of [byName,byMail]){
  assert.equal(result.status,200)
  assert.equal((await current(result.cookie)).library.wish[0],'鼓楼')
 }
 const newPassword=randomBytes(18).toString('hex')
 const reset={action:'reset',email,recovery,password:newPassword}
 assert.equal((await auth({...reset,recovery:'wrong'})).status,401)
 assert.equal((await current(byMail.cookie)).logged,true)
 const changed=await auth(reset)
 assert.equal(changed.status,200)
 assert.notEqual(changed.body.recovery,recovery)
 assert.equal((await auth(reset)).status,401)
 assert.equal((await current(byName.cookie)).logged,false)
 assert.equal((await current(byMail.cookie)).logged,false)
 assert.equal((await auth(login)).status,401)
 const updated=await auth({...login,password:newPassword})
 assert.equal((await current(updated.cookie)).library.wish[0],'鼓楼')
 const other=await auth({...reg,username:'小舟',email:'boat@example.com'})
 assert.equal(other.status,200)
 assert.equal((await current(other.cookie)).library.wish,undefined)
 assert.equal((await call('cloud',{library,revision:1},other.cookie,self.owner)).status,409)
 const rows=JSON.stringify((await db.prepare('SELECT * FROM logins').all()).results)
 assert(!rows.includes(password)&&!rows.includes(newPassword)&&!rows.includes(recovery))
 // Admin identity comes from operator configuration, never registration or nickname.
 const operator=await auth({...reg,username:'云端管理',email:'admin@example.com'})
 assert.equal(operator.status,200)
 assert.equal((await current(operator.cookie)).admin,false)
 await db.prepare("UPDATE logins SET owner='test-admin' WHERE username='云端管理'").run()
 const admin=await auth({action:'login',identifier:'云端管理',password})
 const adminInfo=await current(admin.cookie)
 assert.equal(adminInfo.admin,true)
 assert.equal(adminInfo.privateBase.name,'杭州站')
 assert.equal(adminInfo.library.baseKey,'@private')
 assert.equal((await current(other.cookie)).privateBase,null)
 const pick={...library,baseKey:'鼓楼',keepPrivate:true}
 assert.equal((await call('cloud',{library:pick,revision:0},admin.cookie,adminInfo.owner)).status,200)
 assert.equal((await current(admin.cookie)).library.baseKey,'鼓楼')
 assert.equal((await call('cloud',{library:{...pick,baseKey:'@private'},revision:1},updated.cookie,self.owner)).status,400)
 const adminCall=(action,props={})=>call('auth',{action,...props},admin.cookie)
 const help={action:'requestHelp',email}
 assert.deepEqual((await auth(help)).body,(await auth({...help,email:'unknown@example.org'})).body)
 assert.equal((await call('auth',{action:'helpList'},updated.cookie)).status,403)
 const [pending]=(await adminCall('helpList')).body.requests
 assert.equal(pending.username,username)
 const approval={action:'approveHelp',id:pending.id,password}
 assert.equal((await call('auth',approval,other.cookie)).status,403)
 assert.equal((await adminCall('approveHelp',{...approval,password:'wrong password'})).status,403)
 const grant=await adminCall('approveHelp',approval)
 assert.equal(grant.status,200,grant.body.error)
 assert.equal(grant.body.email,email)
 assert.equal((await current(updated.cookie)).logged,true)
 assert.equal((await adminCall('approveHelp',approval)).status,409)
 await auth(help)
 assert.equal((await adminCall('helpList')).body.requests.length,0)
 const assisted={...reset,recovery:grant.body.code}
 assert.equal((await auth({...assisted,email:'boat@example.com'})).status,401)
 assert.equal((await auth(assisted)).status,200)
 assert.equal((await current(updated.cookie)).logged,false)
 assert.equal((await auth(assisted)).status,401)
 assert.equal((await auth({...reset,recovery:changed.body.recovery})).status,401)
 assert.equal((await current((await auth({...login,password:newPassword})).cookie)).library.wish[0],'鼓楼')
 await auth(help)
 const next=(await adminCall('helpList')).body.requests[0]
 const second=await adminCall('approveHelp',{id:next.id,password})
 assert.equal(second.status,200)
 await db.prepare("UPDATE challenges SET expires=0 WHERE purpose='issued'").run()
 assert.equal((await auth({...reset,recovery:second.body.code})).status,401)
 // The static client is independently hosted. Its cookie must not be
 // interchangeable with a first-party session or sent to another origin.
 const origin='https://maps.example.org'
 async function remote(path,method,body,cookie='',site=origin){
  return mf.dispatchFetch('https://local.test/api/'+path,{
   method,headers:{'Origin':site,'X-Hushan':'map','Content-Type':'application/json',
   'Cookie':cookie,'X-Account':self.owner,'Sec-Fetch-Site':'cross-site'},
   body:body?JSON.stringify(body):undefined})
 }
 for(const path of ['auth','cloud']){
  const options=await remote(path,'OPTIONS')
  assert.equal(options.status,204)
  assert.equal(options.headers.get('Access-Control-Allow-Origin'),origin)
  assert.equal(options.headers.get('Access-Control-Allow-Credentials'),'true')
  assert.equal((await remote(path,'OPTIONS',null,'',origin+'.invalid')).status,403)
 }
 const pageLogin={...login,password:newPassword}
 assert.equal((await remote('auth','POST',pageLogin,'','https://other.invalid')).status,403)
 const signed=await remote('auth','POST',pageLogin)
 assert.equal(signed.status,200)
 const cookie=signed.headers.get('set-cookie')
 assert.match(cookie,/^__Host-hushan-pages=.*HttpOnly; Secure; SameSite=None; Partitioned/)
 assert.equal(signed.headers.get('Access-Control-Allow-Origin'),origin)
 const jar=cookie.split(';')[0]
 assert.equal((await current(jar)).logged,false)
 const profile=await (await remote('cloud','GET',null,jar)).json()
 assert.equal(profile.owner,self.owner)
 assert.deepEqual(profile.library.wish,library.wish)
 assert.deepEqual(profile.library.visited,library.visited)
 assert.deepEqual(profile.library.want,library.want)
 const payload={library:profile.library,revision:profile.revision}
 assert.equal((await remote('cloud','POST',payload,jar,'https://other.invalid')).status,403)
 assert.equal((await remote('cloud','POST',payload,jar)).status,200)
 assert.equal((await remote('auth','POST',{action:'logout'},jar)).status,200)
 assert.equal((await (await remote('cloud','GET',null,jar)).json()).logged,false)
 assert.equal(external,0)
})
