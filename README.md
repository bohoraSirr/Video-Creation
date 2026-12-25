# APPLY SCARED — CSITAN EM Short

A **44.80-second** Roblox-style 3D vertical short made for CSITAN’s Executive Member (EM) application drive, opening with the auto-tuned **“huss huss huss”** trend chant and the valley-wide BSc CSIT hook.

**Final video:** [`output/apply_scared_csitan_em.mp4`](output/apply_scared_csitan_em.mp4)  
**Format:** 1080×1920 (9:16) · 30 fps · H.264 High / AAC 256 kbps stereo 48 kHz · 44.80 s (1,344 frames)  
**Script & timing:** [`script.md`](script.md) · [`public/timings.json`](public/timings.json) · [`public/retime.json`](public/retime.json)

## What’s in the film

The reel opens with the auto-tuned **“HUSS! HUSS! HUSS!”** intro chant (excerpt from `public/audio/trend/huss-huss-huss.mp3`, sourced from the supplied `roblox-reels-skill` assets), then a blue-hoodie BSc CSIT fresher introduces the hook: in his valley, everyone who joins BSc CSIT is sure in life and confidence — but he is unsure in that form.

From there the original story continues: first day of BSc CSIT, self-doubt, then discovering verified **@csitanofficial**’s post — **one valley-wide community of BSc CSIT students across Kathmandu Valley** — with the **EM FORM IS OPEN** callout. He battles his inner doubt (“You? No skills. They’ll reject you.”), chooses courage, fills the form, closes his eyes, and hits submit.

A day later he gets an **interview call**, gives the interview with full honesty, and **one week later** is **SELECTED as EM**. A high-energy montage follows — organizing events, a packed campus tech event, real people, and real skills. A before/after split-screen shows **UNSURE → CONFIDENT**, then lands on “Don’t wait to feel ready. Apply scared.” and a full CTA card with a working QR code to **https://www.instagram.com/csitanofficial/**.

## Highlights

- **Roblox-style 3D worlds built procedurally in Three.js:** campus, classroom, corridor, interview room, planning room and event hall, with blocky characters, detailed hair/hoodies/glasses, props, canvas textures, shadows, and swappable 2D face decals.
- **13 shots in 44.80 s:** huss opening + valley hook → first day → hesitation → Instagram community post → self-doubt → risk → form submit → interview call → interview → one week later selected as EM → growth montage (4 micro-cuts) → before/after split-screen → CTA end card.
- **Custom Instagram phone overlay:** verified `@csitanofficial` header, story row, gradient **EM FORM IS OPEN** poster, likes/actions and caption pane.
- **Application UI overlay:** fields filling, progress bar, typed “why you?” answer, cursor click at 25.84s, submit/sent states, white flash, and blackout.
- **Selected reveal:** pending review card → **SELECTED!** burst at 31.00s with ribbon **SELECTED AS EXECUTIVE MEMBER (EM)**, rays, confetti, and no captions in shot 10.
- **Kinetic typography:** word-by-word pop captions in *Luckiest Guy*, auto-fitted to one centered line; current word highlighted gold. Doubt bubbles, growth skill cards, split labels, call/form/CTA overlays are all DOM, driven deterministically from `t`.
- **Audio:** `en-US-BrianNeural` at `+30%` for all 13 VO lines (approved lines 2–13 retained), skill-provided auto-tuned huss chant intro at 0.08s, original synthesized underscore + SFX, mastered around **-14 LUFS** with true peak below -1 dBTP.
- **CTA QR:** generated to `https://www.instagram.com/csitanofficial/`, shown with instructions to scan, open the profile, and find the EM Form link in bio.

## Preview

```bash
npm install
npm run dev
# open http://127.0.0.1:5173/
```

Without `?capture=1` the page loops the timeline in real time (silent browser preview). For a deterministic still:

```text
http://127.0.0.1:5173/?capture=1&t=31.05
```

## Render from scratch

Requirements: Node 18+, Python 3.10+, Chrome or Edge (GPU acceleration recommended), `pip install edge-tts numpy pillow qrcode[pil]`.

```bash
npm install

# 1. Timeline + retime anchors + captions (already generated)
python scripts/build_timeline.py

# 2. Voiceover lines, music + SFX, huss intro, mastered WAV (already generated)
python scripts/generate_voice.py
python scripts/build_audio.py

# 3. Production bundle, 1,344 deterministic GPU-Chrome frames, final MP4
npm run render
```

Individual steps:

```bash
npm run build      # Vite bundle -> dist/
npm run capture    # dist/ in GPU headless Chrome -> frames/frame_00000.jpg ... frame_01343.jpg
npm run mux        # frames + public/audio/mix_master.wav -> output/apply_scared_csitan_em.mp4
```

`scripts/capture.mjs` accepts `--workers=2`, `--quality=96`, `--start=0`, `--end=1343`. Set `CHROME_PATH` if Chrome is not in a standard location. `window.DirectorTimeline.setTime(t)` is pure: no CSS transitions, no timers, no randomness outside deterministic seeds.

The mux step converts full-range BT.601 JPEG frames to limited-range BT.709 `yuv420p`, preserves the 44.80 s duration, writes H.264 High@4.2 with `faststart`, and encodes the mastered audio to AAC 256k.

## Retiming architecture

The opening is longer than the previous cut, but the final duration remains **44.80s / 1,344 frames**. `scripts/build_timeline.py` writes `public/retime.json`, a piecewise-linear map between the original semantic clock and the revised clock, anchored on shot cuts and line starts/ends.

