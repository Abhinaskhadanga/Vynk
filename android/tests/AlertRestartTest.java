package in.connectchat.stable;
public class AlertRestartTest {
 public static void main(String[] args){
  for(String s:new String[]{"android.intent.action.BOOT_COMPLETED","android.intent.action.MY_PACKAGE_REPLACED"}){
   assert AlertRestart.shouldStart(true,true,s);
   assert !AlertRestart.shouldStart(false,true,s);
   assert !AlertRestart.shouldStart(true,false,s);
  }
  assert !AlertRestart.shouldStart(true,true,null);
  assert !AlertRestart.shouldStart(true,true,"other");
  System.out.println("Restart policy passed");
 }
}
