package in.connectchat.stable;
import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.View;
import android.widget.*;
import java.io.*;
import java.net.*;
import java.util.Arrays;
import org.json.JSONObject;

final class AppUpdates {
 private final MainActivity host;
 private Button notice;
 private boolean busy,manual,waiting,ready;
 private long last;
 private ReleaseCheck available;
 private PackageInfo installed;
 AppUpdates(MainActivity a){host=a;}
 private boolean visible(){return host.canShowUpdates();}
 void attach(Button b,boolean always){
  notice=b;b.setAllCaps(false);b.setOnClickListener(v->check(true));
  b.setVisibility(always?View.VISIBLE:View.GONE);
  if(available!=null)announce();
 }
 void resume(){
  SharedPreferences prefs=host.getSharedPreferences("vynk-release",Context.MODE_PRIVATE);
  try{
   PackageInfo current=host.getPackageManager().getPackageInfo(host.getPackageName(),0);
   if(prefs.getInt("opened",0)!=current.versionCode){
    prefs.edit().putInt("opened",current.versionCode).apply();
    if(current.lastUpdateTime>current.firstInstallTime)message("Vynk "+current.versionName+" installed");
   }
  }catch(PackageManager.NameNotFoundException ignored){}
  if(waiting){
   waiting=false;
   if(available!=null&&host.getPackageManager().canRequestPackageInstalls())download(available);
   else message("Install permission was not granted. You can try again from Check for updates.");
  }else if(last==0||SystemClock.elapsedRealtime()-last>21600000L)check(false);
 }
 private void message(String text){if(visible())Toast.makeText(host,text,Toast.LENGTH_LONG).show();}
 private HttpURLConnection connect(String path)throws Exception{
  HttpURLConnection c=(HttpURLConnection)new URL(MainActivity.SITE+path).openConnection();
  c.setConnectTimeout(9000);c.setReadTimeout(18000);c.setUseCaches(false);
  c.setInstanceFollowRedirects(false);c.setRequestProperty("Cache-Control","no-cache");
  c.setRequestProperty("Accept-Encoding","identity");
  try{if(c.getResponseCode()!=200)throw new IOException();return c;}
  catch(Exception e){c.disconnect();throw e;}
 }
 private ReleaseCheck latest()throws Exception{
  HttpURLConnection c=connect("/android-release.json");
  try(InputStream in=c.getInputStream()){
   ByteArrayOutputStream buf=new ByteArrayOutputStream();
   byte[] chunk=new byte[1024];int n;
   while((n=in.read(chunk))!=-1){if(buf.size()+n>4096)throw new IOException();buf.write(chunk,0,n);}
   JSONObject o=new JSONObject(buf.toString("UTF-8"));
   return new ReleaseCheck(o.getString("version"),o.getInt("versionCode"),o.getInt("bytes"),o.getString("sha256"));
  }finally{c.disconnect();}
 }
 void check(boolean requested){
  if(busy){if(requested){manual=true;message("Update already in progress");}return;}
  manual=requested;busy=true;last=SystemClock.elapsedRealtime();
  if(requested)message("Checking for updates…");
  new Thread(()->{
   try{
    PackageInfo info=host.getPackageManager().getPackageInfo(host.getPackageName(),PackageManager.GET_SIGNATURES);
    ReleaseCheck r=latest();
    boolean cached=r.code>info.versionCode&&r.reusable(UpdateProvider.file(host));
    host.runOnUiThread(()->{
     busy=false;installed=info;
     if(host.isDestroyed())return;
     if(r.code>info.versionCode){available=r;ready=cached;announce();if(manual&&visible())offer(r);}
     else{
      available=null;ready=false;
      if(notice!=null){notice.setText("Check for updates");notice.setOnClickListener(v->check(true));}
      if(manual&&visible()&&r.code==info.versionCode)new AlertDialog.Builder(host).setTitle("Vynk "+info.versionName)
       .setMessage("You’re up to date. Refresh reloads chats. New app features arrive through Android updates.")
       .setPositiveButton("OK",null).show();
      else if(manual)message("This device has a newer version than the public release.");
     }
    });
   }catch(Exception e){host.runOnUiThread(()->{busy=false;if(manual)message("Could not check for updates. Check your connection and try again.");});}
  }).start();
 }
 private void announce(){
  if(notice==null)return;
  notice.setText((ready?"Install downloaded Vynk ":"Update Vynk to ")+available.version+"  →");
  notice.setVisibility(View.VISIBLE);notice.setOnClickListener(v->check(true));
 }
 private void offer(ReleaseCheck r){
  if(busy||!visible())return;
  new AlertDialog.Builder(host).setTitle("Update Vynk to "+r.version+"?")
   .setMessage("Installed version "+installed.versionName+"\nDownload size "+((r.size+99999)/100000/10.0)+" MB\n\nAndroid will ask you to confirm. Finish calls and live sharing first. Update over the current app to keep chats and settings.")
   .setNeutralButton("Back up first",(d,w)->host.openBackupForUpdate())
   .setNegativeButton("Later",null).setPositiveButton(ready?"Install":"Update",(d,w)->{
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
   File tmp=null;
   try{
    // Permission settings may have kept this activity away through another release.
    ReleaseCheck current=latest();
    if(!r.sameRelease(current)){
     host.runOnUiThread(()->{busy=false;ready=false;available=null;if(visible())check(true);});
     return;
    }
    File archive=UpdateProvider.file(host);
    if(!r.reusable(archive)){
     tmp=File.createTempFile("vynk-",".apk",host.getCacheDir());
     HttpURLConnection c=connect(r.path());
     try(InputStream in=c.getInputStream();FileOutputStream out=new FileOutputStream(tmp)){r.copy(in,out);}
     finally{c.disconnect();}
     archive=tmp;
    }
    PackageInfo apk=host.getPackageManager().getPackageArchiveInfo(archive.getAbsolutePath(),PackageManager.GET_SIGNATURES);
    if(apk==null||!r.matches(installed.versionCode,apk.versionCode,apk.versionName,apk.packageName,
      installed.signatures!=null&&installed.signatures.length>0&&Arrays.equals(installed.signatures,apk.signatures)))throw new IOException();
    if(host.isDestroyed())return;
    if(tmp!=null&&!tmp.renameTo(UpdateProvider.file(host)))throw new IOException();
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
   finally{if(tmp!=null)tmp.delete();}
  }).start();
 }
}
