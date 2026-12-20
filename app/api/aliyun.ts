import { settings as s, hash, mac } from './identity'

// Aliyun PNVS RPC, ACS3-HMAC-SHA256. Send all personal fields in the POST body.
export async function verifyPhone(phone:string, nonce:string, code?:string) {
 const host='dypnsapi.aliyuncs.com'
 const fields=new URLSearchParams({CountryCode:'86',PhoneNumber:phone,OutId:nonce})
 if(s.ALIYUN_SMS_SCHEME)fields.set('SchemeName',s.ALIYUN_SMS_SCHEME)
 if(code)fields.set('VerifyCode',code)
 else {
  fields.set('SignName',s.ALIYUN_SMS_SIGN_NAME!)
  fields.set('TemplateCode',s.ALIYUN_SMS_TEMPLATE_CODE!)
  fields.set('TemplateParam',JSON.stringify({code:'##code##',min:'5'}))
  fields.set('ValidTime','300')
  fields.set('Interval','60')
  fields.set('DuplicatePolicy','1')
  fields.set('CodeLength','6')
  fields.set('CodeType','1')
  fields.set('ReturnVerifyCode','false')
 }
 const body=fields.toString()
 const headers:Record<string,string>={
  'content-type':'application/x-www-form-urlencoded',
  'host':host,
  'x-acs-action':code?'CheckSmsVerifyCode':'SendSmsVerifyCode',
  'x-acs-version':'2017-05-25',
  'x-acs-date':new Date().toISOString().slice(0,19)+'Z',
  'x-acs-signature-nonce':crypto.randomUUID(),
  'x-acs-content-sha256':hash(body)
 }
 const keys=Object.keys(headers).sort(),signed=keys.join(';')
 const canonical=['POST','/','',keys.map(k=>k+':'+headers[k]+'\n').join(''),signed,hash(body)].join('\n')
 const algo='ACS3-HMAC-SHA256'
 const signature=mac(s.ALIBABA_CLOUD_ACCESS_KEY_SECRET!,algo+'\n'+hash(canonical))
 headers.authorization=algo+' Credential='+s.ALIBABA_CLOUD_ACCESS_KEY_ID+',SignedHeaders='+signed+',Signature='+signature
 const res=await fetch('https://'+host+'/',{method:'POST',body,headers,redirect:'manual',signal:AbortSignal.timeout(10000)})
 if(!res.ok)throw new Error('provider')
 const result=await res.json() as {Code:string,Success:boolean,Model?:{VerifyResult?:string,OutId?:string}}
 if(result.Code!=='OK'||result.Success!==true)throw new Error('provider')
 if(!code)return true
 return result.Model?.VerifyResult==='PASS'&&(!result.Model.OutId||result.Model.OutId===nonce)
}
