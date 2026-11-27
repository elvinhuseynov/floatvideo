#!/usr/bin/env node
// Generates a small, self-made test video (no third-party media, no licensing
// concerns) by recording an animated canvas plus a tone with MediaRecorder in
// Playwright's Chromium. Output: tests/fixtures/media/sample.webm
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const out = fileURLToPath(new URL('../tests/fixtures/media/sample.webm', import.meta.url));
const seconds = Number(process.env.SECONDS ?? 6);

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
await page.setContent('<canvas width="640" height="360"></canvas>');
const base64 = await page.evaluate(async (durationS) => {
  const canvas = document.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const audio = new AudioContext();
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  gain.gain.value = 0.05;
  osc.frequency.value = 440;
  const dest = audio.createMediaStreamDestination();
  osc.connect(gain).connect(dest);
  osc.start();

  const stream = canvas.captureStream(30);
  dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  const rec = new MediaRecorder(stream, {
    mimeType: 'video/webm;codecs=vp8,opus',
    videoBitsPerSecond: 600_000,
  });
  const chunks = [];
  rec.ondataavailable = (e) => chunks.push(e.data);

  const start = performance.now();
  const draw = () => {
    const t = (performance.now() - start) / 1000;
    const hue = (t * 60) % 360;
    ctx.fillStyle = `hsl(${hue} 60% 22%)`;
    ctx.fillRect(0, 0, 640, 360);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(320 + Math.cos(t * 2) * 200, 180 + Math.sin(t * 3) * 100, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '600 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`FloatVideo test ${t.toFixed(1)}s`, 320, 70);
    if (rec.state === 'recording') requestAnimationFrame(draw);
  };
  rec.start(250);
  draw();
  await new Promise((r) => setTimeout(r, durationS * 1000));
  rec.stop();
  await new Promise((r) => (rec.onstop = r));
  const blob = new Blob(chunks, { type: 'video/webm' });
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000)
    bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}, seconds);
await browser.close();

mkdirSync(new URL('../tests/fixtures/media/', import.meta.url), { recursive: true });
writeFileSync(out, Buffer.from(base64, 'base64'));
console.log(`Wrote ${out} (${Math.round(Buffer.from(base64, 'base64').length / 1024)} KiB)`);
