'use strict'
async function requestAuth(data){
 const response=await fetch(mapService+'/api/auth',{method:'POST',cache:'no-store',credentials:'include',redirect:'error',
  headers:{'X-Hushan':'map','Content-Type':'application/json'},body:JSON.stringify(data)})
 const result=await response.json().catch(()=>null)
 if(!response.ok||!result)throw Error(result?.error||'网络连接失败，请稍后重试')
 return result
}
async function logoutAccount(){
 if(sending)return toast('收藏同步中，请稍候')
 if(dirty&&!confirm('还有记录未同步，仍要退出吗？'))return
 try{await requestAuth({action:'logout'});dirty=false;location.replace('./')}
 catch(e){toast(e.message)}
}
function accountForm(spot,mode='login',initial=''){
 const login=mode==='login',register=mode==='register',reset=mode==='reset'
 const title=login?'登录账号':register?'注册账号':'找回密码'
 const note=login?(spot?'登录后可为「'+htmlText(spot.name)+'」署名发布照片。':'登录后，收藏、足迹和路线可在不同设备上同步。'):
  register?'填写用户名、邮箱和密码即可注册。邮箱仅用于账号，不会显示在相册中。':'输入注册邮箱和恢复码，或使用管理员提供的临时重置码。重置密码后，其他设备将退出登录。'
 openAccount(title,`<form class="authForm">
  <p>${note}</p>
  ${login?'<label for="identifier">用户名或邮箱</label><input id="identifier" name="identifier" autocomplete="username" placeholder="请输入用户名或邮箱" maxlength="254" required>':''}
  ${register?'<label for="username">用户名</label><input id="username" name="username" autocomplete="username" minlength="2" maxlength="24" placeholder="2 至 24 个字，可用中文" required>':''}
  ${!login?'<label for="authEmail">邮箱</label><input id="authEmail" name="email" type="email" inputmode="email" autocomplete="email" maxlength="254" placeholder="请输入常用邮箱" required>':''}
  ${reset?'<label for="recovery">恢复码或临时重置码</label><input id="recovery" name="recovery" autocomplete="off" placeholder="请输入恢复码或临时重置码" required>':''}
  <label for="authPass">${reset?'新密码':'密码'}</label>
  <input id="authPass" name="password" type="password" autocomplete="${login?'current-password':'new-password'}" required placeholder="${login?'请输入密码':'10 至 128 个字符'}" minlength="10" maxlength="128">
  ${reset?'<label for="repeatPassword">确认新密码</label><input id="repeatPassword" type="password" autocomplete="new-password" required maxlength="128"><button type="button" class="text" id="needHelp">没有恢复码？申请管理员协助</button>':''}
  <div role="status" aria-live="polite"></div>
  <button type="submit" class="btn primary">${login?'登录':register?'注册并登录':'重置密码并登录'}</button>
  <div class="authLinks"><button type="button" class="text switchAuth">${login?'注册新账号':'返回登录'}</button>
  ${login?'<button type="button" class="text resetLink">忘记密码？</button>':''}</div>
 </form>`)
 const form=accountBox.querySelector('form'),button=form.querySelector('.primary'),status=form.querySelector('[role=status]')
 if(login)form.elements.identifier.value=initial
 else if(initial.includes('@'))form.elements.email.value=initial
 else if(register)form.elements.username.value=initial
 form.querySelector('.switchAuth').onclick=()=>accountForm(spot,login?'register':'login',login?form.elements.identifier.value:form.elements.email.value)
 if(reset)$('#needHelp').onclick=()=>requestHelp(spot,form.elements.email.value)
 if(login)form.querySelector('.resetLink').onclick=()=>accountForm(spot,'reset',form.elements.identifier.value)
 form.onsubmit=async e=>{
  e.preventDefault()
  if(button.disabled)return
  if(reset&&$('#repeatPassword').value!==$('#authPass').value){status.textContent='两次输入的新密码不一致';return}
  const data=Object.fromEntries(new FormData(form))
  form.querySelectorAll('button').forEach(el=>el.disabled=true)
  status.textContent=login?'正在登录…':register?'正在注册…':'正在重置密码…'
  try{
   const result=await requestAuth({...data,action:mode})
   const next=()=>location.replace(spot?'./?spot='+encodeURIComponent(spot.name):'./')
   if(result.recovery)return recoveryDialog(result.recovery,reset,next)
   if(!(await api()).logged)throw Error('登录状态未能保存，请使用支持分区 Cookie 的浏览器并允许保存登录状态')
   next()
  }catch(err){
   status.textContent=err.message
   form.querySelectorAll('button').forEach(el=>el.disabled=false)
  }
 }
}
function recoveryDialog(code,reset,next){
 openAccount(reset?'密码已重置':'注册成功',`<div class="authForm">
  <p>请保存${reset?'新的':''}恢复码。丢失恢复码时可申请管理员协助。恢复码仅显示这一次，请勿分享。</p>
  <label for="savedCode">账号恢复码</label>
  <input id="savedCode" readonly autocomplete="off" spellcheck="false">
  <button type="button" class="text copyCode">复制恢复码</button><span role="status"></span>
  <button class="btn primary">返回地图</button></div>`)
 const input=$('#savedCode')
 input.value=code.match(/.{4}/g).join('-')
 accountBox.querySelector('.copyCode').onclick=async()=>{
  const msg=accountBox.querySelector('[role=status]')
  try{await navigator.clipboard.writeText(input.value);msg.textContent='已复制'}
  catch{input.select();msg.textContent='请手动复制'}
 }
 accountBox.querySelector('.primary').onclick=()=>accountBox.close()
 accountBox.addEventListener('close',()=>{input.value='';next()},{once:true})
}

