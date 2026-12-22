package in.connectchat.stable;
import android.content.*;
import android.os.SystemClock;
import android.webkit.CookieManager;
import com.google.firebase.messaging.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.*;
import org.json.JSONObject;

public final class PushService extends FirebaseMessagingService {
 private static final ExecutorService io=Executors.newSingleThreadExecutor();
 private static final String BASE=MainActivity.SITE;
 static SharedPreferences prefs(Context c){return c.getSharedPreferences("firebase-delivery",MODE_PRIVATE);}
 static String session(){
  return RingWindow.sessionCookie(CookieManager.getInstance().getCookie(BASE+"/"));
 }
 static String owner(String cookie){
  if(cookie==null)return "";
  try{
   byte[] bytes=java.security.MessageDigest.getInstance("SHA-256").digest(cookie.split("~",2)[0].getBytes(StandardCharsets.UTF_8));
   return android.util.Base64.encodeToString(bytes,android.util.Base64.NO_WRAP);
  }catch(Exception e){return "";}
 }
 static boolean ready(Context c){
  String who=owner(session());
  return !who.isEmpty()&&who.equals(prefs(c).getString("verified",""))&&CallService.enabled(c);
 }
 static JSONObject request(String route,String cookie,JSONObject data)throws Exception{
  if(cookie==null)throw new IOException();
  HttpURLConnection h=(HttpURLConnection)new URL(BASE+"/api/"+route).openConnection();
  try{
   h.setRequestProperty("Cookie",cookie);h.setUseCaches(false);h.setInstanceFollowRedirects(false);
   h.setConnectTimeout(3500);h.setReadTimeout(4500);
   if(data!=null){
    h.setRequestMethod("POST");h.setRequestProperty("Content-Type","application/json");h.setDoOutput(true);
    try(OutputStream out=h.getOutputStream()){out.write(data.toString().getBytes(StandardCharsets.UTF_8));}
   }
   if(h.getResponseCode()!=200)throw new IOException();
   try(BufferedReader reader=new BufferedReader(new InputStreamReader(h.getInputStream(),"UTF-8"))){
    String line=reader.readLine();
    if(line==null||line.length()>4096||!cookie.equals(session()))throw new IOException();
    return new JSONObject(line);
   }
  }finally{h.disconnect();}
 }
 static void disable(Context context){
  Context c=context.getApplicationContext();
  prefs(c).edit().clear().apply();
  String cookie=session();
  io.execute(()->{try{request("android-push",cookie,new JSONObject().put("disable",true));}catch(Exception ignored){}});
 }
 static void register(Context context,boolean force){
  Context c=context.getApplicationContext();
  if(!CallService.enabled(c))return;
  io.execute(()->{
   try{
    String cookie=session(),who=owner(cookie);
    if(who.isEmpty()||!CallService.enabled(c))return;
    SharedPreferences p=prefs(c);
    long age=System.currentTimeMillis()-p.getLong("attempt",0);
    if(!force&&who.equals(p.getString("owner",""))&&age>=0&&age<(ready(c)?86400000:60000))return;
    p.edit().putLong("attempt",System.currentTimeMillis()).putString("owner",who).apply();
    String key=request("push-config",cookie,null).optString("client","");
    if(!key.matches("AIza[A-Za-z0-9_-]{35}")||!VynkApplication.initialize(c,key)){
     p.edit().remove("verified").apply();return;
    }
    p.edit().putString("client",key).apply();
    String token=com.google.android.gms.tasks.Tasks.await(FirebaseMessaging.getInstance().getToken(),25,TimeUnit.SECONDS);
    if(!CallService.enabled(c)||!cookie.equals(session()))return;
    String challenge=UUID.randomUUID().toString();
    p.edit().remove("verified").putString("challenge",challenge).apply();
    request("android-push",cookie,new JSONObject().put("token",token).put("challenge",challenge));
   }catch(Exception ignored){}
  });
 }
 @Override public void onNewToken(String token){register(this,true);}
 @Override public void onDeletedMessages(){receive();}
 @Override public void onMessageReceived(RemoteMessage message){
  if(!CallService.enabled(this)||!"unread".equals(message.getData().get("event")))return;
  String challenge=message.getData().get("challenge");
  SharedPreferences p=prefs(this);
  if(challenge!=null&&challenge.equals(p.getString("challenge",""))&&owner(session()).equals(p.getString("owner",""))){
   p.edit().putString("verified",owner(session())).remove("challenge").apply();
   MessageJob.schedule(this);
  }
  receive();
 }
 private void receive(){
  if(!CallService.enabled(this))return;
  try{
   long start=SystemClock.elapsedRealtime();
   JSONObject data=request("ringing?messages=1",session(),null);
   data.put("firebase",true);
   MessageJob.post(this,data,SystemClock.elapsedRealtime()-start,false);
  }catch(Exception unavailable){prefs(this).edit().remove("verified").apply();MessageJob.schedule(this);}
 }
}
