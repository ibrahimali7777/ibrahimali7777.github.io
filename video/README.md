# 7 Mind-Bending Islamic Facts (animated short)

`islamic-facts-short.mp4`: 1080x1920, 76 s, faceless stickman animation, no music (sound effects only).

Sources:
- Quran Arabic text and translations: [risan/quran-json](https://github.com/risan/quran-json)
- Fonts: Amiri and Poppins from [google/fonts](https://github.com/google/fonts) (OFL)
- Hadith: Sahih al-Bukhari 5013 (Al-Ikhlas = one third of the Quran)

To rebuild it:
```
python3 audio.py sfx.wav
node capture.js silent.mp4          # renders render.html frame by frame with Playwright
ffmpeg -i silent.mp4 -i sfx.wav -c:v copy -c:a aac -shortest islamic-facts-short.mp4
node capture.js --stills out 10 20  # preview single frames
```
