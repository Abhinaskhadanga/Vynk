import hashlib,os,sys,subprocess,zipfile,xml.etree.ElementTree as ET,concurrent.futures
from pathlib import Path
work,tools=map(Path,sys.argv[1:3])
cache=Path(os.environ.get('VYNK_DEPS',Path.home()/'.cache/vynk'))
cache.mkdir(exist_ok=True,parents=True)
lib=work/'lib';lib.mkdir()
def read(line):
 sha,url=line.split()
 f=cache/url.split('/')[-1]
 if not f.exists():subprocess.run(['curl','-fsSL','--retry','3',url,'-o',str(f)],check=True)
 if hashlib.sha256(f.read_bytes()).hexdigest()!=sha:raise ValueError(f.name)
 if f.suffix=='.jar':
  (lib/f.name).write_bytes(f.read_bytes());return
 with zipfile.ZipFile(f) as z:
  (lib/(f.stem+'.jar')).write_bytes(z.read('classes.jar'))
  pkg=ET.fromstring(z.read('AndroidManifest.xml')).get('package')
  for n in z.namelist():
   if n.startswith('res/') and not n.endswith('/'):
    target=work/f.stem/n
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_bytes(z.read(n))
  if (work/f.stem/'res').exists():
   subprocess.run([tools/'aapt2','compile','--dir',work/f.stem/'res','-o',work/(f.stem+'.zip')],check=True)
  return pkg
with concurrent.futures.ThreadPoolExecutor(6) as pool:
 print(':'.join(filter(None,pool.map(read,Path('firebase.lock').read_text().splitlines()))))
