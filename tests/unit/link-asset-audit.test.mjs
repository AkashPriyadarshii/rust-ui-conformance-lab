import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '../..');
const artifactsDir = path.resolve(projectRoot, 'artifacts');

function getAllHtmlFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  let files = [];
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

const fileIdsCache = new Map();

function getIdsFromHtml(filePath) {
  if (fileIdsCache.has(filePath)) {
    return fileIdsCache.get(filePath);
  }
  const ids = new Set();
  if (!fs.existsSync(filePath)) {
    fileIdsCache.set(filePath, ids);
    return ids;
  }
  const html = fs.readFileSync(filePath, 'utf8');
  const idRegex = /\bid=["']([^"']+)["']/gi;
  let match;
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

test('all static HTML files have 100% link and asset integrity with zero dead links', () => {
  assert.ok(fs.existsSync(artifactsDir), 'artifacts directory must exist');

  const htmlFiles = getAllHtmlFiles(artifactsDir);
  assert.ok(htmlFiles.length >= 10, 'Expected at least 10 HTML files in artifacts');

  for (const hf of htmlFiles) {
    getIdsFromHtml(hf);
  }

  const errors = [];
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
      let match;
      while ((match = re.exec(content)) !== null) {
        const rawUrl = match[1].trim();
        checkedCount++;

        if (!rawUrl || rawUrl.startsWith('javascript:') || rawUrl.startsWith('data:') || rawUrl.startsWith('mailto:')) {
          continue;
        }

        if (/^[a-z]+:\/\//i.test(rawUrl)) {
          continue;
        }

        const hashIdx = rawUrl.indexOf('#');
        let urlPath = hashIdx >= 0 ? rawUrl.slice(0, hashIdx) : rawUrl;
        const urlHash = hashIdx >= 0 ? rawUrl.slice(hashIdx + 1) : '';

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

  assert.equal(errors.length, 0, `Expected 0 link/asset errors, found: ${JSON.stringify(errors, null, 2)}`);
  assert.ok(checkedCount > 100, `Expected >100 references checked, checked ${checkedCount}`);
});

test('internal anchor targets (#quickstart, #what, #coverage, #main) exist on target pages', () => {
  const indexHtml = path.join(artifactsDir, 'index.html');
  assert.ok(fs.existsSync(indexHtml), 'index.html must exist');

  const indexIds = getIdsFromHtml(indexHtml);
  assert.ok(indexIds.has('main'), 'index.html must have #main');
  assert.ok(indexIds.has('quickstart'), 'index.html must have #quickstart');
  assert.ok(indexIds.has('what'), 'index.html must have #what');
  assert.ok(indexIds.has('coverage'), 'index.html must have #coverage');

  const methodHtml = path.join(artifactsDir, 'method.html');
  const methodIds = getIdsFromHtml(methodHtml);
  assert.ok(methodIds.has('main'), 'method.html must have #main');
  assert.ok(methodIds.has('handshake'), 'method.html must have #handshake');
  assert.ok(methodIds.has('conformance-root'), 'method.html must have #conformance-root');
});

test('WASM and HTML fixture bundles exist with non-empty binaries', () => {
  const frameworks = ['leptos', 'dioxus', 'yew', 'pin-otp'];

  for (const fw of frameworks) {
    const fwDir = path.join(artifactsDir, 'fixtures', fw);
    assert.ok(fs.existsSync(fwDir), `Fixture dir for ${fw} must exist`);

    const indexHtml = path.join(fwDir, 'index.html');
    assert.ok(fs.existsSync(indexHtml), `index.html for ${fw} must exist`);

    const htmlContent = fs.readFileSync(indexHtml, 'utf8');
    assert.ok(htmlContent.includes('conformance-root'), `${fw} index.html must have conformance-root`);

    if (fw !== 'pin-otp') {
      const files = fs.readdirSync(fwDir);
      const wasmFiles = files.filter((f) => f.endsWith('.wasm'));
      const jsFiles = files.filter((f) => f.endsWith('.js'));

      assert.ok(wasmFiles.length > 0, `${fw} must have at least one .wasm file`);
      assert.ok(jsFiles.length > 0, `${fw} must have at least one .js file`);

      for (const w of wasmFiles) {
        const stat = fs.statSync(path.join(fwDir, w));
        assert.ok(stat.size > 1000, `${fw}/${w} must be > 1KB`);
      }

      for (const j of jsFiles) {
        const stat = fs.statSync(path.join(fwDir, j));
        assert.ok(stat.size > 100, `${fw}/${j} must be > 100B`);
      }
    }
  }
});

test('sitemap.xml, robots.txt, llms.txt, favicon.svg, and og assets exist and are valid', () => {
  const sitemapPath = path.join(artifactsDir, 'sitemap.xml');
  assert.ok(fs.existsSync(sitemapPath), 'sitemap.xml must exist');
  const sitemapContent = fs.readFileSync(sitemapPath, 'utf8');
  assert.ok(sitemapContent.length > 0, 'sitemap.xml must not be empty');

  const locRegex = /<loc>([^<]+)<\/loc>/g;
  let match;
  let count = 0;
  while ((match = locRegex.exec(sitemapContent)) !== null) {
    count++;
    const u = new URL(match[1]);
    let pathname = u.pathname;
    if (pathname === '/' || pathname === '') {
      pathname = '/index.html';
    } else if (pathname.endsWith('/')) {
      pathname += 'index.html';
    }
    const diskPath = path.join(artifactsDir, pathname.slice(1));
    assert.ok(fs.existsSync(diskPath), `Sitemap loc ${match[1]} must exist on disk at ${diskPath}`);
  }
  assert.ok(count >= 10, 'Sitemap must contain at least 10 URLs');

  const robotsPath = path.join(artifactsDir, 'robots.txt');
  assert.ok(fs.existsSync(robotsPath), 'robots.txt must exist');
  const robotsContent = fs.readFileSync(robotsPath, 'utf8');
  assert.ok(robotsContent.toLowerCase().includes('sitemap:'), 'robots.txt must declare Sitemap:');

  const llmsPath = path.join(artifactsDir, 'llms.txt');
  assert.ok(fs.existsSync(llmsPath), 'llms.txt must exist');

  const faviconPath = path.join(artifactsDir, 'favicon.svg');
  assert.ok(fs.existsSync(faviconPath), 'favicon.svg must exist');
  assert.ok(fs.statSync(faviconPath).size > 50, 'favicon.svg must not be empty');

  const ogPng = path.join(artifactsDir, 'assets/og.png');
  assert.ok(fs.existsSync(ogPng), 'assets/og.png must exist');
  assert.ok(fs.statSync(ogPng).size > 1000, 'assets/og.png must be > 1KB');

  const touchIcon = path.join(artifactsDir, 'assets/apple-touch-icon.png');
  assert.ok(fs.existsSync(touchIcon), 'assets/apple-touch-icon.png must exist');
  assert.ok(fs.statSync(touchIcon).size > 1000, 'assets/apple-touch-icon.png must be > 1KB');

  const ogHtml = path.join(artifactsDir, 'assets/og.html');
  assert.ok(fs.existsSync(ogHtml), 'assets/og.html must exist');
});
