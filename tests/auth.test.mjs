import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { randomBytes, randomInt } from 'node:crypto'
import { Miniflare, Response } from 'miniflare'
import { build } from 'esbuild'

test('手机号注册、短信校验、收藏隔离和退出', async t=>{
 const bundle=await build({entryPoints:['worker.ts'],bundle:true,format:'esm',platform:'node',external:['cloudflare:workers'],write:false})
 const code=String(randomInt(100000,999999)), wrong=code==='111111'?'222222':'111111'
 let sent=0,checked=0
 const mf=new Miniflare({
  compatibilityDate:'2026-05-01',compatibilityFlags:['nodejs_compat'],modules:true,
  script:bundle.outputFiles[0].text,d1Databases:['DB'],r2Buckets:['BUCKET'],
  bindings:{ALIBABA_CLOUD_ACCESS_KEY_ID:'test',ALIBABA_CLOUD_ACCESS_KEY_SECRET:randomBytes(32).toString('hex'),
   ALIYUN_SMS_SIGN_NAME:'测试',ALIYUN_SMS_TEMPLATE_CODE:'local',AUTH_PHONE_KEY:randomBytes(32).toString('hex')},
  // All outbound traffic is intercepted. No messages are sent.
  outboundService:async req=>{
   assert.equal(req.url,'https://dypnsapi.aliyuncs.com/')
   assert.equal(req.method,'POST')
   assert.match(req.headers.get('authorization'),/^ACS3-HMAC-SHA256 /)
   const params=new URLSearchParams(await req.text())
   if(req.headers.get('x-acs-action')==='SendSmsVerifyCode'){
    sent++
    assert.equal(params.get('ReturnVerifyCode'),'false')
    return Response.json({Code:'OK',Success:true})
   }
   checked++
   assert.equal(req.headers.get('x-acs-action'),'CheckSmsVerifyCode')
   return Response.json({Code:'OK',Success:true,Model:{OutId:params.get('OutId'),VerifyResult:params.get('VerifyCode')===code?'PASS':'UNKNOWN'}})
  }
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
  return {status:response.status,body,cookie:response.headers.get('set-cookie')||''}
 }
 const phone='13900000001', password=randomBytes(18).toString('hex')
 const send={action:'send',phone,password,purpose:'register'}
 assert.equal((await call('cloud')).body.logged,false)
 assert.equal((await call('cloud',{nickname:'匿名'})).status,401)
 const first=await call('auth',send)
 assert.equal(first.status,200,first.body.error)
 assert.equal((await call('auth',send)).status,429)
 assert.equal(sent,1)
 const verify={action:'verify',phone,code,ticket:first.body.ticket}
 assert.equal((await call('auth',{...verify,code:wrong})).status,401)
 const registered=await call('auth',verify)
 assert.equal(registered.status,200)
 assert.match(registered.cookie,/HttpOnly; Secure; SameSite=Lax/)
 assert.equal((await call('auth',verify)).status,401)
 assert.equal(checked,2)
 const cookie=registered.cookie.split(';')[0]
 const self=(await call('cloud',null,cookie)).body
 assert.equal(self.logged,true)
 const library={wish:['鼓楼'],visited:[],want:[],trips:[]}
 assert.equal((await call('cloud',{library,revision:0},cookie,self.owner)).status,200)
 assert.equal((await call('cloud',null,cookie)).body.library.wish[0],'鼓楼')
 assert.equal((await call('cloud')).body.library,undefined)
 await call('auth',{action:'logout'},cookie)
 assert.equal((await call('cloud',null,cookie)).body.logged,false)
 const login={action:'login',phone,password}
 assert.equal((await call('auth',{...login,password:'wrong password'})).status,401)
 assert.equal(sent,1)
 const logged=await call('auth',login)
 assert.equal(logged.status,200)
 const beforeReset=logged.cookie.split(';')[0]
 assert.equal((await call('cloud',null,beforeReset)).body.library.wish[0],'鼓楼')
 assert.equal((await call('auth',{...send,purpose:'login'})).status,400)
 assert.equal(sent,1)
 assert.equal(checked,2)
 await db.prepare('DELETE FROM throttle').run()
 const newPassword=randomBytes(18).toString('hex')
 const reset=await call('auth',{...send,purpose:'reset',password:newPassword})
 assert.equal(sent,2)
 assert.equal((await call('auth',{...verify,ticket:reset.body.ticket,code:wrong})).status,401)
 assert.equal((await call('cloud',null,beforeReset)).body.logged,true)
 const changed=await call('auth',{...verify,ticket:reset.body.ticket})
 assert.equal(changed.status,200)
 assert.equal((await call('auth',{...verify,ticket:reset.body.ticket})).status,401)
 assert.equal((await call('cloud',null,beforeReset)).body.logged,false)
 assert.equal((await call('auth',login)).status,401)
 const withNewPassword=await call('auth',{...login,password:newPassword})
 assert.equal(withNewPassword.status,200)
 assert.equal((await call('cloud',null,withNewPassword.cookie.split(';')[0])).body.library.wish[0],'鼓楼')
 assert.equal(sent,2)
 assert.equal(checked,4)
 const other='13900000002'
 const third=await call('auth',{...send,phone:other})
 const account=await call('auth',{...verify,phone:other,ticket:third.body.ticket})
 const otherCookie=account.cookie.split(';')[0]
 assert.equal((await call('cloud',null,otherCookie)).body.library.wish,undefined)
 assert.equal((await call('cloud',{library,revision:1},otherCookie,self.owner)).status,409)
 const rows=JSON.stringify((await db.prepare('SELECT * FROM members').all()).results)
 assert(!rows.includes(phone)&&!rows.includes(password)&&!rows.includes(newPassword))
})
