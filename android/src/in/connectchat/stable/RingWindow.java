package in.connectchat.stable;

final class RingWindow {
 // A declined notification can race with a previous poll. Keep its ID only
 // for the original ring window and never suppress a different incoming call.
 private final java.util.HashMap<String,Long> muted=new java.util.HashMap<>();
 synchronized void decline(String id,long now){
  muted.put(id,now+55000);
 }
 synchronized boolean suppressed(String id,long now){
  muted.values().removeIf(deadline->deadline<=now);
  return muted.containsKey(id);
 }
 static boolean acceptsScreen(String pending,String visible){
  return visible!=null&&(pending.isEmpty()||pending.equals(visible));
 }
 static String report(long posted,long now,boolean video){
  if(posted<=0||now<posted)return "No incoming alert posted since the listener started.";
  long seconds=(now-posted)/1000;
  String elapsed=seconds<60?seconds+" s":seconds<3600?seconds/60+" min":seconds/3600+" h";
  return "Last "+(video?"video":"voice")+" alert posted "+elapsed+" ago. Check sound on the phone.";
 }
 static boolean canDismiss(String current,String declined){
  return current.isEmpty()||current.equals(declined);
 }
 static String sessionCookie(String cookies){
  if(cookies!=null)for(String field:cookies.split(";")){
   String part=field.trim();
   if(part.startsWith("__Host-cc_session=")&&part.length()>"__Host-cc_session=".length())return part;
  }
  return null;
 }
 // The Activity can resume well before the WebView can display calls.
 static boolean ownsCalls(boolean resumed,long readyAt,long now){
  return resumed&&readyAt>0&&now>=readyAt&&now-readyAt<10000;
 }
 static long nextDelay(boolean ringing){return ringing?1800L:5000L;}
 static boolean shouldRing(long remaining,boolean duplicate,boolean ended,boolean showingCalls){
  return remaining>=1000&&!duplicate&&!ended&&!showingCalls;
 }
 static long remaining(long created,long serverNow){
  return Math.max(0L,55000L-Math.max(0L,serverNow-created));
 }
}
