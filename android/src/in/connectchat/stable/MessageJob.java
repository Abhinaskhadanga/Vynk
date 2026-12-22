package in.connectchat.stable;

import android.app.*;
import android.app.job.*;
import android.content.*;
import android.os.SystemClock;
import android.webkit.CookieManager;
import java.net.*;
import java.io.*;
import org.json.JSONObject;

// Independent, deferred fallback when the foreground listener is unavailable.
public final class MessageJob extends JobService {
 private static final int JOB=5161, MESSAGE=113;
 private volatile JobParameters active;
 static void schedule(Context c){
  JobScheduler scheduler=c.getSystemService(JobScheduler.class);
  if(PushService.ready(c)){scheduler.cancel(JOB);return;}
  try{
   if(!CallService.enabled(c)){
    scheduler.cancel(JOB); c.getSystemService(NotificationManager.class).cancel(MESSAGE);return;
   }
   if(scheduler.getPendingJob(JOB)==null)
    scheduler.schedule(new JobInfo.Builder(JOB,new ComponentName(c,MessageJob.class))
     .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).setPeriodic(900000L).build());
  }catch(RuntimeException ignored){}
 }
 static SharedPreferences prefs(Context c){return c.getSharedPreferences("message-alerts",MODE_PRIVATE);}
 static synchronized void post(Context c,JSONObject data,long elapsed,boolean backup){
  NotificationManager nm=c.getSystemService(NotificationManager.class);
  SharedPreferences p=prefs(c);
  String owner=data.optString("messageOwner","");
  if(owner.isEmpty()||!CallService.enabled(c))return;
  long id=data.optLong("messageId"),remaining=data.optLong("messageTTL")-elapsed;
  boolean locked=c.getSystemService(KeyguardManager.class).isKeyguardLocked();
  boolean visible=CallService.screenReady()&&!locked;
  if(visible||id==0||remaining<=0){nm.cancel(MESSAGE);return;}
  CallService.messageChannel(nm);
  boolean allowed=nm.areNotificationsEnabled()&&nm.getNotificationChannel("messages").getImportance()!=NotificationManager.IMPORTANCE_NONE;
  String key="last."+owner;
  if(!MessageRule.deliver(id,p.getLong(key,0),CallService.enabled(c),allowed,visible,remaining))return;
  Intent intent=new Intent(c,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
  PendingIntent open=PendingIntent.getActivity(c,113,intent,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
  String timing=MessageRule.timing(data.optLong("messageAgeMs",-1),elapsed);
  String record=java.text.DateFormat.getTimeInstance().format(new java.util.Date())+" · "+(locked?"locked":"unlocked")+
    (CallService.taskRemoved?" · swiped away":"")+(data.optBoolean("firebase")?" · Firebase":backup?" · backup":" · listener")+"\n"+timing;
  nm.notify(MESSAGE,new Notification.Builder(c,"messages").setSmallIcon(R.drawable.message)
   .setContentTitle("Vynk").setContentText("New message").setAutoCancel(true)
   .setContentIntent(open).setCategory(Notification.CATEGORY_MESSAGE)
   .setVisibility(Notification.VISIBILITY_PRIVATE).setTimeoutAfter(Math.min(86400000L,remaining)).build());
  p.edit().putString("previous",p.getString("latest","")).putString("latest",record)
   .putLong(key,id).putLong("posted",System.currentTimeMillis())
   .putBoolean("locked",locked).putBoolean("backup",backup).apply();
 }
 @Override public boolean onStartJob(JobParameters job){
  if(!CallService.enabled(this)||PushService.ready(this)||CallService.healthy()||CallService.screenReady())return false;
  active=job;
  new Thread(()->{
   HttpURLConnection h=null;
   try{
    long start=SystemClock.elapsedRealtime();
    String base=MainActivity.SITE,cookie=CookieManager.getInstance().getCookie(base+"/");
    String session=RingWindow.sessionCookie(cookie);
    if(session==null)return;
    h=(HttpURLConnection)new URL(base+"/api/ringing?messages=1").openConnection();
    h.setRequestProperty("Cookie",cookie);h.setUseCaches(false);h.setInstanceFollowRedirects(false);
    h.setConnectTimeout(5000);h.setReadTimeout(5000);
    if(h.getResponseCode()!=200)return;
    try(BufferedReader r=new BufferedReader(new InputStreamReader(h.getInputStream(),"UTF-8"))){
     String line=r.readLine();
     if(line!=null&&line.length()<4096&&active==job&&session.equals(RingWindow.sessionCookie(CookieManager.getInstance().getCookie(base+"/"))))
      post(this,new JSONObject(line),SystemClock.elapsedRealtime()-start,true);
    }
   }catch(Exception ignored){}
   finally{if(h!=null)h.disconnect();finishCheck(job);}
  },"Vynk-unread").start();
  return true;
 }
 private void finishCheck(JobParameters job){
  new android.os.Handler(getMainLooper()).post(()->{if(active==job){active=null;jobFinished(job,false);}});
 }
 @Override public boolean onStopJob(JobParameters job){active=null;return false;}
 static void report(Activity a){
  NotificationManager m=a.getSystemService(NotificationManager.class);
  CallService.messageChannel(m);
  SharedPreferences p=prefs(a);
  boolean allowed=m.areNotificationsEnabled()&&m.getNotificationChannel("messages").getImportance()!=NotificationManager.IMPORTANCE_NONE;
  long t=p.getLong("posted",0);
  String status=!allowed?"Allow message notifications in Android settings.":!CallService.enabled(a)?"Turn on Alerts in the top bar.":!CallService.running?"Listener stopped. Turn Alerts off and on.":"Listener running";
  if(allowed&&CallService.enabled(a))status+=PushService.ready(a)?" · Firebase verified":" · Polling fallback";
  String recent=t==0?"No message alert recorded.":"Last alert posted "+java.text.DateFormat.getDateTimeInstance().format(new java.util.Date(t))+" · "+(p.getBoolean("locked",false)?"locked":"unlocked")+" · "+(p.getBoolean("backup",false)?"backup check":"listener");
  String previous=p.getString("previous","");
  recent=p.getString("latest",recent)+(previous.isEmpty()?"":"\n\n"+previous);
  new AlertDialog.Builder(a).setTitle("Message alert check").setMessage(status+"\n\n"+recent+"\n\nUse different accounts. Lock this phone and send it a new message from the other phone. Check the notification, then reopen this panel to compare the time. Repeat after swiping Vynk away, then switch phones. Times are estimates. Verify sound and visibility on the phone.")
   .setNegativeButton("Retry push",(dialog,which)->PushService.register(a,true))
   .setNeutralButton("Clear results",(dialog,which)->p.edit().remove("posted").remove("previous").remove("latest").apply())
   .setPositiveButton("Done",null).show();
 }
}
