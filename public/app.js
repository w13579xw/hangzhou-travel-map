'use strict'
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s))
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[k]+'</svg>'
$$('[data-icon]').forEach(e=>e.outerHTML=icon(e.dataset.icon))
const cats=['全部景点','自然山水','寺庙古迹','人文街巷','城市地标']
const palette=['#116655','#44815e','#bc7438','#a65743','#487f9c']
const mobile=()=>innerWidth<=820
const sz=8388608

function localStorageSafe(){try{return localStorage.getItem('foot')}catch{return null}}
const modes={car:'驾车',motor:'摩托',ride:'骑行',walk:'步行',bus:'公交'}
const stored=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f}catch{return f}}
const coord=(lon,lat)=>Number.isFinite(lon)&&Number.isFinite(lat)&&lon>=118.1&&lon<=120.9&&lat>=29&&lat<=30.8
function point(p){
 let lon=Number(p.lon),lat=Number(p.lat),name=String(p.name).replace(/[^\p{L}\p{N}\s（）()·._-]/gu,'').trim().slice(0,32)
 if(!name||!coord(lon,lat))throw Error('请使用带杭州周边经纬度的路线链接')
 return {name,lon,lat,xy:world(...gcoord.transform([lon,lat],gcoord.GCJ02,gcoord.WGS84)),custom:true}
}
let privateBase=null,baseKey=stored('hushan.base',''),start=null,custom=[],foot=['visited','wish'].includes(localStorageSafe())?localStorageSafe():'want',rideIndex=0,foodArea='',foodKind=0
try{custom=stored('custom',[]).map(point);if(stored('hushan.origin',null))start=point(stored('hushan.origin'))}catch{}
const place=n=>places.find(p=>p.name===n)||custom.find(p=>p.name===n)
const read=k=>{try{return stored(k,[]).filter(n=>place(n))}catch{return []}}
const wish=read('wish'),plan=read('plan'),visited=read('visited'),want=read('want')
const basePoint=()=>baseKey==='@private'?privateBase:wish.includes(baseKey)?place(baseKey):null
const startChoices=()=>[...(privateBase?[{key:'@private',p:privateBase}]:[]),...wish.map(key=>({key,p:place(key)}))]
if(!start)start=basePoint()
function baseControl(){
 const options=startChoices()
 return '<label class="basePicker">'+icon('flag')+'默认起点<select id="baseSelect" aria-label="从收藏中选择默认起点"><option value="">不设起点</option>'+options.map(({key,p})=>'<option value="'+htmlText(key)+'" '+(key===baseKey?'selected':'')+'>'+htmlText(p.name)+'</option>').join('')+'</select></label>'+(options.length?'':'<p class="note">收藏景点或美食后，即可在这里设为默认起点。</p>')
}
function chooseBase(key){
 if(!ready)return toast('账号正在连接，请稍候')
 baseKey=key
 start=basePoint()
 save()
 panel(view)
 toast(start?'已设为默认起点':'已取消默认起点')
}
function selectStart(next){
 const options=startChoices()
 openAccount('选择出发地','<div class="authForm"><p>可从收藏中选取默认起点，也可以搜索地点作为本次出发地。</p><input type="search" placeholder="搜索景点或美食" aria-label="搜索出发地"><div class="originList"></div></div>')
 const field=accountBox.querySelector('input'),list=accountBox.querySelector('.originList')
 function render(){
  const q=field.value.trim()
  const choices=q?places.filter(p=>p.name.includes(q)).slice(0,20).map(p=>({p})):options
  list.innerHTML=choices.map(({key,p},i)=>'<button type="button" class="btn" data-base="'+i+'">'+htmlText(p.name)+'<small>'+(key?'设为默认':'仅本次')+'</small></button>').join('')||'<p>'+(q?'未找到地点':'暂无收藏，请搜索出发地。')+'</p>'
  list.querySelectorAll('button').forEach(b=>b.onclick=()=>{
   const {key,p}=choices[b.dataset.base]
   if(key)baseKey=key
   start=p;save();accountBox.close()
   if(view==='plan')panel('plan')
   next()
  })
 }
 field.oninput=render;render()
}
const shelves={want,visited,wish},shelfNames={want:'待去',visited:'已去过',wish:'收藏'}
const foodKinds=['所有口味','江浙风味','面点小吃','地方风味']
const restaurants=places.filter(p=>p.cat===5)
restaurants.forEach((p,i)=>p.kind=p.flavor||[1,2,2,1,2,2,2,1,3,2,3,3,3,3,1,1][i])
const nearby=(p,origin)=>Math.hypot((p.lon-origin.lon)*96,(p.lat-origin.lat)*111)
function foodList(){return restaurants.filter(p=>(!foodArea||p.area===foodArea)&&(!foodKind||p.kind===foodKind)).sort((a,b)=>start?nearby(a,start)-nearby(b,start):0)}
const attractions=places.filter(p=>p.cat!==5)
// 路线沿用原站名。优先按名称匹配，花海和古村等地点可共用坐标。
const stopAlias=s=>s.name.endsWith('景区')&&attractions.find(p=>p.name===s.name.slice(0,-2)&&p.lon===s.lon&&p.lat===s.lat)
const stopPlace=s=>attractions.find(p=>p.name===s.name)||stopAlias(s)
const toursByPlace=new Map()
rides.forEach((ride,index)=>ride.stops.forEach((stop,i)=>{
 const p=stopPlace(stop)
 if(!p)return
 if(!toursByPlace.has(p))toursByPlace.set(p,[])
 toursByPlace.get(p).push({ride,index,stop,number:i+1})
}))
const toursFor=p=>toursByPlace.get(p)||[]
const categoryLabel=p=>p.kindLabel||cats[p.cat]
const itinerary=()=>[start,...plan.map(place)].filter(Boolean)
function ridePoints(){
 const stops=rides[rideIndex].stops.map(point),base=basePoint()
 return base&&!matchesStop(base,stops[0])?[base,...stops]:stops
}
const daicun=rides.find(r=>r.slug==='daicun')
const daicunLines=daicun.trace.map(line=>line.map(ll=>world(...gcoord.transform(ll,gcoord.GCJ02,gcoord.WGS84))))
const matchesStop=(p,s)=>!!p&&p.lon===s.lon&&p.lat===s.lat
const fullCircuit=pts=>[6,7].includes(pts.length)&&daicun.stops.every((s,i)=>matchesStop(pts.at(i-6),s))
function circuitLeg(a,b){
 const i=daicun.stops.findIndex(s=>matchesStop(a,s))
 return i>=0&&i<daicun.legs.length&&matchesStop(b,daicun.stops[i+1])?i:-1
}
function legLabel(l){
 return l.meters?l.meters/1000+' 公里 · 参考 '+l.minutes+' 分钟':'摩托里程待确认'
}
const routeView=()=>view==='rides'?ridePoints():itinerary()
const newMode=stored('travel','car')

const path=d=>'photo/'+d.photos[0].file
const thumb=d=>(d.photos[0].albumPhoto||typeof d.symbol==='string')?path(d):path(d)+'.webp'
let cleared=false, filter=0,selected=null,view='',mode=Object.hasOwn(modes,newMode)?newMode:'car',idx=0, timer,historyMap,tabBefore=''
const aside=$('aside'),viewer=$('#viewer'),search=$('input'),results=$('.results')
function toast(msg){clearTimeout(timer);$('#toast').textContent=msg;timer=setTimeout(()=>$('#toast').textContent='',2600)}
function save(){try{if(user?.logged)syncLibrary();else for(let [key,v] of Object.entries({wish,visited,want,plan,'hushan.origin':start&&slimPoint(start),'hushan.base':baseKey,custom,travel:mode}))localStorage.setItem(key,JSON.stringify(v))}catch{toast('此浏览器无法保存，刷新后将重置')}sync()}
function sync(){
 $('#count').textContent=plan.length||''
 $$('nav button').forEach(b=>b.classList.toggle('current',b.dataset.tab===(['wish','plan','food','rides'].includes(view)?view:view==='detail'&&tabBefore&&tabBefore!=='list'?tabBefore:'home')))
 document.body.classList.toggle('open',!!view)
 aside.hidden=!view;aside.dataset.view=view
 for(let p of places){
 let n=plan.indexOf(p.name)
 p.pin.querySelector('b').hidden=n<0
 p.pin.querySelector('b').textContent=n+1
 }
 paint()
}
const map=$('#map'), canvas=$('#names'), ctx=canvas.getContext('2d')
let W=0,H=0,zoom=1,cx,cy,anim=0,wide=false,cityScale
function world(lon,lat){return [(lon/360+.5)*sz-6827*1024,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*sz/2-3371*1024]}
const centre=world(120.139,30.244)
const lim=(n,min,max)=>Math.max(min,Math.min(max,n))
const pos=([x,y])=>[W/2+(x-cx)*zoom,H/2+(y-cy)*zoom]
const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y)
function clamp(){
 let clipped=mobile()&&view&&view!=='detail'?aside.offsetHeight:0
 zoom=lim(zoom,Math.max(W/98280,(H-clipped)/81900),2.6)
 cx=lim(cx,Math.max(world(118.35,30)[0],-60416+W/2/zoom),Math.min(world(120.68,30)[0],37888-W/2/zoom))
 cy=lim(cy,Math.max(world(120,30.66)[1],-27648+H/2/zoom),Math.min(world(120,29.18)[1]+clipped/2/zoom,54272-(H/2-clipped)/zoom))
}
let activeArea=null,areaTargets=[],savedExtent,areaMenu=$('#regionMenu')
const areaPlaces=r=>attractions.filter(d=>d.area===r.name)
const regionBy=n=>regions.find(r=>r.name===n)
regions.forEach(r=>{
 r.path=new Path2D()
 r.flat=r.polys.flatMap(ring=>{let pts=ring.map(p=>world(...p));r.path.moveTo(...pts[0]);for(let p of pts.slice(1))r.path.lineTo(...p);r.path.closePath();return pts})
 let xs=r.flat.map(p=>p[0]),ys=r.flat.map(p=>p[1])
 r.rect=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]
})
const isInRegion=(r,x,y)=>{ctx.save();ctx.resetTransform();let ok=ctx.isPointInPath(r.path,x,y,'evenodd');ctx.restore();return ok}
function boundary(){
 ctx.save()
 ctx.translate(W/2,H/2);ctx.scale(zoom,zoom);ctx.translate(-cx,-cy)
 if(!activeArea&&zoom<.095){
 ctx.lineJoin='round';ctx.lineWidth=1/zoom;ctx.setLineDash([4/zoom,4/zoom]);ctx.strokeStyle='#606b5188'
 for(let r of regions)ctx.stroke(r.path)
 }
 if(activeArea||view==='board'){
 let r=activeArea||regionBy(boardArea),mask=new Path2D(r.path)
 mask.rect(cx-W/2/zoom-1,cy-H/2/zoom-1,W/zoom+2,H/zoom+2)
 ctx.fillStyle='rgba(255,248,226,.58)';ctx.fill(mask,'evenodd')
 ctx.fillStyle='rgba(254,191,67,.09)';ctx.fill(r.path,'evenodd')
 ctx.lineJoin='round'
 ctx.strokeStyle='#fff9e5';ctx.lineWidth=6.5/zoom;ctx.stroke(r.path)
 ctx.strokeStyle='#a9432d';ctx.lineWidth=3/zoom;ctx.stroke(r.path)
 }
 ctx.restore()
}
function renderAreaMenu(){
 $('#areaToggle span').textContent=activeArea?.name||'按区探索'
 $('#areaToggle').classList.toggle('current',!!activeArea)
 $('#clearArea').hidden=!activeArea
 $('#areaCard').hidden=!activeArea
 document.body.classList.toggle('areaActive',!!activeArea)
 if(activeArea)$('#areaCard').innerHTML='<span>'+activeArea.name+'</span><small>'+areaPlaces(activeArea).length+' 处景点</small>'+icon('list')
 areaMenu.innerHTML='<div class="flex"><b>选择区县市</b><button id="overview">查看全杭州</button></div><div class="districts">'+regions.map((r,i)=>'<button data-area="'+i+'" aria-pressed="'+(activeArea===r)+'">'+r.name+'<small>'+areaPlaces(r).length+'</small></button>').join('')+'</div>'
 $('#overview').onclick=()=>{unsetArea();cleared=true;showFeature();fit(places)}
}
function hideMenu(){areaMenu.hidden=true;$('#areaToggle').setAttribute('aria-expanded','false')}
function unsetArea(){
 activeArea=null;hideMenu();renderAreaMenu();paint()

 savedExtent=null
}
function frameRegion(r,instant=false){
 let [l,t,right,b]=r.rect,availW=W-(mobile()?69:150),top=mobile()?127:101,bottom=mobile()?101:106
 let z=Math.min(.85,Math.max(120,availW)/(right-l),Math.max(140,H-top-bottom)/(b-t))
 fly((l+right)/2+(mobile()?10:0)/z,(t+b)/2-(top-bottom)/2/z,z,instant)
}
function pickRegion(r){
 if(!r)return
 if(view)closePanel(false)
 endSearch();hideMenu()
 if(!activeArea)savedExtent=[cx,cy,zoom]
 activeArea=r;renderAreaMenu();category(0);frameRegion(r)
}
function areaAt(x,y){
 let a=areaTargets.find(t=>Math.abs(t.x-x)<t.w*.5&&Math.abs(t.y-y)<16)
 if(a)return a.r
 let X=cx+(x-W/2)/zoom,Y=cy+(y-H/2)/zoom
 return regions.find(r=>isInRegion(r,X,Y))
}
$('#areaToggle').onclick=()=>{
 if(!areaMenu.hidden)return hideMenu()
 areaMenu.hidden=false;$('#areaToggle').setAttribute('aria-expanded','true')
}
$('#clearArea').onclick=()=>{cancelAnimationFrame(anim);unsetArea()}
$('#areaCard').onclick=()=>panel('list')
document.addEventListener('click',e=>{
 let btn=e.target.closest('[data-area]')
 if(btn)return pickRegion(regions[+btn.dataset.area])
 if(!e.target.closest('#areaPicker'))hideMenu()
})
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideMenu()})
renderAreaMenu()

