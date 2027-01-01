# Three cuts of one piece: the app's loop, a quiet bed for where people read at their own pace, and the story, whose highest point falls where the sand turns to gold
import re,sys
s=open('piece.py').read()
def run(name,P,lift,M,wrap):
    c=s; c=re.sub(r"^P=.*$","P="+P,c,flags=re.M); c=re.sub(r"^lift=.*$","lift=np.interp(np.arange(W),*%r)"%(lift,),c,flags=re.M)
    i=c.index('M={4:'); j=c.index('for i,(b,v) in enumerate(P)'); c=c[:i]+'M='+repr(M)+'\n'+c[j:]
    if not wrap: c=c.replace("L=int(round(W*CH*R))","L=int(round(W*CH*R))+8*R")
    c=c.replace("lev(pads,-31)","lev(pads,-31)").replace("'loop2.wav'","'%s.wav'"%name).replace("highest at %.0f'%(L/R,27*CH)","highest at %.1f'%(L/R,np.abs(mix).max(0).argmax()/R)")
    exec(compile(c,name,'exec'),{})
which=sys.argv[1]
if which=='bed': run('bed',"A+A",([0,3,7],[.14,.22,.14]),{2:[(0,'F#5',.42)],3:[(1,'A5',.4)],6:[(0,'D5',.4)],7:[(2,'F#5',.36)]},True)
# 0 chaos, 2 a business handed down, 3.6 order begins, 5.7 the brief, 7.8 the work, 11.5 one home, 14 gold, 16 the assistant
if which=='story': run('story',"A[:2]+[C[0],A[2]]+B+[D[0],D[1],C[0],C[3]]+[D[0],D[2]]+[('D2','F#4 A4 D5 F#5'),('G1','G4 B4 D5 F#5')]+A[:2]",([0,2,3,4,6,8,11,12,13,14,15,16,17],[.14,.28,.24,.42,.55,.68,.62,.78,.92,1,.9,.34,.15]),
 {1:[(3,'E5',.42)],2:[(0,'G5',.5),(4,'F#5',.42)],3:[(0,'D5',.5)],4:[(0,'B5',.58),(3,'D6',.58)],5:[(0,'C#6',.6),(4,'A5',.5)],6:[(0,'F#5',.55),(3,'A5',.6)],7:[(0,'D6',.64),(4,'B5',.5)],
  8:[(0,'B5',.62),(2,'D6',.58),(4,'F#6',.64)],9:[(0,'A5',.6),(3,'D6',.6)],10:[(0,'G5',.58),(3,'B5',.6)],11:[(0,'E6',.64),(4,'D6',.52)],12:[(0,'D6',.72),(3,'G6',.74)],13:[(0,'E6',.76),(3,'B6',.78)],
  14:[(0,'A6',.86),(3,'F#6',.7)],15:[(0,'G6',.76),(3,'D6',.62)],16:[(0,'F#5',.5),(4,'E5',.4)],17:[(0,'D5',.44)]},False)
