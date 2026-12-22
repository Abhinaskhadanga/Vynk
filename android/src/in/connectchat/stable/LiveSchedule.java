package in.connectchat.stable;

// Elapsed time includes sleep. An attempted POST never counts as a successful update.
final class LiveSchedule {
 enum Decision { STOP, WAIT, SEND }
 private final long end;
 private long confirmed, next, pendingFix, confirmedFix;
 private boolean busy, closed;
 private int retries;
 LiveSchedule(long start,long end){
  this.end=end;confirmed=start;next=start+12000;
 }
 boolean expired(long now){return closed||now>=end||now-confirmed>=50000;}
 Decision check(long now,long fix){
  if(expired(now))return Decision.STOP;
  if(busy||fix<=confirmedFix||now<next||!LiveCipher.fresh(now,fix,end))return Decision.WAIT;
  busy=true;pendingFix=fix;next=now+12000;
  return Decision.SEND;
 }
 void complete(long now,int status){
  busy=false;
  if(expired(now)){closed=true;return;}
  if(status==200){confirmedFix=pendingFix;confirmed=now;retries=0;return;}
  if((status==0||status==408||status==502||status==503||status==504)&&retries<2){
   next=now+(++retries==1?4000:8000);
  }else closed=true;
 }
}
