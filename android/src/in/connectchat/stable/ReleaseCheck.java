package in.connectchat.stable;
import java.io.*;
import java.security.MessageDigest;
import java.util.Locale;
final class ReleaseCheck {
 final String version,hash;
 final int code,size;
 ReleaseCheck(String version,int code,int size,String hash)throws IOException{
  if(!version.matches("[0-9]{1,5}([.][0-9]{1,5}){2}")||code<1||size<1||size>64*1024*1024||!hash.matches("[0-9a-f]{64}"))throw new IOException();
  this.version=version;this.code=code;this.size=size;this.hash=hash;
 }
 String path(){return "/download/Vynk-"+version+".apk";}
 boolean matches(int installed,int candidate,String name,String pkg,boolean sameSigner){
  return code>installed&&candidate==code&&version.equals(name)&&"in.connectchat.stable".equals(pkg)&&sameSigner;
 }
 boolean sameRelease(ReleaseCheck other){
  return other!=null&&other.code==code&&other.size==size&&version.equals(other.version)&&hash.equals(other.hash);
 }
 boolean reusable(File file){
  if(!file.isFile()||file.length()!=size)return false;
  try(InputStream in=new FileInputStream(file)){
   copy(in,null);return true;
  }catch(Exception e){return false;}
 }
 void copy(InputStream in,OutputStream out)throws Exception{
  MessageDigest md=MessageDigest.getInstance("SHA-256");
  byte[] buf=new byte[32768];int n,total=0;
  while((n=in.read(buf))!=-1){
   total+=n;if(total>size)throw new IOException();
   md.update(buf,0,n);if(out!=null)out.write(buf,0,n);
  }
  StringBuilder digest=new StringBuilder();
  for(byte b:md.digest())digest.append(String.format(Locale.ROOT,"%02x",b&255));
  if(size!=total||!hash.contentEquals(digest))throw new IOException();
 }
}
