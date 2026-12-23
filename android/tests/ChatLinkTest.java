package in.connectchat.stable;
public class ChatLinkTest {
 public static void main(String[] args){
  for(String url:new String[]{"https://example.org/a?b=c&d=e#part","http://example.in:8080/","https://xn--e1afmkfd.xn--p1ai/","https://[::1]/"})
   if(!ChatLink.allowed(url))throw new AssertionError("Valid URL refused");
  for(String url:new String[]{null,"//example.org","javascript:alert(1)","data:text/html,bad","file:///abc","intent://example.org","http:example.org","https://user@host","https://example.org:99999","https://example.org\\evil","https://a.com/\nfoo"})
   if(ChatLink.allowed(url))throw new AssertionError("Invalid URL accepted");
  System.out.println("PASS native chat link policy");
 }
}