const scenery=new Image();scenery.onload=()=>paint();scenery.src='trees.webp'
const stamps=[
 [0,120.071,30.24,210],[1,120.074,30.225,194],[0,120.097,30.261,154],[1,120.089,30.253,136],[2,120.078,30.208,200],[1,120.118,30.216,141],[2,120.103,30.211,95],[0,120.152,30.220,142],[0,120.051,30.220,144],[1,120.060,30.210,167],[2,120.094,30.196,193],
 [3,120.16,30.217,55],[3,120.202,30.218,42],[4,120.088,30.229,61],[3,120.111,30.226,54],[4,120.126,30.23,48],[5,120.131,30.263,57],[5,120.120,30.252,57],[3,120.144,30.254,42],[4,120.146,30.231,33],[5,120.116,30.232,56],[3,120.165,30.270,55],[3,120.067,30.253,59],[5,120.196,30.233,62],[4,120.174,30.257,49],[4,120.152,30.275,56],[5,120.086,30.273,46],[3,120.093,30.215,50],[5,120.114,30.200,48],[3,120.126,30.19,36],[4,120.057,30.245,48],[5,120.099,30.229,34],
 [6,120.144,30.245,36],[6,120.175,30.208,53],[6,120.207,30.227,60],[8,120.202,30.262,106],[8,120.058,30.276,84],[8,120.164,30.201,65],[7,120.074,30.266,76],[7,120.184,30.24,70],[7,120.067,30.213,66]
].map(([n,x,y,w])=>[n,world(x,y),w])
function illustrate(){
 if(!scenery.naturalWidth)return
 let base=lim(Math.sqrt(zoom/.29),.56,1.7)
 function art(n,x,y,w,opacity){
 if(x<-w||x>W+w||y<-w||y>H+w)return
 ctx.globalAlpha=opacity
 ctx.drawImage(scenery,(n%3)*512,Math.floor(n/3)*330,512,330,x-w*.5,y-w*.322,w,w*.645)
 }
 ctx.save()
 if(zoom>.125)for(let [n,pt,w] of stamps){
 let [x,y]=pos(pt)
 art(n,x,y,w*base,n<3?.78:.9)
 }
 if(zoom<=.125||Math.abs(cx-centre[0])>2800||Math.abs(cy-centre[1])>2300){
 let [x,y]=pos(centre)
 let span=215*lim(Math.pow(zoom/.035,.52),.67,1.4)
 for(let i=Math.floor(-x/span);i<(W-x)/span;i++)for(let j=Math.floor(-y/span);j<(H-y)/span;j++){
 let r=Math.abs(Math.sin(i*89.3+j*35.1)*177.1)%1
 if(r<.24)continue
 let xx=x+(i+r)*span,yy=y+(j+1-r)*span
 if((zoom>.125&&Math.abs(xx-x)<2400*zoom&&Math.abs(yy-y)<2100*zoom))continue
 art(r>.9?8:r>.65?3:xx<x?(r>.43?1:0):4,xx,yy,(r>.65?54:115)*span/215,.52)
 }}
 ctx.restore()
}
places.forEach((p,i)=>{
 p.id=i;p.xy=world(...p.geo)
 let pin=document.createElement('button');pin.className='pin'
 let symbol=p.cat===5?p.art:p.symbol,special=symbol>=32,grid=special?4:symbol>=16?3:4
 const customArt=typeof symbol==='string'
 if(special)symbol-=32
 if(grid===3)symbol-=16
 const art=customArt?'<i class="stopArt" style="background-image:url(photo/'+symbol+'.svg)"></i>':'<i class="'+(p.cat===5?'foodArt':special?'atlasArt':grid===3?'extra':'')+'" style="background-position:'+(symbol%grid*100/(grid-1))+'% '+(Math.floor(symbol/grid)*100/(grid-1))+'%"></i>'
 pin.innerHTML='<span class="photo">'+art+'<b hidden></b></span><strong>'+p.name+'</strong>'
 pin.title=p.name;pin.setAttribute('aria-label',p.name);pin.onclick=()=>detail(p);p.pin=pin;$('#pins').append(pin)
})
const layers=[[13,0,0,1],[11,(1705*4-6827)*1024,(841*4-3371)*1024,16/3],[9,(423*16-6827)*1024,(209*16-3371)*1024,64/3]]
function layer([z,x,y,m],visible){
 let im=$('#base'+z)
 if(!im&&visible){
 im=document.createElement('img');im.id='base'+z;im.src=z+'.webp';im.draggable=false;im.style.zIndex=z;$('#land').append(im)
 }
 if(!im)return
 im.hidden=!visible
 if(visible){let [a,b]=pos([x,y]);im.style.zIndex=z;im.style.transform='translate3d('+a+'px,'+b+'px,0) scale('+m*zoom+')'}
}
let districts=[
['西 湖 区',120.099,30.276],['上 城 区',120.19,30.255],['拱 墅 区',120.157,30.296],['滨 江 区',120.186,30.19],['萧 山 区',120.265,30.18],['余 杭 区',119.973,30.31],['钱 塘 区',120.402,30.286],['临 平 区',120.28,30.428],['富 阳 区',119.95,30.072],['临 安 区',119.7,30.234],['淳 安 县',118.86,29.71],['桐 庐 县',119.53,29.84],['建 德 市',119.222,29.462],['西  湖',120.143,30.248,0],['钱  塘  江',120.186,30.215,-33],['钱  塘  江',120.224,30.242,-44],['京 杭 大 运 河',120.149,30.302,65],['富  春  江',119.84,29.99,-30],['千  岛  湖',118.895,29.55,-13]]
function paint(){
 if(!W)return
 $('#sun').hidden=!cleared&&innerHeight>650
 clamp()
 const contains=([z,x,y,m])=>cx-W/2/zoom>=x&&cy-H/2/zoom>=y&&cx+W/2/zoom<=x+6*(z===13?1024:768)*m&&cy+H/2/zoom<=y+5*(z===13?1024:768)*m
 const show13=zoom>.13&&cx+W/zoom/2>0&&cx-W/zoom/2<6144&&cy+H/zoom/2>0&&cy-H/zoom/2<5120,show11=zoom>.032&&(!show13||!contains(layers[0]))&&cx+W/zoom/2>-7168&&cx-W/zoom/2<17408&&cy+H/zoom/2>-7168&&cy-H/zoom/2<13312
 for(let [l,t] of zones){
  let x=(l*2-6827)*1024,y=(t*2-3371)*1024
  let show=zoom>.09&&Math.abs(cx-x-3072)<3072+W/2/zoom&&Math.abs(cy-y-3072)<3072+H/2/zoom
  let k='zone'+l+'_'+t,im=document.getElementById(k)
  if(show&&!im){im=new Image();im.src=k+'.webp';im.id=k;im.style.zIndex=12;im.draggable=false;$('#land').append(im)}
  if(!im)continue
  im.hidden=!show
  if(show){let [a,b]=pos([x,y]);im.style.transform='translate3d('+a+'px,'+b+'px,0) scale('+(8/3*zoom)+')'}
 }
 layer(layers[0],show13)
 layer(layers[1],show11)
 layer(layers[2],show11?!contains(layers[1]):!show13)
 let occupied=[],dots=[]
 ctx.clearRect(0,0,W,H);areaTargets=[];illustrate();boundary()
 function hit(x,y,w,h){return occupied.some(a=>Math.abs(a[0]-x)<(a[2]+w)*.5&&Math.abs(a[1]-y)<(a[3]+h)*.5)}
 if(view==='plan'||view==='rides')renderRoutes(routeView(),occupied)
 const expanded=zoom>=Math.min(.49,cityScale*1.18)&&!['plan','rides'].includes(view)
 document.body.classList.toggle('exploreNear',expanded)
 const size=parseFloat(getComputedStyle(document.body).getPropertyValue('--pin'))
 let visibleFood=view==='food'?new Set(foodList()):view==='board'?new Set(boardRows(boardArea,boardKind)):null
 let order=places.slice().sort((a,b)=>Number(b===selected)-Number(a===selected))
 for(let d of order){
 let [x,y]=pos(d.xy),pin=d.pin
 pin.hidden=x<0||y<0||x>W||y>H+(expanded?0:size)||view==='plan'||view==='rides'||(d!==selected&&(view==='wish'?!shelves[foot].includes(d.name):visibleFood?!visibleFood.has(d):(activeArea&&d.area!==activeArea.name)||d.cat===5||(filter&&d.cat!==filter)))
 if(pin.hidden)continue

 if(expanded&&d!==selected){
  const left=6,right=W-6-(view&&!mobile()?aside.offsetWidth+18:0)
  const minY=view?(!mobile()&&view==='list'?74:5):(mobile()?111:73)
  const maxY=H-(view&&mobile()?aside.offsetHeight:0)-25
  if(right-left>122&&maxY-minY>36){
   let w=Math.min(right-left,Math.max(size+4,Math.min(10,d.name.length)*(mobile()?15:17)+12))
   const reserve=(a,b,h)=>!view&&a+w/2>W-72&&b+h/2>H-260
   let best=null
   function test(u,v,h,small){
    let a=lim(u,left+w/2,right-w/2),b=lim(v,minY+h/2,maxY-h/2)
    if(reserve(a,b,h)||hit(a,b,w+4,h+5))return
    let cost=Math.hypot(a-x,b-y+(small?0:(size-16)/2))+(small?36:0)
    if(!best||cost<best.cost)best={a,b,h,small,cost}
   }
   if(maxY-minY>size+26&&y>minY+size&&y<maxY-19&&x>left+w/2&&x<right-w/2)test(x,y-(size-16)/2,size+26,false)
   if(!best){
    const h=mobile()?26:29, step=h+5
    w=Math.min(right-left,Math.min(mobile()?108:140,d.name.length*(mobile()?13:15)+17))
    for(let v=minY+h/2;v<=maxY-h/2;v+=step){
     if(best&&Math.abs(v-y)+36>=best.cost)continue
     let start=left+w/2,end=right-w/2-(reserve(right,v,h)?72:0)
     if(end<start)continue
     const blocks=occupied.filter(a=>Math.abs(a[1]-v)<(a[3]+step)/2).sort((a,b)=>a[0]-b[0])
     for(let [u,,width] of blocks){
      const gap=(width+w+4)/2
      if(start<=u-gap)test(lim(x,start,Math.min(u-gap,end)),v,h,true)
      start=Math.max(start,u+gap)
      if(start>end)break
     }
     if(start<=end)test(lim(x,start,end),v,h,true)
    }
   }
   if(best){
    let {a,b,h,small}=best,base=small?b:b+(size-16)/2
    occupied.push([a,b,w+4,h+5])
    if(Math.hypot(x-a,y-base)>15){
     ctx.save();ctx.strokeStyle='#954426';ctx.lineWidth=1.5
     ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,base);ctx.stroke()
     ctx.fillStyle='#954426';ctx.beginPath();ctx.arc(x,y,3.5,0,Math.PI*2);ctx.fill();ctx.restore()
    }
    pin.style.transform='translate3d('+Math.round(a)+'px,'+Math.round(base)+'px,0)'
    pin.className='pin'+(small?' nearby':'')
    continue
   }
  }
 }

 let top=y-(size-15)*.5,pw=Math.max(size+(mobile()?4:14),Math.min(9,d.name.length)*15+12),ph=size+(mobile()?23:30)
 let dot=d!==selected&&(hit(x,top,pw,ph)||(x<pw*.39||x>W-pw*.39||y<size+7||y>H-23||(!view&&((mobile()&&y<size+89)||(!mobile()&&y<size+55&&x<840)))))
 if(expanded)dot=false
 if(dot&&occupied.some(a=>Math.abs(a[0]-x)<size*.55&&Math.abs(a[1]-y)<size*.74)||dot&&dots.some(a=>Math.hypot(a[0]-x,a[1]-y)<23)){pin.hidden=true;continue}
 if(dot)dots.push([x,y]);else occupied.push([x,top,pw,ph])
 pin.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y)+'px,0)'
 pin.className='pin'+(dot?' dot':'')+(d===selected?' active':'')
 }
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round'
 function label(n,x,y,a,s,color,stroke,space){
 if(x<0||y<0||x>W||y>H||hit(x,y,space,32))return
 ctx.save();ctx.translate(x,y);ctx.rotate(a/57.296);ctx.font='500 '+s+'px "Microsoft YaHei",sans-serif';ctx.strokeStyle=stroke;ctx.lineWidth=3;ctx.strokeText(n,0,0);ctx.fillStyle=color;ctx.fillText(n,0,0);ctx.restore()
 occupied.push([x,y,space,38]);return true
 }
 for(let [n,lon,lat,r] of districts){
 let [x,y]=pos(world(lon,lat)),water=r!==undefined
 if(zoom<.09&&lon>120.08&&lon<120.25)continue
 if(water){
 label(n,x,y,r||0,17,'#216a72','#d4efdfa8',80)
 }else{
 let area=regionBy(n.replaceAll(' ',''))
 if(!area||activeArea===area||view==='board'&&area.name===boardArea)continue
 if(label(n,x,y,0,mobile()?15:18,'#5e6653','#fff9e1ce',90))areaTargets.push({x,y,w:86,r:area})
 }
 }
 if(zoom>.39){
 let used=new Set()
 for(let [n,lon,lat,r] of streets){
 let [x,y]=pos([lon,lat])
 if(!used.has(n)&&label(n,x,y,r,12,'#8a8066','#fcfbf6cf',n.length*15+66))used.add(n)
 }}
 let scale=[.1,.2,.5,1,2,5,10,20,50,100].find(n=>n*242*zoom>=42)||100
 $('#scale').textContent=scale<1?Math.round(scale*1000)+' 米':scale+' 公里'
 $('#scale').style.width=scale*242*zoom+'px'
 wide=zoom<cityScale*.48
 $('#scope span').textContent=wide?'回市区':'全杭州'
 $('#scope').setAttribute('aria-label',wide?'回到杭州市区':'查看全杭州')
}
function fly(x,y,z,instant=false){
 cancelAnimationFrame(anim)
 let start=performance.now(),ox=cx,oy=cy,oz=zoom
 function tick(now){
 let t=instant||matchMedia('(prefers-reduced-motion:reduce)').matches?1:lim((now-start)/470,0,1),u=1-(1-t)**3
 zoom=oz*(z/oz)**u;cx=ox+(x-ox)*u;cy=oy+(y-oy)*u
 paint()
 if(t<1)anim=requestAnimationFrame(tick)
 }tick(start)
}
function city(instant=false){fly(...world(mobile()?120.131:120.138,mobile()?30.240:30.243),cityScale,instant)}
function focus(d,instant=false){
 const near=Math.abs(d.xy[0]-centre[0])<2350&&Math.abs(d.xy[1]-centre[1])<2000
 let z=toursByPlace.has(d) ? .58 :near?Math.max(cityScale*1.55,.47):.34
 let [x,y]=d.xy
 fly(x+(aside.offsetWidth+10)/2/z,y-27/z,z,instant)
}
function fit(set,instant=false){
 if(!set.length)return
 const focusCircuit=view==='rides'&&fullCircuit(set)
 if(focusCircuit)set=set.slice(-6)
 let xs=set.map(p=>p.xy[0]),ys=set.map(p=>p.xy[1]),l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),b=Math.max(...ys)
 let width=W-(view&&!mobile()?aside.offsetWidth+32:0),height=H-(view&&mobile()?aside.offsetHeight:0)
 let z=Math.min(focusCircuit?2.6:cityScale*1.25,Math.max(width-(mobile()?134:220),80)/(r-l||1),Math.max(height-(view?115:215),50)/(b-t||1))
 fly((r+l)/2+(W-width)/2/z,(t+b)/2+((H-height)/2-(view?23:44))/z,z,instant)
}
function sizeMap(){
 W=map.clientWidth;H=map.clientHeight
 let dpr=Math.min(devicePixelRatio||1,2)
 canvas.width=W*dpr;canvas.height=H*dpr;canvas.style.width=W+'px';canvas.style.height=H+'px';ctx.scale(dpr,dpr)
 cityScale=mobile()?Math.min(.3,Math.max(.135,W/2360),H/2210):Math.min(.5,W/4630,H/2370)
 if(!cx){[cx,cy]=centre;zoom=cityScale;city(true)}
 else if(['plan','rides'].includes(view))fit(routeView(),true);else if(selected)focus(selected,true);else if(view==='board')fit(boardRows(boardArea,boardKind),true);else if(view==='food')fit(foodList().slice(0,8),true);else if(view==='wish')fit(shelves[foot].map(place),true);else if(activeArea&&!view)frameRegion(activeArea,true);else if(!view&&!wide&&Math.abs(cx-centre[0])<350&&Math.abs(cy-centre[1])<350)city(true);else paint()
}
function zoomAt(f,x=W/2,y=H/2){
 let z=lim(zoom*f,Math.max(W/98280,H/81900),2.6)
 cx+=(x-W/2)*(1/zoom-1/z);cy+=(y-H/2)*(1/zoom-1/z);zoom=z;paint()
}
let points=new Map(),moved=false,startPoint
map.onpointerdown=e=>{
 if(e.button!==0)return
 cancelAnimationFrame(anim);if(!points.size){moved=false;startPoint=e}
 points.set(e.pointerId,e);map.classList.add('drag')
}
map.onpointermove=e=>{
 let p=points.get(e.pointerId);if(!p)return
 if(!moved&&distance(startPoint,e)<5&&points.size===1)return
 moved=true;map.setPointerCapture(e.pointerId)
 let q=[...points.values()].find(t=>t.pointerId!==e.pointerId)
 points.set(e.pointerId,e)
 cx-=(e.x-p.x)/zoom/points.size;cy-=(e.y-p.y)/zoom/points.size
 if(q)zoomAt(distance(e,q)/Math.max(1,distance(p,q)),(q.x+e.x)/2,(q.y+e.y)/2-map.getBoundingClientRect().top)
 else paint()
}
map.onpointerup=map.onpointercancel=e=>{points.delete(e.pointerId);if(!points.size)map.classList.remove('drag')}
map.addEventListener('click',e=>{if(moved&&e.detail){e.stopPropagation();return}if(e.target.closest('.pin'))return
 if(view)return closePanel()
 if(!areaMenu.hidden)return hideMenu()
 let r=areaAt(e.clientX,e.clientY-map.getBoundingClientRect().top)
 if(r)pickRegion(r);else if(activeArea)unsetArea()},true)
