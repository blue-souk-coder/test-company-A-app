# An original piece, drawn from nothing but sums of sine waves and shaped noise. It ends exactly where it begins, so it can go round for ever.
import numpy as np, sys
from scipy.signal import butter, sosfilt
from scipy.io import wavfile
R=48000; CH=8.0; rng=np.random.default_rng(7)
N={'C':0,'C#':1,'D':2,'D#':3,'E':4,'F':5,'F#':6,'G':7,'G#':8,'A':9,'A#':10,'B':11}
f=lambda s:440*2**((N[s[:-1]]+12*(int(s[-1])+1)-69)/12)
# bass, pad voices (moving by the smallest steps), melody as (beat, note, strength)
P=[('D2','A3 D4 E4 F#4',[(1,'A4',.6),(4,'F#5',.8)]),
('B1','A3 D4 E4 F#4',[(0,'E5',.55),(3,'D5',.6)]),
('G1','B3 D4 F#4 A4',[(1,'B4',.55),(4,'D5',.6),(5.5,'A5',.75)]),
('F#2','A3 D4 E4 A4',[(2,'F#5',.6)]),
('E2','B3 D4 F#4 G4',[(0,'G5',.7),(3,'F#5',.55),(4.5,'D5',.5)]),
('A1','B3 D4 E4 A4',[(1,'E5',.6),(5,'B4',.45)]),
('B1','A3 C#4 D4 F#4',[(0,'D5',.6),(2.5,'F#5',.65),(5,'A5',.75)]),
('G1','A3 B3 D4 F#4',[(1,'B5',.7),(4,'A5',.55),(6,'F#5',.5)]),
('F#2','A3 D4 F#4 A4',[(0,'D5',.65),(1.5,'F#5',.65),(3,'A5',.75),(5,'D6',.7)]),
('G1','B3 D4 F#4 A4',[(0,'B5',.75),(4,'A5',.6)]),
('A1','A3 D4 E4 B4',[(0,'E5',.6),(2,'A5',.65),(4,'B5',.7)]),
('B1','A3 D4 F#4 C#5',[(0,'C#6',.6),(2,'A5',.6),(5,'F#5',.55)]),
('E2','G3 B3 D4 F#4',[(1,'G5',.65),(3,'F#5',.55),(5,'E5',.55)]),
('G1','A3 B3 D4 F#4',[(0,'D5',.6),(3,'B4',.5)]),
('A1','A3 D4 E4 G4',[(1,'E5',.6),(4,'F#5',.55)]),
('D2','A3 D4 E4 F#4',[(0,'D5',.7),(4,'A4',.45)]),
('G1','B3 D4 E4 A4',[(2,'D6',.45)]),
('D2','A3 D4 E4 F#4',[(1,'A5',.5),(4.5,'F#5',.45)]),
('G1','B3 D4 F#4 A4',[(2,'B4',.45)]),
('A1','A3 D4 E4 B4',[(1,'E5',.5),(5,'E6',.35)])]
L=int(len(P)*CH*R)
def put(bus,t,x,pan):
    i=(int(t*R)+np.arange(len(x)))%L; a=(pan+1)*np.pi/4; np.add.at(bus[0],i,x*np.cos(a)); np.add.at(bus[1],i,x*np.sin(a))
def pad(fr,dur,bright):
    n=int((dur+5)*R); t=np.arange(n)/R; out=np.zeros(n)
    for d in (-.0021,.0004,.0024):
        ph=rng.random()*7; vib=1+.0009*np.sin(2*np.pi*(.11+rng.random()*.09)*t+ph); p=np.cumsum(fr*(1+d)*vib)/R*2*np.pi
        for h in range(1,9):
            if fr*h>5000: break
            out+=np.sin(h*p+rng.random()*7)*h**-2.1*(1+.25*np.sin(2*np.pi*(.05+.03*h)*t+ph*h))*(1 if h<3 else bright)
    up=np.clip(t/3.6,0,1); dn=np.clip((dur+5-t)/5,0,1); return out*np.sin(up*np.pi/2)**2*np.sin(dn*np.pi/2)**2/3
