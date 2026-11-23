import { test, expect } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '../..');
const artifactsDir = path.resolve(projectRoot, 'artifacts');

function getAllHtmlFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  let files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files = files.concat(getAllHtmlFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.html')) {
      files.push(fullPath);
    }
  }
  return files;
}

const fileIdsCache = new Map<string, Set<string>>();

function getIdsFromHtml(filePath: string): Set<string> {
  if (fileIdsCache.has(filePath)) {
    return fileIdsCache.get(filePath)!;
  }
  const ids = new Set<string>();
  if (!fs.existsSync(filePath)) {
    fileIdsCache.set(filePath, ids);
    return ids;
  }
  const html = fs.readFileSync(filePath, 'utf8');
  const idRegex = /\bid=["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = idRegex.exec(html)) !== null) {
    ids.add(match[1]);
  }
  const nameRegex = /<a\s+[^>]*\bname=["']([^"']+)["']/gi;
  while ((match = nameRegex.exec(html)) !== null) {
    ids.add(match[1]);
  }
  fileIdsCache.set(filePath, ids);
  return ids;
}

test.describe('Static Route, Dead Link & Asset Integrity Audit', () => {
  test('all HTML files have zero dead links, 404 assets, or broken relative paths', () => {
    expect(fs.existsSync(artifactsDir)).toBe(true);

    const htmlFiles = getAllHtmlFiles(artifactsDir);
    expect(htmlFiles.length).toBeGreaterThan(0);

    // Warm ID cache
    for (const hf of htmlFiles) {
      getIdsFromHtml(hf);
    }

    const errors: Array<{ file: string; target: string; reason: string }> = [];
    let checkedCount = 0;

    for (const htmlFile of htmlFiles) {
      const content = fs.readFileSync(htmlFile, 'utf8');
      const relSource = path.relative(projectRoot, htmlFile).replace(/\\/g, '/');

      const regexes = [
        /<a\s+[^>]*\bhref=["']([^"']*)["']/gi,
        /<link\s+[^>]*\bhref=["']([^"']*)["']/gi,
        /<script\s+[^>]*\bsrc=["']([^"']*)["']/gi,
        /<iframe\s+[^>]*\bsrc=["']([^"']*)["']/gi,
        /<img\s+[^>]*\bsrc=["']([^"']*)["']/gi,
        /url\(["']?([^"')]+)["']?\)/gi,
        /import\s+[^'"]*from\s+["']([^"']+)["']/gi,
        /init\(["']([^"']+)["']\)/gi,
      ];

      for (const re of regexes) {
        let match: RegExpExecArray | null;
        while ((match = re.exec(content)) !== null) {
          const rawUrl = match[1].trim();
          checkedCount++;

          if (!rawUrl || rawUrl.startsWith('javascript:') || rawUrl.startsWith('data:') || rawUrl.startsWith('mailto:')) {
            continue;
          }

          // Ignore external web links in static file check
          if (/^[a-z]+:\/\//i.test(rawUrl)) {
            continue;
          }

          // Extract path and hash
          const hashIdx = rawUrl.indexOf('#');
          let urlPath = hashIdx >= 0 ? rawUrl.slice(0, hashIdx) : rawUrl;
          const urlHash = hashIdx >= 0 ? rawUrl.slice(hashIdx + 1) : '';

          // Strip query
          const qIdx = urlPath.indexOf('?');
          if (qIdx >= 0) {
            urlPath = urlPath.slice(0, qIdx);
          }

          let targetFilePath = '';
          if (urlPath === '') {
            targetFilePath = htmlFile;
          } else if (urlPath.startsWith('/')) {
            targetFilePath = path.join(artifactsDir, urlPath.slice(1));
          } else {
            targetFilePath = path.resolve(path.dirname(htmlFile), urlPath);
          }

          if (fs.existsSync(targetFilePath) && fs.statSync(targetFilePath).isDirectory()) {
            const idx = path.join(targetFilePath, 'index.html');
            if (fs.existsSync(idx)) {
              targetFilePath = idx;
            }
          }

          if (!fs.existsSync(targetFilePath)) {
            errors.push({
              file: relSource,
              target: rawUrl,
              reason: `Target file missing on disk: ${path.relative(projectRoot, targetFilePath).replace(/\\/g, '/')}`,
            });
            continue;
          }

          // If hash is present, check element ID in target HTML
          if (urlHash) {
            if (targetFilePath.endsWith('.html') || targetFilePath.endsWith('.htm')) {
              const ids = getIdsFromHtml(targetFilePath);
              if (!ids.has(urlHash)) {
                errors.push({
                  file: relSource,
                  target: rawUrl,
                  reason: `Target anchor #${urlHash} not found in ${path.relative(projectRoot, targetFilePath).replace(/\\/g, '/')}`,
                });
              }
            }
          }
        }
      }
    }

    if (errors.length > 0) {
      const formatted = errors.map((e) => `[${e.file}] -> "${e.target}": ${e.reason}`).join('\n');
      throw new Error(`Found ${errors.length} dead link / asset errors:\n${formatted}`);
    }

    expect(checkedCount).toBeGreaterThan(100);
    expect(errors.length).toBe(0);
  });

  test('anchor hashes (#quickstart, #what, #coverage, #main) exist on target pages', () => {
    const indexHtml = path.join(artifactsDir, 'index.html');
    expect(fs.existsSync(indexHtml)).toBe(true);

    const indexIds = getIdsFromHtml(indexHtml);
    expect(indexIds.has('main')).toBe(true);
    expect(indexIds.has('quickstart')).toBe(true);
    expect(indexIds.has('what')).toBe(true);
    expect(indexIds.has('coverage')).toBe(true);

    // Verify all pattern pages have #main and #plan
    const patternsDir = path.join(artifactsDir, 'patterns');
    const patternFiles = fs.readdirSync(patternsDir).filter((f) => f.endsWith('.html'));
    expect(patternFiles.length).toBeGreaterThan(0);

    for (const pf of patternFiles) {
      const pIds = getIdsFromHtml(path.join(patternsDir, pf));
      expect(pIds.has('main')).toBe(true);
      expect(pIds.has('plan')).toBe(true);
    }

    // Verify method.html has #main, #handshake, #conformance-root
    const methodHtml = path.join(artifactsDir, 'method.html');
    const methodIds = getIdsFromHtml(methodHtml);
    expect(methodIds.has('main')).toBe(true);
    expect(methodIds.has('handshake')).toBe(true);
    expect(methodIds.has('conformance-root')).toBe(true);
  });

  test('WASM & HTML fixtures exist with valid bundles', () => {
    const frameworks = ['leptos', 'dioxus', 'yew', 'pin-otp'];

    for (const fw of frameworks) {
      const fwDir = path.join(artifactsDir, 'fixtures', fw);
      expect(fs.existsSync(fwDir)).toBe(true);

      const indexHtml = path.join(fwDir, 'index.html');
      expect(fs.existsSync(indexHtml)).toBe(true);

      const htmlContent = fs.readFileSync(indexHtml, 'utf8');
      expect(htmlContent).toContain('conformance-root');

      if (fw !== 'pin-otp') {
        const files = fs.readdirSync(fwDir);
        const wasmFiles = files.filter((f) => f.endsWith('.wasm'));
        const jsFiles = files.filter((f) => f.endsWith('.js'));

        expect(wasmFiles.length).toBeGreaterThan(0);
        expect(jsFiles.length).toBeGreaterThan(0);

        for (const w of wasmFiles) {
          const stat = fs.statSync(path.join(fwDir, w));
          expect(stat.size).toBeGreaterThan(1000);
        }

        for (const j of jsFiles) {
          const stat = fs.statSync(path.join(fwDir, j));
          expect(stat.size).toBeGreaterThan(100);
        }
      }
    }
  });

  test('static metadata, SEO, and social image assets are present and valid', () => {
    // 1. sitemap.xml
    const sitemapPath = path.join(artifactsDir, 'sitemap.xml');
    expect(fs.existsSync(sitemapPath)).toBe(true);
    const sitemapContent = fs.readFileSync(sitemapPath, 'utf8');
    expect(sitemapContent.length).toBeGreaterThan(0);

    const locRegex = /<loc>([^<]+)<\/loc>/g;
    let match: RegExpExecArray | null;
    let locCount = 0;
    while ((match = locRegex.exec(sitemapContent)) !== null) {
      locCount++;
      const u = new URL(match[1]);
      let pathname = u.pathname;
      if (pathname === '/' || pathname === '') {
        pathname = '/index.html';
      } else if (pathname.endsWith('/')) {
        pathname += 'index.html';
      }
      const diskPath = path.join(artifactsDir, pathname.slice(1));
      expect(fs.existsSync(diskPath)).toBe(true);
    }
    expect(locCount).toBeGreaterThanOrEqual(10);

    // 2. robots.txt
    const robotsPath = path.join(artifactsDir, 'robots.txt');
    expect(fs.existsSync(robotsPath)).toBe(true);
    const robotsContent = fs.readFileSync(robotsPath, 'utf8');
    expect(robotsContent.toLowerCase()).toContain('sitemap:');

    // 3. llms.txt
    const llmsPath = path.join(artifactsDir, 'llms.txt');
    expect(fs.existsSync(llmsPath)).toBe(true);
    const llmsContent = fs.readFileSync(llmsPath, 'utf8');
    expect(llmsContent).toContain('Rust UI Conformance Lab');

    // 4. favicon.svg
    const faviconPath = path.join(artifactsDir, 'favicon.svg');
    expect(fs.existsSync(faviconPath)).toBe(true);
    expect(fs.statSync(faviconPath).size).toBeGreaterThan(50);

    // 5. OpenGraph assets
    const ogPng = path.join(artifactsDir, 'assets/og.png');
    expect(fs.existsSync(ogPng)).toBe(true);
    expect(fs.statSync(ogPng).size).toBeGreaterThan(1000);

    const touchIcon = path.join(artifactsDir, 'assets/apple-touch-icon.png');
    expect(fs.existsSync(touchIcon)).toBe(true);
    expect(fs.statSync(touchIcon).size).toBeGreaterThan(1000);

    const ogHtml = path.join(artifactsDir, 'assets/og.html');
    expect(fs.existsSync(ogHtml)).toBe(true);
  });

  test('in-browser anchor navigation to #quickstart works on index.html', async ({ page }) => {
    const indexPath = path.join(artifactsDir, 'index.html');
    const fileUrl = `file:///${indexPath.replace(/\\/g, '/')}`;
    await page.goto(fileUrl);

    // Click Run CLI button targeting #quickstart
    const runCliBtn = page.locator('a[href="#quickstart"]');
    await expect(runCliBtn).toBeVisible();
    await runCliBtn.click();

    // Verify quickstart section is present and targetable
    const quickstartSection = page.locator('#quickstart');
    await expect(quickstartSection).toBeAttached();
    await expect(page.locator('#what')).toBeAttached();
    await expect(page.locator('#coverage')).toBeAttached();
  });
});
