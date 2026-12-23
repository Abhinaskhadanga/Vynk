;(()=>{
 const android=/Android/i.test(navigator.userAgent)
 const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
 if(!(android||apple)||navigator.standalone||matchMedia('(display-mode: standalone)').matches)return
 let prompt
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e})
 const button=el('button','cc-get cc-get-again','Add Vynk to Home Screen')
 button.type='button'
 button.onclick=async()=>{
  if(prompt){
   const p=prompt;prompt=null
   try{await p.prompt();await p.userChoice;return}catch{}
  }
  const dialog=openDialog('Add Vynk to your Home Screen')
  dialog.append(el('p','',apple?'Open this page in Safari, tap Share, choose Add to Home Screen, then tap Add.':'Open this page in Chrome. Tap the three dots, choose Add to Home screen, then Install or Create shortcut.'))
 }
 const list=document.getElementById('list')
 const refresh=()=>{
  if(tab==='settings'&&list.querySelector('.setting')&&!list.contains(button))list.prepend(button)
 }
 const observer=new MutationObserver(refresh)
 observer.observe(list,{childList:true})
 refresh()
 window.addEventListener('appinstalled',()=>{observer.disconnect();button.remove()})
})()

// The Android download remains available in Settings even in an installed PWA.
;(()=>{
 const list=document.getElementById('list')
 const offer=document.querySelector('.auth-intro .apk-offer')
 if(!list||!offer)return
 const card=offer.cloneNode(true)
 const refresh=()=>{
  if(tab==='settings'&&list.querySelector('.setting')&&!list.contains(card))list.prepend(card)
 }
 new MutationObserver(refresh).observe(list,{childList:true})
 refresh()
})()
