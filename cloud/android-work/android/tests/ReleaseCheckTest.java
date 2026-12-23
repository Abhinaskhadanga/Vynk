package in.vynk.cloud;
import java.io.*;
import java.nio.file.*;
public class ReleaseCheckTest {
 static void verify(boolean b){if(!b)throw new AssertionError();}
 static void reject(ReleaseCheck r,byte[] bytes)throws Exception{
  try{r.copy(new ByteArrayInputStream(bytes),new ByteArrayOutputStream());throw new AssertionError();}
  catch(IOException expected){}
 }
 public static void main(String[] args)throws Exception{
  byte[] apk=Files.readAllBytes(Paths.get(args[0]));
  ReleaseCheck r=new ReleaseCheck(args[1],Integer.parseInt(args[2]),Integer.parseInt(args[3]),args[4]);
  String pkg="in.vynk.cloud";
  verify(r.path().equals("/download/Vynk-Cloud-"+r.version+".apk"));
  verify(r.matches(701,r.code,r.version,pkg,true));
  verify(r.sameRelease(new ReleaseCheck(r.version,r.code,r.size,r.hash)));
  verify(!r.sameRelease(new ReleaseCheck("5.9.4",r.code+1,r.size,r.hash)));
  verify(!r.sameRelease(new ReleaseCheck(r.version,r.code,r.size+1,r.hash)));
  verify(!r.sameRelease(new ReleaseCheck(r.version,r.code,r.size,new String(new char[64]).replace((char)0,'0'))));
  System.out.println("PASS superseded version, size and digest mismatch");
  verify(!r.matches(r.code,r.code,r.version,pkg,true));
  verify(!r.matches(r.code+1,r.code,r.version,pkg,true));
  verify(!r.matches(701,r.code,r.version,pkg,false));
  verify(!r.matches(701,r.code,r.version,"other",true));
  verify(!r.matches(701,r.code-1,r.version,pkg,true));
  verify(!r.matches(701,r.code,"1.0.0",pkg,true));
  try{new ReleaseCheck("../../fake",590,r.size,r.hash);throw new AssertionError();}catch(IOException expected){}
  r.copy(new ByteArrayInputStream(apk),new ByteArrayOutputStream());
  reject(r,java.util.Arrays.copyOf(apk,apk.length-1));
  reject(r,java.util.Arrays.copyOf(apk,apk.length+1));
  verify(r.reusable(new File(args[0])));
  Path staged=Files.createTempFile("vynk-test-", ".apk");
  try{
   Files.write(staged,apk);
   verify(r.reusable(staged.toFile()));
   apk[123]^=1;Files.write(staged,apk);
   verify(!r.reusable(staged.toFile()));
   System.out.println("PASS cached download, revalidation, rejection after corruption");
  }finally{Files.deleteIfExists(staged);}
  verify(!r.reusable(staged.toFile()));
  reject(r,apk);
  System.out.println("PASS update eligibility, wrong identity or signer flag, version checks, corrupted, truncated and oversized files");
 }
}
