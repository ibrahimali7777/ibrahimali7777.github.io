# Generates the voice-over with the Kokoro neural TTS (github.com/thewh1teagle/kokoro-onnx)
# and writes timing.js so the animation syncs to the voice.
# Usage: python3 narration.py <dir with kokoro-v1.0.onnx + voices-v1.0.bin> <out.wav>
# Arabic words are written as {{IPA}} so the English voice pronounces them properly
# (each spelling was checked by transcribing it back with a Whisper speech model).
import sys, json, re, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

VOICE, SPEED = 'am_michael', 0.92
ALLAH = 'ɑlˈɑː'
SUBHAN = 'sʊbˈhɑːnɑlˈɑːhi wɑ bɪhˈɑmdɪhi'
AZEEM = 'sʊbˈhɑːnɑlˈɑːhɪl ɑzˈiːm'

# Each scene: list of (spoken text, subtitle text)
SCENES = [
  ('intro', [
    ("Six tiny deeds that take only seconds,", "6 tiny deeds that take only seconds..."),
    ("but carry HUGE rewards.", "...but carry HUGE rewards."),
  ]),
  ('smile', [
    ("Number one: a smile.", "#1: A smile"),
    ("The Prophet, peace be upon him, said:", "The Prophet ﷺ said:"),
    ("Your smile in the face of your brother is charity.", "\"Your smile in the face of your brother is charity.\""),
  ]),
  ('word', [
    ("Number two: a kind word.", "#2: A kind word"),
    ("He said: A good word is charity.", "\"A good word is charity.\""),
  ]),
  ('road', [
    ("Number three: removing harm from the road.", "#3: Removing harm from the road"),
    ("A man found a thorny branch on the road and moved it out of the way.", "A man moved a thorny branch out of people's way..."),
    ("So {{%s}} thanked him, and forgave him." % ALLAH, "...so Allah thanked him and forgave him."),
  ]),
  ('tasbih', [
    ("Number four: say {{%s}}, one hundred times a day." % SUBHAN, "#4: \"SubhanAllahi wa bihamdihi\" 100 times a day"),
    ("And your sins are wiped away, even if they were like the foam of the sea.", "Sins wiped away, even if like the foam of the sea!"),
  ]),
  ('kursi', [
    ("Number five: recite {{ˈaɪjætʊl kˈɜːɹsi}} after every obligatory prayer.", "#5: Ayat al-Kursi after every obligatory prayer"),
    ("Nothing will prevent you from entering Paradise, except death.", "\"Nothing prevents him from entering Paradise except death.\""),
  ]),
  ('scale', [
    ("And number six: two phrases, light on the tongue,", "#6: Two phrases, light on the tongue..."),
    ("heavy on the scale, and beloved to the Most Merciful:", "...heavy on the Scale, beloved to the Most Merciful:"),
    ("{{%s. %s.}}" % (SUBHAN, AZEEM), "SubhanAllahi wa bihamdihi, SubhanAllahil-Azeem"),
  ]),
  ('outro', [
    ("Which one will you do today?", "Which one will you do today?"),
    ("Share this. Whoever guides to good, gets the reward of the one who does it.", "Share it: whoever guides to good gets the reward of the doer."),
  ]),
]
GAP, LEAD, TAIL = 0.35, 0.5, 0.7

def phonemes(k, text):
    out = []
    for i, part in enumerate(re.split(r'\{\{(.*?)\}\}', text)):
        if not part.strip():
            out.append(part); continue
        out.append(part if i % 2 else k.tokenizer.phonemize(part, 'en-us'))
    return ' '.join(p.strip() for p in out if p.strip())

def main(d, out):
    k = Kokoro(d + '/kokoro-v1.0.onnx', d + '/voices-v1.0.bin')
    sr, audio, t, timing = 24000, [], 0.0, []
    for sid, lines in SCENES:
        start, cur, subs = t, LEAD, []
        audio.append(np.zeros(int(LEAD * sr), np.float32))
        for say, show in lines:
            s, sr = k.create(phonemes(k, say), voice=VOICE, speed=SPEED, is_phonemes=True)
            d_ = len(s) / sr
            subs.append({'t0': round(cur, 3), 't1': round(cur + d_, 3), 'text': show})
            audio += [s.astype(np.float32), np.zeros(int(GAP * sr), np.float32)]
            cur += d_ + GAP
        dur = cur - GAP + TAIL
        audio.append(np.zeros(int((TAIL - GAP) * sr) if TAIL > GAP else 0, np.float32))
        timing.append({'id': sid, 'dur': round(dur, 3), 'lines': subs})
        t += dur
    a = np.concatenate(audio)
    sf.write(out, a / max(1e-6, np.abs(a).max()) * 0.95, sr)
    with open(__file__.rsplit('/', 1)[0] + '/timing.js', 'w') as f:
        f.write('window.TIMING=' + json.dumps(timing, ensure_ascii=False, indent=1) + ';\n')
    print('total', round(t, 2), 's; audio', round(len(a) / sr, 2), 's')
    for s in timing: print(s['id'], s['dur'])

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
