package in.connectchat.stable;

final class MessageRule {
 static long delay(long now,long until,long duration,boolean ringing,int failures){
  if(ringing)return 1800;
  if(failures!=0||now>=until)return 5000;
  return Math.max(450,1000-duration);
 }
 static String timing(long age,long elapsed){
  if(age<0||elapsed<0)return "Timing unavailable";
  return age+"–"+(age+elapsed)+" ms from server receipt to notification request";
 }
 static boolean deliver(long id,long last,boolean enabled,boolean permitted,boolean visible,long remaining){
  return enabled && permitted && !visible && id>0 && id>last && remaining>0;
 }
}
