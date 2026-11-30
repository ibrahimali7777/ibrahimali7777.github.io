# 6 Tiny Deeds With HUGE Rewards (animated short with voice-over)

`tiny-deeds-huge-rewards.mp4`: 1080x1920, 76 s, faceless stickman animation, AI voice-over, karaoke subtitles, no music.

| # | Deed | Source |
|---|------|--------|
| 1 | Smiling at your brother is charity | Jami' at-Tirmidhi 1956 |
| 2 | A good word is charity | Sahih al-Bukhari 2989, Muslim 1009 |
| 3 | Removing a thorny branch from the road, forgiven | Sahih al-Bukhari 652, Muslim 1914 |
| 4 | SubhanAllahi wa bihamdihi 100x, sins wiped away even if like sea foam | Sahih al-Bukhari 6405, Muslim 2691 |
| 5 | Ayat al-Kursi after every obligatory prayer | An-Nasa'i, as-Sunan al-Kubra 9928 (sahih, al-Albani) |
| 6 | Two phrases heavy on the Scale | Sahih al-Bukhari 7563, Muslim 2694 |
| - | Whoever guides to good gets its reward | Sahih Muslim 1893 |

Resources from GitHub: voice is [Kokoro TTS via thewh1teagle/kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) (voice `am_michael`);
the pronunciation check used Whisper from [k2-fsa/sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx); Quran text from risan/quran-json; fonts from google/fonts.

To rebuild it (download `kokoro-v1.0.onnx` and `voices-v1.0.bin` from the kokoro-onnx `model-files-v1.0` release into `MODELS`):
```
pip install kokoro-onnx soundfile
python3 narration.py MODELS voice.wav   # also writes timing.js, so the animation syncs to the voice
python3 mix.py voice.wav mix.wav
node capture.js silent.mp4
ffmpeg -i silent.mp4 -i mix.wav -c:v copy -c:a aac -shortest tiny-deeds-huge-rewards.mp4
```
