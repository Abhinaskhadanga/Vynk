package in.vynk.cloud;
import android.content.Context;
import android.content.pm.*;
import android.net.ConnectivityManager;
import android.os.Build;
import java.io.*;
import java.net.*;
import java.util.Arrays;
import org.json.JSONObject;

// The feed cannot supply a host or arbitrary file path. Only same-signer upgrades qualify.
final class UpdateClient {
 static final long INTERVAL=6L*60*60*1000;
 static boolean unmetered(Context c){
  ConnectivityManager cm=c.getSystemService(ConnectivityManager.class);
  return cm!=null&&cm.getActiveNetwork()!=null&&!cm.isActiveNetworkMetered();
 }
 private static HttpURLConnection connect(String path)throws IOException{
  HttpURLConnection c=(HttpURLConnection)new URL(MainActivity.SITE+path).openConnection();
  c.setConnectTimeout(9000);c.setReadTimeout(18000);c.setUseCaches(false);
  c.setInstanceFollowRedirects(false);c.setRequestProperty("Cache-Control","no-cache");
  c.setRequestProperty("Accept-Encoding","identity");
  try{if(c.getResponseCode()!=200)throw new IOException();return c;}
  catch(IOException e){c.disconnect();throw e;}
 }
 static ReleaseCheck latest()throws Exception{
  HttpURLConnection c=connect("/android-release.json");
  try(InputStream in=c.getInputStream()){
   ByteArrayOutputStream buf=new ByteArrayOutputStream();
   byte[] chunk=new byte[1024];int n;
   while((n=in.read(chunk))!=-1){if(buf.size()+n>4096)throw new IOException();buf.write(chunk,0,n);}
   JSONObject o=new JSONObject(buf.toString("UTF-8"));
   ReleaseCheck r=new ReleaseCheck(o.getString("version"),o.getInt("versionCode"),o.getInt("bytes"),o.getString("sha256"));
   if(!"in.vynk.cloud".equals(o.getString("packageName"))||!r.path().equals(o.getString("path")))throw new IOException();
   return r;
  }finally{c.disconnect();}
 }
 private static Signature[] signers(PackageInfo info){
  if(Build.VERSION.SDK_INT<28)return info.signatures;
  return info.signingInfo==null?null:info.signingInfo.getApkContentsSigners();
 }
 static synchronized boolean stage(Context ctx,ReleaseCheck r,boolean allowMetered)throws Exception{
  PackageManager pm=ctx.getPackageManager();
  int flags=Build.VERSION.SDK_INT>=28?PackageManager.GET_SIGNING_CERTIFICATES:PackageManager.GET_SIGNATURES;
  PackageInfo installed=pm.getPackageInfo(ctx.getPackageName(),flags);
  if(r.code<=installed.versionCode)throw new IOException();
  File file=UpdateProvider.file(ctx),tmp=null;
  try{
   if(!r.reusable(file)){
    if(!allowMetered&&!unmetered(ctx))return false;
    tmp=File.createTempFile("vynk-",".apk",ctx.getCacheDir());
    HttpURLConnection c=connect(r.path());
    try(InputStream in=c.getInputStream();FileOutputStream out=new FileOutputStream(tmp)){
     r.copy(new FilterInputStream(in){
      @Override public int read(byte[] b,int offset,int len)throws IOException{
       if(Thread.currentThread().isInterrupted()||(!allowMetered&&!unmetered(ctx)))throw new InterruptedIOException();
       return super.read(b,offset,len);
      }
     },out);
    }finally{c.disconnect();}
   }
   PackageInfo apk=pm.getPackageArchiveInfo((tmp==null?file:tmp).getAbsolutePath(),flags);
   Signature[] own=signers(installed);
   if(apk==null||!r.matches(installed.versionCode,apk.versionCode,apk.versionName,apk.packageName,
     own!=null&&own.length>0&&Arrays.equals(own,signers(apk))))throw new IOException();
   if(tmp!=null&&!tmp.renameTo(file))throw new IOException();
   return true;
  }finally{if(tmp!=null)tmp.delete();}
 }
}