map.onwheel=e=>{e.preventDefault();cancelAnimationFrame(anim);zoomAt(Math.exp(-lim(e.deltaY,-150,150)*.0027),e.clientX,e.clientY-map.getBoundingClientRect().top)}

$('#plus').onclick=()=>fly(cx,cy,zoom*1.5)
$('#minus').onclick=()=>fly(cx,cy,zoom/1.5)
function home(){closePanel(false);unsetArea();endSearch();category(0);cleared=false;showFeature();city()}
$('#reset').onclick=$('#brand').onclick=home
$('#scope').onclick=()=>{let had=activeArea;unsetArea();cleared=true;showFeature();wide&&!had?city():fit(places)}
map.onkeydown=e=>{
 let a={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
 if(a){e.preventDefault();fly(cx+a[0]*110/zoom,cy+a[1]*110/zoom,zoom)}
 if(e.key==='+'||e.key==='-')zoomAt(e.key==='+'?1.5:1/1.5)
}
$('#filters').innerHTML=cats.map((c,i)=>'<button style="--tone:'+palette[i]+'">'+icon(['layout-grid','mountain','landmark','house','building-2'][i])+c+'</button>').join('')
function category(i){
 filter=i;if(activeArea)$('#areaCard small').textContent=areaPlaces(activeArea).filter(p=>!i||p.cat===i).length+' 处景点';$$('#filters button').forEach((b,n)=>{b.classList.toggle('chosen',i===n);b.setAttribute('aria-pressed',i===n)})
 paint()
}
$$('#filters button').forEach((b,i)=>b.onclick=()=>{if(view)closePanel();category(i);if(activeArea){let n=areaPlaces(activeArea).filter(p=>!i||p.cat===i).length;$('#areaCard small').textContent=n+' 处景点';if(!n)toast('本区暂无此类景点，可切换分类')};rec=0;showFeature();if(!activeArea&&i&&!places.some(p=>{let [x,y]=pos(p.xy);return p.cat===i&&x>0&&x<W&&y>100&&y<H-40}))fit(places.filter(p=>p.cat===i))})
let rec=0,featured
function showFeature(){
 let arr=attractions.filter(p=>p.line&&!p.fromRank&&(!filter||p.cat===filter))
 featured=arr[(rec%arr.length+arr.length)%arr.length]
 $('#daily').hidden=cleared;$('#sun').hidden=!cleared
 $('#feature').innerHTML='<img alt="" src="'+path(featured)+'"><b>'+icon('sunset')+'今日推荐</b><div><strong>'+featured.name+'</strong><small>'+featured.line+'</small></div>'
}
$('#prev').onclick=()=>{rec--;showFeature()};$('#next').onclick=()=>{rec++;showFeature()}
$('#feature').onclick=()=>detail(featured)
$('#dismiss').onclick=()=>{cleared=true;showFeature()}
$('#sun').onclick=()=>{if(innerHeight<=650)return detail(featured);cleared=false;showFeature()}

function row(d,display){
 if(typeof display!=='string')display=d.name
 let food=d.cat===5,mark=visited.includes(d.name)?'已去过':want.includes(d.name)?'待去':''
 return '<button class="row" data-id="'+d.id+'"><img alt="" src="'+thumb(d)+'" loading="lazy"><span><b>'+display+'</b><small>'+d.area+' · '+(food?d.dish:categoryLabel(d))+'</small>'+(food&&start&&view==='food'?'<small>约 '+nearby(d,start).toFixed(1)+' 公里</small>':'')+'</span>'+(mark&&view!=='plan'?'<small class="mark">'+mark+'</small>':'')+'</button>'
}
function endSearch(){search.value='';results.hidden=true;search.blur();$('#clear').hidden=true;$('kbd').hidden=false}
function searchNow(){
 let norm=n=>n.toLowerCase().replaceAll('徳','德').replace(/杭州市?|[\s·]/g,'')
 let q=norm(search.value)
 let arr=places.filter(d=>norm(d.name+' '+toursFor(d).map(({ride,stop})=>'摩旅'+ride.name+stop.name).join(' ')+(d.rankings||[]).map(a=>a.name).join('')+d.area+d.addr+(d.fromRank?'':d.desc)+(d.dish||'')+(cats[d.cat]||'美食')+(d.name==='杭州奥体中心'?'大莲花':'' )).includes(q))
 if(q)arr.sort((a,b)=>Number(norm(b.name)===q)-Number(norm(a.name)===q)||Number(norm(b.name).includes(q))-Number(norm(a.name).includes(q)))
 let districtsFound=q?regions.filter(r=>r.name.includes(q)).map(r=>'<button class="row" data-area="'+regions.indexOf(r)+'">'+icon('map')+'<b>'+r.name+'</b><small>查看区域轮廓</small></button>').join(''):''
 let tours=q?rides.map((r,i)=>norm('摩旅'+r.name+(r.album?.title||'')+r.stops.map(p=>p.name).join('')).includes(q)?'<button class="row" data-tour="'+i+'">'+icon('motorbike')+'<b>'+r.name+'</b><small>摩旅</small></button>':'').join(''):''
 results.innerHTML=arr.length||districtsFound||tours?districtsFound+(arr.some(d=>norm(d.name)===q)?arr.map(row).join('')+tours:tours+arr.map(row).join('')):'<div class="empty">未找到景点，试试「西湖」或「千岛湖」</div>'
 results.hidden=false;$('#clear').hidden=false;$('kbd').hidden=true;results.scrollTop=0
}
search.oninput=search.onfocus=searchNow
search.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)results.querySelector('.row')?.click()}
$('#clear').onclick=endSearch
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.search'))endSearch()})
document.addEventListener('click',e=>{let b=e.target.closest('[data-id]');if(b){endSearch();detail(places[+b.dataset.id])}})
const closeButton='<button class="round close" aria-label="关闭">'+icon('x')+'</button>'
const arrows='<div class="switch"><button class="prev" aria-label="上一张">'+icon('chevron-left')+'</button><button class="next" aria-label="下一张">'+icon('chevron-right')+'</button></div>'
const closeDark=closeButton.replace('round','darkround')
function remember(){if(!view)historyMap=[cx,cy,zoom]}
function closePanel(restore=true){
 selected=null;view='';tabBefore='';aside.innerHTML='';sync()
 if(restore&&historyMap)fly(...historyMap)
 historyMap=null
}
function back(){if(tabBefore){let t=tabBefore;tabBefore='';panel(t)}else closePanel()}
function toggle(arr,d){
 let i=arr.indexOf(d.name)
 if(i<0)arr.push(d.name);else arr.splice(i,1)
 if(arr===wish&&i>=0&&baseKey===d.name){baseKey='';if(start?.name===d.name)start=null}
 save();return i<0
}

