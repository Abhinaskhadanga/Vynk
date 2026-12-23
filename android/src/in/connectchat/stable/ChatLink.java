package in.connectchat.stable;

import java.net.URI;

// Strictly validate the canonical address passed by the trusted chat page.
// Never accept a serialized Intent, user info, a relative URI or an opaque URI.
final class ChatLink {
 private ChatLink(){}
 static boolean allowed(String value){
  if(value==null||value.length()>4096)return false;
  try{
   URI u=new URI(value);
   String scheme=u.getScheme();
   return ("https".equals(scheme)||"http".equals(scheme))&&!u.isOpaque()
     &&u.getHost()!=null&&u.getRawUserInfo()==null&&u.getPort()<=65535
     &&value.indexOf('\\')<0;
  }catch(java.net.URISyntaxException e){return false;}
 }
}
