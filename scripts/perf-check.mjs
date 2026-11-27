#!/usr/bin/env node
// Performance check on local fixtures (Playwright Chromium, headless).
// Compares the same scripted session with and without FloatVideo:
//  - 200 single-page navigations on spa.html with a hover after each one
//    (looks for leaks: heap, DOM nodes, event listeners after GC);
//  - 600 pointer moves over a playing video (script time added by hovering).
// Run: pnpm perf  (builds the e2e variant first).
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const EXT = resolve('dist/chrome-mv3-e2e');
const PORT = 4179;
const BASE = `http://127.0.0.1:${PORT}`;
const NAVS = Number(process.env.NAVS ?? 200);
const MOVES = Number(process.env.MOVES ?? 600);

const server = spawn(process.execPath, ['scripts/serve-fixtures.mjs', String(PORT)], {
  stdio: 'ignore',
});
await new Promise((r) => setTimeout(r, 600));

async function metrics(cdp) {
  await cdp.send('HeapProfiler.collectGarbage');
  await new Promise((r) => setTimeout(r, 200));
  const { metrics: list } = await cdp.send('Performance.getMetrics');
  const m = Object.fromEntries(list.map((x) => [x.name, x.value]));
  return {
    heapMB: +(m.JSHeapUsedSize / 1048576).toFixed(2),
    nodes: m.Nodes,
    listeners: m.JSEventListeners,
    scriptS: m.ScriptDuration,
  };
}

async function run(withExtension) {
  const args = withExtension
    ? [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`]
    : [];
  const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'fv-perf-')), {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1280, height: 800 },
    args: [...args, '--autoplay-policy=no-user-gesture-required'],
  });
  if (withExtension) {
    if (ctx.serviceWorkers().length === 0) await ctx.waitForEvent('serviceworker');
    await new Promise((r) => setTimeout(r, 800));
  }
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');

  // Leak check across SPA navigations.
  await page.goto(`${BASE}/spa.html`);
  await page.waitForFunction(() => document.querySelector('#app video').readyState >= 1);
  const hostsAtStart = await page.locator('floatvideo-ui').count();
  const before = await metrics(cdp);
  for (let i = 0; i < NAVS; i++) {
    const n = (i % 3) + 1;
    await page.evaluate((p) => {
      history.pushState({ page: p }, '', '?page=' + p);
      window.dispatchEvent(new PopStateEvent('popstate', { state: { page: p } }));
    }, n);
    const box = await page.locator('#app video').boundingBox();
    if (box) await page.mouse.move(box.x + box.width / 2 + (i % 7), box.y + box.height / 2);
  }
  await new Promise((r) => setTimeout(r, 500));
  const after = await metrics(cdp);
  const hostsAtEnd = await page.locator('floatvideo-ui').count();

  // Hover cost: pointer moves over a playing video.
  await page.goto(`${BASE}/single.html`);
  await page.waitForFunction(() => document.querySelector('video').readyState >= 2);
  await page.evaluate(() => document.querySelector('video').play());
  const vb = await page.locator('#main').boundingBox();
  const s0 = (await cdp.send('Performance.getMetrics')).metrics.find(
    (m) => m.name === 'ScriptDuration',
  ).value;
  const t0 = performance.now();
  for (let i = 0; i < MOVES; i++) {
    await page.mouse.move(
      vb.x + 20 + ((i * 7) % (vb.width - 40)),
      vb.y + 20 + ((i * 3) % (vb.height - 40)),
    );
  }
  const wall = performance.now() - t0;
  const s1 = (await cdp.send('Performance.getMetrics')).metrics.find(
    (m) => m.name === 'ScriptDuration',
  ).value;

  await ctx.close();
  return {
    navigations: { before, after, hostsAtStart, hostsAtEnd },
    hover: { moves: MOVES, scriptMs: +((s1 - s0) * 1000).toFixed(1), wallMs: Math.round(wall) },
  };
}

try {
  const without = await run(false);
  const withExt = await run(true);
  const delta = (k) => +(withExt.navigations.after[k] - withExt.navigations.before[k]).toFixed(2);
  const deltaBase = (k) =>
    +(without.navigations.after[k] - without.navigations.before[k]).toFixed(2);
  console.log(JSON.stringify({ without, with: withExt }, null, 2));
  console.log('\nSummary');
  console.log(`  ${NAVS} SPA navigations — growth after GC (with FloatVideo vs without):`);
  console.log(`    JS heap MB:      ${delta('heapMB')} vs ${deltaBase('heapMB')}`);
  console.log(`    DOM nodes:       ${delta('nodes')} vs ${deltaBase('nodes')}`);
  console.log(`    event listeners: ${delta('listeners')} vs ${deltaBase('listeners')}`);
  console.log(
    `    overlay hosts:   ${withExt.navigations.hostsAtStart} → ${withExt.navigations.hostsAtEnd}`,
  );
  console.log(
    `  ${MOVES} pointer moves — page script time: ${withExt.hover.scriptMs} ms vs ${without.hover.scriptMs} ms`,
  );
} finally {
  server.kill();
}
