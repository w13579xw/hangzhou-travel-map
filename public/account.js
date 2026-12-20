'use strict'
async function requestAuth(data){
 const response=await fetch('/api/auth',{method:'POST',cache:'no-store',credentials:'same-origin',
  headers:{'X-Hushan':'map','Content-Type':'application/json'},body:JSON.stringify(data)})
 const result=await response.json().catch(()=>null)
 if(!response.ok||!result)throw Error(result?.error||'网络连接失败，请稍后重试')
 return result
}
async function logoutAccount(){
 if(sending)return toast('收藏同步中，请稍候')
 if(dirty&&!confirm('还有记录未同步，仍要退出吗？'))return
 try{await requestAuth({action:'logout'});dirty=false;location.replace('/')}
 catch(e){toast(e.message)}
}
function accountForm(spot,mode='login',initial=''){
 const login=mode==='login',register=mode==='register',reset=mode==='reset'
 const title=login?'登录账号':register?'注册账号':'找回密码'
 const note=login?(spot?'登录后可为「'+htmlText(spot.name)+'」署名发布照片。':'登录后，收藏、足迹和路线可在不同设备上同步。'):
  register?'填写用户名、邮箱和密码即可注册。邮箱仅用于账号，不会显示在相册中。':'输入注册邮箱和恢复码。重置密码后，其他设备将退出登录。'
 openAccount(title,`<form class="authForm">
  <p>${note}</p>
  ${login?'<label for="identifier">用户名或邮箱</label><input id="identifier" name="identifier" autocomplete="username" placeholder="请输入用户名或邮箱" maxlength="254" required>':''}
  ${register?'<label for="username">用户名</label><input id="username" name="username" autocomplete="username" minlength="2" maxlength="24" placeholder="2 至 24 个字，可用中文" required>':''}
  ${!login?'<label for="authEmail">邮箱</label><input id="authEmail" name="email" type="email" inputmode="email" autocomplete="email" maxlength="254" placeholder="请输入常用邮箱" required>':''}
  ${reset?'<label for="recovery">恢复码</label><input id="recovery" name="recovery" autocomplete="off" placeholder="注册时保存的恢复码" required>':''}
  <label for="authPass">${reset?'新密码':'密码'}</label>
  <input id="authPass" name="password" type="password" autocomplete="${login?'current-password':'new-password'}" required placeholder="${login?'请输入密码':'10 至 128 个字符'}" minlength="10" maxlength="128">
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
 if(login)form.querySelector('.resetLink').onclick=()=>accountForm(spot,'reset',form.elements.identifier.value)
 form.onsubmit=async e=>{
  e.preventDefault()
  if(button.disabled)return
  const data=Object.fromEntries(new FormData(form))
  form.querySelectorAll('button').forEach(el=>el.disabled=true)
  status.textContent=login?'正在登录…':register?'正在注册…':'正在重置密码…'
  try{
   const result=await requestAuth({...data,action:mode})
   const next=()=>location.replace(spot?'/?spot='+encodeURIComponent(spot.name):'/')
   if(result.recovery)return recoveryDialog(result.recovery,reset,next)
   if(!(await api()).logged)throw Error('登录状态未能保存，请允许本站使用 Cookie 后重试')
   next()
  }catch(err){
   status.textContent=err.message
   form.querySelectorAll('button').forEach(el=>el.disabled=false)
  }
 }
}
function recoveryDialog(code,reset,next){
 openAccount(reset?'密码已重置':'注册成功',`<div class="authForm">
  <p>请保存${reset?'新的':''}恢复码。忘记密码时，需要用注册邮箱和恢复码重置密码。恢复码仅显示这一次，请勿分享。</p>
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