- **New clock directly:** opening overlay/chant animation, pop captions, VO placement, and the huss intro.
- **Mapped to old semantic time:** world choreography/cameras in `src/worlds.js` and `src/main.js`; beat labels and all prior overlays in `src/overlays.js`; music/SFX event times in `scripts/build_audio.py`.
- Caption 10 is still intentionally skipped; the selected reveal is the overlay copy. Final audio is mastered with ffmpeg `loudnorm=I=-14:TP=-1.5:LRA=9:linear=true`.

## Project map

| Path | Purpose |
|---|---|
| `index.html` | Stage canvas + all overlay DOM (huss opening, captions, doubt bubbles, growth cards, Instagram phone, form, call, interview, split labels, selected burst, CTA card, blackout/flash). |
| `src/style.css` | 1080×1920 layout, typography, overlay skins and states. |
| `src/main.js` | Three.js renderer, camera/scene routing, split-screen scissor passes, `window.DirectorTimeline`; maps new time to semantic old time for worlds. |
| `src/worlds.js` | Procedural 3D worlds, props, canvas textures, lighting, cameras and per-shot animation. |
| `src/characters.js` | Blocky character rig builder, expressions/face textures, looks and poses. |
| `src/overlays.js` | Deterministic DOM overlay controller (opening, captions, doubt, growth, IG, form, call, interview, split, selected, CTA, FX). |
| `src/timewarp.js` | JS access to the old↔new retime anchors (`newToOld`, `oldToNew`). |
| `scripts/build_timeline.py` | Builds `public/timings.json` and `public/retime.json` — shots, word timings, caption chunks, anchors. |
| `scripts/generate_voice.py` | Edge TTS voiceover for the 13 lines (revised line 1; approved lines 2–13 retained in the render). |
| `scripts/build_audio.py` | Synthesizes music/SFX, maps events to the revised clock, places VO on raw new time, adds huss intro, mixes and masters. |
| `scripts/capture.mjs` | Static server + multi-worker GPU Chrome image capture. |
| `scripts/mux.mjs` | Final ffmpeg encode/mux. |
| `public/fonts/` | Local WOFF2 Latin fonts (Luckiest Guy, Nunito 600–900). |
| `public/audio/vo/` | Individual TTS lines and raw word timing data. |
| `public/audio/trend/` | `huss-huss-huss.mp3` (used, 0.30–1.04s excerpt) and `in-this-town-huss.mp3` (spare) from the supplied skill assets. |
| `public/audio/mix_master.wav` | Mastered 44.80 s stereo mix used in the final video. |
| `public/qr_csitanofficial.png` | QR code embedded in the CTA card. |
| `frames/` | Captured JPEG frames (intermediate, regenerable). |
| `output/apply_scared_csitan_em.mp4` | Final deliverable. |
| `qa/` | Stills, contact sheets and QA captures used while polishing. |

## Sound design (actual mix, new clock)

| Time | Sound |
|---|---|
| 0.08–~0.86 | Auto-tuned **HUSS! HUSS! HUSS!** intro chant excerpt (0.30–1.04s of `huss-huss-huss.mp3`) with short stereo echoes. |
| 0.90–44.4 | 13 VO lines (`en-US-BrianNeural`, +30%), spaced with the new opening hook. |
| 0.00–~26.1 | Warm Dm–Bb–F–C pad progression, low bass root + fifth and quarter-note pulse; bright pluck pulses under the Instagram section; pulse thins under self-doubt. |
| 6.34 / 9.94 / 11.73 / 18.87 / 21.62 / 23.56 / 26.29 / 28.55 / 30.24 / 31.95 / 33.80 / 34.75 / 35.45 / 36.20 / 39.50 | Section and micro-cut whooshes, mapped from the original cut anchors. |
| 13.34 / 14.14 / 15.43 / 18.00 / 18.56 | Instagram post sparkle, community-name sparkle, rising sweep into the CSITAN reveal, poster whoosh, and EM Form sparkle. |
| 18.87–21.6 | Heartbeat-like kicks and low tension bells under the three doubt bubbles. |
| 21.6–23.5 | Determination riser resolving into a kick hit at the risk beat. |
| 23.56–26.15 | Form-fill groove, typewriter ticks, cursor click at 25.84s, submit impact at 25.89s, fast fade to black. |
| 26.15–27.5 | Sparse heartbeat kicks in blackout, phone rings at 26.43s and 26.95s, and answer-tap/connected bell at 27.46s. |
| 28.55–30.2 | Interview room soft paper/pen foley (28.79s, 29.05s, 29.35s) and honesty bell at 29.70s. |
| 30.24–31.95 | Suspense riser and swell under “One week later…”; **SELECTED!** gold impact + sparkle burst + crowd cheer at 31.00s. |
| 31.30–44.4 | 120 BPM D–A–Bm–G groove: pads, soft kick/brush, walking bass, eighth-note piano ostinato and bar bells; split lift at 36.20s; CTA whoosh at 39.50s, impact/sparkle on **OPEN** at 42.63s, and final bells/sparkles through 43.6s. |

Music and FX duck gently under speech (`-36%` / `-14%`); the huss intro is not ducked and sits in its own pre-VO buffer. Exact synthesis parameters, retime mapping and mastering live in `scripts/build_audio.py`.

## Asset note

The huss assets were copied from the supplied `playlikemen/roblox-reels-skill` repository. The skill repo has no explicit license statement for those audio files; confirm usage rights before publishing.
