package in.connectchat.stable;
public class MessageRuleTest {
 public static void main(String[] args){
  assert MessageRule.delay(10,120010,100,false,0)==900;
  assert MessageRule.delay(10,120010,980,false,0)==450;
  assert MessageRule.delay(120010,120010,100,false,0)==5000;
  assert MessageRule.delay(10,120010,100,false,1)==5000;
  assert MessageRule.delay(10,120010,100,true,0)==1800;
  assert MessageRule.timing(200,80).equals("200–280 ms from server receipt to notification request");
  System.out.println("PASS adaptive polling, backoff, timeout, call priority and delay estimate");
  assert MessageRule.deliver(9,8,true,true,false,50000);
  assert !MessageRule.deliver(9,9,true,true,false,50000);
  assert !MessageRule.deliver(8,9,true,true,false,50000);
  assert !MessageRule.deliver(9,8,false,true,false,50000);
  assert !MessageRule.deliver(9,8,true,false,false,50000);
  assert !MessageRule.deliver(9,8,true,true,true,50000);
  assert !MessageRule.deliver(9,8,true,true,false,0);
  System.out.println("PASS permission, duplicate, foreground and expiry rules");
 }
}
