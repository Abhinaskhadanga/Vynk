package in.connectchat.stable;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

final class LiveCipher {
 private static final SecureRandom rng=new SecureRandom();
 static byte[][] encrypt(byte[] key,String cid,String json)throws Exception{
  byte[] iv=new byte[12];
  rng.nextBytes(iv);
  Cipher c=Cipher.getInstance("AES/GCM/NoPadding");
  c.init(Cipher.ENCRYPT_MODE,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,iv));
  c.updateAAD((cid+":location").getBytes(StandardCharsets.UTF_8));
  return new byte[][]{iv,c.doFinal(json.getBytes(StandardCharsets.UTF_8))};
 }
 static boolean fresh(long now,long fix,long deadline){
  return now<deadline && fix>0 && now>=fix && now-fix<30000;
 }
}
