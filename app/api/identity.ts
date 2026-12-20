import { env } from 'cloudflare:workers'
import { createHash, randomBytes } from 'node:crypto'

export const db = () => env.DB!
export const hash = (s:string) => createHash('sha256').update(s).digest('hex')
export const random = () => randomBytes(32).toString('hex')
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
 return db().prepare('SELECT s.owner AS userId,l.username FROM sessions s JOIN logins l ON l.owner=s.owner WHERE s.digest=? AND s.expires>?')
  .bind(key,Date.now()).first<{userId:string,username:string}>()
}
