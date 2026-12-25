import { isMapClient } from './map-origin'
import { env } from 'cloudflare:workers'
import { createHash, randomBytes } from 'node:crypto'

export const db = () => env.DB!
export const hash = (s:string) => createHash('sha256').update(s).digest('hex')
export const random = () => randomBytes(32).toString('hex')
const cookie='__Host-hushan'
export const age=7*24*60*60
export const sessionCookie=(token:string)=>cookie+'='+token+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+(token?age:0)
export function sessionDigest(req:Request){
 const name=isMapClient(req)?cookie+'-pages':cookie
 const part=req.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))
 const value=part?.slice(name.length+1)
 return value&&/^[a-f0-9]{64}$/.test(value)?hash(value):null
}
export async function sessionUser(req:Request){
 const key=sessionDigest(req)
 if(!key)return null
 return db().prepare('SELECT s.owner AS userId,l.username FROM sessions s JOIN logins l ON l.owner=s.owner WHERE s.digest=? AND s.expires>?')
  .bind(key,Date.now()).first<{userId:string,username:string}>()
}

// Bind privileges to immutable account IDs, never to a public nickname.
type Settings={MAP_ADMINS?:string; MAP_PRIVATE_BASE?:string; MAP_ADMIN_RESCUE?:string}
const settings=env as unknown as Settings
export const isAdmin=(owner:string)=>!!owner&&!!settings.MAP_ADMINS?.split(',').some(s=>s.trim()===owner)
export function privateBase(owner:string){
 try{
  const x=JSON.parse(settings.MAP_PRIVATE_BASE||'null')
  if(x?.owner===owner&&Number.isFinite(x.lon)&&Number.isFinite(x.lat))
   return {name:typeof x.name==='string'&&x.name.trim()?x.name.trim().slice(0,32):'私人起点',lon:x.lon,lat:x.lat}
 }catch{}
 return null
}
// A site operator can issue a temporary grant for a locked-out sole admin.
// The grant must match a current request and cannot survive a password change.
export function rescueProof(owner:string,nonce:string){
 try{
  const g=JSON.parse(settings.MAP_ADMIN_RESCUE||'null')
  if(isAdmin(owner)&&g?.owner===owner&&g.nonce===nonce&&g.expires>Date.now()&&
    g.expires<=Date.now()+1800000&&/^[0-9a-f]{64}$/.test(g.digest))return g.digest
 }catch{}
 return ''
}
