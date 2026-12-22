package in.connectchat.stable;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.hardware.display.*;
import android.media.*;
import android.media.projection.*;
import android.os.*;
import android.webkit.WebResourceResponse;
import java.io.*;
import java.util.*;

public final class ScreenService extends Service {
 static final int REQUEST=48;
 static volatile String grant;
 private static volatile byte[] latest;
 private static long frameNumber;
 private static volatile long readAt;
 private MediaProjection projection;
 private VirtualDisplay display;
 private volatile ImageReader reader;
 private java.nio.ByteBuffer pixels;
 private HandlerThread thread;
 private String token;
 private long last;
 private final Handler main=new Handler(Looper.getMainLooper());
 private final MediaProjection.Callback callback=new MediaProjection.Callback(){
  @Override public void onStop(){finishShare();}
  @Override public void onCapturedContentResize(int w,int h){
   if(display!=null&&w>0&&h>0)try{resize(w,h);}catch(RuntimeException e){finishShare();}
  }
 };
 public IBinder onBind(Intent i){return null;}
 static synchronized String begin(Activity a){
  if(grant!=null)return "";
  try{
   String value=UUID.randomUUID().toString();
   a.startActivityForResult(a.getSystemService(MediaProjectionManager.class).createScreenCaptureIntent(),REQUEST);
   grant=value;latest=null;return value;
  }catch(RuntimeException e){return "";}
 }
 static synchronized void end(Context c,String key){
  if(key==null||!key.equals(grant))return;
  grant=null;latest=null;c.stopService(new Intent(c,ScreenService.class));
 }
 static synchronized WebResourceResponse frame(String key){
  boolean valid=key!=null&&key.equals(grant);
  byte[] image=valid?latest:null;
  if(valid)readAt=SystemClock.elapsedRealtime();
  Map<String,String> headers=new HashMap<>();
  headers.put("Cache-Control","no-store");
  if(image!=null)headers.put("X-Vynk-Frame",Long.toString(frameNumber));
  return new WebResourceResponse("image/jpeg",null,!valid?410:image==null?204:200,!valid?"Stopped":image==null?"Waiting":"OK",
   headers,new ByteArrayInputStream(image==null?new byte[0]:image));
 }
 private void finishShare(){end(this,token);stopSelf();}
 private final Runnable check=new Runnable(){public void run(){
  if(!token.equals(grant)||SystemClock.elapsedRealtime()-readAt>6500||!getSystemService(PowerManager.class).isInteractive()||getSystemService(KeyguardManager.class).isKeyguardLocked()){finishShare();return;}
  main.postDelayed(this,500);
 }};
 @Override public int onStartCommand(Intent i,int flags,int startId){
  if(i==null||"stop".equals(i.getAction())){finishShare();return START_NOT_STICKY;}
  token=i.getStringExtra("grant");
  if(token==null||!token.equals(grant)){stopSelf();return START_NOT_STICKY;}
  try{
   NotificationManager nm=getSystemService(NotificationManager.class);
   nm.createNotificationChannel(new NotificationChannel("sharing","Screen sharing",NotificationManager.IMPORTANCE_LOW));
   PendingIntent stop=PendingIntent.getService(this,48,new Intent(this,ScreenService.class).setAction("stop"),PendingIntent.FLAG_IMMUTABLE);
   startForeground(148,new Notification.Builder(this,"sharing").setSmallIcon(R.drawable.phone).setOngoing(true)
    .setContentTitle("Vynk is sharing your screen").setContentText("Tap to stop sharing").setContentIntent(stop)
    .addAction(new Notification.Action.Builder(null,"Stop sharing",stop).build()).build());
   Intent data=i.getParcelableExtra("permission");
   projection=getSystemService(MediaProjectionManager.class).getMediaProjection(RESULT_CODE,data);
   projection.registerCallback(callback,main);
   thread=new HandlerThread("VynkScreen");thread.start();
   android.util.DisplayMetrics dm=new android.util.DisplayMetrics();
   getSystemService(android.view.WindowManager.class).getDefaultDisplay().getRealMetrics(dm);
   resize(dm.widthPixels,dm.heightPixels);
   readAt=SystemClock.elapsedRealtime();main.postDelayed(check,500);
  }catch(RuntimeException e){finishShare();}
  return START_NOT_STICKY;
 }
 private static final int RESULT_CODE=Activity.RESULT_OK;
 private void resize(int width,int height){
  double scale=Math.min(1,960.0/Math.max(width,height));
  int w=Math.max(2,((int)(width*scale))&~1),h=Math.max(2,((int)(height*scale))&~1);
  if(reader!=null&&reader.getWidth()==w&&reader.getHeight()==h)return;
  ImageReader old=reader;
  reader=ImageReader.newInstance(w,h,PixelFormat.RGBA_8888,3);
  synchronized(ScreenService.class){if(token.equals(grant))latest=null;}
  reader.setOnImageAvailableListener(this::capture,new Handler(thread.getLooper()));
  int dpi=getResources().getConfiguration().densityDpi;
  if(display==null)display=projection.createVirtualDisplay("Vynk",w,h,dpi,DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,reader.getSurface(),null,main);
  else{display.resize(w,h,dpi);display.setSurface(reader.getSurface());}
  if(old!=null)old.close();
 }
 private void capture(ImageReader src){
  try(Image image=src.acquireLatestImage()){
   long now=SystemClock.elapsedRealtime();
   if(image==null||now-last<90||!token.equals(grant))return;
   last=now;
   Image.Plane plane=image.getPlanes()[0];
   int w=image.getWidth(),h=image.getHeight();
   if(src!=reader||plane.getPixelStride()!=4)return;
   java.nio.ByteBuffer raw=ScreenRows.contiguous(plane.getBuffer(),w,h,plane.getRowStride(),pixels);
   if(plane.getRowStride()!=w*4)pixels=raw;
   Bitmap part=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
   try{
    part.copyPixelsFromBuffer(raw);
    ByteArrayOutputStream out=new ByteArrayOutputStream();
    if(!part.compress(Bitmap.CompressFormat.JPEG,78,out))return;
    synchronized(ScreenService.class){if(src==reader&&token.equals(grant)){
     byte[] next=out.toByteArray();
     if(!Arrays.equals(latest,next)){latest=next;frameNumber++;}
    }}
   }finally{part.recycle();}
  }catch(RuntimeException ignored){}
 }
 @Override public void onDestroy(){
  main.removeCallbacksAndMessages(null);
  synchronized(ScreenService.class){if(token!=null&&token.equals(grant)){grant=null;latest=null;}}
  if(display!=null)display.release();
  if(reader!=null)reader.close();
  if(projection!=null){projection.unregisterCallback(callback);projection.stop();}
  if(thread!=null)thread.quitSafely();
  super.onDestroy();
 }
}
