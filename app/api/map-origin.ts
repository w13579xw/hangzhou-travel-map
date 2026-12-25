import { env } from 'cloudflare:workers'

const clientOrigin=()=> (env as unknown as {MAP_WEB_ORIGIN?:string}).MAP_WEB_ORIGIN
export function isMapClient(req:Request){
 const expected=clientOrigin()
 return !!expected&&expected.startsWith('https://')&&req.headers.get('origin')===expected
}
export function forbiddenOrigin(req:Request){
 if(isMapClient(req))return false
 const origin=req.headers.get('origin')
 return req.headers.get('sec-fetch-site')==='cross-site'||(!!origin&&origin!==new URL(req.url).origin)
}
export function forClient(req:Request,res:Response){
 res.headers.append('Vary','Origin')
 if(isMapClient(req)){
  res.headers.set('Access-Control-Allow-Origin',clientOrigin()!)
  res.headers.set('Access-Control-Allow-Credentials','true')
  const session=res.headers.get('set-cookie')
  if(session)res.headers.set('set-cookie',session.replace('__Host-hushan=','__Host-hushan-pages=').replace('SameSite=Lax','SameSite=None; Partitioned'))
 }
 return res
}
export function preflight(req:Request,methods:string){
 if(!isMapClient(req))return new Response(null,{status:403})
 return forClient(req,new Response(null,{status:204,headers:{
  'Access-Control-Allow-Methods':methods,
  'Access-Control-Allow-Headers':'Content-Type, X-Hushan, X-Account',
  'Access-Control-Max-Age':'600'
 }}))
}
