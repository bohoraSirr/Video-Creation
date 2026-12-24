#!/usr/bin/env node
/**
 * Mux captured JPEG frames + mastered audio into the final 9:16 MP4.
 *
 * Input : frames/frame_00000.jpg ... frame_01343.jpg (30 fps, 1080x1920)
 *         public/audio/mix_master.wav (44.80s, 48kHz stereo, mastered ≈ -14 LUFS)
 * Output: output/apply_scared_csitan_em.mp4
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ffmpegPath from 'ffmpeg-static';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FRAMES = path.join(ROOT, 'frames', 'frame_%05d.jpg');
const AUDIO = path.join(ROOT, 'public', 'audio', 'mix_master.wav');
const OUT_DIR = path.join(ROOT, 'output');
const OUT = path.join(OUT_DIR, 'apply_scared_csitan_em.mp4');
const DURATION = 44.8;
const FPS = 30;
const FRAME_COUNT = 1344;

function arg(name, fallback) {
  const prefix = `--${name}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

const crf = arg('crf', '16');
const preset = arg('preset', 'medium');

function checkInputs() {
  if (!fs.existsSync(AUDIO)) throw new Error(`Audio master not found: ${AUDIO}`);
  const missing = [];
  for (let f = 0; f < FRAME_COUNT; f++) {
    const p = path.join(ROOT, 'frames', `frame_${String(f).padStart(5, '0')}.jpg`);
    if (!fs.existsSync(p)) missing.push(f);
  }
  if (missing.length) throw new Error(`Missing frames (run npm run capture first): ${missing.slice(0, 12).join(', ')}...`);
}

function main() {
  checkInputs();
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // Source frames are JPEG (full-range, BT.601). Convert properly to limited-range
  // BT.709 yuv420p so colors/brightness survive in every player and platform.
  const args = [
    '-y',
    '-hide_banner',
    '-loglevel', 'warning',
    '-stats',
    '-framerate', String(FPS),
    '-start_number', '0',
    '-i', FRAMES,
    '-i', AUDIO,
    '-vf', 'scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p',
    '-c:v', 'libx264',
    '-preset', preset,
    '-crf', crf,
    '-profile:v', 'high',
    '-level:v', '4.2',
    '-g', '60',
    '-bf', '2',
    '-r', String(FPS),
    '-color_primaries', 'bt709',
    '-color_trc', 'bt709',
    '-colorspace', 'bt709',
    '-color_range', 'tv',
    '-c:a', 'aac',
    '-b:a', '256k',
    '-ar', '48000',
    '-ac', '2',
    '-t', String(DURATION),
    '-movflags', '+faststart',
    OUT,
  ];

  console.log(`[mux] ${ffmpegPath}`);
  console.log(`[mux] encoding ${FRAME_COUNT} frames @ ${FPS}fps + mastered audio -> ${OUT}`);
  const started = Date.now();
  const res = spawnSync(ffmpegPath, args, { stdio: 'inherit' });
  if (res.error) throw res.error;
  if (res.status !== 0) throw new Error(`ffmpeg exited with code ${res.status}`);

  const st = fs.statSync(OUT);
  console.log(`[mux] done in ${((Date.now() - started) / 1000).toFixed(1)}s | ${(st.size / 1024 / 1024).toFixed(1)} MB -> ${OUT}`);
}

try {
  main();
} catch (err) {
  console.error('[mux] FAILED:', err && err.stack ? err.stack : err);
  process.exit(1);
}
