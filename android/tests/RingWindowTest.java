package in.connectchat.stable;
public class RingWindowTest {
 public static void main(String[] args){
  assert RingWindow.acceptsScreen("","");
  assert !RingWindow.acceptsScreen("new","");
  assert !RingWindow.acceptsScreen("new","old");
  assert !RingWindow.acceptsScreen("new",null);
  assert RingWindow.acceptsScreen("new","new");
  assert RingWindow.report(0,123,false).contains("No incoming");
  assert RingWindow.report(100,2200,false).contains("voice alert posted 2 s");
  assert RingWindow.report(100,60100,true).contains("video alert posted 1 min");
  assert RingWindow.report(100,3600100,true).contains("1 h");
  System.out.println("PASS stale call screen, exact handoff and local alert report");
  RingWindow state=new RingWindow();
  state.decline("call1",2000);
  assert state.suppressed("call1",2200);
  assert !state.suppressed("call2",2250);
  state.decline("call2",3000);
  assert state.suppressed("call1",4000);
  assert !state.suppressed("call1",57000);
  assert state.suppressed("call2",57000);
  assert !RingWindow.canDismiss("call2","call1");
  assert RingWindow.canDismiss("call2","call2");
  assert RingWindow.sessionCookie(null)==null;
  assert RingWindow.sessionCookie("x__Host-cc_session=test")==null;
  assert RingWindow.sessionCookie("__Host-cc_session=")==null;
  assert RingWindow.sessionCookie("a=1; __Host-cc_session=test; b=2").equals(RingWindow.sessionCookie("__Host-cc_session=test; b=3"));
  assert !RingWindow.sessionCookie("__Host-cc_session=test").equals(RingWindow.sessionCookie("__Host-cc_session=new"));
  System.out.println("PASS offline decline, expiry, independent calls and session changes");
  assert RingWindow.nextDelay(false)==5000;
  assert RingWindow.nextDelay(true)==1800;
  assert !RingWindow.ownsCalls(true,0,2000);
  assert !RingWindow.ownsCalls(false,1000,1500);
  assert RingWindow.ownsCalls(true,1000,10999);
  assert !RingWindow.ownsCalls(true,1000,11000);
  assert !RingWindow.ownsCalls(true,1000,900);
  assert RingWindow.remaining(1000,800)==55000;
  assert RingWindow.remaining(1000,16000)==40000;
  assert RingWindow.remaining(1000,57000)==0;
  assert RingWindow.shouldRing(1000,false,false,false);
  assert !RingWindow.shouldRing(999,false,false,false);
  assert !RingWindow.shouldRing(25000,true,false,false);
  assert !RingWindow.shouldRing(25000,false,true,false);
  assert !RingWindow.shouldRing(25000,false,false,true);
  System.out.println("PASS background alert expiry, duplicates, stopped service and foreground checks");
 }
}
