package in.connectchat.stable;

import android.Manifest;
import android.app.*;
import android.os.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.Color;
import android.net.Uri;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.util.*;

public class MainActivity extends Activity {
 // Public links are navigation only. Keep the original origin for stored keys and sessions.
 static final String PUBLIC_SITE="https://vynk.prajwal-9637.chatgpt.site";
 static final String SITE="https://connectchat-akh-7ed05.prajwal-9637.chatgpt.site";
 static volatile boolean visible,showingCalls;
 private WebView browser;
 private GeolocationPermissions.Callback geoPrompt;
 private String geoOrigin;
 private boolean locationAllowed(){
  return checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)==PackageManager.PERMISSION_GRANTED||
   checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED;
 }
 private void resolveLocation(boolean granted){
  GeolocationPermissions.Callback callback=geoPrompt;
  String origin=geoOrigin;
  geoPrompt=null;geoOrigin=null;
  if(callback!=null)callback.invoke(origin,granted&&visible&&samePage()&&!lock.locked(),false);
 }
 private AppLock lock;
 private boolean initialized;
 private boolean renderFailed;
 // Only a user-selected document can be written. The app receives encrypted bytes, never the password.
 private String exportId,transferId;
 private Uri transferUri;
 private long exportSize,exportOffset;
 private java.io.OutputStream exportStream;
 private final java.util.concurrent.ExecutorService exportIO=java.util.concurrent.Executors.newSingleThreadExecutor();
 private boolean samePage(){
  return browser!=null && browser.getUrl()!=null && trusted(Uri.parse(browser.getUrl())) && !isFinishing() && !isDestroyed();
 }
 private void finishExport(String id,boolean ok){
  if(id==null||!id.equals(exportId))return;
  if(!ok){transferUri=null;transferId=null;}
  exportId=null;
  if(samePage())browser.evaluateJavascript("Backup.finish('"+id+"',"+ok+")",null);
 }
 private void nextPart(String id){
  if(!id.equals(exportId))return;
  if(!samePage()){abortExport();return;}
  browser.evaluateJavascript("Backup.part('"+id+"',"+exportOffset+");void 0",null);
 }
 private void abortExport(){
  String id=exportId;
  if(id==null)return;
  exportIO.execute(()->closeExport());
  finishExport(id,false);
 }
 private boolean closeExport(){
  java.io.OutputStream out=exportStream;exportStream=null;
  if(out==null)return false;
  try{out.close();return true;}catch(Exception e){return false;}
 }
 private void saveDocument(Uri uri){
  final String id=exportId;
  if(id==null)return;
  if(uri==null||!"content".equals(uri.getScheme())){abortExport();return;}
  if(id.equals(transferId))transferUri=uri;
  exportIO.execute(()->{
   try{
    exportStream=getContentResolver().openOutputStream(uri,"wt");
    if(exportStream==null)throw new java.io.IOException();
    runOnUiThread(()->nextPart(id));
   }catch(Exception e){closeExport();runOnUiThread(()->finishExport(id,false));}
  });
 }
 private boolean writingPart=false;
 private void acceptPart(String id,String payload){
  if(writingPart||payload==null||payload.length()>65536){abortExport();return;}
  writingPart=true;
  int expected=(int)Math.min(49152L,exportSize-exportOffset);
  boolean last=expected==exportSize-exportOffset;
  exportIO.execute(()->{
   try{
    byte[] bytes=android.util.Base64.decode(payload,android.util.Base64.NO_WRAP);
    if(bytes.length!=expected)throw new java.io.IOException();
    exportStream.write(bytes);
    if(last&&!closeExport())throw new java.io.IOException();
    runOnUiThread(()->{
     if(!id.equals(exportId))return;
     writingPart=false;exportOffset+=expected;
     if(last)finishExport(id,true);else nextPart(id);
    });
   }catch(Exception e){closeExport();runOnUiThread(()->finishExport(id,false));}
  });
 }
 private void aboutVynk(){
  try{
   PackageManager pm=getPackageManager();
   android.content.pm.ActivityInfo launcher=pm.getActivityInfo(getComponentName(),0);
   String version=pm.getPackageInfo(getPackageName(),0).versionName;
   new AlertDialog.Builder(this).setTitle(launcher.loadLabel(pm)).setIcon(launcher.loadIcon(pm))
    .setMessage("Android version "+version+"\n\nThis is the name and icon Android reports for the installed app. If your Home screen still shows ConnectChat, add Vynk first. Remove only the old shortcut after checking the new one.")
    .setPositiveButton("OK",null).setNeutralButton("Add to Home screen",(d,w)->pinVynk()).show();
  }catch(PackageManager.NameNotFoundException e){say("Open Android Settings → Apps to check the installed version.");}
 }
 private void pinVynk(){
  final String manual="Open the app drawer, then touch and hold Vynk to add it to your Home screen.";
  try{
   ShortcutManager manager=getSystemService(ShortcutManager.class);
   if(manager==null||!manager.isRequestPinShortcutSupported()){say(manual);return;}
   Intent open=new Intent(Intent.ACTION_MAIN).setClass(this,MainActivity.class)
     .addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP);
   ShortcutInfo shortcut=new ShortcutInfo.Builder(this,"vynk.home")
     .setShortLabel(getString(R.string.vynk_name))
     .setIcon(android.graphics.drawable.Icon.createWithAdaptiveBitmap(
       android.graphics.BitmapFactory.decodeResource(getResources(),R.drawable.vynk_foreground)))
     .setIntent(open).build();
   for(ShortcutInfo item:manager.getPinnedShortcuts()){
    if(shortcut.getId().equals(item.getId())){
     boolean updated=manager.updateShortcuts(Collections.singletonList(shortcut));
     say(updated?"Vynk is already pinned. Check your Home screen.":manual);return;
    }
   }
   if(!manager.requestPinShortcut(shortcut,null))say(manual);
  }catch(RuntimeException e){say(manual);}
 }
 private final AppUpdates appUpdates=new AppUpdates(this);
 private boolean updateVisible;
 boolean canShowUpdates(){return updateVisible&&!isFinishing()&&!isDestroyed()&&!lock.locked();}
 void openBackupForUpdate(){
  if(!canShowUpdates())return;
  if(!samePage()){say("Sign in to create an encrypted backup.");return;}
  browser.evaluateJavascript("typeof backupDialog==='function' && typeof user!=='undefined' && user ? (backupDialog(),true) : false",v->{
   if(!"true".equals(v))say("Sign in and open Settings → Backup & restore.");
  });
 }
 void openUpdateSite(){external();}
 private void external(){
  Uri target=getIntent().getData();
  Intent i=new Intent(Intent.ACTION_VIEW,Uri.parse(PUBLIC_SITE+"/"+(invite(target)?"#"+target.getFragment():"")));
  try{startActivity(Intent.createChooser(i,"Choose a web browser"));}
  catch(ActivityNotFoundException e){say("Open the public website in Chrome.");}
 }
 private android.graphics.drawable.GradientDrawable surface(int fill,int border){
  android.graphics.drawable.GradientDrawable bg=new android.graphics.drawable.GradientDrawable();
  bg.setColor(fill);bg.setCornerRadius(dp(15));bg.setStroke(dp(1),border);return bg;
 }
 private LinearLayout.LayoutParams formRow(){
  LinearLayout.LayoutParams row=new LinearLayout.LayoutParams(-1,-2);
  row.bottomMargin=dp(10);return row;
 }
 private Button control(String label,LinearLayout box){
  Button b=new Button(this);b.setText(label);b.setAllCaps(false);b.setBackground(surface(Color.WHITE,0xffdfe5f1));b.setTextColor(0xff075fcf);b.setLetterSpacing(0);b.setTextSize(16);b.setMinHeight(dp(48));b.setPadding(dp(10),dp(10),dp(10),dp(10));b.setStateListAnimator(null);box.addView(b,formRow());return b;
 }
 private EditText field(String hint,LinearLayout box){
  EditText e=new EditText(this);e.setHint(hint);e.setSingleLine();e.setSaveEnabled(false);
  e.setTextColor(0xff161925);e.setHintTextColor(0xff666c7a);e.setTextSize(16);
  e.setBackground(surface(Color.WHITE,0xffd5ddea));e.setMinHeight(dp(54));
  e.setPadding(dp(16),dp(10),dp(16),dp(10));box.addView(e,formRow());return e;
 }
 private void openGoogle(String url){
  try{startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));}
  catch(ActivityNotFoundException e){say("Install a browser for Google sign-in.");}
 }
 @android.annotation.TargetApi(28)
 private void verifyDevice(String json,JsPromptResult result){
  try{
   org.json.JSONObject args=new org.json.JSONObject(json);
   String keyId=args.getString("keyId"),challenge=args.getString("challenge");
   if(!keyId.matches("[A-Za-z0-9_-]{32}")||!challenge.matches("[A-Za-z0-9_-]{43}"))throw new IllegalArgumentException();
   String alias="cc.unlock."+keyId;
   boolean enroll=args.getBoolean("enroll");
   java.security.KeyStore store=java.security.KeyStore.getInstance("AndroidKeyStore");
   store.load(null);
   if(enroll){
    if(store.containsAlias(alias))throw new IllegalArgumentException();
    java.security.KeyPairGenerator gen=java.security.KeyPairGenerator.getInstance("EC","AndroidKeyStore");
    android.security.keystore.KeyGenParameterSpec.Builder cfg=new android.security.keystore.KeyGenParameterSpec.Builder(alias,android.security.keystore.KeyProperties.PURPOSE_SIGN)
     .setAlgorithmParameterSpec(new java.security.spec.ECGenParameterSpec("secp256r1"))
     .setDigests(android.security.keystore.KeyProperties.DIGEST_SHA256)
     .setUserAuthenticationRequired(true).setInvalidatedByBiometricEnrollment(true);
    if(Build.VERSION.SDK_INT>=30)cfg.setUserAuthenticationParameters(0,android.security.keystore.KeyProperties.AUTH_BIOMETRIC_STRONG);
    gen.initialize(cfg.build());gen.generateKeyPair();
   }
   java.security.Signature signature=java.security.Signature.getInstance("SHA256withECDSA");
   signature.initSign((java.security.PrivateKey)store.getKey(alias,null));
   int flags=android.util.Base64.NO_WRAP|android.util.Base64.URL_SAFE|android.util.Base64.NO_PADDING;
   String pub=android.util.Base64.encodeToString(store.getCertificate(alias).getPublicKey().getEncoded(),flags);
   android.hardware.biometrics.BiometricPrompt.Builder prompt=new android.hardware.biometrics.BiometricPrompt.Builder(this)
    .setTitle(enroll?"Set up Vynk unlock":args.optBoolean("test")?"Test Vynk unlock":args.optBoolean("login")?"Sign in to Vynk":"Recover your Vynk account")
    .setNegativeButton("Cancel",getMainExecutor(),(dlg,which)->result.cancel());
   if(Build.VERSION.SDK_INT>=30)prompt.setAllowedAuthenticators(android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG);
   prompt.build().authenticate(new android.hardware.biometrics.BiometricPrompt.CryptoObject(signature),new CancellationSignal(),getMainExecutor(),new android.hardware.biometrics.BiometricPrompt.AuthenticationCallback(){
    public void onAuthenticationError(int error,CharSequence message){result.cancel();}
    public void onAuthenticationSucceeded(android.hardware.biometrics.BiometricPrompt.AuthenticationResult auth){
     try{
      if(!samePage()){result.cancel();return;}
      java.security.Signature signer=auth.getCryptoObject().getSignature();
      signer.update(("ConnectChat recovery "+challenge).getBytes("UTF-8"));
      result.confirm(new org.json.JSONObject().put("signature",android.util.Base64.encodeToString(signer.sign(),flags)).put("publicKey",pub).toString());
     }catch(Exception e){result.cancel();}
    }
   });
  }catch(Exception e){result.cancel();}
 }
 private void login(boolean signup){
  ScrollView scroll=new ScrollView(this);scroll.setFillViewport(true);scroll.setBackground(new android.graphics.drawable.GradientDrawable(
    android.graphics.drawable.GradientDrawable.Orientation.TL_BR,new int[]{0xfff8fcff,0xffeaf1ff,0xffd9e1ff}));
  LinearLayout box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);box.setGravity(Gravity.CENTER_VERTICAL);
  int margin=Math.max(dp(18),(getResources().getDisplayMetrics().widthPixels-dp(420))/2);
  box.setPadding(margin,dp(26),margin,dp(26));scroll.addView(box);
  ImageView mark=new ImageView(this);mark.setImageResource(R.drawable.vynk_mark);
  LinearLayout.LayoutParams logo=new LinearLayout.LayoutParams(dp(72),dp(72));logo.gravity=Gravity.CENTER_HORIZONTAL;logo.bottomMargin=dp(10);box.addView(mark,logo);
  TextView h=new TextView(this);h.setGravity(Gravity.CENTER);h.setText("Vynk");h.setTextColor(0xff151722);h.setTextSize(34);h.setLetterSpacing(-.035f);h.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);box.addView(h);
  TextView note=new TextView(this);note.setTextSize(15);note.setGravity(Gravity.CENTER);note.setTextColor(0xff535d72);note.setPadding(0,dp(8),0,dp(18));box.addView(note);
  note.setText(signup?"Use a unique password of 8–128 characters. Back up your chats before clearing app data.":"Use your password or a sign-in method you set up earlier.");
  LinearLayout tabs=new LinearLayout(this);
  tabs.setPadding(dp(4),dp(4),dp(4),dp(4));
  tabs.setBackground(surface(0x168094b0,Color.TRANSPARENT));
  LinearLayout.LayoutParams tabRow=formRow();tabRow.bottomMargin=dp(18);box.addView(tabs,tabRow);
  Button current=new Button(this),toggle=new Button(this);
  for(Button part:new Button[]{signup?toggle:current,signup?current:toggle}){
   boolean selected=part==current;
   part.setText((selected==signup)?"Create account":"Sign in");
   part.setTextColor(selected?0xff151722:0xff465373);part.setAllCaps(false);
   part.setSelected(selected);part.setClickable(!selected);part.setTextSize(15);part.setLetterSpacing(0);
   part.setStateListAnimator(null);part.setPadding(dp(4),dp(8),dp(4),dp(8));
   part.setBackground(surface(selected?Color.WHITE:Color.TRANSPARENT,Color.TRANSPARENT));
   tabs.addView(part,new LinearLayout.LayoutParams(0,-2,1));
  }
  toggle.setOnClickListener(v->login(!signup));
  EditText name=field("Display name",box);if(!signup)name.setVisibility(View.GONE);
  EditText handle=field("Username",box);handle.setInputType(1|android.text.InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
  EditText pass=field("Password",box);pass.setInputType(1|android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
  TextView error=new TextView(this);error.setTextColor(Color.rgb(154,43,34));error.setPadding(0,0,0,dp(10));error.setVisibility(View.GONE);error.addTextChangedListener(new android.text.TextWatcher(){public void beforeTextChanged(CharSequence c,int a,int b,int d){}public void onTextChanged(CharSequence c,int a,int b,int d){error.setVisibility(c.length()>0?View.VISIBLE:View.GONE);}public void afterTextChanged(android.text.Editable e){}});box.addView(error);
  Button submit=control(signup?"Create account":"Sign in",box);
  android.graphics.drawable.GradientDrawable primary=surface(0xff0769e7,Color.TRANSPARENT);
  primary.setCornerRadius(dp(27));submit.setBackground(primary);submit.setMinHeight(dp(52));submit.setTextColor(Color.WHITE);
  if(!signup)control("Fingerprint or face unlock",box).setOnClickListener(v->{
   getIntent().putExtra("ccBiometric",true);recreate();
  });
  if(!signup)control("Sign in with a passkey",box).setOnClickListener(v->{
   getIntent().putExtra("ccPasskey",true);recreate();
  });
  Button recovery=control("Forgot username or password?",box);
  recovery.setBackgroundColor(Color.TRANSPARENT);
  recovery.setOnClickListener(v->{
   getIntent().putExtra("ccRecovery",true);recreate();
  });

  Button google=control("Sign in with Google",box);google.setVisibility(View.GONE);
  EditText code=field("Paste your one-time Google code",box);code.setVisibility(View.GONE);
  code.setInputType(1|android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
  code.setSaveEnabled(false);
  Button update=control("Check for updates",box);appUpdates.attach(update,true);
  Button about=control("About Vynk",box);about.setOnClickListener(v->aboutVynk());
  LinearLayout links=new LinearLayout(this);
  for(Button part:new Button[]{update,about}){
   box.removeView(part);part.setBackgroundColor(Color.TRANSPARENT);part.setTextSize(14);
   links.addView(part,new LinearLayout.LayoutParams(0,-2,1));
  }
  box.addView(links,formRow());
  if(!signup)new Thread(()->{
   java.net.HttpURLConnection c=null;
   try{
    c=(java.net.HttpURLConnection)new java.net.URL(SITE+"/api/google/config").openConnection();
    c.setInstanceFollowRedirects(false);c.setConnectTimeout(7000);c.setReadTimeout(7000);
    try(java.io.BufferedReader rd=new java.io.BufferedReader(new java.io.InputStreamReader(c.getInputStream(),"UTF-8"))){
     if(new org.json.JSONObject(rd.readLine()).optBoolean("enabled"))runOnUiThread(()->google.setVisibility(View.VISIBLE));
    }
   }catch(Exception ignored){}finally{if(c!=null)c.disconnect();}
  }).start();
  google.setOnClickListener(v->{
   code.setVisibility(View.VISIBLE);handle.setVisibility(View.GONE);pass.setVisibility(View.GONE);
   submit.setText("Use sign-in code");toggle.setText("Use username instead");toggle.setOnClickListener(w->login(false));
   note.setText("Copy the code from the browser and paste it here within two minutes. Never share it.");
   openGoogle(SITE+"/google.html?action=login&app=1");
  });
  control("Open in browser",box).setOnClickListener(v->external());
  submit.setOnClickListener(v->{
   String username=handle.getText().toString().trim(),password=pass.getText().toString(),label=name.getText().toString().trim();
   final boolean viaGoogle=code.getVisibility()==View.VISIBLE;
   final String proof=code.getText().toString().trim();
   if(viaGoogle&&!proof.matches("[a-zA-Z0-9_-]{32}")){error.setText("Paste the complete code from your browser.");return;}
   if(!viaGoogle&&(!username.matches("[a-zA-Z0-9_]{3,32}")||password.length()<8||password.length()>128||(signup&&label.isEmpty()))){
    error.setText("Use a username with 3–32 letters, digits or underscores and an 8–128 character password."+(signup?" Include your display name.":""));return;
   }
   submit.setEnabled(false);toggle.setEnabled(false);error.setText("Connecting…");
   new Thread(()->{
    java.net.HttpURLConnection c=null;
    try{
     c=(java.net.HttpURLConnection)new java.net.URL(SITE+(viaGoogle?"/api/google/login":signup?"/api/signup":"/api/login")).openConnection();
     c.setInstanceFollowRedirects(false);c.setConnectTimeout(12000);c.setReadTimeout(15000);
     c.setRequestMethod("POST");c.setRequestProperty("Content-Type","application/json");c.setDoOutput(true);
     try(java.io.OutputStream out=c.getOutputStream()){
      out.write((viaGoogle?new org.json.JSONObject().put("code",proof):new org.json.JSONObject().put("handle",username).put("password",password).put("name",label)).toString().getBytes("UTF-8"));
     }
     int status=c.getResponseCode();
     if(status!=200){
      String msg=viaGoogle?"Code expired or unavailable. Start Google sign-in again.":status==401?"Check your username and password.":status==409?"Username already taken.":status==429?"Too many attempts. Try again later.":"Sign-in unavailable. Try again or open in browser.";
      runOnUiThread(()->failedLogin(error,submit,toggle,msg));return;
     }
     String cookie=c.getHeaderField("Set-Cookie");
     if(cookie==null||!cookie.startsWith("__Host-cc_session="))throw new java.io.IOException();
     runOnUiThread(()->{if(isDestroyed()||isFinishing())return;
      CookieManager.getInstance().setCookie(SITE+"/",cookie,ok->{
       if(isDestroyed()||isFinishing())return;
       if(ok){pass.setText("");CookieManager.getInstance().flush();recreate();}
       else failedLogin(error,submit,toggle,"Allow cookies or open in browser.");
      });});
    }catch(Exception e){runOnUiThread(()->failedLogin(error,submit,toggle,"Cannot reach Vynk. Check your internet connection and retry."));}
    finally{if(c!=null)c.disconnect();}
   }).start();
  });setContentView(scroll);
 }
 private void failedLogin(TextView error,Button submit,Button toggle,String message){
  if(isDestroyed()||isFinishing())return;
  error.setText(message);submit.setEnabled(true);toggle.setEnabled(true);
 }
 private void recover(String detail){
  releaseCallAudio();
  if(isFinishing()||isDestroyed()||renderFailed)return;
  renderFailed=true;
  if(waiting!=null){waiting.deny();waiting=null;}
  if(chooser!=null){chooser.onReceiveValue(null);chooser=null;}
  WebView old=browser;browser=null;
  LinearLayout box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);box.setGravity(Gravity.CENTER);box.setPadding(dp(26),dp(26),dp(26),dp(26));
  TextView title=new TextView(this);title.setText("Vynk");title.setTextColor(0xff182340);title.setTextSize(26);box.addView(title);
  TextView note=new TextView(this);note.setText(detail);note.setTextSize(16);note.setGravity(Gravity.CENTER);note.setPadding(0,dp(16),0,dp(16));box.addView(note);
  appUpdates.attach(control("Check for updates",box),true);
  Button again=new Button(this);again.setText("Retry");again.setOnClickListener(v->recreate());box.addView(again);
  control("Open in browser",box).setOnClickListener(v->external());
  if(old!=null&&old.getParent() instanceof ViewGroup)((ViewGroup)old.getParent()).removeView(old);
  setContentView(box);
  if(old!=null)old.destroy();
 }
 private Switch alerts;
 private android.media.AudioManager callManager;
 private int savedAudioMode, savedVolumeStream;
 private boolean savedSpeaker, selectedRoute;
 private void releaseCallAudio(){
  android.media.AudioManager m=callManager;
  if(m==null)return;
  callManager=null;
  try{
   if(selectedRoute){
    if(Build.VERSION.SDK_INT>=31)m.clearCommunicationDevice();
    else m.setSpeakerphoneOn(savedSpeaker);
   }
  }catch(RuntimeException ignored){}
  selectedRoute=false;
  try{if(m.getMode()==android.media.AudioManager.MODE_IN_COMMUNICATION)m.setMode(savedAudioMode);}catch(RuntimeException ignored){}
  setVolumeControlStream(savedVolumeStream);
 }
 private String callRoute(String op){
  if("end".equals(op)){releaseCallAudio();return "ok";}
  if(!visible||lock.locked()||checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)return null;
  if("start".equals(op)&&callManager==null){
   android.media.AudioManager m=getSystemService(android.media.AudioManager.class);
   if(m==null||m.getMode()==android.media.AudioManager.MODE_IN_CALL)return null;
   savedAudioMode=m.getMode();savedSpeaker=m.isSpeakerphoneOn();savedVolumeStream=getVolumeControlStream();
   callManager=m;
   m.setMode(android.media.AudioManager.MODE_IN_COMMUNICATION);
   setVolumeControlStream(android.media.AudioManager.STREAM_VOICE_CALL);
  }
  android.media.AudioManager m=callManager;
  if(m==null)return null;
  boolean loud="speaker".equals(op);
  if(loud||"earpiece".equals(op)){
   if(Build.VERSION.SDK_INT>=31){
    int type=loud?android.media.AudioDeviceInfo.TYPE_BUILTIN_SPEAKER:android.media.AudioDeviceInfo.TYPE_BUILTIN_EARPIECE;
    android.media.AudioDeviceInfo target=null;
    for(android.media.AudioDeviceInfo device:m.getAvailableCommunicationDevices())if(device.getType()==type){target=device;break;}
    if(target==null||!m.setCommunicationDevice(target))return null;
   }else m.setSpeakerphoneOn(loud);
   selectedRoute=true;
  }
  if(Build.VERSION.SDK_INT>=31){
   android.media.AudioDeviceInfo current=m.getCommunicationDevice();
   if(current==null)return "other";
   if(current.getType()==android.media.AudioDeviceInfo.TYPE_BUILTIN_EARPIECE)return "earpiece";
   return current.getType()==android.media.AudioDeviceInfo.TYPE_BUILTIN_SPEAKER?"speaker":"other";
  }
  return m.isSpeakerphoneOn()?"speaker":"other";
 }
 private PermissionRequest waiting;
 private ValueCallback<Uri[]> chooser;
 private boolean updating;
 static boolean trusted(Uri uri){
  return uri!=null&&"https".equals(uri.getScheme())&&SITE.equals("https://"+uri.getEncodedAuthority());
 }
 private boolean pairing(Uri uri){
  return trusted(uri)&&"/".equals(uri.getPath())&&uri.getQuery()==null&&uri.getFragment()!=null&&uri.getFragment().matches("pair=[0-9]{12}");
 }
 private boolean invite(Uri uri){
  return uri!=null&&(trusted(uri)||("https".equals(uri.getScheme())&&PUBLIC_SITE.equals("https://"+uri.getEncodedAuthority())))
   &&"/".equals(uri.getEncodedPath())&&uri.getQuery()==null&&uri.getFragment()!=null&&uri.getFragment().matches("join=[a-fA-F0-9-]{36}");
 }
 private String invitationUrl(Uri uri){
  if(!invite(uri))throw new IllegalArgumentException("Invalid invitation");
  return SITE+"/#"+uri.getFragment();
 }
 private void say(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
 private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
 private void syncSwitch(){
  if(alerts==null)return;
  updating=true;
  alerts.setChecked(CallService.enabled(this));updating=false;
 }
 private void enable(){
  if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
   requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},20);return;
  }
  if(!getSystemService(NotificationManager.class).areNotificationsEnabled()){
   say("Allow notifications in Android settings first.");syncSwitch();return;
  }
  NotificationManager nm=getSystemService(NotificationManager.class);
  CallService.createRingingChannel(nm);
  CallService.messageChannel(nm);
  if(nm.getNotificationChannel(CallService.RING).getImportance()==NotificationManager.IMPORTANCE_NONE)
   say("Calls muted in Android settings. Message alerts can still run.");
  if(!CallService.hasCookie()){
   say("Sign in to Vynk, then enable call alerts.");syncSwitch();return;
  }
  CookieManager.getInstance().flush();
  CallService.setEnabled(this,true);
  try{startForegroundService(new Intent(this,CallService.class));}
  catch(RuntimeException e){CallService.setEnabled(this,false);say("Android could not start the call listener.");}
  syncSwitch();
 }
 private void openCallChannel(){
  CallService.createRingingChannel(getSystemService(NotificationManager.class));
  try{startActivity(new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
    .putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()).putExtra(Settings.EXTRA_CHANNEL_ID,CallService.RING));}
  catch(ActivityNotFoundException e){say("Open Android settings and check Incoming calls.");}
 }
 private void ask(){
  syncSwitch();
  new AlertDialog.Builder(this).setTitle("Receive calls and messages in the background?")
   .setMessage("Vynk will keep a visible notification and check for calls and use Firebase for message alerts. Until push is verified, Vynk checks unread messages. Checks are more frequent for two minutes after leaving Vynk or reconnecting. A scheduled backup check runs if the listener stops. This uses battery and data. Android may delay alerts in deep sleep. Turn it off here or from the notification.")
   .setPositiveButton("Enable",(d,w)->enable()).setNegativeButton("Cancel",null).show();
 }
 private void pasteInvite(){
  EditText field=new EditText(this);field.setHint("Paste a Vynk invite link");field.setSingleLine();
  new AlertDialog.Builder(this).setTitle("Open invitation").setView(field).setPositiveButton("Open",(d,w)->{
   Uri uri=Uri.parse(field.getText().toString().trim());
   if(browser!=null&&invite(uri))browser.loadUrl(invitationUrl(uri));else say("Use the full personal invitation link from Vynk.");
  }).setNegativeButton("Cancel",null).show();
 }
 private String permission(String resource){
  if(PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource))return Manifest.permission.RECORD_AUDIO;
  if(PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource))return Manifest.permission.CAMERA;
  return null;
 }
 private boolean webPermissionReady;
 private void finishWebPermission(){
  if(waiting==null)return;
  if(lock.locked()||!showingCalls){webPermissionReady=true;return;}
  webPermissionReady=false;
  PermissionRequest request=waiting;waiting=null;
  for(String resource:request.getResources()){
   String p=permission(resource);
   if(p==null||checkSelfPermission(p)!=PackageManager.PERMISSION_GRANTED){request.deny();return;}
  }
  if(visible&&trusted(request.getOrigin())&&browser.getUrl()!=null&&trusted(Uri.parse(browser.getUrl())))request.grant(request.getResources());else request.deny();
 }
 @Override public void onCreate(Bundle state){
  super.onCreate(state);
  // Ask only for a supported rate at the current resolution. Respect battery saver.
  try{
   Display d=getWindowManager().getDefaultDisplay();
   Display.Mode current=d.getMode();
   float rate=current.getRefreshRate();
   for(Display.Mode m:d.getSupportedModes())if(m.getPhysicalWidth()==current.getPhysicalWidth()&&m.getPhysicalHeight()==current.getPhysicalHeight()&&m.getRefreshRate()<=121)rate=Math.max(rate,m.getRefreshRate());
   if(rate>60&&!getSystemService(PowerManager.class).isPowerSaveMode()){
    WindowManager.LayoutParams lp=getWindow().getAttributes();lp.preferredRefreshRate=rate;getWindow().setAttributes(lp);
   }
  }catch(RuntimeException ignored){}
  setTitle(R.string.vynk_name);
  if(Build.VERSION.SDK_INT>=28)setTaskDescription(new ActivityManager.TaskDescription(getString(R.string.vynk_name),R.drawable.vynk_mark,0xff03032a));
  lock=new AppLock(this,this::openAfterUnlock);
  if(!lock.locked())initialize();
 }
 private void initialize(){
  initialized=true;
  boolean biometricLogin=getIntent().getBooleanExtra("ccBiometric",false);
  getIntent().removeExtra("ccBiometric");
  boolean passkeyLogin=getIntent().getBooleanExtra("ccPasskey",false);
  getIntent().removeExtra("ccPasskey");
  boolean restoring=getIntent().getBooleanExtra("ccRecovery",false);
  getIntent().removeExtra("ccRecovery");
  try{if(!biometricLogin&&!passkeyLogin&&!restoring&&!CallService.hasCookie()){login(invite(getIntent().getData()));return;}}catch(RuntimeException e){recover("Update Android System WebView to sign in.");return;}
  LinearLayout layout=new LinearLayout(this);layout.setOrientation(LinearLayout.VERTICAL);
  LinearLayout toolbar=new LinearLayout(this);toolbar.setGravity(Gravity.CENTER_VERTICAL);
  toolbar.setPadding(dp(14),0,dp(8),0);toolbar.setBackgroundColor(0xff182340);
  alerts=new Switch(this);alerts.setText("Alerts  ");alerts.setTextSize(15);alerts.setTextColor(Color.WHITE);
  toolbar.addView(alerts,new LinearLayout.LayoutParams(0,-1,1));
  Button open=new Button(this,null,android.R.attr.borderlessButtonStyle);
  open.setText("Open invite");open.setLetterSpacing(0);open.setTextColor(Color.WHITE);open.setAllCaps(false);open.setOnClickListener(v->pasteInvite());toolbar.addView(open);
  Button more=new Button(this,null,android.R.attr.borderlessButtonStyle);more.setText("•••");more.setTextColor(Color.WHITE);more.setTextSize(15);more.setPadding(0,0,0,0);more.setContentDescription("More options");
  more.setOnClickListener(v->{
   PopupMenu menu=new PopupMenu(this,v);
   menu.getMenu().add("Message alert check").setOnMenuItemClickListener(x->{MessageJob.report(this);return true;});
    menu.getMenu().add("Message notifications").setOnMenuItemClickListener(x->{
    CallService.messageChannel(getSystemService(NotificationManager.class));
    startActivity(new Intent(android.provider.Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE,getPackageName()).putExtra(android.provider.Settings.EXTRA_CHANNEL_ID,"messages"));return true;
   });
   menu.getMenu().add("Incoming call sound and alerts").setOnMenuItemClickListener(x->{openCallChannel();return true;});
   menu.getMenu().add("Test ringtone").setOnMenuItemClickListener(x->{
    if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},23);
    else CallService.testTone(this);
    return true;
   });
   menu.getMenu().add("Check for updates").setOnMenuItemClickListener(x->{appUpdates.check(true);return true;});
   menu.getMenu().add("Refresh chats").setOnMenuItemClickListener(x->{browser.reload();return true;});
   menu.getMenu().add("Notification settings").setOnMenuItemClickListener(x->{startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE,getPackageName()));return true;});
   menu.getMenu().add("About Vynk").setOnMenuItemClickListener(x->{aboutVynk();return true;});
   menu.getMenu().add("Add Vynk to Home screen").setOnMenuItemClickListener(x->{pinVynk();return true;});
   menu.getMenu().add("Share Vynk website").setOnMenuItemClickListener(x->{
    Intent share=new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,PUBLIC_SITE+"/");
    startActivity(Intent.createChooser(share,"Share Vynk"));return true;
   });
   menu.getMenu().add("About call alerts").setOnMenuItemClickListener(x->{say("Leave the listener notification active. Sign in again after session expiry. Force-stop and reboot stop alerts.");return true;});
   menu.show();
  });
  toolbar.addView(more,new LinearLayout.LayoutParams(dp(42),-1));
  layout.addView(toolbar,new LinearLayout.LayoutParams(-1,dp(50)));
  Button updateButton=new Button(this,null,android.R.attr.borderlessButtonStyle);
  updateButton.setBackgroundColor(0xffdceaff);updateButton.setTextColor(0xff182340);
  layout.addView(updateButton,new LinearLayout.LayoutParams(-1,dp(46)));appUpdates.attach(updateButton,false);
  try{browser=new WebView(this);}catch(RuntimeException e){recover("Update Android System WebView or Chrome and try again.");return;}
  layout.addView(browser,new LinearLayout.LayoutParams(-1,0,1));setContentView(layout);
  alerts.setOnCheckedChangeListener((button,on)->{
   if(updating)return;
   if(on)ask();else{CallService.setEnabled(this,false);stopService(new Intent(this,CallService.class));}
  });
  WebSettings s=browser.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setGeolocationEnabled(true);
  s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  s.setMediaPlaybackRequiresUserGesture(false);s.setUserAgentString(s.getUserAgentString()+" ConnectChatAndroid/5.20.0 VynkCalendar/1 ConnectChatLock/1 ConnectChatAlerts/1 ConnectChatHandoff/1 VynkLive/1 VynkReadGate/1 VynkScreen/1 VynkRoute/1 VynkLinks/1 VynkCache/1");
  // Enable only the signed app's credential scope. Never act as a browser.
  boolean passkeys=false;
  try{
   if(Build.VERSION.SDK_INT>=28&&androidx.webkit.WebViewFeature.isFeatureSupported(androidx.webkit.WebViewFeature.WEB_AUTHENTICATION)){
    int mode=androidx.webkit.WebSettingsCompat.WEB_AUTHENTICATION_SUPPORT_FOR_APP;
    androidx.webkit.WebSettingsCompat.setWebAuthenticationSupport(s,mode);
    passkeys=androidx.webkit.WebSettingsCompat.getWebAuthenticationSupport(s)==mode;
   }
  }catch(RuntimeException|LinkageError ignored){}
  if(passkeys)s.setUserAgentString(s.getUserAgentString()+" ConnectChatPasskeys/1");
  CookieManager.getInstance().setAcceptThirdPartyCookies(browser,false);
  browser.setWebViewClient(new WebViewClient(){
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
    Uri u=r.getUrl();
    if(!trusted(u)||!"GET".equals(r.getMethod()))return null;
    String path=u.getEncodedPath();
    if("/screen-frame.jpg".equals(path)){
     for(java.util.Map.Entry<String,String> entry:r.getRequestHeaders().entrySet())
      if("X-Screen-Grant".equalsIgnoreCase(entry.getKey()))return ScreenService.frame(entry.getValue());
     return ScreenService.frame(null);
    }
    if("/".equals(path))path="/index.html";
    if(path==null||!path.matches("/[a-zA-Z0-9_-]+[.](html|js|css|json|png|svg|mp3)"))return null;
    String type;
    switch(path.substring(path.lastIndexOf('.')+1)){
     case "mp3": type="audio/mpeg";break;
     case "js": type="application/javascript";break;
     case "css": type="text/css";break;
     case "html": type="text/html";break;
     case "png": type="image/png";break;
     case "svg": type="image/svg+xml";break;
     default: type="application/json";
    }
    try{
     Map<String,String> headers=new HashMap<>();
     headers.put("Cache-Control","no-store");
     headers.put("Referrer-Policy","no-referrer");
     headers.put("X-Content-Type-Options","nosniff");
     return new WebResourceResponse(type,(type.equals("image/png")||type.equals("audio/mpeg"))?null:"UTF-8",200,"OK",headers,getAssets().open(path.substring(1)));
    }catch(java.io.IOException unavailable){return null;}
   }
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){
    Uri target=r.getUrl();
    if(!r.isForMainFrame()&&"https".equals(target.getScheme())&&"www.openstreetmap.org".equals(target.getEncodedAuthority())&&"/export/embed.html".equals(target.getEncodedPath()))return false;
    if(r.isForMainFrame()&&trusted(target)&&"/google.html".equals(target.getPath())){
     if(r.hasGesture())openGoogle(SITE+"/google.html?action="+("link".equals(target.getQueryParameter("action"))?"link":"login")+"&app=1");
     return true;
    }
    if(r.hasGesture() && r.isForMainFrame() && target.toString().matches("https://music[.]apple[.]com/in/song/[0-9]{1,15}")){
     try{startActivity(new Intent(Intent.ACTION_VIEW,target));}
     catch(ActivityNotFoundException e){say("Install a browser to open Apple Music.");}
     return true;
    }
    return !trusted(target);
   }
   @Override public void onReceivedError(WebView view,WebResourceRequest req,WebResourceError err){
    if(req.isForMainFrame())view.post(()->recover("Cannot load Vynk. Check your connection and try again."));
   }
   @Override public boolean onRenderProcessGone(WebView view,RenderProcessGoneDetail detail){
    recover("Android stopped the web view. Close unused apps, update Android System WebView and try again.");
    return true;
   }
  });
  SharedPreferences display=getSharedPreferences("appearance",MODE_PRIVATE);
  java.util.function.BiConsumer<Boolean,Boolean> applyChrome=(black,dark)->{
   int tint=black?Color.BLACK:dark?0xff171923:0xfff2f4fa;
   int ink=black||dark?Color.WHITE:0xff075fcf;
   alerts.setTextColor(black||dark?Color.WHITE:0xff151722);
   open.setTextColor(ink);more.setTextColor(ink);
   updateButton.setBackgroundColor(black?Color.BLACK:dark?0xff20365c:0xffdceaff);
   updateButton.setTextColor(ink);
   View decor=getWindow().getDecorView();
   int bars=View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR|View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
   decor.setSystemUiVisibility((decor.getSystemUiVisibility()&~bars)|(dark||black?0:bars));
   toolbar.setBackgroundColor(tint);
   getWindow().setStatusBarColor(tint);
   getWindow().setNavigationBarColor(tint);
   browser.setBackgroundColor(tint);
  };
  applyChrome.accept(display.getBoolean("black",false),display.getBoolean("dark",false));
  browser.setWebChromeClient(new WebChromeClient(){
   @Override public boolean onJsPrompt(WebView view,String url,String message,String value,JsPromptResult result){
    if(message==null||!message.startsWith("ConnectChat."))return false;
    if(!samePage()||url==null||!trusted(Uri.parse(url))){result.cancel();return true;}
    if("ConnectChat.link".equals(message)){
     if(view!=browser||!visible||lock.locked()||!ChatLink.allowed(value)){
      result.cancel();return true;
     }
     try{
      Intent open=new Intent(Intent.ACTION_VIEW,Uri.parse(value));
      open.addCategory(Intent.CATEGORY_BROWSABLE);
      startActivity(open);
      result.confirm("ok");
     }catch(ActivityNotFoundException|SecurityException|IllegalArgumentException e){
      result.cancel();
     }
     return true;
    }
    if("ConnectChat.audio".equals(message)){
     if(view!=browser){result.cancel();return true;}
     try{
      String state=callRoute(value);
      if(state==null)result.cancel();else result.confirm(state);
     }catch(RuntimeException e){releaseCallAudio();result.cancel();}
     return true;
    }
    if("ConnectChat.shareTransfer".equals(message)){
     if(view!=browser||!visible||lock.locked()||exportId!=null||transferUri==null||transferId==null||!transferId.equals(value)){result.cancel();return true;}
     try{
      Intent share=new Intent(Intent.ACTION_SEND).setType("application/octet-stream")
        .putExtra(Intent.EXTRA_STREAM,transferUri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
      share.setClipData(ClipData.newRawUri("Encrypted Vynk transfer",transferUri));
      startActivity(Intent.createChooser(share,"Send encrypted archive to your own device"));
      result.confirm("ok");
     }catch(RuntimeException e){result.cancel();}
     return true;
    }
    if("ConnectChat.calendar".equals(message)){
     if(view!=browser||lock.locked()||!visible||value==null||value.length()>1024){result.cancel();return true;}
     try{
      org.json.JSONObject data=new org.json.JSONObject(value);
      String title=data.getString("title");
      long start=data.getLong("start");
      int minutes=data.getInt("minutes");
      if(title.length()>80||start<System.currentTimeMillis()||start>253402297199999L||
         !(minutes==10||minutes==30||minutes==60||minutes==1440)){result.cancel();return true;}
      Intent calendar=new Intent(Intent.ACTION_INSERT,android.provider.CalendarContract.Events.CONTENT_URI);
      calendar.putExtra(android.provider.CalendarContract.Events.TITLE,title);
      calendar.putExtra(android.provider.CalendarContract.EXTRA_EVENT_BEGIN_TIME,start);
      calendar.putExtra(android.provider.CalendarContract.EXTRA_EVENT_END_TIME,start+3600000L);
      calendar.putExtra(android.provider.CalendarContract.Events.DESCRIPTION,"Vynk • Set an alert "+minutes+" minutes before this event.");
      startActivity(calendar);
      result.confirm("ok");
     }catch(Exception e){result.cancel();}
     return true;
    }
    if("ConnectChat.live".equals(message)){
     if(view!=browser||lock.locked()||!visible){result.cancel();return true;}
     try{
      if("status".equals(value))result.confirm(LiveService.status());
      else if("stop".equals(value)){LiveService.stop();result.confirm("ok");}
      else if("ready".equals(value)){
       if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
        result.confirm("permission");requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},26);
       }else result.confirm(LiveService.enabled(MainActivity.this)?"ok":"disabled");
      }else if(locationAllowed()&&value!=null&&value.length()<200000){
       result.confirm(LiveService.begin(MainActivity.this,value));
      }else result.cancel();
     }catch(RuntimeException ex){result.cancel();}
     return true;
    }
    if("ConnectChat.screen".equals(message)){
     if("start".equals(value)){
      if(!showingCalls||lock.locked()||view!=browser){result.cancel();return true;}
      result.confirm(ScreenService.begin(MainActivity.this));
     }else{ScreenService.end(MainActivity.this,value);result.confirm("stopped");}
     return true;
    }
    if("ConnectChat.cacheTag".equals(message)){
     if(view!=browser||lock.locked()){result.cancel();return true;}
     try{
      String cookies=CookieManager.getInstance().getCookie(SITE);
      if(cookies!=null)for(String raw:cookies.split(";")){
       String kv=raw.trim();
       if(!kv.startsWith("__Host-cc_session="))continue;
       String token=kv.substring(kv.indexOf('=')+1).split("~",2)[0];
       byte[] bytes=java.security.MessageDigest.getInstance("SHA-256").digest(("vynk-preview-1:"+token).getBytes("UTF-8"));
       result.confirm(android.util.Base64.encodeToString(bytes,android.util.Base64.NO_WRAP));return true;
      }
     }catch(Exception ignored){}
     result.cancel();return true;
    }
    if("ConnectChat.readReady".equals(message)){
     boolean ready=view==browser&&showingCalls&&!lock.locked()&&!getSystemService(KeyguardManager.class).isKeyguardLocked()&&getSystemService(android.os.PowerManager.class).isInteractive();
     result.confirm(ready?"ok":"paused");return true;
    }
    if("ConnectChat.callReady".equals(message)){
     if(lock.locked()||!showingCalls||view!=browser){result.cancel();return true;}
     result.confirm(CallService.foreground(getSystemService(NotificationManager.class),value)?"ok":"pending");return true;
    }
    if("ConnectChat.callStatus".equals(message)){
     if(lock.locked())result.cancel();else result.confirm(CallService.status(MainActivity.this));
     return true;
    }
    if("ConnectChat.appLock".equals(message)){lock.handle(value,result);return true;}
    if(lock.locked()&&"ConnectChat.biometric".equals(message)){result.cancel();return true;}
    if("ConnectChat.biometric".equals(message)){
     if(Build.VERSION.SDK_INT>=28)verifyDevice(value,result);else result.cancel();
     return true;
    }
    String[] parts=message.split("[.]");
    if(parts.length!=4||!parts[2].matches("[a-f0-9-]{36}")||!parts[3].matches("[0-9]{1,16}")){result.cancel();return true;}
    String id=parts[2];long n=Long.parseLong(parts[3]);
    boolean attachment="file".equals(parts[1])&&n>0&&n<=10485760&&value!=null&&value.length()<=180&&!lock.locked();
    if(exportId==null&&(attachment||("save".equals(parts[1])&&n>52))){
     Intent pick=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
       .setType(attachment&&"Vynk-event.ics".equals(value)?"text/calendar":"application/octet-stream").putExtra(Intent.EXTRA_TITLE,attachment?value.replaceAll("[^a-zA-Z0-9._ -]","_"):"Vynk-"+System.currentTimeMillis()+".ccb");
     try{
      startActivityForResult(pick,24);transferUri=null;transferId="save".equals(parts[1])&&"transfer".equals(value)?id:null;exportId=id;exportSize=n;exportOffset=0;writingPart=false;
      result.confirm("ready");
     }catch(ActivityNotFoundException e){result.cancel();}
    }else if("chunk".equals(parts[1])&&id.equals(exportId)&&n==exportOffset){
     result.confirm("ok");acceptPart(id,value);
    }else result.cancel();
    return true;
   }
   @Override public void onReceivedTitle(WebView view,String title){
    if(!"Vynk — Deep AMOLED Black".equals(title)&&!"Vynk — Private messaging".equals(title)&&!"Vynk — Dark".equals(title))return;
    boolean black="Vynk — Deep AMOLED Black".equals(title);
    boolean dark="Vynk — Dark".equals(title);applyChrome.accept(black,dark);
    display.edit().putBoolean("black",black).putBoolean("dark",dark).apply();
   }
   @Override public void onGeolocationPermissionsShowPrompt(String origin,GeolocationPermissions.Callback callback){
    if(origin==null||!trusted(Uri.parse(origin))||!samePage()||!visible||lock.locked()||geoPrompt!=null){
     callback.invoke(origin,false,false);return;
    }
    geoOrigin=origin;geoPrompt=callback;
    if(locationAllowed())resolveLocation(true);
    else try{requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION},25);}
    catch(RuntimeException ex){resolveLocation(false);}
   }
   @Override public void onGeolocationPermissionsHidePrompt(){resolveLocation(false);}
   @Override public void onPermissionRequest(PermissionRequest r){
    if(lock.locked()||waiting!=null||!visible||!trusted(r.getOrigin())){r.deny();return;}
    ArrayList<String> needs=new ArrayList<>();
    for(String resource:r.getResources()){
     String p=permission(resource);
     if(p==null){r.deny();return;}
     if(checkSelfPermission(p)!=PackageManager.PERMISSION_GRANTED)needs.add(p);
    }
    webPermissionReady=false;waiting=r;
    if(needs.isEmpty())finishWebPermission();else try{requestPermissions(needs.toArray(new String[0]),21);}
    catch(RuntimeException ex){waiting=null;r.deny();}
   }
   @Override public void onPermissionRequestCanceled(PermissionRequest r){if(r==waiting)waiting=null;}
   @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams params){
    if(chooser!=null)chooser.onReceiveValue(null);
    chooser=cb;
    try{
     String accept=String.join(",",params.getAcceptTypes());
     Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
     pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);
     if(accept.contains("image/")&&accept.contains("video/")){
      pick.setType("*/*");pick.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"image/*","video/mp4","video/webm"});
     }else if(accept.contains("video/mp4")&&!accept.contains("image/")){
      pick.setType("video/*");pick.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"video/mp4","video/webm"});
     }else if(accept.contains("audio/"))pick.setType("audio/*");else pick.setType("image/*".equals(accept)?"image/*":"*/*");
     startActivityForResult(pick,22);return true;
    }
    catch(ActivityNotFoundException e){chooser=null;return false;}
   }
  });
  browser.setDownloadListener((url,ua,cd,type,length)->{
   if(!url.startsWith(SITE+"/api/attachment/"))return;
   String name=URLUtil.guessFileName(url,cd,type).replaceAll("[^a-zA-Z0-9._-]","_");
   new AlertDialog.Builder(this).setTitle("Save attachment?").setMessage(name).setNegativeButton("Cancel",null).setPositiveButton("Save",(dialog,which)->{
    try{
     DownloadManager.Request req=new DownloadManager.Request(Uri.parse(url));
     req.addRequestHeader("Cookie",CookieManager.getInstance().getCookie(SITE));
     req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
     req.setDestinationInExternalFilesDir(this,Environment.DIRECTORY_DOWNLOADS,name);
     getSystemService(DownloadManager.class).enqueue(req);
    }catch(Exception e){say("Could not save attachment.");}
   }).show();
  });
  Uri link=getIntent().getData();
  browser.loadUrl(biometricLogin?SITE+"/#sign-in-biometric":passkeyLogin?SITE+"/#sign-in-passkey":restoring?SITE+"/#recover":invite(link)?invitationUrl(link):pairing(link)?link.toString():SITE+"/");
 }
 @Override public void onRequestPermissionsResult(int request,String[] permissions,int[] results){
  super.onRequestPermissionsResult(request,permissions,results);
  if(request==20){if(results.length>0&&results[0]==0)enable();else syncSwitch();}
  if(request==21)finishWebPermission();
  if(request==25)resolveLocation(locationAllowed());
  if(request==23&&results.length>0&&results[0]==0)CallService.testTone(this);
 }
 @Override protected void onActivityResult(int code,int result,Intent data){
  super.onActivityResult(code,result,data);
  if(code==ScreenService.REQUEST){
   String key=ScreenService.grant;
   if(key!=null&&result==RESULT_OK&&data!=null){
    try{startForegroundService(new Intent(this,ScreenService.class).putExtra("grant",key).putExtra("permission",data));}
    catch(RuntimeException denied){ScreenService.end(this,key);}
   }else ScreenService.end(this,key);
   return;
  }
  if(code==24){saveDocument(result==RESULT_OK&&data!=null?data.getData():null);return;}
  if(code==22&&chooser!=null){
   LinkedHashSet<Uri> selected=new LinkedHashSet<>();
   if(result==RESULT_OK&&data!=null){
    ClipData items=data.getClipData();
    if(items!=null){
     for(int i=0;i<items.getItemCount();i++){
      Uri uri=items.getItemAt(i).getUri();
      if(uri!=null&&"content".equals(uri.getScheme()))selected.add(uri);
     }
    }else if(data.getData()!=null&&"content".equals(data.getData().getScheme()))selected.add(data.getData());
   }
   chooser.onReceiveValue(selected.isEmpty()?null:selected.toArray(new Uri[0]));chooser=null;
  }
 }
 @Override protected void onNewIntent(Intent i){
  super.onNewIntent(i);setIntent(i);
  if(browser!=null&&pairing(i.getData())){
   String code=i.getData().getFragment().substring(5);
   browser.evaluateJavascript("if(typeof Recovery!=='undefined'&&user)Recovery.approve('"+code+"')",null);
  }
  if(browser!=null&&invite(i.getData()))browser.loadUrl(invitationUrl(i.getData()));
 }
 @Override protected void onStart(){super.onStart();visible=true;syncSwitch();}
 @Override protected void onResume(){
  super.onResume();lock.resume();
 }
 private void openAfterUnlock(){
  if(!initialized)initialize();
  updateVisible=true;appUpdates.resume();
  if(alerts==null)return;
  if(browser!=null){
   CallService.taskRemoved=false;showingCalls=true;

   if(webPermissionReady)finishWebPermission();
   browser.onResume();browser.evaluateJavascript("if(typeof resumeCalls==='function')resumeCalls();else if(typeof sync==='function')sync()",null);}
  if(CallService.enabled(this)&&CallService.hasCookie()){
   PushService.register(this,false);
   try{startForegroundService(new Intent(this,CallService.class));}
   catch(RuntimeException ignored){MessageJob.schedule(this);}
  }
  if(CallService.enabled(this)&&!CallService.hasCookie())CallService.setEnabled(this,false);
  syncSwitch();
 }
 @Override protected void onPause(){updateVisible=false;showingCalls=false;CallService.background();lock.pause();if(browser!=null)CookieManager.getInstance().flush();if(browser!=null){if(samePage())browser.evaluateJavascript("if(typeof pauseVoice==='function')pauseVoice()",null);if(ScreenService.grant==null)browser.onPause();};super.onPause();}
 @Override protected void onStop(){visible=false;resolveLocation(false);if(samePage())browser.evaluateJavascript("window.VynkLocation?.leave()",null);lock.stop();super.onStop();}
 @Override public void onBackPressed(){if(lock.locked()){moveTaskToBack(true);return;}if(!samePage()){moveTaskToBack(true);return;}
  browser.evaluateJavascript("typeof appBack==='function' && appBack()",handled->{
   if(!samePage()||lock.locked()||"true".equals(handled))return;
   if(browser.canGoBack())browser.goBack();else moveTaskToBack(true);
  });
 }
 @Override protected void onDestroy(){releaseCallAudio();ScreenService.end(this,ScreenService.grant);lock.stop();abortExport();exportIO.shutdown();if(chooser!=null)chooser.onReceiveValue(null);if(browser!=null)browser.destroy();super.onDestroy();}
}
