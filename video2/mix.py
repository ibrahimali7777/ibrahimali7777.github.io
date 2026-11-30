# Mixes the voice-over with a quiet, music-free ambience and soft whooshes on scene changes.
# Usage: python3 mix.py voice.wav out.wav
import sys, json, re, numpy as np, soundfile as sf
v, sr = sf.read(sys.argv[1]); n = len(v); rng = np.random.default_rng(3)
timing = json.loads(re.search(r'=(.*);', open(__file__.rsplit('/',1)[0]+'/timing.js').read(), re.S).group(1))
amb = np.cumsum(rng.standard_normal(n)); amb -= np.convolve(amb, np.ones(3000)/3000, 'same'); amb /= np.abs(amb).max()
t = np.arange(n)/sr; bed = 0.05*amb*(0.7+0.3*np.sin(2*np.pi*t/11))
L = int(.8*sr); env = np.sin(np.linspace(0, np.pi, L))**2
w = np.convolve(rng.standard_normal(L), np.ones(30)/30, 'same')*env; w = w/np.abs(w).max()*0.12
s = 0
for sc in timing[:-1]:
    s += sc['dur']; i = int((s-.4)*sr); bed[i:i+L] += w[:max(0, min(L, n-i))]
# duck the bed under speech
speech = np.convolve(np.abs(v) > .02, np.ones(int(.3*sr))/(.3*sr), 'same') > .05
bed *= np.where(speech, .45, 1.0)
out = v*0.95 + bed; out /= max(1, np.abs(out).max()/.97)
sf.write(sys.argv[2], out, sr)
