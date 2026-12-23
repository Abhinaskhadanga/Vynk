'use strict'
const isGoogleApp=navigator.userAgent.includes('ConnectChatAndroid/')
function googlePage(purpose){location.assign('/google.html?action='+purpose+(isGoogleApp?'&app=1':''))}
async function googleOptions(code){
 const d=openDialog('Google sign-in'),identity=user.id
 const info=await api('google/status')
 if(identity!==user?.id)return
 if(!info.email&&!code){
  d.append(el('p','','Link your Google account now to access @'+user.handle+' if you forget your username or password. Your Google email stays private.'),
    btn('Link Google account',()=>googlePage('link'),'primary'))
  if(isGoogleApp){
   const field=el('input');field.placeholder='Paste Google link code';field.autocomplete='off'
   d.append(field,btn('Review link',()=>googleOptions(field.value.trim())))
  }
  return
 }
 const email=info.email||(await api('google/preview',{code})).email
 const pass=el('input');pass.type='password';pass.placeholder='Current Vynk password';pass.autocomplete='current-password'
 d.append(el('p','',(info.email?'Currently linked to @'+user.handle+' · ':'Confirm your own Google account for @'+user.handle+' · ')+email),
  el('p','',info.email?'Unlinking turns off future Google sign-ins.':'Only link a Google account you control. Anyone with access to it can open your chats.'),pass,
  btn(info.email?'Unlink Google account':'Confirm link',async()=>{
   if(identity!==user?.id)return
   await api('google/'+(info.email?'unlink':'link'),{code,email,password:pass.value})
   pass.value='';closeDialog();toast(info.email?'Google account unlinked':'Google account linked')
  },'primary'))
}
let googleEnabled=false
api('google/config').then(({enabled})=>{
 if(!enabled)return
 googleEnabled=true
 const link=btn('Sign in with Google',()=>googlePage('login'))
 link.id='googleLogin';link.hidden=mode!=='login'
 $('authForm').after(link)
 if(isGoogleApp)link.onclick=()=>{
  const d=openDialog('Sign in with Google'),field=el('input')
  field.placeholder='Paste Google sign-in code';field.autocomplete='off'
  d.append(btn('Open Google sign-in',()=>googlePage('login')),field,btn('Sign in',async()=>{
   await api('google/login',{code:field.value.trim()});location.reload()
  },'primary'))
 }
 if(tab==='settings')renderList()
 const code=sessionStorage.getItem('cc-google-link')
 if(code){
  sessionStorage.removeItem('cc-google-link')
  let tries=0
  const timer=setInterval(()=>{
   if(user||++tries>50){clearInterval(timer);if(user)action(()=>googleOptions(code))()}
  },200)
 }
}).catch(()=>{})
