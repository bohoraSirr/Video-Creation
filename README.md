# APPLY SCARED — CSITAN EM Short

A 44.40-second Roblox-style 3D vertical short made for CSITAN’s Executive Member (EM) application drive.

**Final video:** [`output/apply_scared_csitan_em.mp4`](output/apply_scared_csitan_em.mp4)  
**Format:** 1080×1920 (9:16) · 30 fps · H.264 High / AAC 256 kbps stereo 48 kHz · 44.40 s (1,332 frames)  
**Script & timing:** [`script.md`](script.md) · [`public/timings.json`](public/timings.json)

## What’s in the film

An underconfident, confused BSc CSIT fresher — never lonely, always surrounded by classmates and teammates — watches others make things happen. He opens Instagram, sees **@csitanofficial**’s verified post **“EM FORM IS OPEN,”** battles his inner doubt (“You? No skills. They’ll reject you.”), chooses courage anyway, fills the form, closes his eyes, and hits submit.

One day later: **SELECTED!** A high-energy montage follows — organizing with a team, a packed campus tech event, real connections, and new skills. A before/after split-screen shows the arc from **UNSURE** to **CONFIDENT**, then lands on a personal challenge (“Don’t wait to feel ready. Apply scared.”) and a full CTA card with a real QR code to **https://www.instagram.com/csitanofficial/**.

## Highlights

- **Roblox-style 3D worlds built procedurally in Three.js:** campus, classroom, corridor, planning room and event hall, with blocky characters, detailed hair/hoodies/glasses, props, canvas textures, shadows, and 2D face-decals that swap between 13 expressions.
- **12 shots in 44.40 s:** campus hook → classroom doubt → first day → hesitation → Instagram post → self-doubt → risk → submit → selected → growth montage (4 micro-cuts) → before/after split-screen → CTA end card.
- **Custom Instagram phone overlay:** verified `@csitanofficial` header, story row, gradient **EM FORM IS OPEN** poster, like/comment/share actions and caption pane.
- **Application UI overlay:** fields filling, progress bar, typed “why you?” answer, cursor click, submit/sent states, white flash, and blackout.
- **Kinetic typography:** word-by-word pop captions in *Luckiest Guy*, auto-fitted to one centered line and kept centered as words arrive; current word highlighted gold. Doubt bubbles, growth skill cards, split labels, **SELECTED!** burst and CTA pops are all DOM overlays driven from the same `t`.
- **Audio:** en-US-BrianNeural voiceover with phonetic pronunciation for CSITAN (“See-sit-an”) and “E.M.”, original synthesized underscore + SFX, mastered around **-14 LUFS** (true peak below -1 dBTP).
- **CTA QR:** generated to `https://www.instagram.com/csitanofficial/`, shown with instructions to scan, open the profile, and find the EM Form link in bio.

## Preview

```bash
npm install
npm run dev
# open http://127.0.0.1:5173/
```

Without `?capture=1` the page loops the timeline in real time (silent browser preview). For a deterministic still:

```text
http://127.0.0.1:5173/?capture=1&t=26.75
```

## Render from scratch

Requirements: Node 18+, Python 3.10+, Chrome or Edge (GPU acceleration recommended), `pip install edge-tts numpy pillow qrcode[pil]`.

```bash
npm install

# 1. Timeline + captions (already generated)
python scripts/build_timeline.py

# 2. Voiceover lines, music + SFX, mastered WAV (already generated)
python scripts/generate_voice.py
python scripts/build_audio.py

# 3. Production bundle, 1332 deterministic GPU-Chrome frames, final MP4
npm run render
```

Individual steps:

```bash
npm run build      # Vite bundle -> dist/
npm run capture    # dist/ in GPU headless Chrome -> frames/frame_00000.jpg ... frame_01331.jpg
npm run mux        # frames + public/audio/mix_master.wav -> output/apply_scared_csitan_em.mp4
```

`scripts/capture.mjs` accepts `--workers=2`, `--quality=96`, `--start=0`, `--end=1331`. Set `CHROME_PATH` if Chrome is not in a standard location. `window.DirectorTimeline.setTime(t)` is pure: no CSS transitions, no timers, no randomness outside deterministic seeds, so seeking forward or backward yields the same frame.

The mux step converts full-range BT.601 JPEG frames to limited-range BT.709 `yuv420p`, preserves the 44.40 s duration, writes H.264 High@4.2 with `faststart`, and encodes the mastered audio to AAC 256k.