def felt(fr,v):
    n=int(7*R); t=np.arange(n)/R; out=np.zeros(n)
    for h in range(1,11):
        g=fr*h*np.sqrt(1+.00035*h*h)
        if g>7500: break
        a=h**-1.5*np.exp(-(h-1)*(1.05-.75*v)); k=(.42+.28*h)*(fr/440)**.45
        out+=a*(np.sin(2*np.pi*g*t+rng.random())+.55*np.sin(2*np.pi*g*1.0007*t+rng.random()*6))*(.72*np.exp(-t*k*1.9)+.28*np.exp(-t*k*.55))
    thud=sosfilt(butter(2,[90,420],'band',fs=R,output='sos'),rng.standard_normal(n))*np.exp(-t*38)*.05
    return (out+thud)*(1-np.exp(-t/.0065))*np.clip((7-t)/2,0,1)*v*v
pads,keys,low,air=(np.zeros((2,L)) for _ in range(4))
lift=[.35,.38,.45,.45,.55,.5,.65,.75,.85,.95,1,.95,.8,.65,.6,.6,.45,.4,.35,.35]
for i,(b,v,m) in enumerate(P):
    t=i*CH
    for k,nn in enumerate(v.split()): put(pads,t-1.2+.25*k,pad(f(nn),CH,.35+.65*lift[i])*(.8+.3*lift[i]),[-.55,.35,-.2,.6][k])
    n=int((CH+4)*R); x=np.arange(n)/R; e=np.sin(np.clip(x/2.2,0,1)*np.pi/2)**2*np.sin(np.clip((CH+4-x)/4,0,1)*np.pi/2)**2
    put(low,t-.6,(np.sin(2*np.pi*f(b)*x)+.35*np.sin(4*np.pi*f(b)*x+.4)+.12*np.sin(6*np.pi*f(b)*x))*e,0)
    for bt,nn,s in m:
        j=rng.normal(0,.018); put(keys,t+bt+j,felt(f(nn),s),.28*np.sin(f(nn)))
        if s>.68: put(keys,t+bt+j+.03,felt(f(nn)/2,s*.62),-.2)
    top=f(v.split()[-1])*4; n=int(9*R); x=np.arange(n)/R
    put(air,t+2,np.sin(2*np.pi*top*x+.6*np.sin(2*np.pi*.21*x))*np.sin(np.pi*x/9)**2*lift[i],.7*(-1)**i)
# A large, soft room: noise that dies away, high sounds first. Wrapped round, so the end rings into the beginning
n=int(7*R); t=np.arange(n)/R; room=np.zeros((2,n))
for lo,hi,rt in ((60,300,3.6),(300,1200,4.6),(1200,3500,3.3),(3500,8000,1.7)):
    for c in (0,1): room[c]+=sosfilt(butter(2,[lo,hi],'band',fs=R,output='sos'),rng.standard_normal(n))*10**(-3*t/rt)
room*=1-np.exp(-t/.03); room/=np.sqrt((room**2).sum(1,keepdims=True)); H=np.fft.rfft(room,L)
def wet(x,a): 
    y=np.fft.irfft(np.fft.rfft(np.roll(x,int(.028*R),1))*H,L); return y*a*np.sqrt((x**2).mean()/(y**2).mean())
lev=lambda x,db:x*10**(db/20)/np.sqrt((x**2).mean())
pads,keys,low,air=lev(pads,-27),lev(keys,-27.5),lev(low,-32),lev(air,-52)
mix=pads+wet(pads,.75)+keys*.8+wet(keys,.95)+low+air+wet(air,1)
F=np.fft.rfftfreq(L,1/R); tilt=1/np.sqrt(1+(F/6500)**4)*(1/np.sqrt(1+(28/np.maximum(F,1))**6)); mix=np.fft.irfft(np.fft.rfft(mix)*tilt,L)
mix*=10**(-9/20)/np.abs(mix).max(); mix+= (rng.random(mix.shape)-rng.random(mix.shape))/2**23
wavfile.write('loop.wav',R,mix.T.astype(np.float32)); print(L/R,'seconds')
