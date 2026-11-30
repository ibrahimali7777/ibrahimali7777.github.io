# Synthesizes a music-free soundtrack: soft wind ambience + whooshes on scene changes + gentle pops.
import numpy as np, wave, sys
SR=44100; T=76.5; n=int(SR*T); rng=np.random.default_rng(1)
starts=[0,5,14,23.5,33,42,50.5,60.5,70.5]
def lp(sig,a):  # one-pole low-pass
    out=np.empty_like(sig); y=0.0
    for i,v in enumerate(sig): y+=a*(v-y); out[i]=y
    return out
noise=rng.standard_normal(n)
# ambience: slowly modulated brown-ish noise
amb=np.cumsum(noise); amb-=np.convolve(amb,np.ones(4000)/4000,'same'); amb/=np.abs(amb).max()
t=np.arange(n)/SR; amb*=0.10*(0.7+0.3*np.sin(2*np.pi*t/9))
mix=amb.copy()
def add(at,sig):
    i=int(at*SR); j=min(n,i+len(sig)); mix[i:j]+=sig[:j-i]
# whoosh: noise through sweeping filter-ish envelope
L=int(1.0*SR); env=np.sin(np.linspace(0,np.pi,L))**2
w=lp(rng.standard_normal(L),0.08)*env; w=w/np.abs(w).max()*0.45
for s in starts[1:]: add(s-0.5,w)
# soft pop (sine blip) for text reveals
def pop(f=660,d=.12):
    k=np.arange(int(d*SR))/SR; return 0.22*np.sin(2*np.pi*f*k*(1+2*k))*np.exp(-k*30)
for s in starts[1:-1]:
    add(s+0.05,pop(520)); add(s+0.9,pop(700)); add(s+1.4,pop(800))
add(0.4,pop(500)); add(0.7,pop(650)); add(70.8,pop(600))
# deep impact on big reveals
def boom():
    k=np.arange(int(.8*SR))/SR; return 0.5*np.sin(2*np.pi*55*k)*np.exp(-k*5)
for at in [14+2.2,23.5+4.0,42+3.4,50.5+7,70.5+.3]: add(at,boom())
fade=np.ones(n); f=int(1.2*SR); fade[-f:]=np.linspace(1,0,f); fade[:int(.3*SR)]=np.linspace(0,1,int(.3*SR))
mix*=fade; mix/=max(1,np.abs(mix).max()/0.9)
with wave.open(sys.argv[1],'wb') as wf:
    wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(SR); wf.writeframes((mix*32767).astype('<i2').tobytes())
