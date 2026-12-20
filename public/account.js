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
function phoneDialog(spot,purpose='login'){
 const register=purpose==='register'
 const title=register?'注册账号':'登录账号'
 const enabled=user.smsReady
 openAccount(title,`<form class="phoneForm">
  <div class="authSteps"><span class="current">1　手机号与密码</span><span>2　短信验证</span></div>
  <p>${spot?'登录后可为「'+htmlText(spot.name)+'」署名发布照片。':'登录后可在不同设备上查看你的收藏、足迹和路线。'}</p>
  <label for="authPhone">手机号</label>
  <div class="phoneInput"><span>+86</span><input id="authPhone" type="tel" inputmode="numeric" maxlength="11" autocomplete="username" placeholder="中国大陆手机号" required pattern="1[3-9][0-9]{9}"></div>
  <label for="authPass">${register?'设置密码':'密码'}</label>
  <input id="authPass" type="password" autocomplete="${register?'new-password':'current-password'}" required placeholder="10 至 128 个字符" minlength="10" maxlength="128">
  <p>手机号将交由阿里云发送和核验验证码，其他访客无法看到你的手机号。</p>
  <div role="status">${enabled?'':'短信服务尚未开通，暂时无法注册或登录。你仍可使用本机收藏。'}</div>
  <button class="btn primary" ${enabled?'':'disabled'}>获取短信验证码</button>
  <button type="button" class="text switchAuth">${register?'已有账号，去登录':'还没有账号？注册新账号'}</button>
 </form>`)
 const form=accountBox.querySelector('form'),button=form.querySelector('.primary'),status=form.querySelector('[role=status]')
 form.querySelector('.switchAuth').onclick=()=>phoneDialog(spot,register?'login':'register')
 form.onsubmit=async e=>{
  e.preventDefault()
  if(!enabled||button.disabled)return
  const phone=$('#authPhone').value.trim(),password=$('#authPass').value
  button.disabled=true;status.textContent='正在请求验证码…'
  try{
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
  <div role="status"></div><button class="btn primary">${purpose==='login'?'验证并登录':'完成注册并登录'}</button>
  <button class="text switchAuth" type="button">返回修改信息或重新获取验证码</button>
 </form>`)
 const form=accountBox.querySelector('form'),button=form.querySelector('.primary'),status=form.querySelector('[role=status]')
 $('#authCode').focus()
 form.querySelector('.switchAuth').onclick=()=>phoneDialog(spot,purpose)
 form.onsubmit=async e=>{
  e.preventDefault()
  if(button.disabled)return
  button.disabled=true
  try{
   await requestAuth({action:'verify',phone,ticket,code:$('#authCode').value.trim()})
   const account=await api()
   if(!account.logged)throw Error('登录状态未能保存，请允许本站使用 Cookie 后重试')
   location.replace(spot?'/?spot='+encodeURIComponent(spot.name):'/')
  }catch(err){status.textContent=err.message;button.disabled=false}
 }
}
