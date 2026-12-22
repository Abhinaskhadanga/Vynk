package in.connectchat.stable;
import java.util.*;
public class LiveCipherTest {
 public static void main(String[] args)throws Exception{
  if(!LiveCipher.fresh(100,80,110)||LiveCipher.fresh(100,80,100)||LiveCipher.fresh(50000,1000,50001)||LiveCipher.fresh(50,60,70))throw new AssertionError();
  Scanner in=new Scanner(System.in);
  byte[] key=Base64.getDecoder().decode(in.nextLine());
  String cid=in.nextLine();
  String point="{\"latitude\":20.308,\"longitude\":85.8245,\"accuracy\":14}";
  byte[][] a=LiveCipher.encrypt(key,cid,point);
  if(Arrays.equals(a[0],LiveCipher.encrypt(key,cid,point)[0]))throw new AssertionError();
  for(byte[] x:a)System.out.println(Base64.getEncoder().encodeToString(x));
  for(int i=0;i<12;i++){
   String next=point.replace("20.308",Double.toString(20.309+i*0.0001));
   for(byte[] x:LiveCipher.encrypt(key,cid,next))System.out.println(Base64.getEncoder().encodeToString(x));
  }
 }
}
