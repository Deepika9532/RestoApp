import os,sys,re,json
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
SRC=sys.argv[1]; OUT=sys.argv[2]
def slug(s): return re.sub(r'-+','-',re.sub(r'[^a-z0-9]+','-',s.lower().replace('&','and'))).strip('-')
jobs=[]
for root,_,fs in os.walk(SRC):
  for f in fs:
    p=os.path.join(root,f); rel=os.path.relpath(p,SRC).split(os.sep)
    out=os.path.join(OUT,*[slug(x) for x in rel[:-1]],slug(os.path.splitext(f)[0])+'.jpg')
    jobs.append((p,out))
def do(j):
  p,o=j; os.makedirs(os.path.dirname(o),exist_ok=True)
  if os.path.exists(o): return
  im=Image.open(p).convert('RGB'); im.thumbnail((900,900)); im.save(o,'JPEG',quality=80,progressive=True)
with ProcessPoolExecutor(2) as ex: list(ex.map(do,jobs,chunksize=8))
print(len(jobs))