## Project map

| Path | Purpose |
|---|---|
| `index.html` | Stage canvas + all overlay DOM (captions, doubt bubbles, growth cards, Instagram phone, form, split labels, CTA card, selected burst, blackout/flash). |
| `src/style.css` | 1080×1920 layout, typography, overlay skins and states. |
| `src/main.js` | Three.js renderer, camera/scene routing, split-screen scissor passes, `window.DirectorTimeline`. |
| `src/worlds.js` | Procedural 3D worlds, props, canvas textures, lighting, cameras and per-shot animation. |
| `src/characters.js` | Blocky character rig builder, expressions/face textures, looks and poses. |
| `src/overlays.js` | Deterministic DOM overlay controller (captions, doubt, growth, IG, form, split, selected, CTA, FX). |
| `scripts/build_timeline.py` | Builds `public/timings.json`: shots, word timings, caption chunks. |
| `scripts/generate_voice.py` | Edge TTS voiceover lines for the 12 voiceover lines. |
| `scripts/build_audio.py` | Synthesizes music/SFX, slides VO clips on the timeline, mixes and masters. |
| `scripts/capture.mjs` | Static server + multi-worker GPU Chrome image capture. |
| `scripts/mux.mjs` | Final ffmpeg encode/mux. |
| `public/fonts/` | Local WOFF2 Latin fonts (Luckiest Guy, Nunito 600–900). |
| `public/audio/vo/` | Individual TTS lines and raw timing data. |
| `public/audio/mix_master.wav` | Mastered 44.40 s stereo mix used in the final video. |
| `public/qr_csitanofficial.png` | QR code embedded in the CTA card. |
| `frames/` | Captured JPEG frames (intermediate, regenerable). |
| `output/apply_scared_csitan_em.mp4` | Final deliverable. |
| `qa/` | Stills, contact sheets and test captures used while polishing. |

## Sound design (actual mix)

| Time | Sound |
|---|---|
| 0.00–24.5 | Warm Dm–Bb–F–C pad progression (2.4 s bars), low bass root + fifth, soft quarter-note pulse from 0.08s; bright pluck pulses are added from 11.55s; from ~18.1s the pulse thins into a suspended, smaller kick. |
| 3.45 / 5.45 / 9.50 / 11.55 / 16.25 / 19.45 | Section whooshes (synthesized band-passed sweeps). |
| 12.72 | Seed-sparkle chime as the Instagram post glow appears. |
| 15.35 | Rising sweep under “A post from @csitanofficial” into the poster reveal. |
| 16.45–19.35 | Heartbeat-like kick thumps (16.45, 16.95, 17.45, 17.95, 18.45, 18.95, 19.35) and three low tension bells (16.75, 18.05, 19.10) under the doubt bubbles. |
| 19.95–21.72 | Determination riser resolving into a kick hit at 21.72. |
| 21.78–24.35 | Form-fill groove: 0.5 s kicks + hats + bass, snares added from the 4th beat; typewriter ticks at 21.95, 22.10, 22.18, 22.33, 22.48, 22.62, 23.05, 23.20, 23.38, 24.02, 24.12; riser at 22.90; cursor click at 24.31 and impact hit at 24.36; fast fade to black. |
| 24.92 / 25.24 | Sparse heartbeat kicks in the blackout. |
| 25.95–26.61 | Suspense riser into the reveal. |
| 26.62 | **SELECTED!** gold impact hit + sparkle burst + crowd cheer. |
| 26.72–44.4 | 120 BPM D–A–Bm–G groove: wide pads, kick/snare/hat pattern, walking bass, 16th pluck arpeggios with echoes, and a bell chime on each 2 s bar start. |
| 27.35, 29.55, 31.55, 32.65, 33.82, 37.42, 40.55, 43.02 | Montage / split / CTA transition whooshes, with extra sparkles on the growth micro-cuts, split reveal and CTA card entry. |
| 42.72–43.05 | Final lift: sparkle run at 42.72, high bell at 42.92 and a shimmer tail at 43.05; the mix fades smoothly over the last 0.32 s. |

Music and FX duck gently under speech (`-36%` / `-14%`), then the mix is normalized with ffmpeg `loudnorm=I=-14:TP=-1.5:LRA=9:linear=true`. Exact synthesis parameters are in `scripts/build_audio.py`.