const router=$('#router')
let stopOverview=()=>{}
router.onclose=()=>{stopOverview();router.replaceChildren()}
function modeButtons(v){
 return '<div class="modes">'+Object.entries(modes).map(([key,n])=>'<button class="'+(v===key?'chosen':'')+'" data-mode="'+key+'">'+icon(({motor:'motorbike',walk:'footprints',ride:'bike'})[key]||key)+n+'</button>').join('')+'</div>'
}
const motorNote='途经点仅供参考。请提前核实杭州禁限摩范围、车辆通行资格和临时管制。'
function amap(ds,travel){
 const part=d=>d.lon+','+d.lat+','+encodeURIComponent(d.name)
 return 'https://www.amap.com/ssr/embed/dir?from='+part(ds[0])+'&to='+part(ds.at(-1))+'&platform=pc&type='+travel+(ds.length>2?'&via='+ds.slice(1,-1).map(part).join(';'):'')
}
function routeDialog(ds,travel=mode){
 if(!ds[0])return selectStart(()=>routeDialog([start,...ds.slice(1)],travel))
 const legs=ds.slice(1).map((p,i)=>[ds[i],p])
 let leg=legs.length===1?1:0
 function render(){
  stopOverview()
  const overview=!leg&&(travel!=='car'||ds.length>12)
  const pair=leg?legs[leg-1]:ds
  const label=([a,b])=>htmlText(a.name)+' → '+htmlText(b.name)
  const select=legs.length>1?'<select aria-label="选择路段"><option value="0">全程 · '+label([ds[0],ds.at(-1)])+'（共 '+legs.length+' 段）</option>'+
   legs.map((l,i)=>'<option value="'+(i+1)+'">第 '+(i+1)+' 段　'+label(l)+'</option>').join('')+'</select>':'<div class="routeLabel">'+label(pair)+'</div>'
  const content=overview?'<div class="wholeTrip"><div class="wholeMap"><canvas aria-label="全程路线示意图"></canvas><div class="mapZoom"><button aria-label="放大路线">＋</button><button aria-label="缩小路线">−</button><button aria-label="显示全程">'+icon('map')+'</button></div><small>© OpenStreetMap 贡献者</small></div><div class="legList"><h3>'+modes[travel]+'全程 · '+ds.length+' 站</h3>'+
    ds.map((p,i)=>'<button class="legItem" data-leg="'+Math.min(i+1,legs.length)+'"><b>'+(i===0?'起':i===ds.length-1?'终':i)+'</b><span>'+htmlText(p.name)+(i<legs.length?'<small>查看第 '+(i+1)+' 段高德路线</small>':'')+'</span>'+icon('chevron-right')+'</button>').join('')+'</div></div>':
    '<iframe title="高德地图路线规划" referrerpolicy="strict-origin-when-cross-origin"></iframe>'
  router.innerHTML='<div class="title"><h2>'+(overview?'全程路线':'高德路线')+'</h2>'+closeButton+'</div>'+modeButtons(travel)+select+content+
    '<div class="routeNote">'+(overview?'全程图显示途经顺序，点选路段查看高德规划。'+(travel==='motor'?'出发前请核实限摩和道路管制。':''):(travel==='motor'?motorNote:'路线由高德在线规划。'))+
    (overview?'':'<button class="retry">重新加载</button>')+'</div>'
  router.querySelector('.close').onclick=()=>router.close()
  router.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{travel=b.dataset.mode;render()})
  const picker=router.querySelector('select')
  if(picker){
   picker.value=String(leg)
   picker.onchange=()=>{leg=Number(picker.value);render()}
  }
  if(!router.open)router.showModal()
  if(overview){
   router.querySelectorAll('[data-leg]').forEach(b=>b.onclick=()=>{leg=Number(b.dataset.leg);render()})
   stopOverview=drawOverview(router.querySelector('canvas'),ds)
  }else{
   const reload=()=>router.querySelector('iframe').src=amap(pair,travel)
   router.querySelector('.retry').onclick=reload
   reload()
  }
 }
 render()
}

