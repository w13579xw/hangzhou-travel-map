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
async function finishLogin(spot){
 const account=await api()
 if(!account.logged)throw Error('登录状态未能保存，请允许本站使用 Cookie 后重试')
 location.replace(spot?'/?spot='+encodeURIComponent(spot.name):'/')
}
function phoneDialog(spot,purpose='login',initial=''){
 const login=purpose==='login',reset=purpose==='reset'
 const title=login?'登录账号':reset?'找回密码':'注册账号'
 const enabled=login||user.smsReady
 openAccount(title,`<form class="phoneForm">
  ${login?'':'<div class="authSteps"><span class="current">1　手机号与密码</span><span>2　短信验证</span></div>'}
  <p>${reset?'输入注册时的手机号并设置新密码。验证通过后，其他设备将退出登录。':spot?'登录后可为「'+htmlText(spot.name)+'」署名发布照片。':'登录后可在不同设备上查看你的收藏、足迹和路线。'}</p>
  <label for="authPhone">手机号</label>
  <div class="phoneInput"><span>+86</span><input id="authPhone" type="tel" inputmode="numeric" maxlength="11" autocomplete="username" placeholder="中国大陆手机号" required pattern="1[3-9][0-9]{9}"></div>
  <label for="authPass">${login?'密码':reset?'设置新密码':'设置密码'}</label>
  <input id="authPass" type="password" autocomplete="${login?'current-password':'new-password'}" required placeholder="${login?'请输入密码':'10 至 128 个字符'}" minlength="10" maxlength="128">
  ${login?'':'<label for="authPassAgain">确认密码</label><input id="authPassAgain" type="password" autocomplete="new-password" required placeholder="请再次输入密码" minlength="10" maxlength="128"><p>手机号将交由阿里云发送和核验验证码，其他访客无法看到你的手机号。</p>'}
  <div role="status">${enabled?'':'短信服务尚未开通，暂时无法注册或找回密码。你仍可使用本机收藏。'}</div>
  <button class="btn primary" ${enabled?'':'disabled'}>${login?'登录':'获取短信验证码'}</button>
  <div class="authLinks"><button type="button" class="text switchAuth">${login?'注册新账号':'返回登录'}</button>
  ${login?'<button type="button" class="text switchAuth resetLink">忘记密码？</button>':''}</div>
 </form>`)
 const form=accountBox.querySelector('form'),button=form.querySelector('.primary'),status=form.querySelector('[role=status]')
 $('#authPhone').value=initial
 form.querySelector('.switchAuth').onclick=()=>phoneDialog(spot,login?'register':'login',$('#authPhone').value)
 if(login)form.querySelector('.resetLink').onclick=()=>phoneDialog(spot,'reset',$('#authPhone').value)
 form.onsubmit=async e=>{
  e.preventDefault()
  if(!enabled||button.disabled)return
  const phone=$('#authPhone').value.trim(),password=$('#authPass').value
  if(!login&&password!==$('#authPassAgain').value){status.textContent='两次输入的密码不一致';return}
  button.disabled=true;status.textContent=login?'正在登录…':'正在请求验证码…'
  try{
   if(login){
    await requestAuth({action:'login',phone,password})
    await finishLogin(spot)
    return
   }
   const {ticket}=await requestAuth({action:'send',phone,password,purpose})
   if(!accountBox.open||!form.isConnected)return
   $('#authPass').value=''
   codeDialog(spot,purpose,phone,ticket)
  }catch(err){status.textContent=err.message;button.disabled=false}
 }
}
function codeDialog(spot,purpose,phone,ticket){
 openAccount('短信验证',`<form class="phoneForm">
  <div class="authSteps"><span>1　手机号与密码</span><span class="current">2　短信验证</span></div>
  <p>已向 ${phone.slice(0,3)} **** ${phone.slice(-4)} 发送验证码，5 分钟内有效。</p>
  <label for="authCode">短信验证码</label>
  <input id="authCode" autocomplete="one-time-code" inputmode="numeric" type="text" maxlength="6" pattern="[0-9]{6}" placeholder="请输入 6 位验证码" required>
  <div role="status"></div><button class="btn primary">${purpose==='reset'?'重置密码并登录':'完成注册并登录'}</button>
  <button class="text switchAuth" type="button">返回修改信息或重新获取验证码</button>
 </form>`)
 const form=accountBox.querySelector('form'),button=form.querySelector('.primary'),status=form.querySelector('[role=status]')
 $('#authCode').focus()
 form.querySelector('.switchAuth').onclick=()=>phoneDialog(spot,purpose,phone)
 form.onsubmit=async e=>{
  e.preventDefault()
  if(button.disabled)return
  button.disabled=true
  try{
   await requestAuth({action:'verify',phone,ticket,code:$('#authCode').value.trim()})
   await finishLogin(spot)
  }catch(err){status.textContent=err.message;button.disabled=false}
 }
}
