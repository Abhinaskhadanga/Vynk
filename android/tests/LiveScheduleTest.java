package in.connectchat.stable;
import static in.connectchat.stable.LiveSchedule.Decision.*;
public class LiveScheduleTest {
 static void verify(boolean ok){if(!ok)throw new AssertionError();}
 public static void main(String[] args){
  LiveSchedule s=new LiveSchedule(1000,901000);
  verify(s.check(12000,12000)==WAIT);
  verify(s.check(13000,13000)==SEND);
  verify(s.check(13001,13001)==WAIT);
  s.complete(13500,200);
  verify(s.check(25000,13000)==WAIT);
  verify(s.check(26000,12000)==WAIT);
  // Simulate 36 seconds of sleep with no timer callback. A fresh fix wakes the sender.
  verify(s.check(49500,13000)==WAIT);
  verify(s.check(49501,49500)==SEND);
  s.complete(49600,200);
  verify(s.check(61600,61500)==SEND);
  s.complete(62000,0);
  verify(s.check(65999,65000)==WAIT);
  verify(s.check(66000,65500)==SEND);
  s.complete(67000,503);
  verify(s.check(74999,74000)==WAIT);
  verify(s.check(75000,74000)==SEND);
  s.complete(76000,200);
  verify(s.check(88000,88000)==SEND);
  s.complete(89000,0);
  verify(s.check(93000,93000)==SEND);
  s.complete(94000,0);
  verify(s.check(102000,102000)==SEND);
  s.complete(103000,0);
  verify(s.check(104000,104000)==STOP);
  for(int status:new int[]{401,403,404,410,429,-1}){
   s=new LiveSchedule(1,901000);
   verify(s.check(12500,12500)==SEND);
   s.complete(13000,status);
   verify(s.check(14000,14000)==STOP);
  }
  s=new LiveSchedule(1,901000);
  verify(s.check(50001,50001)==STOP);
  s=new LiveSchedule(1,25000);
  verify(s.check(25000,25000)==STOP);
  for(long duration:new long[]{900000,3600000,28800000}){
   s=new LiveSchedule(1,duration+1);
   for(long t=12001;t<duration;t+=12000){
    verify(s.check(t,t-5)==SEND);
    s.complete(t+200,200);
   }
   verify(s.check(duration+1,duration)==STOP);
  }
  System.out.println("PASS simulated sleep, stale fixes, concurrent callbacks, network recovery, retry limit, rejected sessions and all durations");
 }
}
