"""Generate a 30 fps YUV camera fixture for Chromium. Stream binary output to a .y4m file."""
import sys
out=sys.stdout.buffer
w,h=1280,720
out.write(b'YUV4MPEG2 W1280 H720 F30:1 Ip A1:1 C420jpeg\n')
bg=b''.join(bytes([32+y//5])*w for y in range(h))
chroma=bytes([160])*(w*h//4)+bytes([96])*(w*h//4)
for marker in range(60):
    plane=bytearray(bg)
    row=b''.join(bytes([235 if marker&(1<<i) else 16])*80 for i in range(8))
    for y in range(60):
        plane[y*w:y*w+640]=row
    for y in range(130,550):
        x=marker*18+y//8
        plane[y*w+x:y*w+x+90]=bytes([205])*90
    out.write(b'FRAME\n')
    out.write(plane)
    out.write(chroma)
