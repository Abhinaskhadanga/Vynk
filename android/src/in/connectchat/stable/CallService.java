package in.connectchat.stable;

import android.app.*;
import android.content.*;
import android.media.*;
import android.net.Uri;
import android.os.*;
import android.webkit.CookieManager;
import java.io.*;
import java.net.*;
import java.util.concurrent.*;
import org.json.*;

public class CallService extends Service {
 static final int ACTIVE=110, INCOMING=111;
 static final String BASE=MainActivity.SITE;
 static final String LISTENER="listener", RING="calls";
 private final ScheduledExecutorService worker=Executors.newSingleThreadScheduledExecutor();
 // A slow POST must not stall ring checks after a network handover.
 private final ScheduledExecutorService actions=Executors.newSingleThreadScheduledExecutor();
 private NotificationManager manager;
 private volatile boolean ended;
 private static volatile CallService instance;
 static volatile boolean taskRemoved;
 private volatile long quickUntil;
 private ScheduledFuture<?> next;
 private void expedite(){
  if(ended)return;
  quickUntil=SystemClock.elapsedRealtime()+120000;
  try{worker.execute(()->{
   if(ended)return;
   if(next!=null)next.cancel(false);
   periodicCheck();
  });}catch(RejectedExecutionException ignored){}
 }
 private final java.util.concurrent.atomic.AtomicLong networkVersion=new java.util.concurrent.atomic.AtomicLong();
 private volatile HttpURLConnection checking;
 private void networkChanged(boolean available){
  if(ended)return;
  networkVersion.incrementAndGet();
  // Only cancel the idempotent ring check. Never interrupt a decline request.
  HttpURLConnection old=checking;
  if(old!=null)try{old.disconnect();}catch(RuntimeException ignored){}
  if(available)expedite();
 }
 private static volatile long foregroundEpoch;
 private long ringEpoch;
 private static volatile String lastCall="";
 private static volatile long postedAt;
 private static volatile boolean postedVideo;
 private final RingWindow rings=new RingWindow();
 private static volatile long readyAt;
 static boolean screenReady(){
  return RingWindow.ownsCalls(MainActivity.showingCalls,readyAt,SystemClock.elapsedRealtime());
 }
 static void background(){readyAt=0;CallService s=instance;if(s!=null)s.expedite();}
 static synchronized boolean foreground(NotificationManager manager,String visible){
  if(!MainActivity.showingCalls||!RingWindow.acceptsScreen(lastCall,visible))return false;
  boolean fresh=screenReady();
  readyAt=SystemClock.elapsedRealtime();
  if(!fresh||!lastCall.isEmpty()){
   foregroundEpoch++;
   manager.cancel(INCOMING);
   lastCall="";
  }
  return true;
 }
 static volatile boolean running;
 static boolean healthy(){return running&&checkedAt>0&&SystemClock.elapsedRealtime()-checkedAt<45000;}
 private static volatile long checkedAt;
 static String status(Context ctx){
  NotificationManager m=ctx.getSystemService(NotificationManager.class);
  if(!m.areNotificationsEnabled())return "Notifications blocked in Android settings";
  NotificationChannel ch=m.getNotificationChannel(RING);
  if(ch!=null&&ch.getImportance()==NotificationManager.IMPORTANCE_NONE)return "Incoming calls blocked in Android settings";
  if(!enabled(ctx))return "Call alerts are off";
  if(!running)return "Listener stopped. Turn Call alerts off and on.";
  if(ch!=null&&ch.getSound()==null)return "Incoming call sound is off";
  if(checkedAt==0)return "Listener running. Waiting for a background check.";
  long now=SystemClock.elapsedRealtime();
  return "Background check succeeded "+((now-checkedAt)/1000)+" s ago. "+RingWindow.report(postedAt,now,postedVideo);
 }
 private int failures=0,missingCookie=0;
 private android.net.ConnectivityManager networks;
 private final android.net.ConnectivityManager.NetworkCallback networkEvents=new android.net.ConnectivityManager.NetworkCallback(){
  @Override public void onAvailable(android.net.Network network){
   networkChanged(true);
  }
  @Override public void onLost(android.net.Network network){
   networkChanged(false);
  }
 };
 static boolean enabled(Context c){return c.getSharedPreferences("calls",0).getBoolean("on",false);}
 static void setEnabled(Context c,boolean value){c.getSharedPreferences("calls",0).edit().putBoolean("on",value).apply();MessageJob.schedule(c);if(value)PushService.register(c,true);else PushService.disable(c);}
 static boolean hasCookie(){
  String cookie=CookieManager.getInstance().getCookie(BASE+"/");
  return RingWindow.sessionCookie(cookie)!=null;
 }
 @Override public IBinder onBind(Intent i){return null;}
 private PendingIntent open(){
  Intent i=new Intent(this,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
  return PendingIntent.getActivity(this,0,i,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
 }
 private PendingIntent action(String command,String id,String user){
  Intent i=new Intent(this,CallService.class).setAction(command).putExtra("id",id).putExtra("target",user);
  if(command.equals("decline"))i.setData(Uri.fromParts("connectchat-call",id,null));
  return PendingIntent.getService(this,command.equals("stop")?1:2,i,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
 }
 private Notification listener(String text){
  return new Notification.Builder(this,LISTENER).setSmallIcon(R.drawable.phone).setContentTitle("Vynk alerts")
   .setContentText(text).setOnlyAlertOnce(true).setOngoing(true).setShowWhen(false).setContentIntent(open())
   .addAction(new Notification.Action.Builder(null,"Stop alerts",action("stop","","")).build()).build();
 }
 static void createRingingChannel(NotificationManager manager){
  NotificationChannel ring=new NotificationChannel(RING,"Incoming calls",NotificationManager.IMPORTANCE_HIGH);
  ring.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build());
  ring.enableVibration(true);ring.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);manager.createNotificationChannel(ring);
 }
 @Override public void onCreate(){
  super.onCreate();
  manager=getSystemService(NotificationManager.class);
  NotificationChannel channel=new NotificationChannel(LISTENER,"Call listener",NotificationManager.IMPORTANCE_LOW);
  channel.setShowBadge(false);manager.createNotificationChannel(channel);
  createRingingChannel(manager);
  startForeground(ACTIVE,listener("Checking your connection…"));
  PushService.register(this,false);MessageJob.schedule(this);messageChannel(manager);
  checkedAt=0;postedAt=0;lastCall="";running=true;
  instance=this;expedite();
  networks=getSystemService(android.net.ConnectivityManager.class);
  try{networks.registerDefaultNetworkCallback(networkEvents);}catch(RuntimeException e){networks=null;}
 }
 @Override public int onStartCommand(Intent i,int flags,int startId){
  if(!enabled(this)||(i!=null&&"stop".equals(i.getAction()))){stopAlerts();return START_NOT_STICKY;}
  if(i!=null&&"decline".equals(i.getAction())){
   final String id=i.getStringExtra("id"),target=i.getStringExtra("target");
   if(id!=null&&target!=null){
    synchronized(CallService.class){
     rings.decline(id,SystemClock.elapsedRealtime());
     if(RingWindow.canDismiss(lastCall,id)){
      manager.cancel(INCOMING);lastCall="";
     }
    }
    String owner=RingWindow.sessionCookie(CookieManager.getInstance().getCookie(BASE+"/"));
    if(owner!=null&&!ended)try{actions.execute(()->decline(id,target,owner,0));}
    catch(RejectedExecutionException ignored){}
   }
  }
  return START_STICKY;
 }
 private void decline(String id,String target,String owner,int attempt){
  if(ended||!enabled(this)||!rings.suppressed(id,SystemClock.elapsedRealtime()))return;
  try{
   JSONObject data=new JSONObject().put("target",target)
    .put("payload",new JSONObject().put("type","decline").put("callId",id));
   request("/api/signal",data,networkVersion.get(),owner);
  }catch(Exception ex){
   if(!ended&&attempt<2)try{
    actions.schedule(()->decline(id,target,owner,attempt+1),attempt==0?2:5,TimeUnit.SECONDS);
   }catch(RejectedExecutionException ignored){}
  }
 }
 private void stopAlerts(){ended=true;setEnabled(this,false);manager.cancel(INCOMING);stopSelf();}
 static void messageChannel(NotificationManager m){
  m.createNotificationChannel(new NotificationChannel("messages","New messages",NotificationManager.IMPORTANCE_HIGH));
 }
 private void notifyRing(JSONObject call,long time) throws JSONException{
  String cid=call.getString("id");
  long remaining=RingWindow.remaining(call.getLong("created"),time);
  long epoch=foregroundEpoch;
  if(!RingWindow.shouldRing(remaining,cid.equals(lastCall)&&ringEpoch==epoch,ended,screenReady()))return;
  String title="Incoming "+("video".equals(call.getString("kind"))?"video":"voice")+" call";
  Notification.Builder b=new Notification.Builder(this,RING).setSmallIcon(R.drawable.phone)
    .setContentTitle(title).setContentText("Tap to open Vynk and accept").setCategory(Notification.CATEGORY_CALL)
    .setVisibility(Notification.VISIBILITY_PRIVATE).setTimeoutAfter(remaining).setContentIntent(open()).setAutoCancel(false)
    .addAction(new Notification.Action.Builder(null,"Decline",action("decline",cid,call.getString("caller"))).build())
    .addAction(new Notification.Action.Builder(null,"Open call",open()).build());
  Notification n=b.build();n.flags|=Notification.FLAG_INSISTENT;
  synchronized(CallService.class){
   if(rings.suppressed(cid,SystemClock.elapsedRealtime())||ended||screenReady()||epoch!=foregroundEpoch)return;
   manager.notify(INCOMING,n);lastCall=cid;ringEpoch=epoch;
   postedVideo="video".equals(call.optString("kind"));postedAt=SystemClock.elapsedRealtime();
  }
  if(ended)manager.cancel(INCOMING);
 }
 private JSONObject request(String path,JSONObject body,long version,String owner)throws Exception{
  String cookie=CookieManager.getInstance().getCookie(BASE+"/");
  if(!enabled(this)){stopAlerts();return null;}
  String session=RingWindow.sessionCookie(cookie);
  if(body!=null&&(owner==null||!owner.equals(session)))return null;
  if(session==null)throw new IOException("Session unavailable");
  HttpURLConnection http=(HttpURLConnection)new URL(BASE+path).openConnection();
  try{
   if(body==null)checking=http;
   if(body==null&&version!=networkVersion.get())return null;
   http.setConnectTimeout(body==null?4000:7000);http.setReadTimeout(body==null?4500:7000);http.setInstanceFollowRedirects(false);
   http.setUseCaches(false);http.setRequestProperty("Cookie",cookie);
   if(body!=null){
    http.setRequestMethod("POST");http.setDoOutput(true);http.setRequestProperty("Content-Type","application/json");
    try(OutputStream out=http.getOutputStream()){out.write(body.toString().getBytes("UTF-8"));}
   }
   int status=http.getResponseCode();
   if(ended||(body==null&&version!=networkVersion.get())||!session.equals(RingWindow.sessionCookie(CookieManager.getInstance().getCookie(BASE+"/"))))return null;
   if(status==401){stopAlerts();return null;}
   if(body!=null&&(status==409||status==403||status==400))return null;
   if(status!=200)throw new IOException("Server unavailable");
   try(BufferedReader r=new BufferedReader(new InputStreamReader(http.getInputStream(),"UTF-8"))){
    String line=r.readLine();
    if(line==null||line.length()>4096)throw new IOException("Invalid response");
    return new JSONObject(line);
   }
  }finally{if(body==null)checking=null;http.disconnect();}
 }
 static void testTone(Context context){
  NotificationManager m=context.getSystemService(NotificationManager.class);
  createRingingChannel(m);
  Notification n=new Notification.Builder(context,RING).setContentTitle("Vynk test ring")
    .setContentText("Tap to dismiss. This test ends in 8 seconds.").setSmallIcon(R.drawable.phone)
    .setCategory(Notification.CATEGORY_CALL).setAutoCancel(true).setTimeoutAfter(8000)
    .setContentIntent(PendingIntent.getActivity(context,10,new Intent(context,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),PendingIntent.FLAG_IMMUTABLE))
    .build();
  n.flags|=Notification.FLAG_INSISTENT;m.notify(112,n);
 }
 private boolean online=false;
 @Override public void onTaskRemoved(Intent root){
  super.onTaskRemoved(root);
  taskRemoved=true;
  if(!ended&&enabled(this))expedite();
 }
 private void periodicCheck(){
  long start=SystemClock.elapsedRealtime();
  try{poll();}finally{
   if(!ended)try{
    long now=SystemClock.elapsedRealtime();
    long delay=MessageRule.delay(now,quickUntil,now-start,!lastCall.isEmpty(),failures+missingCookie);
    next=worker.schedule(this::periodicCheck,delay,TimeUnit.MILLISECONDS);
   }catch(RejectedExecutionException ignored){}
  }
 }
 private void poll(){
  if(ended)return;
  try{
   if(!enabled(this)||!manager.areNotificationsEnabled()){stopAlerts();return;}
   if(!hasCookie()){
    manager.cancel(113);
    manager.cancel(INCOMING);lastCall="";online=false;
    if(++missingCookie==2)manager.notify(ACTIVE,listener("Open Vynk to sign in again"));
    if(missingCookie>=6)stopAlerts();
    return;
   }
   missingCookie=0;
   boolean callsAllowed=manager.getNotificationChannel(RING).getImportance()!=NotificationManager.IMPORTANCE_NONE;
   if(screenReady()&&!getSystemService(KeyguardManager.class).isKeyguardLocked()){
    manager.cancel(113);manager.cancel(INCOMING);lastCall="";failures=0;
    if(!online){manager.notify(ACTIVE,listener("Ready for background alerts"));online=true;}return;
   }
   long started=SystemClock.elapsedRealtime();
   long version=networkVersion.get();
   boolean push=PushService.ready(this);
   JSONObject state=request(push?"/api/ringing":"/api/ringing?messages=1",null,version,null);
   if(state==null||ended||version!=networkVersion.get())return;
   checkedAt=SystemClock.elapsedRealtime();
   if(!online){manager.notify(ACTIVE,listener("Listening for calls and messages"));online=true;}
   failures=0;
   JSONObject call=state.optJSONObject("call");
   if(call==null||!callsAllowed){manager.cancel(INCOMING);lastCall="";}
   else notifyRing(call,state.getLong("serverTime")+(SystemClock.elapsedRealtime()-started));
   if(!ended&&!push)MessageJob.post(this,state,SystemClock.elapsedRealtime()-started,false);
  }catch(Exception ex){
   if(!ended&&++failures==2){online=false;manager.notify(ACTIVE,listener("Connection unavailable. Retrying…"));}
  }
 }
 @Override public void onDestroy(){
  ended=true;running=false;if(instance==this)instance=null;
  if(networks!=null)try{networks.unregisterNetworkCallback(networkEvents);}catch(RuntimeException ignored){}
  actions.shutdownNow();worker.shutdownNow();synchronized(CallService.class){lastCall="";postedAt=0;manager.cancel(INCOMING);}stopForeground(STOP_FOREGROUND_REMOVE);super.onDestroy();
 }
}
