package in.vynk.cloud;
import android.app.job.*;
import android.content.*;
import android.os.*;

public final class UpdateJob extends JobService {
 private static final int ID=5202;
 private Thread work;
 static void schedule(Context c){
  try{
   JobScheduler scheduler=c.getSystemService(JobScheduler.class);
   if(scheduler.getPendingJob(ID)==null)
    scheduler.schedule(new JobInfo.Builder(ID,new ComponentName(c,UpdateJob.class))
     .setRequiredNetworkType(JobInfo.NETWORK_TYPE_UNMETERED).setPersisted(true)
     .setPeriodic(UpdateClient.INTERVAL).build());
  }catch(RuntimeException ignored){} // Foreground checks remain available.
 }
 @Override public boolean onStartJob(JobParameters params){
  work=new Thread(()->{
   try{
    int installed=getPackageManager().getPackageInfo(getPackageName(),0).versionCode;
    ReleaseCheck r=UpdateClient.latest();
    if(r.code>installed&&!Thread.currentThread().isInterrupted()&&UpdateClient.stage(this,r,false))
     getSharedPreferences("vynk-release",MODE_PRIVATE).edit().putInt("cached",r.code).apply();
   }catch(Exception ignored){} // Try again next time Android allows the periodic job.
   finally{
    Thread task=Thread.currentThread();
    new Handler(Looper.getMainLooper()).post(()->{
     if(work==task){work=null;jobFinished(params,false);}
    });
   }
  },"Vynk upgrade check");
  work.start();return true;
 }
 @Override public boolean onStopJob(JobParameters params){
  if(work!=null)work.interrupt();
  work=null;return true;
 }
}
