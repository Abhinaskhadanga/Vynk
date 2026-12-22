;(()=>{
 const ua=navigator.userAgent
 if(/ConnectChatAndroid\//i.test(ua))return
 const android=/Android/i.test(ua)
 const apple=/iPhone|iPad|iPod/.test(ua)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1
 if(!android&&(!apple||navigator.standalone||matchMedia('(display-mode: standalone)').matches))return
 const name='Vynk-5.20.0.apk'
 function control(){
  const link=el(android?'a':'button','cc-get',android?'Download app':'Add to Home Screen')
  if(android){link.href='/download/'+name;link.download=name}
  else link.onclick=()=>{
   const d=openDialog('Add Vynk to your Home Screen')
   d.append(el('p','','Open this page in Safari, tap Share, choose Add to Home Screen, then tap Add.'))
  }
  return link
 }
 function banner(){
  const b=el('div','cc-install')
  const image=el('img');image.src='/icon-192.png';image.alt='';image.width=36;image.height=36
  const info=el('div','cc-install-info')
  info.append(el('strong','','Vynk'),el('span','',android?'Android · 5.20.0':'Web app'))
  const close=el('button','cc-dismiss','×')
  close.type='button';close.setAttribute('aria-label','Dismiss app suggestion')
  close.onclick=()=>{
   try{sessionStorage.setItem('cc-hide-install','1')}catch{}
   document.querySelectorAll('.cc-install').forEach(x=>x.remove())
  }
  b.append(image,info,control(),close)
  return b
 }
 let hidden=false
 try{hidden=sessionStorage.getItem('cc-hide-install')==='1'}catch{}
 if(!hidden){
  document.querySelector('.auth-tabs')?.before(banner())
  document.querySelector('.side-head')?.after(banner())
 }
 const list=document.getElementById('list')
 const settingsLink=control()
 settingsLink.classList.add('cc-get-again')
 const refresh=()=>{
  if(tab==='settings'&&list.querySelector('.setting')&&!list.contains(settingsLink))list.prepend(settingsLink)
 }
 new MutationObserver(refresh).observe(list,{childList:true})
 refresh()
})()
