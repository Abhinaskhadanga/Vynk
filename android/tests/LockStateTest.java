package in.connectchat.stable;
public class LockStateTest {
 public static void main(String[] args){
  LockState s=new LockState(false);
  assert !s.locked();
  s.resume();
  assert s.accept(s.begin(),true);
  s.change(true);
  s.pause();
  assert s.locked() && s.begin()<0;
  s.resume();
  long a=s.begin();
  assert s.begin()<0;
  assert !s.accept(a,false)&&s.locked();
  assert !s.accept(a,true);
  a=s.begin();
  s.stop();s.resume();
  long b=s.begin();
  assert !s.accept(a,true)&&s.locked();
  assert s.accept(b,true);
  s.unlock();
  assert !s.locked();
  s.lock();
  assert s.locked();
  s=new LockState(true);
  assert s.locked();
  s.resume();
  long c=s.begin();
  s.pause();
  assert !s.accept(c,true)&&s.locked();
  s.resume();
  assert s.accept(s.begin(),true);
  s.unlock();
  assert s.accept(s.begin(),true);
  s.change(false);
  s.pause();assert !s.locked();
  System.out.println("PASS lock lifecycle, cancellation, stale replies, relaunch and disable");
 }
}
