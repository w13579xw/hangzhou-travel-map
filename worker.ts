import * as cloud from './app/api/cloud/route'
import * as auth from './app/api/auth/route'

export default {
 async fetch(request: Request) {
  const path=new URL(request.url).pathname
  if(path==='/api/auth'&&request.method==='POST')return auth.POST(request)
  if(path==='/api/cloud'){
   if(request.method==='GET')return cloud.GET(request)
   if(request.method==='POST')return cloud.POST(request)
   if(request.method==='DELETE')return cloud.DELETE(request)
  }
  return new Response(null,{status:path==='/api/cloud'||path==='/api/auth'?405:404})
 }
}
