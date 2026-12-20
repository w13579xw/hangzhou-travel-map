import { env } from 'cloudflare:workers'
import { createHash, createHmac, randomBytes } from 'node:crypto'

export const settings = env as Cloudflare.Env & Partial<Record<
 'ALIBABA_CLOUD_ACCESS_KEY_ID'|'ALIBABA_CLOUD_ACCESS_KEY_SECRET'|'ALIYUN_SMS_SIGN_NAME'|
 'ALIYUN_SMS_TEMPLATE_CODE'|'ALIYUN_SMS_SCHEME'|'AUTH_PHONE_KEY',string>>
export const db = () => env.DB!
export const hash = (s:string) => createHash('sha256').update(s).digest('hex')
export const mac = (key:string,s:string) => createHmac('sha256',key).update(s).digest('hex')
export const random = () => randomBytes(32).toString('hex')
export function smsReady(){
 return Boolean(settings.ALIBABA_CLOUD_ACCESS_KEY_ID && settings.ALIBABA_CLOUD_ACCESS_KEY_SECRET &&
  settings.ALIYUN_SMS_SIGN_NAME && settings.ALIYUN_SMS_TEMPLATE_CODE && (settings.AUTH_PHONE_KEY?.length||0)>=32)
}
const cookie='__Host-hushan'
export const age=7*24*60*60
export const sessionCookie=(token:string)=>cookie+'='+token+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+(token?age:0)
export function sessionDigest(req:Request){
 const part=req.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(cookie+'='))
 const value=part?.slice(cookie.length+1)
 return value&&/^[a-f0-9]{64}$/.test(value)?hash(value):null
}
export async function sessionUser(req:Request){
 const key=sessionDigest(req)
 if(!key)return null
 return db().prepare('SELECT owner AS userId FROM sessions WHERE digest=? AND expires>?')
  .bind(key,Date.now()).first<{userId:string}>()
}
