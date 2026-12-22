package in.connectchat.stable;

final class AlertRestart {
 static boolean shouldStart(boolean enabled, boolean allowed, String action){
  return enabled && allowed && ("android.intent.action.BOOT_COMPLETED".equals(action)
   || "android.intent.action.MY_PACKAGE_REPLACED".equals(action));
 }
}