// The embedded planner accepts intermediate stops only for driving. Keep all
// other modes intact and fit every point on the same illustrated basemap.
function drawOverview(canvas,ds){
 const ctx=canvas.getContext('2d'),heightPad=40
 const paths=ds.slice(1).map((p,i)=>daicunLines[circuitLeg(ds[i],p)]||[ds[i].xy,p.xy])
 const coords=paths.flat(),xs=coords.map(p=>p[0]),ys=coords.map(p=>p[1])
 const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys)
 const images=new Map(),controls=canvas.nextElementSibling.children
 let z=1,dx=0,dy=0,drag,active=true
 function draw(){
  if(!active)return
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2)
  if(!w||!h)return
  canvas.width=w*dpr;canvas.height=h*dpr
  ctx.scale(dpr,dpr)
  const scale=z*Math.min(2.6,Math.max(60,w-98)/(right-left||1),Math.max(60,h-heightPad*2)/(bottom-top||1))
  const xy=([x,y])=>[(x-(left+right)/2)*scale+w/2-14+dx,(y-(top+bottom)/2)*scale+h/2+dy]
  const layer=(k,x,y,width)=>{
   const [l,t]=xy([x,y]),size=width*scale
   if(l>w||t>h||l+size<0||t+size<0)return
   if(!images.has(k)){
    const img=new Image()
    images.set(k,img);img.onload=draw;img.src=k+'.webp'
   }
   const img=images.get(k)
   if(img.complete&&img.naturalWidth)ctx.drawImage(img,l,t,size,size*img.naturalHeight/img.naturalWidth)
  }
  const base=([n,x,y,m])=>layer(n,x,y,(n===13?6144:4608)*m)
  base(layers[2])
  if(scale>.032)base(layers[1])
  if(scale>.09)for(const [l,t] of zones)layer('zone'+l+'_'+t,(l*2-6827)*1024,(t*2-3371)*1024,6144)
  if(scale>.13)base(layers[0])
  ctx.lineJoin=ctx.lineCap='round'
  paths.forEach(line=>{
   ctx.beginPath()
   line.forEach(p=>ctx.lineTo(...xy(p)))
   ctx.lineWidth=7;ctx.strokeStyle='#fffdf3';ctx.stroke()
   ctx.strokeStyle='#116956';ctx.lineWidth=4
   if(line.length===2)ctx.setLineDash([7,5])
   ctx.stroke();ctx.setLineDash([])
  })
  const boxes=[]
  const order=[0,ds.length-1,...ds.slice(1,-1).map((_,i)=>i+1)]
  for(const i of order){
   const [x,y]=xy(ds[i].xy)
   if(x<0||y<0||x>w||y>h)continue
   const last=i===ds.length-1
   const accent=last?'#a44a2a':'#155f50'
   const n=!i?'起':last?'终':i
   ctx.font='bold 13px "Microsoft YaHei", sans-serif'
   const label=n+' '+ds[i].name.replace('萧山天路·','').slice(0,12)
   const span=ctx.measureText(label).width+18
   let pos=null
   for(const off of [-23,23,-54,54,-85,85,-116,116]){
    const u=lim(x,span/2+4,w-span/2-4),v=y+off
    if(v<15||v>h-17||u+span/2>w-52&&v<132)continue
    if(boxes.every(b=>Math.abs(u-b[0])>(b[2]+span)/2+4||Math.abs(v-b[1])>28)){pos=[u,v,span];break}
   }
   ctx.fillStyle=accent;ctx.strokeStyle=accent;ctx.lineWidth=1.5
   if(pos){
    const [u,v]=pos;boxes.push(pos)
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke()
    ctx.beginPath();ctx.roundRect(u-span/2,v-12,span,24,8);ctx.fill()
    ctx.fillStyle='white';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,u,v)
   }
   ctx.beginPath();ctx.arc(x,y,4,0,2*Math.PI);ctx.fillStyle=accent;ctx.fill();ctx.strokeStyle='white';ctx.stroke()
  }
 }
 function zoomBy(factor){const old=z;z=lim(z*factor,1,32);dx*=z/old;dy*=z/old;draw()}
 controls[0].onclick=()=>zoomBy(1.6);controls[1].onclick=()=>zoomBy(1/1.6)
 controls[2].onclick=()=>{dx=dy=0;z=1;draw()}
 canvas.onpointerdown=e=>{drag=[e.clientX-dx,e.clientY-dy];canvas.setPointerCapture(e.pointerId)}
 canvas.onpointermove=e=>{if(drag){dx=e.clientX-drag[0];dy=e.clientY-drag[1];draw()}}
 canvas.onlostpointercapture=()=>{drag=null}
 const resize=new ResizeObserver(draw);resize.observe(canvas);draw()
 return ()=>{active=false;resize.disconnect();images.forEach(im=>im.onload=null)}
}
const htmlText=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
function slimPoint(p){return {lon:Number(p.lon),lat:Number(p.lat),name:p.name}}
function cleanTrip({origin,stops,travel,title}){
 const items=stops.map(point)
 if(!items.length)throw Error('先添加一个目的地')
 return {title:String(title||'').trim().slice(0,55),origin:point(origin),stops:items,travel:Object.hasOwn(modes,travel)?travel:'car'}
}
function persistTrip(t){
 const {title,origin,stops,travel}=cleanTrip(t)
 return {title,origin:slimPoint(origin),stops:stops.map(slimPoint),travel}
}
function sameTrip(a,b){
 const key=t=>[t.travel,...[t.origin,...t.stops].filter(Boolean).map(p=>Number(p.lon).toFixed(6)+','+Number(p.lat).toFixed(6))].join('|')
 return key(a)===key(b)
}
function currentTrip(){return {origin:start,stops:plan.map(place),travel:mode}}
function defaultTitle(t){return (t.stops.length>1?t.stops[0].name:t.origin.name)+' → '+t.stops.at(-1).name}
let savedTrips=[]
for(let t of [].concat(stored('hushan.saved.routes',[])))try{savedTrips.push(cleanTrip(t))}catch{}
function storeTrips(next){
 try{
 if(user?.logged){savedTrips=next;syncLibrary();return true}
 localStorage.setItem('hushan.saved.routes',JSON.stringify(next.map(persistTrip)))
 savedTrips=next
 return true
 }catch{return false}
}
function saveTrip(data,title){
 const record=cleanTrip({...data,title:title.trim()||defaultTitle(data)})
 return storeTrips([record,...savedTrips.filter(s=>!sameTrip(s,record))])
}
function routeFolder(){
 router.innerHTML='<div class="title"><h2>路线收藏 <span class="tag">'+savedTrips.length+' 条</span></h2>'+closeButton+'</div><div class="book"><p class="note">'+privateNote()+'载入后可调整行程，收藏原件会保留。</p>'+
 (savedTrips.length?savedTrips.map((t,i)=>'<article class="savedRoute"><div class="flex"><strong>'+htmlText(t.title||defaultTitle(t))+'</strong><span class="tag">'+modes[t.travel]+' · '+t.stops.length+' 站</span></div><p>'+[t.origin,...t.stops].map(p=>htmlText(p.name)).join(' → ')+'</p><div class="bookButtons"><button data-use="'+i+'" class="btn small primary">载入路线</button><button data-look="'+i+'" class="text">看高德路线</button><button data-rename="'+i+'" class="text">改名</button><button data-delete="'+i+'" aria-label="删除收藏 '+htmlText(t.title)+'">'+icon('trash-2')+'</button></div></article>').join(''):'<div class="empty">'+icon('bookmark')+'<p>还没有收藏的路线。<br>规划行程或导入高德路线后即可收藏。</p></div>')+'</div>'
 router.querySelector('.close').onclick=()=>router.close()
 if(!router.open)router.showModal()
 $$('[data-use]').forEach(b=>b.onclick=()=>{
 const t=savedTrips[+b.dataset.use]
 if(plan.length&&!sameTrip(t,currentTrip())&&!confirm('用这条收藏替换当前行程？未收藏的改动将丢失。'))return
 router.close();loadPlan(t);toast('已载入收藏路线')
 })
 $$('[data-look]').forEach(b=>b.onclick=()=>{let t=savedTrips[+b.dataset.look];routeDialog([t.origin,...t.stops],t.travel)})
 $$('[data-rename]').forEach(b=>b.onclick=()=>editSaved(savedTrips[+b.dataset.rename],true))
 $$('[data-delete]').forEach(b=>b.onclick=()=>{
 let t=savedTrips[+b.dataset.delete]
 if(!confirm('从收藏中删除「'+t.title+'」？当前行程不受影响。'))return
 if(storeTrips(savedTrips.filter(a=>a!==t))){panel('plan');routeFolder()}else router.querySelector('.note').textContent='保存失败，请检查浏览器存储空间。'
 })
}
function editSaved(t,fromBook=false){
 let old=savedTrips.find(s=>sameTrip(s,t))
 router.innerHTML='<div class="title"><h2>'+(old?'编辑路线收藏':'收藏路线')+'</h2>'+closeButton+'</div><form><label for="tripName">路线名称</label><input required maxlength="55" id="tripName"><p class="note">'+modes[t.travel]+' · '+[t.origin,...t.stops].map(p=>htmlText(p.name)).join(' → ')+'</p><p role="status"></p><button class="btn primary">'+(old?'保存修改':'确认收藏')+'</button></form>'
 const field=$('#tripName')
 field.value=(old?.title||defaultTitle(t)).slice(0,55)
 router.querySelector('.close').onclick=()=>fromBook?routeFolder():router.close()
 router.querySelector('form').onsubmit=e=>{
 e.preventDefault()
 if(!saveTrip(t,field.value)){router.querySelector('[role=status]').textContent='保存失败，请检查浏览器存储空间。';return}
 panel('plan')
 if(fromBook)routeFolder();else{router.close();toast('已保存到「路线收藏」')}
 }
 if(!router.open)router.showModal()
 field.select()
}
function parseTrip(text){
 const raw=text.replaceAll('&amp;','&').trim()
 const full=raw.match(/https?:\/\/[^\s<>"'，。]+/i)?.[0]
 if(!full)throw Error('请粘贴完整的高德路线网址或嵌入代码。')
 const url=new URL(full)
 if(!['www.amap.com','uri.amap.com','amap.com','ditu.amap.com'].includes(url.hostname)||!/^\/(ssr\/embed\/dir|navigation|ssr\/dir|dir)\/?$/.test(url.pathname))throw Error('仅支持带坐标的高德路线链接。短链接请打开后复制完整网址。')
 const q=url.searchParams
 if(q.get('coordinate')?.toLowerCase()==='wgs84')throw Error('请使用高德坐标系的链接。')
 function from(raw,fallback){
 const [x,y,...parts]=(raw||'').split(',')
 return point({lon:Number(x),lat:Number(y),name:parts.join('')||fallback})
 }
 function field(key,prefix){
 if(q.has(key))return q.get(key)
 if(q.has(key+'[lnglat]'))return q.get(key+'[lnglat]')+','+(q.get(key+'[name]')||'')
 if(q.has(prefix+'lon'))return [q.get(prefix+'lon'),q.get(prefix+'lat'),q.get(prefix+'name')].join(',')
 return ''
 }
 const a=field('from','s'),b=field('to','d')
 if(!b)throw Error('没有找到终点坐标，请复制含经纬度的高德导航或嵌入路线链接。')
 let origin=a&&!/^,,/.test(a)?from(a,'出发点'):basePoint()
 if(!origin)throw Error('此链接未包含出发地，请先在收藏中设置默认起点。')
 let stops=q.getAll('via').flatMap(v=>v.split(';')).filter(Boolean).map((s,i)=>from(s,'途经点'+(i+1)))
 stops.push(from(b,'目的地'))
 if(stops.length>100)throw Error('一次最多导入 100 站')
 let travel=q.get('type')||q.get('mode')
 return {origin,stops,travel:Object.hasOwn(modes,travel)?travel:'car'}
}
function loadPlan({origin,stops,travel}){
 let names=[],points=[]
 for(let s of stops){
 let p=places.find(p=>nearby(p,s)<.0001&&point(p).name===s.name)||stopAlias(s)
 if(p&&!names.includes(p.name)){names.push(p.name);continue}
 let name=s.name,n=2
 while(places.some(d=>d.name===name)||names.includes(name))name=s.name.slice(0,26)+'（'+n+++'）'
 points.push({...s,name});names.push(name)
 }
 start=origin;custom=points;plan.splice(0,plan.length,...names);mode=travel;save();panel('plan')
}

function importDialog(){
 router.innerHTML='<div class="title"><h2>导入高德路线</h2>'+closeButton+'</div><form><label for="link">高德完整路线链接或嵌入代码</label><textarea id="link" required maxlength="12000" placeholder="https://uri.amap.com/navigation?…"></textarea><p class="note">支持带经纬度的杭州周边行程。可在高德网页版分享路线时复制嵌入代码。短链接和账号内收藏暂不能直接读取。</p><p role="status"></p><section id="saveOptions" hidden><label for="importTitle">收藏名称</label><input id="importTitle" maxlength="55"><p class="note">保存出行方式、起终点和途经点。实际走法由高德重新规划。</p></section><div class="importButtons"><button id="onlySave" type="button" class="btn" hidden>仅收藏</button><button class="btn primary" type="submit">预览路线</button></div><button type="button" class="text" id="noSave" hidden>仅导入，不收藏</button></form>'
 router.querySelector('.close').onclick=()=>router.close()
 const field=$('#link'),status=router.querySelector('[role=status]'),button=router.querySelector('[type=submit]')
 let pending
 field.oninput=()=>{pending=null;status.textContent='';button.textContent='预览路线';$('#saveOptions').hidden=$('#onlySave').hidden=$('#noSave').hidden=true}
 function finish(keep,load){
 if(load&&plan.length&&!sameTrip(pending,currentTrip())&&!confirm('替换当前行程？未收藏的改动将丢失。'))return
 if(keep&&!saveTrip(pending,$('#importTitle').value)){status.textContent='无法保存收藏，请检查浏览器存储空间。';return}
 router.close()
 if(load)loadPlan(pending);else panel('plan')
 toast(keep?(load?'已导入并收藏路线':'已收藏，当前行程保持不变'):'已导入「我的路线」')
 }
 $('#onlySave').onclick=()=>finish(true,false)
 $('#noSave').onclick=()=>finish(false,true)
 router.querySelector('form').onsubmit=e=>{
 e.preventDefault()
 if(pending)return finish(true,true)
 try{
 pending=parseTrip(field.value)
 status.textContent=modes[pending.travel]+' · '+[pending.origin,...pending.stops].map(d=>d.name).join(' → ')
 $('#importTitle').value=(savedTrips.find(t=>sameTrip(t,pending))?.title||defaultTitle(pending)).slice(0,55)
 $('#saveOptions').hidden=$('#onlySave').hidden=$('#noSave').hidden=false
 button.textContent='导入并收藏'
 button.scrollIntoView({block:'nearest'})
 }catch(err){pending=null;status.textContent=err instanceof TypeError?'未识别链接，请粘贴完整的高德路线网址。':err.message}
 }
 router.showModal()
}
function renderRoutes(pts,occupied){
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round'
 const circuit=fullCircuit(pts)
 for(let j=1;j<pts.length;j++){
  const a=pts[j-1],b=pts[j],k=circuitLeg(a,b)
  if(circuit&&pts.length===7&&view==='rides'&&j===1)continue
  ctx.beginPath()
  for(const xy of daicunLines[k]||[a.xy,b.xy])ctx.lineTo(...pos(xy))
  if(k>=0){ctx.lineWidth=8;ctx.strokeStyle='#fffdf2';ctx.stroke()}
  ctx.lineWidth=k>=0?4.5:3;ctx.strokeStyle='#167462'
  ctx.setLineDash(k<0?[7,6]:[]);ctx.stroke();ctx.setLineDash([])
 }
 pts.forEach((d,i)=>{
 if(circuit&&pts.length===7&&view==='rides'&&!i)return
 let [x,y]=pos(d.xy)
 let label=(circuit&&pts.length===6?(i+1)+' ':i?i+' ':'起 · ')+(d.name.length>13?d.name.slice(0,12)+'…':d.name)
 ctx.font='bold 13px "Microsoft YaHei",sans-serif'
 let edge=circuit&&!mobile()?W-aside.offsetWidth-32:W
 let w=ctx.measureText(label).width+18,xx=lim(x,w/2+5,edge-w/2-5),top=y-24
 if(x<0||x>W||y<0||y>H)return
 let avail=H-(mobile()?aside.offsetHeight:0)
 top=lim(top,17,avail-17)
 let possible=[]
 for(let j=0;j<Math.ceil(avail/32);j++)for(let sign of [-1,1]){
 let v=top+sign*j*32
 if(v>14&&v<avail-14&&!occupied.some(a=>Math.abs(a[0]-xx)<(a[2]+w)/2&&Math.abs(a[1]-v)<30))possible.push(v)
 }
 if(possible.length)top=possible[0]
 ctx.strokeStyle='#805635';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(xx,top);ctx.stroke()
 ctx.fillStyle=circuit?'#185e4f':i?'#87482f':'#185e4f'
 ctx.beginPath();ctx.arc(x,y,5,0,7);ctx.fill();ctx.beginPath();ctx.roundRect(xx-w/2,top-13,w,26,9);ctx.fill()
 ctx.fillStyle='white';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,xx,top)
 occupied.push([xx,top,w,30])
 })
 ctx.restore()
}


let boardArea='萧山区',boardKind='spot'
const boardRows=(area,kind)=>places.filter(p=>p.area===area&&p.rankings?.some(a=>a.kind===kind)).sort((a,b)=>a.rankings.find(x=>x.kind===kind).slot-b.rankings.find(x=>x.kind===kind).slot)
function openBoard(area=boardArea,kind=boardKind){
 boardArea=area||'萧山区';boardKind=kind
 if(!boardRows(boardArea,kind).length)boardKind='food'
 if(activeArea)unsetArea()
 panel('board')
}
function formatSource(a){
 return a.title+(a.url.includes('ranks.amap.com')?' · 第 '+a.rank+' 名':'')
}
function sourceLinks(p){
 if(!p.rankings?.length)return ''
 const seen=new Set()
 return '<div class="rankLinks">'+p.rankings.filter(a=>!seen.has(a.url)&&seen.add(a.url)).map(a=>'<a class="sourceLink" target="_blank" rel="noopener noreferrer" href="'+a.url+'">'+formatSource(a)+' ↗</a>').join('')+(p.fromRank?'<a class="sourceLink" target="_blank" rel="noopener noreferrer" href="'+p.source+'">高德地点详情 ↗</a>':'')+'</div>'
}
function boardPanel(){
 remember();selected=null;view='board';tabBefore=''
 let arr=boardRows(boardArea,boardKind)
 let food=boardKind!=='spot'
 let msg=boardKind==='food'?'先收录高德杭州美食状元榜和甄选美食，余位按江浙菜游客榜补齐。各榜独立，列表按来源分组。':boardArea==='西湖区'?'选自高德杭州 2025 状元榜，按页面顺序展示。':'按高德「'+boardArea+(food?'江浙菜':'景点')+'」游客榜的原始名次排列。'
 let html='<div class="title"><h2>高德分区榜</h2>'+closeButton+'</div><div class="boardTop"><div class="flex"><select aria-label="榜单区域">'+regions.map(r=>'<option '+(r.name===boardArea?'selected':'')+'>'+r.name+'</option>').join('')+'</select><span>'+arr.length+(food?' 家美食':' 处景点')+'</span></div><div class="modes">'+Object.entries({spot:'景点',food:'美食',local:'江浙菜'}).filter(([k])=>k!=='local'||boardArea!=='西湖区').map(([k,n])=>'<button data-board="'+k+'" class="'+(k===boardKind?'chosen':'')+'">'+n+'</button>').join('')+'</div><p class="note">'+msg+'</p></div>'
 html+='<div class="scroll rows">'
 let last=''
 arr.forEach(d=>{
 let ref=d.rankings.find(x=>x.kind===boardKind)
 if(last!==ref.url){last=ref.url;html+='<div class="subheading"><b>'+ref.title+'</b><a href="'+ref.url+'" target="_blank" rel="noopener noreferrer">查看原榜 ↗</a></div>'}
 html+='<div class="rankRow">'+(ref.url.includes('ranks.amap.com')?'<em>'+ref.rank+'</em>':'')+row(d,ref.name)+'</div>'
 })
 aside.innerHTML=html+'</div>';sync()
 $('aside .close').onclick=back
 $('.boardTop select').onchange=e=>openBoard(e.target.value,boardKind)
 $$('[data-board]').forEach(b=>b.onclick=()=>openBoard(boardArea,b.dataset.board))
 fit(arr)
}
$('#rankOpen').onclick=()=>openBoard(activeArea?.name||boardArea,'spot')

function stopLink(s){
 const p=stopPlace(s)
 return p?'<button class="stopLink" data-id="'+p.id+'">'+s.name+icon('chevron-right')+'</button>':s.name
}
function tourLinks(d){
 const tours=toursFor(d)
 if(!tours.length)return ''
 return '<button class="showStop" type="button">'+icon('map-pin')+'在总地图查看</button>'+tours.map(({ride,index,number})=>
  '<button class="tourLink" data-tour="'+index+'">'+icon('motorbike')+'<span>'+ride.name+' · 第 '+number+' 站</span>'+icon('chevron-right')+'</button>'+
  (ride.alert?'<p class="alert">'+ride.alert+'</p>':'')
 ).join('')
}
function rideGuide(r){
 const steps=r.stops.map((s,i)=>{
  const leg=r.legs[i]
  return '<li><b>'+(i+1)+'</b><div>'+stopLink(s)+(leg?'<small>'+icon('motorbike')+legLabel(leg)+'</small>':'')+'</div></li>'
 }).join('')
 return '<section class="dayRide"><h3>'+r.name+'<span>摩托驾驶 · 6 站</span></h3><div class="approach">'+icon('motorbike')+(basePoint()?'从默认起点前往青山村':'从青山村出发')+' · 一日游</div><ol>'+steps+'</ol></section>'
}
function rideAlbum(r){
 const a=r.album
 const button=i=>'<button type="button" data-ride-photo="'+i+'" aria-label="查看第'+(i+1)+'张，'+a.captions[i]+'"><img src="'+rideImage(r,i)+'" alt="'+a.captions[i]+'" '+(i?'loading="lazy"':'')+'>'+(i?'':'<span>'+icon('expand')+'共 '+a.captions.length+' 张</span>')+'</button>'
 return '<section class="rideAlbum" aria-label="骑行相册">'+button(0)+'<div class="rideRail">'+a.captions.map((_,i)=>i?button(i):'').join('')+'</div><div class="rideCredit"><b>冬日骑行</b><a target="_blank" rel="noopener noreferrer" href="'+a.url+'">摄影 · '+a.author+'　小红书原帖 ↗</a></div></section>'
}
const rideImage=(r,i)=>'photo/'+r.slug+'/'+String(i+1).padStart(2,'0')+'.webp'
function openRidePhoto(i){
 const r=rides[rideIndex],a=r.album
 photos=a.captions.map((caption,n)=>({img:rideImage(r,n),caption,author:a.author,url:a.url,ride:r.name}))
 idx=i
 viewer.showModal()
 gallery()
}
function panel(t){
 if(t==='board')return boardPanel()
 if(t==='home')return home()
 if(t==='food'&&activeArea){foodArea=activeArea.name;foodKind=0}
 if(t!=='list'&&activeArea)unsetArea()
 remember();selected=null;view=t;tabBefore='';sync()
 let arr=t==='plan'?plan.map(place):t==='wish'?shelves[foot].map(place):t==='food'?foodList():t==='rides'?rides:attractions.filter(p=>(!filter||p.cat===filter)&&(!activeArea||p.area===activeArea.name))
 let title=({plan:'我的路线',wish:'我的足迹',rides:'周末摩旅',food:'寻味杭州'})[t]||((activeArea?.name||'')+cats[filter])
 let html='<div class="title"><h2>'+title+' <span class="tag">'+(arr.length+Number(t==='wish'&&foot==='wish'&&!!privateBase))+({rides:' 条',food:' 家'}[t]||' 处')+'</span></h2>'+closeButton+'</div><div class="scroll rows">'
 let actions=''
 if(t==='list'||t==='food')html+='<button class="goBoard" id="fromList">'+icon('trophy')+'高德分区榜 · '+(t==='food'?'美食':'景点')+icon('chevron-right')+'</button>'
 if(t==='rides'){
 let r=rides[rideIndex]
 html+='<div class="rideChoices">'+rides.map((r,i)=>'<button data-tour="'+i+'" aria-pressed="'+(i===rideIndex)+'">'+(r.short||r.name.split(' · ')[0])+'</button>').join('')+'</div>'
 html+=baseControl()
 html+=r.trace?rideGuide(r):'<div class="rideIntro"><small>'+icon('motorbike')+'摩托驾驶 · '+r.area+'</small><h3>'+r.name+'</h3>'+r.description+'</div>'
 if(r.alert)html+='<p class="alert">'+r.alert+'</p>'
 if(!r.trace)html+='<div class="stops">'+ridePoints().map((p,i)=>'<div><em>'+(i||'起')+'</em>'+stopLink(p)+'</div>').join('')+'</div>'
 html+='<div class="tip">'+r.tip+'</div>'
 if(r.album)html+=rideAlbum(r)
 html+='<p class="note">'+(r.trace?'地图为手绘示意，高德将重新规划。':'地图虚线仅表示顺序。')+motorNote+'</p><a class="sourceLink" target="_blank" rel="noopener noreferrer" href="https://zfgb.hangzhou.gov.cn/10/105220253/t121220253054/519491.shtml">查看杭州市政府通行管理通告</a><a class="redLink" target="_blank" rel="noopener noreferrer" href="https://www.xiaohongshu.com/search_result?keyword='+encodeURIComponent('杭州摩旅 '+r.name.replace(' · ',' '))+'">'+icon('search')+'去小红书查近期路况</a>'
 if(r.sources.length)html+='<p class="note">资料来源</p>'+r.sources.map(s=>'<a class="sourceLink" target="_blank" rel="noopener noreferrer" href="'+s.url+'">'+s.title+'</a>').join('')
 if(!r.alert)actions='<button class="btn" id="useRide">设为我的路线</button><button class="btn primary" id="routeNow">'+icon('motorbike')+'站内看路线</button>'
 }else if(t==='plan'){
 html+='<div class="origin">'+icon('flag')+'<span>出发地<b>'+htmlText(start?.name||'未选择')+'</b></span><button class="text" id="changeOrigin">更换</button><button id="importTrip" class="text">'+icon('link')+'导入高德路线</button></div>'
 html+='<div class="bookButtons shelfBar"><button class="btn small" id="openFolder">'+icon('bookmark')+'路线收藏 · '+savedTrips.length+'</button>'+(arr.length?'<button class="btn small" id="saveCurrent">'+icon('heart')+(savedTrips.some(t=>sameTrip(t,currentTrip()))?'已收藏':'收藏当前路线')+'</button>':'')+'</div>'
 html+=baseControl()
 if(arr.length){
 html+=modeButtons(mode)
 html+=arr.map((p,i)=>'<div class="planrow"><em>'+(i+1)+'</em>'+(p.custom?'<div class="row"><b>'+p.name+'</b></div>':row(p))+'<button aria-label="上移'+p.name+'" data-move="-1" '+(!i?'disabled':'')+'>'+icon('chevron-up')+'</button><button aria-label="下移'+p.name+'" data-move="1" '+(i===arr.length-1?'disabled':'')+'>'+icon('chevron-down')+'</button><button aria-label="移除'+p.name+'" data-move="0">'+icon('trash-2')+'</button></div>').join('')
 html+='<p class="note">虚线只表示站点顺序。'+(mode==='motor'?motorNote:'点击「站内看路线」查看高德实时规划。')+'</p>'
 actions='<button class="btn browse">'+icon('plus')+'添加地点</button><button id="routeNow" class="btn primary">'+icon('navigation')+'站内看路线</button>'
 }
 }else if(t==='wish'){
 html+='<div class="modes shelves">'+Object.entries(shelves).map(([k,a])=>'<button class="'+(foot===k?'chosen':'')+'" data-foot="'+k+'">'+shelfNames[k]+' '+(a.length+Number(k==='wish'&&!!privateBase))+'</button>').join('')+'</div><p class="note">'+privateNote()+'</p>'
 if(foot==='wish'){
  html+=baseControl()
  if(privateBase)html+='<div class="privateBase">'+icon('flag')+htmlText(privateBase.name)+'<small>仅自己可见</small><button class="text" id="removeBase">移除</button></div>'
 }
 }else if(t==='food'){
 html+='<div class="modes foodKinds">'+foodKinds.map((n,i)=>'<button class="'+(foodKind===i?'chosen':'')+'" data-kind="'+i+'">'+n+'</button>').join('')+'</div><div class="flex foodSelector"><select aria-label="美食区域"><option value="">全杭州</option>'+Array.from(new Set(restaurants.map(p=>p.area))).map(n=>'<option '+(foodArea===n?'selected':'')+'>'+n+'</option>').join('')+'</select><small>'+(start?'按距出发地的直线距离排序':'可在收藏中设置起点')+'</small></div>'
 }
 if(!arr.length&&!(t==='wish'&&foot==='wish'&&privateBase))html+='<div class="empty">'+icon(t==='plan'?'route':t==='food'?'utensils':'bookmark')+'<p>'+({plan:'添加景点、美食或导入高德路线，<br>开始规划你的杭州之行。',wish:foot==='wish'?'点照片上的爱心即可收藏。':'在地点详情里标记「'+shelfNames[foot]+'」，就能在这里看到。',food:'当前筛选下暂无店铺。'}[t]||'本区暂无此类景点。')+'</p><button class="btn browse">'+(t==='food'?'查看全部美食':'浏览景点')+'</button></div>'
 else if(!['plan','rides'].includes(t))html+=arr.map(row).join('')
 aside.innerHTML=html+'</div>'+(actions?'<div class="actions">'+actions+'</div>':'')
 if($('.browse'))$('.browse').onclick=()=>{if(t==='food'){foodKind=0;foodArea='';return panel('food')}category(0);panel('list')}
 $('aside .close').onclick=back
 $$('[data-foot]').forEach(b=>b.onclick=()=>{foot=b.dataset.foot;panel('wish')})
 $$('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;save();panel('plan')})
 $$('[data-kind]').forEach(b=>b.onclick=()=>{foodKind=+b.dataset.kind;panel('food')})
 if($('.foodSelector select'))$('.foodSelector select').onchange=e=>{foodArea=e.target.value;panel('food')}
 if($('#baseSelect'))$('#baseSelect').onchange=e=>chooseBase(e.target.value)
 if($('#changeOrigin'))$('#changeOrigin').onclick=()=>selectStart(()=>{})
 if($('#removeBase'))$('#removeBase').onclick=()=>{
  if(!confirm('从私人收藏中移除常用地点？'))return
  if(start&&matchesStop(start,privateBase))start=null
  privateBase=null
  if(baseKey==='@private')baseKey=''
  save();panel('wish')
 }
 if($('#importTrip'))$('#importTrip').onclick=importDialog
 if($('#saveCurrent'))$('#saveCurrent').onclick=()=>start?editSaved(currentTrip()):selectStart(()=>editSaved(currentTrip()))
 if($('#openFolder'))$('#openFolder').onclick=routeFolder
 if($('#fromList'))$('#fromList').onclick=()=>openBoard((t==='food'?foodArea:activeArea?.name)||boardArea,t==='food'?'food':'spot')
 $$('[data-ride-photo]').forEach(b=>b.onclick=()=>openRidePhoto(+b.dataset.ridePhoto))
 if($('#routeNow'))$('#routeNow').onclick=()=>!ready?toast('正在读取起点，请稍候'):t==='rides'?routeDialog(ridePoints(),'motor'):routeDialog([start,...plan.map(place)],mode)
 if($('#useRide'))$('#useRide').onclick=()=>{
 if(!ready)return toast('正在读取起点，请稍候')
 if(plan.length&&!confirm('用这条摩旅路线替换现有行程？'))return
 const [origin,...stops]=ridePoints();loadPlan({origin,stops,travel:'motor'})
 }
 $$('.planrow').forEach((item,i)=>item.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>{
 let scroll=$('.rows').scrollTop,off=+b.dataset.move
 if(off)plan.splice(i+off,0,plan.splice(i,1)[0]);else plan.splice(i,1)
 save();panel('plan');$('.rows').scrollTop=scroll
 }))
 if(['plan','rides'].includes(t))fit(routeView())
 else if(t==='food'&&!foodArea&&arr.length>5)fit(arr.slice(0,8))
 else if(t!=='list'&&arr.length)fit(arr)
 else if(historyMap)fly(...historyMap)
}
document.addEventListener('click',e=>{
 let b=e.target.closest('[data-tour]')
 if(b){endSearch();rideIndex=+b.dataset.tour;panel('rides')}
})

$('#list').onclick=()=>panel('list')
$$('nav button').forEach(b=>b.onclick=()=>view===b.dataset.tab?closePanel():panel(b.dataset.tab))
let photos=[],urls=[]
function updateDetail(){
 if(!selected)return
 let d=selected
 $$('[data-mark]').forEach(b=>{let on=shelves[b.dataset.mark].includes(d.name);b.classList.toggle('chosen',on);b.setAttribute('aria-pressed',on)})
 $('.heart').classList.toggle('saved',wish.includes(d.name))
 $('.heart').setAttribute('aria-pressed',wish.includes(d.name))
 $('#add').innerHTML=plan.includes(d.name)?icon('check')+'已加入路线':icon('plus')+'加入路线'
}
async function detail(d){
 if(activeArea&&activeArea.name!==d.area){unsetArea();category(0)}hideMenu()
 remember();if(view!=='detail')tabBefore=view
 selected=d;view='detail';idx=0;sync()
 aside.animate?.([{transform:'translateX(105%)'},{transform:'translateX(0)'}],{duration:matchMedia('(prefers-reduced-motion:reduce)').matches?0:330,easing:'cubic-bezier(.22,.8,.25,1)'})

 let food=d.cat===5
 aside.innerHTML='<div class="scroll"><div class="cover"></div><div class="details"><div class="flex"><h1>'+d.name+'</h1><span class="tag">'+(food?foodKinds[d.kind]:categoryLabel(d))+'</span></div><div class="meta">'+icon('map-pin')+'<button class="districtLink" data-area="'+regions.findIndex(r=>r.name===d.area)+'">'+d.area+'</button> · '+d.addr+'</div><div class="modes marks"><button data-mark="want">'+icon('bookmark')+'待去</button><button data-mark="visited">'+icon('circle-check')+'已去过</button></div>'+(food?'<strong class="dish">'+(d.fromRank&&!d.specific?'餐饮类型':'推荐尝尝')+'　'+d.dish+'</strong>':'')+tourLinks(d)+sourceLinks(d)+'<p>'+d.desc+'</p><div class="tip"><h3>'+icon(food?'utensils':'camera')+(food?'点单提示':'拍照机位')+'</h3>'+d.tip+'</div><div class="flex"><b>'+(food?'美食':'景点')+'相册</b><button id="choose" class="btn small">'+icon('image-plus')+'上传照片</button></div><div class="strip"></div><div class="note">点击照片查看全图。登录后可以署名发布，所有访客均可查看。</div></div></div><div class="actions"><button id="add" class="btn"></button><button class="btn primary" id="singleRoute">'+icon('navigation')+'高德路线</button></div>'
 const showStop=$('.showStop')
 if(showStop)showStop.onclick=()=>{
  closePanel(false);unsetArea();category(0)
  cleared=true;showFeature()
  fly(...d.xy,Math.max(zoom,.65))
 }
 const routeButton=$('#singleRoute')
 if(d.name==='太子尖驿站'&&toursFor(d).some(t=>t.ride.alert)){
  routeButton.disabled=true;routeButton.textContent='暂停游览'
 }else routeButton.onclick=()=>routeDialog([start,d],tabBefore==='rides'?'motor':mode)
 $$('[data-mark]').forEach(b=>b.onclick=()=>{
 let k=b.dataset.mark,other=k==='want'?visited:want
 if(other.includes(d.name))other.splice(other.indexOf(d.name),1)
 let added=toggle(shelves[k],d)
 if(added){foot=k;try{localStorage.setItem('foot',foot)}catch{}}
 toast(added?'已标记为「'+shelfNames[k]+'」':'已取消标记')
 updateDetail()
 })

 $('#add').onclick=()=>{let added=toggle(plan,d);toast(added?'已加入「我的路线」':'已从路线移除');updateDetail()}
 $('#choose').onclick=()=>uploadDialog(d)
 photos=d.photos.map(p=>({...p,img:'photo/'+p.file}))
 gallery();focus(d)
 await extras(d)
}
function swipe(el){
 let x,y
 el.ontouchstart=e=>{if(e.touches.length!==1){x=undefined;return}x=e.touches[0].clientX;y=e.touches[0].clientY}
 el.ontouchend=e=>{if($('.photoBox.large')||e.touches.length)return;let dx=e.changedTouches[0].clientX-x,dy=e.changedTouches[0].clientY-y;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.5)shiftPhoto(dx<0?1:-1)}
}
function gallery(){
 let p=photos[idx],d=selected
 if(!p||(!p.ride&&!d))return
 if(!p.ride){
 $('.cover').innerHTML='<button class="zoom" aria-label="放大照片"><img src="'+p.img+'" alt="'+(p.caption||d.name)+'"></button>'+closeDark+'<button class="darkround heart" aria-label="收藏景点">'+icon('heart')+'</button><button class="pager">'+icon('expand')+(idx+1)+' / '+photos.length+'</button>'+(photos.length>1?arrows:'')
 if(p.caption)$('.cover').insertAdjacentHTML('beforeend','<span class="caption">'+p.caption+'</span>')
 $('.cover .close').onclick=back
 $('.heart').onclick=()=>{let added=toggle(wish,d);toast(added?'已收藏'+d.name:'已取消收藏');updateDetail()}
 $('.zoom').onclick=$('.pager').onclick=()=>{viewer.showModal();gallery()}
 $('.strip').innerHTML=photos.map((a,i)=>'<button class="'+(i===idx?'active':'')+'" aria-label="第'+(i+1)+'张照片"><img src="'+a.img+'" alt="">'+(a.cloud?'<span>'+a.author+'</span>':a.key?'<span>本机</span>':'')+'</button>').join('')
 $$('.strip button').forEach((b,i)=>b.onclick=()=>{idx=i;viewer.showModal();gallery()})
 }
 if(viewer.open){
 viewer.innerHTML='<img alt="'+(p.caption||d.name)+'" src="'+p.img+'">'+closeDark+(photos.length>1?arrows:'')+'<footer>'+(p.ride||d.name)+'　'+(idx+1)+' / '+photos.length+'<br>'+(p.caption?p.caption+'<br>':'')+(p.ride||p.albumPhoto?'<a href="'+p.url+'" target="_blank" rel="noopener noreferrer">摄影 · '+p.author+'　查看小红书原帖 ↗</a>':p.cloud?(p.mine?'<button id="removeShared">'+icon('trash-2')+'删除照片</button>':'公开相册'):p.illustrated?'手绘插画':p.key?'我的上传 <button id="remove">'+icon('trash-2')+'删除照片</button>':'<a href="'+p.url+'" target="_blank" rel="noopener">'+p.author+'</a> · <a href="'+p.licenseUrl+'" target="_blank" rel="noopener">'+p.license+'</a><br>图片经缩放或裁切，沿用原许可')+'</footer>'
 viewer.insertAdjacentHTML('beforeend','<button class="darkround magnify" aria-label="放大或还原">'+icon('zoom-in')+'</button>')
 const photo=$('#viewer img'),box=document.createElement('div');box.className='photoBox';photo.before(box);box.append(photo)
 $('.magnify').onclick=photo.ondblclick=()=>{let big=box.classList.toggle('large');$('.magnify').innerHTML=icon(big?'zoom-out':'zoom-in');box.scrollTo((box.scrollWidth-box.clientWidth)/2,(box.scrollHeight-box.clientHeight)/2)}
 $('#viewer .close').onclick=()=>viewer.close()
 if(p.mine)$('#removeShared').onclick=async()=>{
 if(!confirm('从公开相册中删除这张照片？所有访客将无法再看到。'))return
 try{await api('?image='+p.cloud,'DELETE');idx=0;viewer.close();await extras(d);toast('已删除公开照片')}
 catch(e){viewer.close();toast(e.message)}
 }
 if(p.key)$('#remove').onclick=async()=>{if(!confirm('从本浏览器删除这张照片？'))return;try{await transact('delete',p.key);idx=0;await extras(d)}catch{toast('删除失败，请重试')}}
 swipe(viewer)
 }
 $$('.prev').forEach(b=>b.onclick=()=>shiftPhoto(-1));$$('.next').forEach(b=>b.onclick=()=>shiftPhoto(1))
 if(!p.ride){swipe($('.cover'));updateDetail()}
}
function shiftPhoto(i){idx=(idx+i+photos.length)%photos.length;gallery()}
function transact(method,value){
 return new Promise((resolve,reject)=>{
 let req=indexedDB.open('hushan-albums',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('images',{keyPath:'key',autoIncrement:true}).createIndex('spot','name')
 req.onerror=()=>reject(req.error)
 req.onsuccess=()=>{
 let db=req.result,tx=db.transaction('images',method==='get'?'readonly':'readwrite'),s=tx.objectStore('images')
 let r=method==='get'?s.index('spot').getAll(value):s[method](value)
 tx.oncomplete=()=>{db.close();resolve(r.result)};tx.onabort=()=>{db.close();reject(tx.error)}
 }
 })
}

const accountButton=$('#accountButton'),accountBox=$('#accountBox'),cloudAPI=mapService+'/api/cloud'
let lastSynced='',user=null,ready=false,sending=false,dirty=false,saveError='',previewUrls=[]
const guestData=()=>({wish:read('wish'),visited:read('visited'),want:read('want'),trips:stored('hushan.saved.routes',[])})
function library(){return {wish:[...wish],visited:[...visited],want:[...want],baseKey,keepPrivate:!!privateBase,trips:savedTrips.map(persistTrip)}}
function applyLibrary(data,merge=false){
 if(!merge){wish.length=want.length=visited.length=0;savedTrips=[];privateBase=user.privateBase?point(user.privateBase):null;baseKey=data.baseKey||''}
 for(let name of data.wish||[])if(place(name)&&!wish.includes(name))wish.push(name)
 if(!merge)start=basePoint()
 for(let k of ['visited','want'])for(let name of data[k]||[])if(place(name)&&!visited.includes(name)&&!want.includes(name))shelves[k].push(name)
 for(let s of data.trips||[])try{
 let t=cleanTrip(s)
 if(privateBase&&matchesStop(t.origin,privateBase)){
  if(t.title===defaultTitle(t))t.title=''
  t.origin=privateBase
 }
 if(!savedTrips.some(a=>sameTrip(a,t)))savedTrips.push(t)
 }catch{}
}
async function api(query='',method='GET',data){
 const headers={},init={method,headers,cache:'no-store',credentials:'include',redirect:'error'}
 if(method!=='GET'){
  headers['X-Hushan']='map';headers['X-Account']=encodeURIComponent(user.owner)
  if(data instanceof Blob){headers['Content-Type']='image/jpeg';init.body=data}
  else if(data){headers['Content-Type']='application/json';init.body=JSON.stringify(data)}
  init.keepalive=data instanceof Blob?false:(init.body?.length||0)<14000
 }
 if(method==='GET'&&typeof AbortSignal.timeout==='function')init.signal=AbortSignal.timeout(10000)
 let res=await fetch(cloudAPI+query,init)
 let result=await res.json().catch(()=>null)
 if(!res.ok||!result)throw Error(result?.error||'连接失败，请稍后重试')
 return result
}
function paintAccount(){
 const label=!ready?'连接中':user?.logged?(saveError?'未同步':sending?'同步中':user.nickname||'我的账号'):'登录'
 accountButton.querySelector('span').textContent=label
 accountButton.classList.toggle('member',!!user?.logged)
 accountButton.title=user?.logged?'管理账号与个人收藏':'登录后可同步收藏、发布照片'
 accountButton.classList.toggle('warn',!!saveError)
 if($('#saveHint'))$('#saveHint').textContent=saveError|| (sending?'正在同步…':'收藏与足迹已同步')
}
async function syncLibrary(){
 if(!user?.logged)return
 if(!dirty&&!sending&&JSON.stringify(library())===lastSynced)return
 dirty=true
 if(sending)return
 sending=true;saveError='';paintAccount()
 try{
 while(dirty){
 dirty=false
 const snapshot=library()
 const response=await api('','POST',{library:snapshot,revision:user.revision})
 lastSynced=JSON.stringify(snapshot)
 user.revision=response.revision
 }
 }catch(e){saveError=e.message;dirty=true;toast('收藏尚未同步，请在账号里查看详情')}
 finally{sending=false;paintAccount()}
}
function privateNote(){return user?.logged?'仅自己可见，登录同一账号可同步。':'保存在本机，登录后可合并到账号。'}
function nicknameBlock(){
 return '<label for="nickname">公开昵称</label><input id="nickname" autocomplete="nickname" maxlength="16" value="'+htmlText(user.nickname||'')+'" placeholder="例如，西湖夜游人" required><p>用于已发布和新发布的所有照片。请勿填写邮箱或真实姓名。</p>'
}
function openAccount(title,body){
 accountBox.innerHTML='<div class="title"><h2>'+title+'</h2>'+closeButton+'</div><div class="accountContent">'+body+'</div>'
 accountBox.querySelector('.close').onclick=()=>accountBox.close()
 if(!accountBox.open)accountBox.showModal()
}
function releasePreviews(){previewUrls.forEach(url=>URL.revokeObjectURL(url));previewUrls=[]}
accountBox.addEventListener('close',()=>{
 releasePreviews()
 accountBox.querySelectorAll('input[type=password],#tempCode,#recovery').forEach(el=>el.value='')
})
function accountDialog(d=null){
 if(!ready)return toast('正在连接账号，请稍候')
 if(!user){
 openAccount('暂时无法连接','<p>地图和本机收藏仍可使用。</p><button class="btn primary" id="reloadAccount">重新连接</button>')
 $('#reloadAccount').onclick=()=>location.reload();return
 }
 if(!user.logged)return accountForm(d)
 const local=guestData(),total=local.wish.length+local.visited.length+local.want.length+local.trips.length
 openAccount('我的账号','<p class="accountName">当前账号　'+htmlText(user.username)+'</p><form>'+nicknameBlock()+'<button class="btn small">保存昵称</button><div role="status"></div></form><div class="accountShelf"><b>我的私人收藏</b><p>'+(wish.length+Number(!!privateBase))+' 个地点 · '+(want.length+visited.length)+' 处足迹 · '+savedTrips.length+' 条路线</p><div id="saveHint"></div>'+(saveError?'<button class="text" id="retrySync">重试同步</button>':'')+(total?'<button class="btn" id="mergeLocal">合并本机记录（'+total+'）</button><p>仅合并本机的地点、足迹和路线收藏，冲突时保留账号记录。本机照片不会自动发布。</p>':'')+'</div>'+(user.admin?'<button type="button" class="btn" id="helpDesk">管理密码重置申请</button>':'')+'<button type="button" class="text signout">退出登录</button>')
 paintAccount()
 accountBox.querySelector('form').onsubmit=async e=>{
 e.preventDefault()
 let status=accountBox.querySelector('[role=status]')
 try{
 user.nickname=(await api('','POST',{nickname:$('#nickname').value.trim()})).nickname
 status.textContent='昵称已保存';paintAccount();if(selected)extras(selected)
 }catch(e){status.textContent=e.message}
 }
 if($('#helpDesk'))$('#helpDesk').onclick=helpDesk
 if($('#retrySync'))$('#retrySync').onclick=()=>syncLibrary()
 if($('#mergeLocal'))$('#mergeLocal').onclick=async()=>{
 if(!confirm('确认这些本机记录属于你，并将其复制到当前账号？'))return
 applyLibrary(local,true);refreshLibrary();await syncLibrary();accountDialog()
 }
 $('.signout').onclick=logoutAccount
}
accountButton.onclick=()=>accountDialog()
function refreshLibrary(){
 if(['wish','plan','rides','food'].includes(view))panel(view)
 else{sync();if(selected)updateDetail()}
}
async function connect(){
 try{
 user=await api()
 if(user.logged){applyLibrary(user.library);lastSynced=JSON.stringify(library());refreshLibrary()}
 }catch{user=null}
 ready=true;paintAccount()
 const spot=new URLSearchParams(location.search).get('spot')
 const target=spot&&(place(spot)||place(spot.replace(/景区$/,'')))
 if(target?.photos){history.replaceState({},'',location.pathname);detail(target)}
}
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
window.addEventListener('beforeunload',e=>{if(dirty||sending){e.preventDefault();e.returnValue=''}})
async function resizeUpload(f){
 if(!/^image\/(png|jpeg|webp)$/.test(f.type)||f.size>25*1024*1024)throw Error('请选取 25 兆内的常见图片。')
 const bitmap=await createImageBitmap(f)
 let c=document.createElement('canvas'),r=Math.min(1,1920/Math.max(bitmap.width,bitmap.height))
 c.width=Math.max(1,Math.round(bitmap.width*r));c.height=Math.max(1,Math.round(bitmap.height*r))
 c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close()
 const blob=await new Promise(res=>c.toBlob(res,'image/jpeg',.86))
 if(!blob||blob.size>5242880)throw Error('图片压缩失败，请选择较小的照片')
 return blob
}
function uploadDialog(d){
 if(!user?.logged)return accountDialog(d)
 releasePreviews()
 openAccount('发布到'+d.name,'<form>'+nicknameBlock()+'<button type="button" class="btn" id="pickFiles">'+icon('image-plus')+'选择照片</button><div id="previews"></div><p>所有访客都能看到照片和昵称。请只发布有权分享的照片，可在大图中删除。</p><div role="status"></div><button class="btn primary" disabled>公开发布</button></form>')
 const form=accountBox.querySelector('form'),status=form.querySelector('[role=status]'),submit=form.querySelector('.primary'),pick=$('#pickFiles')
 let blobs=[]
 pick.onclick=()=>$('#upload').click()
 $('#upload').onchange=async e=>{
 let files=Array.from(e.target.files);e.target.value=''
 if(!files.length)return
 blobs=[];releasePreviews();submit.disabled=pick.disabled=true;$('#previews').replaceChildren()
 try{
 if(files.length>8)throw Error('每次最多发布 8 张照片。')
 for(const file of files){
 status.textContent='正在处理照片…'
 let blob=await resizeUpload(file)
 if(!form.isConnected||!accountBox.open)return
 blobs.push(blob)
 let img=new Image();img.src=URL.createObjectURL(blob);previewUrls.push(img.src);$('#previews').append(img)
 }
 status.textContent='';submit.disabled=false;submit.textContent='公开发布 '+blobs.length+' 张照片'
 }catch(err){status.textContent=err.message}
 finally{pick.disabled=false}
 }
 form.onsubmit=async e=>{
 e.preventDefault();if(!blobs.length||submit.disabled)return
 const close=accountBox.querySelector('.close')
 submit.disabled=pick.disabled=close.disabled=true;accountBox.oncancel=e=>e.preventDefault()
 try{
 let nick=$('#nickname').value.trim()
 if(!nick)throw Error('请先填写公开昵称。')
 if(nick!==user.nickname){user.nickname=(await api('','POST',{nickname:nick})).nickname;paintAccount()}
 while(blobs.length){
 status.textContent='正在发布，剩余 '+blobs.length+' 张…'
 await api('?spot='+encodeURIComponent(d.name),'POST',blobs[0])
 blobs.shift();$('#previews img')?.remove()
 }
 accountBox.close();toast('照片已公开发布')
 }catch(err){status.textContent=err.message;submit.textContent='重试发布剩余 '+blobs.length+' 张'}
 finally{
 submit.disabled=pick.disabled=close.disabled=false;accountBox.oncancel=null
 if(selected===d)await extras(d,true)
 }
 }
}
let albumToken=0
async function extras(d,latest=false){
 const token=++albumToken
 const [cloud,local]=await Promise.all([api('?spot='+encodeURIComponent(d.name)).catch(()=>null),transact('get',d.name).catch(()=>[])])
 if(selected!==d||token!==albumToken)return
 urls.forEach(u=>URL.revokeObjectURL(u));urls=[]
 let base=d.photos.map(p=>({...p,img:'photo/'+p.file}))
 let shared=(cloud?.photos||[]).map(a=>({cloud:a.id,mine:!!a.mine,author:htmlText(a.nickname),caption:'摄影 · '+htmlText(a.nickname),img:cloudAPI+'?image='+a.id}))
 photos=base.concat(shared)
 for(let p of local){let url=URL.createObjectURL(p.blob);urls.push(url);photos.push({img:url,key:p.key,caption:'本机照片 · 未公开'})}
 if(latest&&shared.length)idx=base.length
 idx=Math.min(idx,photos.length-1)
 gallery()
 if(!cloud)toast('暂时无法加载公开相册')
}

$('#info').onclick=()=>$('#credits').showModal()
document.addEventListener('keydown',e=>{
 if(viewer.open){if(e.key==='ArrowLeft'||e.key==='ArrowRight')shiftPhoto(e.key==='ArrowLeft'?-1:1);return}
 if($('#credits').open||router.open||accountBox.open)return
 if(e.key==='Escape'){if(!results.hidden)endSearch();else if(view)back()}
 if(e.key==='/'&&document.activeElement!==search){e.preventDefault();search.focus()}
})
viewer.onclose=()=>{viewer.replaceChildren();if(photos[idx]?.ride){photos=[];idx=0}}
sizeMap();window.addEventListener('resize',sizeMap)
category(0);showFeature();sync();connect()
const rideLink=new URLSearchParams(location.search).get('ride')
if(rideLink&&rides.some(r=>r.slug===rideLink)){
 rideIndex=rides.findIndex(r=>r.slug===rideLink)
 panel('rides')
}
