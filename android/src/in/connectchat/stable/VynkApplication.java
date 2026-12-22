package in.connectchat.stable;
import android.app.Application;
import android.content.Context;
import com.google.firebase.*;

public final class VynkApplication extends Application {
 public void onCreate(){
  super.onCreate();
  String key=PushService.prefs(this).getString("client","");
  if(!key.isEmpty())initialize(this,key);
 }
 static synchronized boolean initialize(Context c,String key){
  try{
   if(FirebaseApp.getApps(c).isEmpty()){
    FirebaseOptions options=new FirebaseOptions.Builder()
     .setProjectId("vynk-7d16b").setGcmSenderId("1094923452800")
     .setApplicationId("1:1094923452800:android:5dee8ab6a5e98922400165").setApiKey(key).build();
    FirebaseApp.initializeApp(c.getApplicationContext(),options);
   }
   return true;
  }catch(RuntimeException unavailable){return false;}
 }
}
