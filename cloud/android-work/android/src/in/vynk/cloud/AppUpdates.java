package in.vynk.cloud;
import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.View;
import android.widget.*;
import android.os.Handler;
import android.os.Looper;

final class AppUpdates {
 private final MainActivity host;
 private Button notice;
 private boolean busy,manual,waiting,ready,alwaysShow;
 private final Handler timer=new Handler(Looper.getMainLooper());
 private final Runnable periodic=new Runnable(){
  public void run(){
   if(visible()){check(false);timer.postDelayed(this,UpdateClient.INTERVAL);}
  }
 };
 void pause(){timer.removeCallbacks(periodic);}
 private long last;
 private ReleaseCheck available;
 private PackageInfo installed;
 AppUpdates(MainActivity a){host=a;}
 private boolean visible(){return host.canShowUpdates();}
 void attach(Button b,boolean always){
  alwaysShow=always;notice=b;b.setAllCaps(false);b.setOnClickListener(v->check(true));
  b.setVisibility(always?View.VISIBLE:View.GONE);
  if(available!=null)announce();
 }
 void resume(){
  pause();
  SharedPreferences prefs=host.getSharedPreferences("vynk-release",Context.MODE_PRIVATE);
  try{
   PackageInfo current=host.getPackageManager().getPackageInfo(host.getPackageName(),0);
   if(prefs.getInt("opened",0)!=current.versionCode){
    prefs.edit().putInt("opened",current.versionCode).apply();
    if(current.lastUpdateTime>current.firstInstallTime)message("Vynk "+current.versionName+" installed");
   }
  }catch(PackageManager.NameNotFoundException ignored){}
  int cached=prefs.getInt("cached",0);
  long elapsed=SystemClock.elapsedRealtime()-last;
  boolean due=last==0||elapsed>=UpdateClient.INTERVAL||cached>prefs.getInt("opened",0)
    ||(available!=null&&!ready&&UpdateClient.unmetered(host));
  timer.postDelayed(periodic, due?UpdateClient.INTERVAL:UpdateClient.INTERVAL-elapsed);
  if(waiting){
   waiting=false;
   if(available!=null&&host.getPackageManager().canRequestPackageInstalls())download(available);
   else message("Install permission was not granted. You can try again from Check for updates.");
  }else if(due)check(false);
 }
 private void message(String text){if(visible())Toast.makeText(host,text,Toast.LENGTH_LONG).show();}
 void check(boolean requested){
  if(busy){if(requested){manual=true;message("Update already in progress");}return;}
  manual=requested;busy=true;last=SystemClock.elapsedRealtime();
  if(requested)message("Checking for updates…");
  new Thread(()->{
   try{
    PackageInfo info=host.getPackageManager().getPackageInfo(host.getPackageName(),0);
    ReleaseCheck r=UpdateClient.latest();
    boolean staged=false;
    if(r.code>info.versionCode){
     try{staged=UpdateClient.stage(host.getApplicationContext(),r,false);}
     catch(Exception ignored){} // Manual retry is still useful after a failed download.
    }
    final boolean cached=staged;
    host.getSharedPreferences("vynk-release",Context.MODE_PRIVATE).edit().remove("cached").apply();
    host.runOnUiThread(()->{
     busy=false;installed=info;
     if(host.isDestroyed())return;
     if(r.code>info.versionCode){available=r;ready=cached;announce();if(manual&&visible())offer(r);}
     else{
      available=null;ready=false;
      if(notice!=null){notice.setVisibility(alwaysShow?View.VISIBLE:View.GONE);notice.setText("Check for updates");notice.setOnClickListener(v->check(true));}
      if(manual&&visible()&&r.code==info.versionCode)new AlertDialog.Builder(host).setTitle("Vynk Cloud "+info.versionName)
       .setMessage("You’re up to date. New releases download automatically on unmetered networks. You choose when to install.")
       .setPositiveButton("OK",null).show();
      else if(manual)message("This device has a newer version than the public release.");
     }
    });
   }catch(Exception e){host.runOnUiThread(()->{busy=false;last=0;if(manual)message("Could not check for updates. Check your connection and try again.");});}
  }).start();
 }
 private void announce(){
  if(notice==null||available==null)return;
  notice.setText((ready?"Install downloaded Vynk ":"Update Vynk to ")+available.version+"  →");
  notice.setVisibility(View.VISIBLE);notice.setOnClickListener(v->check(true));
 }
 private void offer(ReleaseCheck r){
  if(busy||!visible())return;
  new AlertDialog.Builder(host).setTitle("Update Vynk to "+r.version+"?")
   .setMessage("Installed version "+installed.versionName+(ready?"\nDownloaded ":"\nDownload size ")+((r.size+99999)/100000/10.0)+" MB"+(ready?"":"\nDownloading now may use mobile data.")+"\n\nAndroid will ask you to confirm. Finish calls and live sharing first. Update over the current app to keep chats and settings.")
   .setNeutralButton("Back up first",(d,w)->host.openBackupForUpdate())
   .setNegativeButton("Later",null).setPositiveButton(ready?"Install":"Download now",(d,w)->{
    if(host.getPackageManager().canRequestPackageInstalls())download(r);
    else new AlertDialog.Builder(host).setTitle("Allow updates from Vynk")
     .setMessage("Android requires permission to install this update. Allow this source, then return to Vynk. You can turn it off again after updating.")
     .setNegativeButton("Cancel",null).setPositiveButton("Open settings",(a,b)->{
      try{waiting=true;host.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+host.getPackageName())));}
      catch(RuntimeException e){waiting=false;fallback();}
     }).show();
   }).show();
 }
 private void fallback(){
  if(!visible())return;
  new AlertDialog.Builder(host).setTitle("Update unavailable")
   .setMessage("The update could not be downloaded, verified or opened. Your installed version is unchanged. Try again or use the Vynk website.")
   .setNegativeButton("Close",null).setPositiveButton("Open website",(d,w)->host.openUpdateSite()).show();
 }
 private void download(ReleaseCheck r){
  if(busy||!visible())return;
  busy=true;
  if(notice!=null){notice.setVisibility(View.VISIBLE);notice.setText((ready?"Verifying Vynk ":"Downloading Vynk ")+r.version+"…");}
  new Thread(()->{
   try{
    // Permission settings may have kept this activity away through another release.
    ReleaseCheck current=UpdateClient.latest();
    if(!r.sameRelease(current)){
     host.runOnUiThread(()->{busy=false;ready=false;available=null;if(visible())check(true);});
     return;
    }
    UpdateClient.stage(host.getApplicationContext(),r,true);
    host.runOnUiThread(()->{
     busy=false;ready=true;announce();
     if(!visible())return;
     try{
      android.webkit.CookieManager.getInstance().flush();
      host.startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(UpdateProvider.URI,UpdateProvider.TYPE)
       .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
     }catch(RuntimeException e){fallback();}
    });
   }catch(Exception e){host.runOnUiThread(()->{busy=false;ready=false;announce();fallback();});}
  }).start();
 }
}
