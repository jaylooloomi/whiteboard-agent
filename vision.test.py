import cv2 as cv, numpy as np, subprocess, sys, json
img=np.full((400,600),255,dtype=np.uint8)
for i,label in enumerate(['START','FINISH']):
    cv.rectangle(img,(145,40+i*200),(455,135+i*200),0,3)
    cv.putText(img,label,(210,107+i*200),cv.FONT_HERSHEY_SIMPLEX,1.5,0,3)
cv.arrowedLine(img,(300,142),(300,235),0,3)
def run(image,mode):
    return json.loads(subprocess.check_output([sys.executable,'vision.py',mode],input=cv.imencode('.png',image)[1].tobytes()))
result=run(img,'diagram')
print(result)
assert len(result['nodes'])==2 and len(result['edges'])==1 and result['edges'][0]['to']=='1'
assert run(img[50:130,160:450],'text')['text']=='START'

img=np.full((160,420),255,np.uint8)
for path in [[[36,48],[69,24],[63,131]],[[137,48],[149,26],[196,20],[218,42],[218,63],[134,132],[224,131]],[[284,28],[351,25],[313,71],[352,76],[367,95],[361,120],[331,137],[284,123]]]:
 cv.polylines(img,[np.array(path)],False,0,8,cv.LINE_AA)
result=run(img,'text')
print('Synthetic ink',result)
assert '123' in [result['text'],*result['alternatives']]
