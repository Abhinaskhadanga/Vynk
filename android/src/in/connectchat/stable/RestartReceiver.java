package in.connectchat.stable;

import android.app.NotificationManager;
import android.content.*;

public final class RestartReceiver extends BroadcastReceiver {
 @Override public void onReceive(Context ctx, Intent event){
  NotificationManager nm=ctx.getSystemService(NotificationManager.class);
  if(!AlertRestart.shouldStart(CallService.enabled(ctx),nm.areNotificationsEnabled(),event.getAction()))return;
  try{
   ctx.startForegroundService(new Intent(ctx,CallService.class));
  }catch(IllegalStateException | SecurityException denied){
   // Preserve consent. MainActivity will retry when opened.
  }
 }
}
