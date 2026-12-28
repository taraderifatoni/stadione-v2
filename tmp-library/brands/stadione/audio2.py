import numpy as np,wave,sys,json
starts=json.loads(sys.argv[1]);out_path=sys.argv[2];T=starts[-1][1]
SR=44100;n=int(SR*T);rng=np.random.default_rng(2);out=np.zeros(n)
def add(t,x,g=1.0):
    i=int(t*SR)
    if i>=n:return
    x=x[:n-i];out[i:i+len(x)]+=g*x
def tone(f,d,dec=8):
    t=np.arange(int(d*SR))/SR;return np.sin(2*np.pi*f*t)*np.exp(-dec*t)
def whoosh(d=.5):
    t=np.arange(int(d*SR))/SR;x=np.convolve(rng.standard_normal(len(t)),np.ones(60)/60,'same')*8;return x*np.sin(np.pi*t/d)**2*.6
def kick():
    t=np.arange(int(.35*SR))/SR;f=120*np.exp(-t*18)+40;return np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*9)
def hat():
    x=rng.standard_normal(int(.05*SR));return np.diff(x,prepend=0)*np.exp(-np.arange(len(x))/SR*90)*.5
beat=60/112
for k in range(int(T/beat)):
    t=k*beat
    if t<8 and k%2:continue
    add(t,kick(),.55 if t>8 else .3);add(t+beat/2,hat(),.25)
    if t>20:add(t,tone(55 if (k//4)%2==0 else 49,beat*.9,3),.35)
for s,e in starts:
    if s>0:add(s-.05,whoosh(.55),.9)
    add(s+.4,kick(),.8)
    t=s+1.0;i=0
    while t<e-1.5:
        add(t,tone(520+(i%6)*60,.1,28),.35);t+=1.3;i+=1
out=out/(np.abs(out).max()+1e-9)*.8
out[:int(.3*SR)]*=np.linspace(0,1,int(.3*SR));out[-SR:]*=np.linspace(1,0,SR)
w=wave.open(out_path,'wb');w.setnchannels(1);w.setsampwidth(2);w.setframerate(SR);w.writeframes((out*32767).astype(np.int16).tobytes());w.close()
