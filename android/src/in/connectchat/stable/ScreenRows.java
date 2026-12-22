package in.connectchat.stable;

import java.nio.ByteBuffer;

final class ScreenRows {
 // The memory mapped by ImageReader can end at the last visible pixel.
 static ByteBuffer contiguous(ByteBuffer source,int width,int height,int stride,ByteBuffer scratch){
  int row=Math.multiplyExact(width,4);
  int size=Math.multiplyExact(row,height);
  if(width<=0||height<=0||stride<row||(long)(height-1)*stride+row>source.remaining())
   throw new IllegalArgumentException("Incomplete display buffer");
  ByteBuffer input=source.slice();
  if(stride==row){input.limit(size);return input;}
  if(scratch==null||scratch.capacity()<size)scratch=ByteBuffer.allocateDirect(size);
  scratch.clear();
  for(int y=0;y<height;y++){
   int start=y*stride;
   input.limit(start+row);input.position(start);scratch.put(input);
  }
  scratch.flip();
  return scratch;
 }
}
