package in.connectchat.stable;
import java.nio.ByteBuffer;
public class ScreenRowsTest {
 public static void main(String[] args){
  ByteBuffer scratch=null;
  int cases=0;
  for(int[] dims:new int[][]{{540,960},{960,540},{2,2},{480,270}}){
   int w=dims[0],h=dims[1],row=w*4;
   for(int pad:new int[]{0,4,64,128}){
    int stride=row+pad;
    for(int tail:new int[]{0,pad}){
     ByteBuffer src=ByteBuffer.allocateDirect(7+(h-1)*stride+row+tail);
     src.position(7);
     for(int y=0;y<h;y++)for(int x=0;x<row;x++)src.put(7+y*stride+x,(byte)(x+y));
     ByteBuffer got=ScreenRows.contiguous(src,w,h,stride,scratch);
     if(pad>0)scratch=got;
     if(got.remaining()!=row*h||src.position()!=7)throw new AssertionError();
     for(int y=0;y<h;y++)for(int x=0;x<row;x++)if(got.get()!=(byte)(x+y))throw new AssertionError();
     cases++;
    }
   }
  }
  try{ScreenRows.contiguous(ByteBuffer.allocate(19),2,2,12,null);throw new AssertionError();}
  catch(IllegalArgumentException expected){}
  System.out.println("PASS "+cases+" screen buffers plus truncated input rejection");
 }
}
