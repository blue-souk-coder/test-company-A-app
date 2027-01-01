# Second draft: an original waltz for organ, felt piano and strings. Quick notes that keep turning, and a long climb. It ends where it begins.
import numpy as np
from scipy.signal import butter, sosfilt
from scipy.io import wavfile
src=open('room.py').read(); R=48000; rng=np.random.default_rng(11)
exec(src[src.index('N={'):src.index('# bass, pad')])
BEAT=60/104; BAR=3*BEAT; CH=2*BAR   # a chord lasts two bars
A=[('D2','D4 F#4 A4 E5'),('D2','D4 G4 A4 E5'),('B1','D4 F#4 B4 C#5'),('G1','D4 G4 B4 F#5')]
B=[('G1','D4 G4 B4 F#5'),('A1','E4 A4 C#5 E5'),('F#2','D4 A4 C#5 F#5'),('B1','D4 F#4 B4 F#5')]
C=[('E2','E4 G4 B4 D5'),('G1','D4 G4 B4 A5'),('D2','F#4 A4 D5 E5'),('A1','E4 A4 D5 E5')]
D=[('G1','G4 B4 D5 F#5'),('D2','F#4 A4 D5 F#5'),('A1','E4 A4 C#5 B5'),('B1','F#4 B4 D5 A5')]
P=A+A+B+C+B+D+D+C+A+A+A            # 44 chords
W=len(P); L=int(round(W*CH*R)); x01=np.arange(W)/W
lift=np.interp(np.arange(W),[0,4,8,16,22,27,31,34,40,43],[.12,.25,.42,.62,.82,1,.92,.6,.25,.12])
exec(src[src.index('def put'):src.index('pads,keys')])
def organ(fr,dur,open_):
    n=int((dur+.9)*R); t=np.arange(n)/R; out=np.zeros(n)
    for h,a in ((.5,.35),(1,1),(2,.55),(3,.2*open_),(4,.3*open_),(6,.09*open_),(8,.08*open_)):
        g=fr*h
        if g>5000: continue
        for d in (-.0007,.0009): out+=a*np.sin(2*np.pi*g*(1+d)*t+rng.random()*7+.02*np.sin(2*np.pi*5.1*t))
    breath=sosfilt(butter(2,[fr*1.5,min(fr*5,9000)],'band',fs=R,output='sos'),rng.standard_normal(n))*.012
    return (out/2+breath)*np.sin(np.clip(t/.45,0,1)*np.pi/2)**2*np.sin(np.clip((dur+.9-t)/.9,0,1)*np.pi/2)**2
