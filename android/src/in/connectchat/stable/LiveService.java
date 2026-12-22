package in.connectchat.stable;

import android.app.*;
import android.content.*;
import android.location.*;
import android.os.*;
import android.webkit.CookieManager;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import org.json.JSONObject;

// Only a user-initiated session survives task removal. Never persist a key or restart on boot.
public final class LiveService extends Service implements LocationListener {
 static final String CHANNEL="vynk_live_location", STOP="in.connectchat.stable.END_LOCATION";
 static final int ID=72541;
 private static final ExecutorService io=Executors.newSingleThreadExecutor();
 private static Session active;
 private static LiveService running;
 private final Handler handler=new Handler(Looper.getMainLooper());
 private LocationManager manager;
 private Location fix;
 private LiveSchedule schedule;
 private static String cookie(){
  return RingWindow.sessionCookie(CookieManager.getInstance().getCookie(MainActivity.SITE+"/"));
 }
 private static final class Session{
  final String cid,session;
  final long mid,end;
  final byte[] key;
  final JSONObject envelope;
  volatile boolean stopped;
  Session(String value)throws Exception{
   JSONObject o=new JSONObject(value);
   session=cookie();mid=o.getLong("mid");cid=o.getString("cid");
   long duration=o.getLong("remaining");
   key=Base64.getDecoder().decode(o.getString("key"));
   if(session==null||mid<=0||duration<1000||duration>28800000||key.length!=32)throw new IllegalArgumentException();
   end=SystemClock.elapsedRealtime()+duration;
   envelope=new JSONObject(o.getString("envelope").substring(4));
  }
 }
 static boolean enabled(Context c){
  NotificationManager n=c.getSystemService(NotificationManager.class);
  n.createNotificationChannel(new NotificationChannel(CHANNEL,"Live location",NotificationManager.IMPORTANCE_LOW));
  return n.areNotificationsEnabled()&&n.getNotificationChannel(CHANNEL).getImportance()!=NotificationManager.IMPORTANCE_NONE;
 }
 static String status(){
  if(active!=null&&!active.session.equals(cookie()))stop();
  return active==null?"":String.valueOf(active.mid);
 }
 static String begin(Context c,String data){
  if(active!=null||!enabled(c))return "busy";
  try{
   active=new Session(data);
   c.startForegroundService(new Intent(c,LiveService.class));
   return "ok";
  }catch(Exception ex){active=null;return "failed";}
 }
 static void stop(){
  Session s=active;if(s==null)return;
  active=null;s.stopped=true;
  if(running!=null)running.finish();
  io.execute(()->{
   Arrays.fill(s.key,(byte)0);
   try{post(s,null);}catch(Exception ignored){}
  });
 }
 private void finish(){
  handler.removeCallbacksAndMessages(null);
  if(manager!=null)try{manager.removeUpdates(this);}catch(RuntimeException ignored){}
  schedule=null;fix=null;stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();
 }
 @Override public IBinder onBind(Intent i){return null;}
 @Override public int onStartCommand(Intent i,int flags,int startId){
  running=this;
  Session s=active;
  if(s==null){finish();return START_NOT_STICKY;}
  if(i!=null&&STOP.equals(i.getAction())){
   if(i.getLongExtra("mid",0)==s.mid)stop();
   return START_NOT_STICKY;
  }
  try{
   PendingIntent cancel=PendingIntent.getService(this,(int)s.mid,new Intent(this,LiveService.class).setAction(STOP).putExtra("mid",s.mid),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
   PendingIntent open=PendingIntent.getActivity(this,ID,new Intent(this,MainActivity.class),PendingIntent.FLAG_IMMUTABLE);
   long left=s.end-SystemClock.elapsedRealtime();
   Notification n=new Notification.Builder(this,CHANNEL).setSmallIcon(android.R.drawable.ic_menu_mylocation)
    .setContentTitle("Vynk is sharing your live location").setContentText("Sharing until "+android.text.format.DateFormat.getTimeFormat(this).format(new Date(System.currentTimeMillis()+left)))
    .setVisibility(Notification.VISIBILITY_PUBLIC).setOngoing(true).setOnlyAlertOnce(true).setContentIntent(open)
    .addAction(new Notification.Action.Builder(android.R.drawable.ic_delete,"Stop sharing",cancel).build()).build();
   startForeground(ID,n);
   schedule=new LiveSchedule(SystemClock.elapsedRealtime(),s.end);
   manager=getSystemService(LocationManager.class);
   boolean listening=false;
   for(String provider:new String[]{LocationManager.GPS_PROVIDER,LocationManager.NETWORK_PROVIDER}){
    try{if(manager.getAllProviders().contains(provider)){manager.requestLocationUpdates(provider,6000,0,this);listening|=manager.isProviderEnabled(provider);}}catch(RuntimeException ignored){}
   }
   if(!listening||left<=0)stop();
   else{
    handler.postDelayed(()->{if(active==s)stop();},left);
    handler.postDelayed(()->tick(s),12000);
   }
  }catch(RuntimeException e){stop();}
  return START_NOT_STICKY;
 }
 private void tick(Session s){
  if(active!=s)return;
  pump(s);
  if(active==s)handler.postDelayed(()->tick(s),4000);
 }
 // A location callback may precede the uptime-based timer after screen sleep.
 private void pump(Session s){
  if(s==null||active!=s||schedule==null)return;
  long now=SystemClock.elapsedRealtime();
  LiveSchedule.Decision decision=schedule.check(now,fix==null?0:fix.getElapsedRealtimeNanos()/1000000);
  if(decision==LiveSchedule.Decision.STOP||!s.session.equals(cookie())||!enabled(this)){stop();return;}
  if(decision!=LiveSchedule.Decision.SEND)return;
  Location p=fix;
  PowerManager.WakeLock wake=getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"Vynk:LocationUpload");
  wake.setReferenceCounted(false);
  try{wake.acquire(16000);}catch(RuntimeException ex){stop();return;}
  io.execute(()->{
   int response=-1;
   try{response=post(s,p);}
   catch(java.io.IOException transientError){response=0;}
   catch(Exception permanentError){response=-1;}
   finally{if(wake.isHeld())wake.release();}
   final int code=response;
   handler.post(()->{
    if(active!=s||schedule==null)return;
    long finished=SystemClock.elapsedRealtime();
    schedule.complete(finished,code);
    if(schedule.expired(finished))stop();
   });
  });
 }
 private static int post(Session s,Location p)throws Exception{
  JSONObject b=new JSONObject().put("mid",s.mid).put("action",p==null?"stop":"update");
  if(p!=null){
   if(s.stopped||!LiveCipher.fresh(SystemClock.elapsedRealtime(),p.getElapsedRealtimeNanos()/1000000,s.end))return -1;
   String point=new JSONObject().put("latitude",p.getLatitude()).put("longitude",p.getLongitude()).put("accuracy",Math.round(p.getAccuracy())).toString();
   byte[][] sealed=LiveCipher.encrypt(s.key,s.cid,point);
   s.envelope.put("n",Base64.getEncoder().encodeToString(sealed[0])).put("c",Base64.getEncoder().encodeToString(sealed[1]));
   b.put("point","CC2:"+s.envelope.toString());
  }
  HttpURLConnection h=(HttpURLConnection)new URL(MainActivity.SITE+"/api/live-location").openConnection();
  try{
   h.setInstanceFollowRedirects(false);h.setConnectTimeout(6000);h.setReadTimeout(7000);
   h.setRequestMethod("POST");h.setRequestProperty("Content-Type","application/json");h.setRequestProperty("Cookie",s.session);
   h.setRequestProperty("Origin",MainActivity.SITE);h.setDoOutput(true);
   if(p!=null&&(s.stopped||SystemClock.elapsedRealtime()>=s.end))return -1;
   try(java.io.OutputStream out=h.getOutputStream()){out.write(b.toString().getBytes(StandardCharsets.UTF_8));}
   return h.getResponseCode();
  }finally{h.disconnect();}
 }
 @Override public void onLocationChanged(Location p){
  if(fix==null||p.getElapsedRealtimeNanos()>fix.getElapsedRealtimeNanos())fix=p;
  pump(active);
 }
 @Override public void onStatusChanged(String p,int state,Bundle b){}
 @Override public void onProviderEnabled(String p){}
 @Override public void onProviderDisabled(String p){try{if(manager!=null&&!manager.isProviderEnabled(LocationManager.GPS_PROVIDER)&&!manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER))stop();}catch(RuntimeException ex){stop();}}
 @Override public void onDestroy(){
  if(running==this){running=null;if(active!=null)stop();}
  handler.removeCallbacksAndMessages(null);
  if(manager!=null)try{manager.removeUpdates(this);}catch(RuntimeException ignored){}
  super.onDestroy();
 }
}