function requestHelp(spot,initial){
 openAccount('申请管理员协助',`<form class="authForm">
  <p>管理员核实身份后，会手动将临时重置码发到注册邮箱。申请有效期为 24 小时，提交申请不会更改当前密码。</p>
  <label for="helpEmail">注册邮箱</label>
  <input id="helpEmail" type="email" autocomplete="email" maxlength="254" required>
  <div role="status" aria-live="polite"></div>
  <button type="submit" class="btn primary">提交申请</button>
  <button type="button" class="text">已有重置码，返回找回密码</button>
 </form>`)
 const email=$('#helpEmail'),form=email.form,button=form.querySelector('.primary'),status=form.querySelector('[role=status]')
 email.value=initial
 form.querySelector('.text').onclick=()=>accountForm(spot,'reset',email.value)
 form.onsubmit=async e=>{
  e.preventDefault()
  if(button.disabled)return
  button.disabled=true
  try{
   await requestAuth({action:'requestHelp',email:email.value})
   status.textContent='申请已提交。如邮箱已注册，请等待管理员处理。收到重置码后，请在 15 分钟内返回找回密码。'
   email.readOnly=true;button.hidden=true
  }catch(err){status.textContent=err.message;button.disabled=false}
 }
}
async function helpDesk(){
 openAccount('密码重置申请','<div class="authForm" id="helpQueue"><p>正在获取申请…</p></div>')
 const queue=$('#helpQueue')
 try{
  const {requests}=await requestAuth({action:'helpList'})
  queue.innerHTML='<p>请先核实申请人身份。临时码仅可发往申请账号的注册邮箱。</p>'+
   (requests.length?requests.map((r,i)=>'<div class="adminRow"><b>'+htmlText(r.username)+'</b><button class="btn small" data-review="'+i+'">处理申请</button></div>').join(''):'<p>暂无待处理申请。</p>')+
   '<button class="text">刷新列表</button>'
  queue.querySelector('.text').onclick=helpDesk
  queue.querySelectorAll('[data-review]').forEach(b=>b.onclick=()=>reviewHelp(requests[+b.dataset.review]))
 }catch(err){queue.textContent=err.message}
}
function reviewHelp(r){
 openAccount('核实重置申请',`<form class="authForm">
  <p>申请账号　<strong>${htmlText(r.username)}</strong></p>
  <label for="adminConfirm">请输入你的管理员密码以确认操作</label>
  <input id="adminConfirm" type="password" maxlength="128" required autocomplete="current-password">
  <div role="status"></div>
  <button class="btn primary" type="submit" value="approveHelp">已核实身份，生成临时码</button>
  <button class="text" type="submit" value="denyHelp">拒绝申请</button>
 </form>`)
 const pass=$('#adminConfirm'),form=pass.form
 form.onsubmit=async e=>{
  e.preventDefault()
  const action=e.submitter?.value
  if(!action||form.querySelector('.primary').disabled)return
  form.querySelectorAll('button').forEach(b=>b.disabled=true)
  try{
   const result=await requestAuth({action,id:r.id,password:pass.value})
   pass.value=''
   if(!form.isConnected||!accountBox.open)return
   if(!result.code)return helpDesk()
   openAccount('临时重置码',`<div class="authForm">
    <p>请手动发送给 <b>${htmlText(result.username)}</b> 的注册邮箱 <b>${htmlText(result.email)}</b>。有效期 15 分钟，仅可使用一次。</p>
    <label for="tempCode">临时重置码</label><input id="tempCode" readonly autocomplete="off">
    <button class="text copyCode">复制临时码</button><span role="status"></span>
    <button class="btn primary">返回申请列表</button></div>`)
   const input=$('#tempCode')
   input.value=result.code
   accountBox.querySelector('.copyCode').onclick=async()=>{
    try{await navigator.clipboard.writeText(input.value);accountBox.querySelector('[role=status]').textContent='已复制'}
    catch{input.select()}
   }
   accountBox.querySelector('.primary').onclick=helpDesk
  }catch(err){
   pass.value='';form.querySelector('[role=status]').textContent=err.message
   form.querySelectorAll('button').forEach(b=>b.disabled=false)
  }
 }
}
