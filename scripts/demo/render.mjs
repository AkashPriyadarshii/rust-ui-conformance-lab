import { chromium } from 'playwright';
import { mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const frames = resolve('scripts/demo/.frames');
rmSync(frames, { recursive: true, force: true });
mkdirSync(frames, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 620 }, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(resolve('scripts/demo/terminal.html')).href);
await page.waitForTimeout(250);

const fps = 10;
const seconds = 8.8;
for (let i = 0; i < fps * seconds; i++) {
  await page.screenshot({ path: `${frames}/f${String(i).padStart(4, '0')}.png` });
  await page.waitForTimeout(1000 / fps);
}
await browser.close();

execFileSync('ffmpeg', [
  '-y', '-loglevel', 'error',
  '-framerate', String(fps),
  '-i', `${frames}/f%04d.png`,
  '-vf', 'scale=1000:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=sierra2_4a',
  '-loop', '0',
  'docs/assets/demo.gif',
], { stdio: 'inherit' });

rmSync(frames, { recursive: true, force: true });
console.log('wrote docs/assets/demo.gif');
