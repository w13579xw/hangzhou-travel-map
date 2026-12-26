import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const read=file=>readFileSync(file,'utf8')
const {places,rides,gcoord}=runInNewContext(read('public/coords.js')+';\n'+read('public/data.js')+';\n({places,rides,gcoord})')
const allowed=new Set(JSON.parse(read('app/api/cloud/spots.json')))

test('摩旅站点均有独立地图条目、相册与云端收藏权限',()=>{
 const byName=new Map(places.map(p=>[p.name,p]))
 assert.equal(byName.size,places.length)
 for(const route of rides){
  for(const s of route.stops){
   const p=byName.get(s.name)||byName.get(s.name.replace(/景区$/,''))
   assert.ok(p&&p.cat!==5,s.name)
   assert.ok(allowed.has(p.name),s.name)
   assert.equal(p.lon,s.lon)
   assert.equal(p.lat,s.lat)
   const geo=gcoord.transform([p.lon,p.lat],gcoord.GCJ02,gcoord.WGS84)
   assert.ok(geo.every((n,i)=>Math.abs(n-p.geo[i])<0.00001),s.name)
   const cover='public/photo/'+p.photos[0].file
   assert.ok(existsSync(cover),cover)
   if(typeof p.symbol==='string')assert.ok(existsSync('public/photo/'+p.symbol+'.svg'))
   else if(!p.photos[0].albumPhoto)assert.ok(existsSync(cover+'.webp'),cover)
  }
 }
})
