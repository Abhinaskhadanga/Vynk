package in.connectchat.stable;

import android.app.*;
import android.content.*;
import android.graphics.Color;
import android.hardware.biometrics.BiometricPrompt;
import android.os.*;
import android.view.*;
import android.webkit.JsPromptResult;
import android.widget.*;
import android.security.keystore.*;
import java.security.*;
import javax.crypto.*;

final class AppLock {
 private final Activity activity;
 private final SharedPreferences prefs;
 private final LockState state;
 private final Runnable open;
 private Dialog shield;
 private TextView status;
 private CancellationSignal signal;
 private JsPromptResult change;
 private static final int SECURE=WindowManager.LayoutParams.FLAG_SECURE;

 AppLock(Activity a,Runnable openContent){
  activity=a;open=openContent;
  prefs=a.getSharedPreferences("app_lock",Context.MODE_PRIVATE);
  state=new LockState(prefs.getBoolean("enabled",false));
  if(state.enabled())activity.getWindow().addFlags(SECURE);
 }
 boolean locked(){return state.locked();}
 private void conceal(){
  if(locked()){
   MainActivity.showingCalls=false;
   activity.findViewById(android.R.id.content).setVisibility(View.INVISIBLE);
   View focus=activity.getCurrentFocus();
   if(focus!=null)activity.getSystemService(android.view.inputmethod.InputMethodManager.class).hideSoftInputFromWindow(focus.getWindowToken(),0);
  }
 }
 void pause(){state.pause();conceal();}
 void stop(){
  state.stop();
  if(signal!=null){signal.cancel();signal=null;}
  if(change!=null){change.cancel();change=null;}
  if(shield!=null){shield.dismiss();shield=null;status=null;}
 }
 void resume(){
  state.resume();
  if(locked())show();else open.run();
 }
 private void show(){
  conceal();
  if(shield==null){
   shield=new Dialog(activity,android.R.style.Theme_Material_NoActionBar_Fullscreen);
   shield.setCancelable(false);shield.getWindow().addFlags(SECURE);
   LinearLayout body=new LinearLayout(activity);
   body.setBackgroundColor(0xff101633);body.setGravity(Gravity.CENTER);
   body.setOrientation(LinearLayout.VERTICAL);
   int pad=(int)(28*activity.getResources().getDisplayMetrics().density);
   body.setPadding(pad,pad,pad,pad);
   TextView title=new TextView(activity);title.setText("Vynk is locked");
   title.setTextSize(29);title.setLetterSpacing(-.035f);title.setGravity(Gravity.CENTER);title.setTextColor(Color.WHITE);body.addView(title);
   status=new TextView(activity);status.setTextSize(16);status.setGravity(Gravity.CENTER);
   status.setTextColor(0xffdae4fa);status.setPadding(0,pad,0,pad);
   status.setText("Use your fingerprint or supported face unlock.");body.addView(status);
   Button retry=new Button(activity);retry.setText("Unlock Vynk");retry.setAllCaps(false);retry.setTextColor(Color.WHITE);retry.setTextSize(17);
   android.graphics.drawable.GradientDrawable shape=new android.graphics.drawable.GradientDrawable();
   shape.setCornerRadius(pad);shape.setColor(0xff0769e7);retry.setBackground(shape);
   retry.setOnClickListener(v->authenticate("unlock"));body.addView(retry,new LinearLayout.LayoutParams(-1,-2));
   Button leave=new Button(activity);leave.setText("Close");leave.setAllCaps(false);leave.setTextColor(0xffc8ddff);leave.setBackgroundColor(Color.TRANSPARENT);
   leave.setOnClickListener(v->activity.moveTaskToBack(true));body.addView(leave);
   shield.setContentView(body);shield.show();
  }
  if(!state.pending())authenticate("unlock");
 }
 void handle(String op,JsPromptResult result){
  if(locked()){result.cancel();return;}
  if("status".equals(op)){result.confirm(state.enabled()?"on":Build.VERSION.SDK_INT>=28?"off":"unsupported");return;}
  if("now".equals(op)&&state.enabled()){
   result.confirm("ok");state.lock();show();return;
  }
  if(state.pending()||Build.VERSION.SDK_INT<28||!("enable".equals(op)||"disable".equals(op))){
   result.cancel();return;
  }
  change=result;authenticate(op);
 }
 private void finish(long id,String op,boolean ok,String message){
  if(signal==null||!state.pending())return;
  if(id!=active)return;
  signal=null;
  boolean allowed=state.accept(id,ok);
  if("unlock".equals(op)){
   if(!allowed){if(status!=null)status.setText(message);return;}
   state.unlock();
   if(shield!=null){shield.dismiss();shield=null;status=null;}
   activity.findViewById(android.R.id.content).setVisibility(View.VISIBLE);
   open.run();return;
  }
  JsPromptResult result=change;change=null;
  boolean enabled="enable".equals(op);
  if(allowed&&prefs.edit().putBoolean("enabled",enabled).commit()){
   state.change(enabled);
   if(enabled)activity.getWindow().addFlags(SECURE);else activity.getWindow().clearFlags(SECURE);
   result.confirm("ok");
  }else result.confirm(message);
 }
 private long active;
 private void authenticate(String op){
  long id=state.begin();
  if(id<0){if(change!=null){change.cancel();change=null;}return;}
  active=id;signal=new CancellationSignal();
  if(Build.VERSION.SDK_INT>=28)prompt(id,op);
  else finish(id,op,false,"App Lock requires Android 9 or newer.");
 }
 @android.annotation.TargetApi(28)
 private void prompt(long id,String op){
  try{
   // A per-use Android Keystore operation requires a strong biometric, including on API 28–29.
   KeyGenerator gen=KeyGenerator.getInstance("AES","AndroidKeyStore");
   KeyGenParameterSpec.Builder spec=new KeyGenParameterSpec.Builder("cc.privacy.confirm",KeyProperties.PURPOSE_ENCRYPT)
     .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
     .setUserAuthenticationRequired(true);
   if(Build.VERSION.SDK_INT>=30)spec.setUserAuthenticationParameters(0,KeyProperties.AUTH_BIOMETRIC_STRONG);
   gen.init(spec.build());
   Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
   cipher.init(Cipher.ENCRYPT_MODE,gen.generateKey());
   BiometricPrompt.Builder builder=new BiometricPrompt.Builder(activity)
    .setTitle("unlock".equals(op)?"Unlock Vynk":"enable".equals(op)?"Turn on App Lock":"Turn off App Lock")
    .setNegativeButton("Cancel",activity.getMainExecutor(),(d,w)->finish(id,op,false,"Cancelled. Try again when ready."));
   if(Build.VERSION.SDK_INT>=30)builder.setAllowedAuthenticators(android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG);
   builder.build().authenticate(new BiometricPrompt.CryptoObject(cipher),signal,activity.getMainExecutor(),new BiometricPrompt.AuthenticationCallback(){
    public void onAuthenticationError(int code,CharSequence msg){finish(id,op,false,msg.toString());}
    public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult auth){
     try{
      if(auth.getCryptoObject().getCipher()!=cipher)throw new GeneralSecurityException();
      cipher.doFinal(new byte[16]);
     }catch(Exception e){finish(id,op,false,"Could not verify. Try again.");return;}
     finish(id,op,true,"Unable to save the App Lock setting.");
    }
   });
  }catch(Exception e){finish(id,op,false,"Set up a strong fingerprint or face unlock in Android Settings, then try again.");}
 }
}
