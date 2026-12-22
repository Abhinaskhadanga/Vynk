package in.connectchat.stable;

// A biometric reply is usable once, and only for the foreground attempt that requested it.
final class LockState {
 private boolean enabled,locked,foreground,pending;
 private long epoch;
 LockState(boolean saved){enabled=locked=saved;}
 boolean enabled(){return enabled;}
 boolean locked(){return locked;}
 boolean pending(){return pending;}
 void resume(){foreground=true;}
 void pause(){foreground=false;lock();}
 void lock(){if(enabled)locked=true;}
 void stop(){pause();pending=false;epoch++;}
 long begin(){
  if(!foreground||pending)return -1;
  pending=true;return ++epoch;
 }
 boolean accept(long attempt,boolean authenticated){
  if(!pending||attempt!=epoch)return false;
  pending=false;
  return authenticated&&foreground;
 }
 void unlock(){locked=false;}
 void change(boolean value){enabled=value;locked=false;}
}
