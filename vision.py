"""Local diagram extraction from a bounded, browser-rasterized PNG."""
import sys,os,json,subprocess
os.environ["OPENCV_IO_MAX_IMAGE_PIXELS"]="5000000"
os.environ["OMP_THREAD_LIMIT"]="1"
import cv2 as cv
import numpy as np
cv.setNumThreads(1)
image=cv.imdecode(np.frombuffer(sys.stdin.buffer.read(),np.uint8),cv.IMREAD_GRAYSCALE)
if image is None:raise ValueError('invalid image')
lang=os.getenv("OCR_LANG","eng")
def read(img,mode=6,language=lang):
    if img.size==0:return ""
    png=cv.imencode('.png',cv.copyMakeBorder(img,10,10,10,10,cv.BORDER_CONSTANT,value=255))[1]
    p=subprocess.run(['tesseract','stdin','stdout','-l',language,'--psm',str(mode)],input=png.tobytes(),stdout=subprocess.PIPE,timeout=8,check=True)
    return p.stdout.decode().strip()[:2000]
if 'text' in sys.argv:
    candidates=[read(image)]
    if min(image.shape)>24:
        small=cv.resize(image,None,fx=.5,fy=.5,interpolation=cv.INTER_AREA)
        candidates.extend([read(small),read(small,8)])
    unique=list(dict.fromkeys(filter(None,candidates)))
    # Mixed-language packs can mistake digits for ideographs. Require a second
    # OCR pass to corroborate a candidate before promoting it.
    if "eng" in lang.split("+") and lang!="eng" and min(image.shape)>24 and any(x.isdecimal() for x in unique):
        numeric=read(small,8,"eng")
        if numeric.isdecimal() and numeric in unique:
            unique.sort(key=lambda x: x!=numeric)
    # Prefer an uninterrupted digit reading only for numeric-only single lines.
    if unique and all(x.replace(" ","").isdecimal() for x in unique):
        unique.sort(key=lambda x: (" " in x, -candidates.count(x)))
    print(json.dumps(dict(text=unique[0] if unique else "",alternatives=unique[1:])))
    sys.exit()
_,mask=cv.threshold(image,0,255,cv.THRESH_BINARY_INV+cv.THRESH_OTSU)
contours,hierarchy=cv.findContours(mask,cv.RETR_CCOMP,cv.CHAIN_APPROX_SIMPLE)
boxes=[]
if hierarchy is not None:contours=[c for i,c in enumerate(contours) if hierarchy[0,i,3]>=0]
for c in sorted(contours,key=cv.contourArea,reverse=True):
    x,y,w,h=cv.boundingRect(c)
    if min(w,h)<32 or w*h>image.size*.91 or cv.contourArea(c)<.35*w*h:continue
    if any(a<=x+w/2<=a+u and b<=y+h/2<=b+v for a,b,u,v,_ in boxes):continue
    poly=cv.approxPolyDP(c,cv.arcLength(c,True)*.035,True)
    shape='ellipse' if len(poly)>5 else 'diamond' if cv.contourArea(c)<.68*w*h else 'rectangle'
    boxes.append((x,y,w,h,shape))
    if len(boxes)>=40:break
boxes.sort(key=lambda b:(b[1],b[0]))
nodes=[]
for i,(x,y,w,h,shape) in enumerate(boxes):
    k=.22 if shape=='diamond' else .13 if shape=='ellipse' else .06
    u,v=max(5,int(w*k)),max(5,int(h*k))
    label=read(image[y+v:y+h-v,x+u:x+w-u])[:100]
    nodes.append(dict(id=str(i),type=shape,label=label or '步驟 '+str(i+1)))
    cv.rectangle(mask,(x-4,y-4),(x+w+4,y+h+4),0,-1)
edges=[]
for c in cv.findContours(mask,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_SIMPLE)[0]:
    pts=c[:,0,:]
    close=[]
    for i,(x,y,w,h,_) in enumerate(boxes):
        d=np.maximum(0,np.abs(pts-[x+w/2,y+h/2])-[w/2,h/2])
        if np.linalg.norm(d,axis=1).min()<24:close.append(i)
    if len(close)==2:
        a,b=close
        if abs(boxes[a][1]-boxes[b][1])<20 and boxes[a][0]>boxes[b][0]:a,b=b,a
        if (a,b) not in edges:edges.append((a,b))
print(json.dumps(dict(nodes=nodes,edges=[{'from':str(a),'to':str(b),'id':str(i),'label':''} for i,(a,b) in enumerate(edges)])))
