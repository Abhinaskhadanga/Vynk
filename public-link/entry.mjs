// The browser carries invitation fragments across the redirect. No API or data store here.
const origin='https://connectchat-akh-7ed05.prajwal-9637.chatgpt.site'
export default {
 fetch(request){
  const path=new URL(request.url).pathname
  const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{...headers,Allow:'GET, HEAD'}})
  if(!['/','/about','/download/Vynk-5.7.1.apk','/download/Vynk-5.7.2.apk','/download/Vynk-5.7.3.apk','/download/Vynk-5.8.0.apk','/download/Vynk-5.8.1.apk','/download/Vynk-5.8.2.apk','/download/Vynk-5.8.3.apk','/download/Vynk-5.9.0.apk','/download/Vynk-5.9.1.apk','/download/Vynk-5.9.2.apk','/download/Vynk-5.9.3.apk','/download/Vynk-5.10.0.apk','/download/Vynk-5.11.0.apk','/download/Vynk-5.12.0.apk','/download/Vynk-5.13.0.apk','/download/Vynk-5.14.0.apk','/download/Vynk-5.15.0.apk','/download/Vynk-5.15.1.apk','/download/Vynk-5.16.0.apk','/download/Vynk-5.16.1.apk','/download/Vynk-5.16.2.apk','/download/Vynk-5.17.0.apk','/download/Vynk-5.18.0.apk','/download/Vynk-5.18.1.apk','/download/Vynk-5.18.2.apk','/download/Vynk-5.18.3.apk','/download/Vynk-5.18.4.apk','/download/Vynk-5.19.0.apk','/download/Vynk-5.20.0.apk'].includes(path))return new Response('Not found',{status:404,headers})
  return new Response(null,{status:302,headers:{...headers,Location:origin+path}})
 }
}