pads,keys,low,org,turn,tick=(np.zeros((2,L)) for _ in range(6))
# The turning figure: six quick notes to a bar. The second bar leans the other way, which gives it its lift
T1,T2=[0,2,3,1,2,3],[1,3,2,0,3,2]; AC1,AC2=[1,.55,.62,.8,.55,.66],[.95,.55,.8,.58,.85,.6]
# The tune, by chord: (beat of six, note, strength)
M={4:[(0,'F#5',.55),(3,'E5',.45)],5:[(0,'D5',.5)],6:[(1,'F#5',.55),(4,'B5',.6)],7:[(0,'A5',.6),(4,'F#5',.45)],
8:[(0,'B5',.62),(3,'D6',.62)],9:[(0,'C#6',.62),(4,'A5',.5)],10:[(0,'F#5',.55),(3,'A5',.6)],11:[(0,'D6',.65),(5,'C#6',.45)],
12:[(0,'B5',.62)],13:[(0,'A5',.55),(3,'B5',.6)],14:[(0,'F#5',.6),(4,'E5',.5)],15:[(0,'E5',.58)],
16:[(0,'B5',.68),(2,'D6',.6),(4,'F#6',.68)],17:[(0,'E6',.7),(4,'C#6',.52)],18:[(0,'A5',.6),(2,'C#6',.6),(4,'F#6',.7)],19:[(0,'D6',.7),(3,'B5',.55)],
20:[(0,'D6',.72),(3,'G6',.72)],21:[(0,'F#6',.74),(4,'D6',.55)],22:[(0,'E6',.72),(3,'C#6',.6)],23:[(0,'D6',.72),(3,'F#6',.7)],
24:[(0,'G6',.78),(2,'F#6',.62),(4,'D6',.62)],25:[(0,'A6',.8),(4,'F#6',.62)],26:[(0,'E6',.78),(3,'B6',.74)],27:[(0,'A6',.8),(3,'F#6',.65)],
28:[(0,'G6',.72),(3,'E6',.58)],29:[(0,'D6',.66),(3,'B5',.55)],30:[(0,'A5',.6),(3,'D6',.6)],31:[(0,'E6',.6),(4,'B5',.45)],
32:[(0,'D6',.58)],33:[(1,'A5',.48)],34:[(0,'F#5',.5),(4,'E5',.42)],35:[(0,'D5',.48)],38:[(0,'F#5',.42)],39:[(1,'A5',.38)]}
for i,(b,v) in enumerate(P):
    t=i*CH; q=lift[i]; V=v.split()
    for k,nn in enumerate(V):
        if q>.2: put(org,t,organ(f(nn),CH,.25+.9*q)*(q**1.1),[-.5,.3,-.15,.5][k])
        if i%2==0 or V[k]!=P[i-1][1].split()[k]: put(pads,t-.5,pad(f(nn)/(2 if k<2 else 1),CH+.5,.3+.7*q)*(.35+.65*q),[-.6,.5,-.3,.65][k])
    put(low,t,organ(f(b)*(1 if f(b)>45 else 1),CH,.15)*(.35+.65*q),0)
    if q>.45:
        for bar in (0,1): put(low,t+bar*BAR,(lambda n:np.sin(2*np.pi*f(b)*np.arange(n)/R)*np.exp(-np.arange(n)/R*3.2)*(1-np.exp(-np.arange(n)/R/.02)))(int(1.5*R))*q*.9,0)
    for bar,(T,AC) in enumerate(((T1,AC1),(T2,AC2))):
        for s in range(6):
            tt=t+bar*BAR+s*BEAT/2+rng.normal(0,.005); nn=V[T[s]]; z=AC[s]*(.5+.3*q)*rng.uniform(.93,1.05); up=2 if (q>.75 and s in (2,5)) else 1
            put(turn,tt,felt(f(nn)*up,z)[:int(2.6*R)]*np.linspace(1,0,int(2.6*R))**.5,.45*np.sin(s*1.05+bar))
        for s in range(3):   # a clock in another room
            n=int(.05*R); c=sosfilt(butter(2,[2200,4200],'band',fs=R,output='sos'),rng.standard_normal(n))*np.exp(-np.arange(n)/R*150); put(tick,t+bar*BAR+s*BEAT,c*(1 if s==0 else .55),.25 if s%2 else -.25)
    for bt,nn,s in M.get(i,[]):
        j=t+bt*BEAT+rng.normal(0,.008); put(keys,j,felt(f(nn),s),.15); put(keys,j+.012,felt(f(nn)/2,s*.7),-.15)
n=int(7*R); t=np.arange(n)/R; room=np.zeros((2,n))
for lo,hi,rt in ((60,300,3.4),(300,1200,4.2),(1200,3500,3.0),(3500,8000,1.5)):
    for c in (0,1): room[c]+=sosfilt(butter(2,[lo,hi],'band',fs=R,output='sos'),rng.standard_normal(n))*10**(-3*t/rt)
room*=1-np.exp(-t/.02); room/=np.sqrt((room**2).sum(1,keepdims=True)); H=np.fft.rfft(room,L)
def wet(x,a):
    y=np.fft.irfft(np.fft.rfft(np.roll(x,int(.025*R),1))*H,L); return y*a*np.sqrt((x**2).mean()/(y**2).mean())
lev=lambda x,db:x*10**(db/20)/np.sqrt((x**2).mean())
pads,keys,low,org,turn,tick=lev(pads,-31),lev(keys,-28),lev(low,-30),lev(org,-29),lev(turn,-28.5),lev(tick,-56)
mix=pads+wet(pads,.6)+keys*.9+wet(keys,.7)+low+org*.8+wet(org,.9)+turn*.95+wet(turn,.45)+tick+wet(tick,.8)
F=np.fft.rfftfreq(L,1/R); tilt=1/np.sqrt(1+(F/7000)**4)/np.sqrt(1+(30/np.maximum(F,1))**6); mix=np.fft.irfft(np.fft.rfft(mix)*tilt,L)
mix*=10**(-4/20)/np.abs(mix).max(); mix+=(rng.random(mix.shape)-rng.random(mix.shape))/2**23
wavfile.write('loop2.wav',R,mix.T.astype(np.float32)); print('%.1f seconds, highest at %.0f'%(L/R,27*CH))
