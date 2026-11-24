import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
function findPackageRoot(startDir: string): string {
  let dir = startDir;
  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(dir, 'package.json'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.resolve(startDir, '..');
}
const rootDir = findPackageRoot(__dirname);
const artifactsDir = path.resolve(rootDir, 'artifacts');

export interface AuditResult {
  totalHtmlFiles: number;
  totalLinksChecked: number;
  totalAnchorsChecked: number;
  totalAssetsChecked: number;
  errors: Array<{ file: string; target: string; reason: string }>;
  warnings: Array<{ file: string; target: string; reason: string }>;
}

export function runAudit(): AuditResult {
  const result: AuditResult = {
    totalHtmlFiles: 0,
    totalLinksChecked: 0,
    totalAnchorsChecked: 0,
    totalAssetsChecked: 0,
    errors: [],
    warnings: [],
  };

  if (!fs.existsSync(artifactsDir)) {
    result.errors.push({
      file: 'artifacts',
      target: artifactsDir,
      reason: 'artifacts directory does not exist',
    });
    return result;
  }

  // 1. Collect all HTML files
  function getFiles(dir: string, ext = '.html'): string[] {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    let files: string[] = [];
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        files = files.concat(getFiles(fullPath, ext));
      } else if (entry.isFile() && entry.name.endsWith(ext)) {
        files.push(fullPath);
      }
    }
    return files;
  }

  const htmlFiles = getFiles(artifactsDir, '.html');
  result.totalHtmlFiles = htmlFiles.length;

  // Cache of parsed file IDs for anchor resolution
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
    // Regex for id="..." or id='...'
    const idRegex = /\bid=["']([^"']+)["']/gi;
    let match: RegExpExecArray | null;
    while ((match = idRegex.exec(html)) !== null) {
      ids.add(match[1]);
    }
    // Also anchor name="..."
    const nameRegex = /<a\s+[^>]*\bname=["']([^"']+)["']/gi;
    while ((match = nameRegex.exec(html)) !== null) {
      ids.add(match[1]);
    }
    fileIdsCache.set(filePath, ids);
    return ids;
  }

  // Populate cache for all html files
  for (const hf of htmlFiles) {
    getIdsFromHtml(hf);
  }

  // Helper to check target path
  function checkUrlReference(sourceHtml: string, rawUrl: string, tagType: string) {
    result.totalLinksChecked++;
    const trimmed = rawUrl.trim();
    if (!trimmed || trimmed.startsWith('javascript:') || trimmed.startsWith('data:') || trimmed.startsWith('mailto:')) {
      return;
    }

    // External link
    if (/^[a-z]+:\/\//i.test(trimmed)) {
      return;
    }

    const relSource = path.relative(rootDir, sourceHtml).replace(/\\/g, '/');

    // Split URL into pathname and hash
    const hashIndex = trimmed.indexOf('#');
    let urlPath = hashIndex >= 0 ? trimmed.slice(0, hashIndex) : trimmed;
    const urlHash = hashIndex >= 0 ? trimmed.slice(hashIndex + 1) : '';

    // Strip query parameters
    const queryIndex = urlPath.indexOf('?');
    if (queryIndex >= 0) {
      urlPath = urlPath.slice(0, queryIndex);
    }

    let targetFilePath = '';
    if (urlPath === '') {
      // Same-page anchor
      targetFilePath = sourceHtml;
    } else if (urlPath.startsWith('/')) {
      // Root-relative to artifactsDir
      targetFilePath = path.join(artifactsDir, urlPath.slice(1));
    } else {
      // Relative to current html file directory
      targetFilePath = path.resolve(path.dirname(sourceHtml), urlPath);
    }

    // If target has no extension and is a directory or points to dir/index.html
    if (fs.existsSync(targetFilePath) && fs.statSync(targetFilePath).isDirectory()) {
      const idx = path.join(targetFilePath, 'index.html');
      if (fs.existsSync(idx)) {
        targetFilePath = idx;
      }
    }

    if (!fs.existsSync(targetFilePath)) {
      result.errors.push({
        file: relSource,
        target: trimmed,
        reason: `Target file does not exist on disk: ${path.relative(rootDir, targetFilePath).replace(/\\/g, '/')}`,
      });
      return;
    }

    // If there is an anchor hash, check if ID exists in targetFilePath
    if (urlHash) {
      result.totalAnchorsChecked++;
      if (targetFilePath.endsWith('.html') || targetFilePath.endsWith('.htm')) {
        const ids = getIdsFromHtml(targetFilePath);
        if (!ids.has(urlHash)) {
          result.errors.push({
            file: relSource,
            target: trimmed,
            reason: `Target anchor #${urlHash} not found in ${path.relative(rootDir, targetFilePath).replace(/\\/g, '/')}`,
          });
        }
      }
    }
  }

  // 2. Crawl every HTML file
  for (const htmlFile of htmlFiles) {
    const content = fs.readFileSync(htmlFile, 'utf8');

    // <a href="...">
    const aRegex = /<a\s+[^>]*\bhref=["']([^"']*)["']/gi;
    let match: RegExpExecArray | null;
    while ((match = aRegex.exec(content)) !== null) {
      checkUrlReference(htmlFile, match[1], '<a>');
    }

    // <link href="...">
    const linkRegex = /<link\s+[^>]*\bhref=["']([^"']*)["']/gi;
    while ((match = linkRegex.exec(content)) !== null) {
      checkUrlReference(htmlFile, match[1], '<link>');
    }

    // <script src="...">
    const scriptRegex = /<script\s+[^>]*\bsrc=["']([^"']*)["']/gi;
    while ((match = scriptRegex.exec(content)) !== null) {
      checkUrlReference(htmlFile, match[1], '<script>');
    }

    // <iframe src="...">
    const iframeRegex = /<iframe\s+[^>]*\bsrc=["']([^"']*)["']/gi;
    while ((match = iframeRegex.exec(content)) !== null) {
      checkUrlReference(htmlFile, match[1], '<iframe>');
    }

    // url(...) in CSS
    const cssUrlRegex = /url\(["']?([^"')]+)["']?\)/gi;
    while ((match = cssUrlRegex.exec(content)) !== null) {
      const u = match[1];
      if (!u.startsWith('data:')) {
        checkUrlReference(htmlFile, u, 'css-url');
      }
    }
  }

  // 3. Check artifacts/fixtures/ assets
  const frameworks = ['leptos', 'dioxus', 'yew', 'pin-otp'];
  for (const fw of frameworks) {
    result.totalAssetsChecked++;
    const fwDir = path.join(artifactsDir, 'fixtures', fw);
    if (!fs.existsSync(fwDir)) {
      result.errors.push({
        file: 'artifacts/fixtures',
        target: fwDir,
        reason: `Fixture directory for ${fw} is missing`,
      });
      continue;
    }

    const indexHtml = path.join(fwDir, 'index.html');
    if (!fs.existsSync(indexHtml)) {
      result.errors.push({
        file: `artifacts/fixtures/${fw}`,
        target: indexHtml,
        reason: `index.html is missing for ${fw} fixture`,
      });
    }

    if (fw !== 'pin-otp') {
      // Check .wasm and .js files exist in fixture directory
      const files = fs.readdirSync(fwDir);
      const wasmFiles = files.filter(f => f.endsWith('.wasm'));
      const jsFiles = files.filter(f => f.endsWith('.js'));

      if (wasmFiles.length === 0) {
        result.errors.push({
          file: `artifacts/fixtures/${fw}`,
          target: fwDir,
          reason: `No .wasm bundle found in ${fw} fixture`,
        });
      } else {
        for (const w of wasmFiles) {
          result.totalAssetsChecked++;
          const stat = fs.statSync(path.join(fwDir, w));
          if (stat.size === 0) {
            result.errors.push({
              file: `artifacts/fixtures/${fw}/${w}`,
              target: w,
              reason: `.wasm bundle is empty (0 bytes)`,
            });
          }
        }
      }

      if (jsFiles.length === 0) {
        result.errors.push({
          file: `artifacts/fixtures/${fw}`,
          target: fwDir,
          reason: `No .js bundle found in ${fw} fixture`,
        });
      } else {
        for (const j of jsFiles) {
          result.totalAssetsChecked++;
          const stat = fs.statSync(path.join(fwDir, j));
          if (stat.size === 0) {
            result.errors.push({
              file: `artifacts/fixtures/${fw}/${j}`,
              target: j,
              reason: `.js bundle is empty (0 bytes)`,
            });
          }
        }
      }
    }
  }

  // 4. Check sitemap.xml, robots.txt, llms.txt, favicon.svg, and og assets
  const staticFiles = [
    'sitemap.xml',
    'robots.txt',
    'llms.txt',
    'favicon.svg',
    'assets/og.png',
    'assets/og.html',
    'assets/apple-touch-icon.png',
  ];

  for (const sf of staticFiles) {
    result.totalAssetsChecked++;
    const fullPath = path.join(artifactsDir, sf);
    if (!fs.existsSync(fullPath)) {
      result.errors.push({
        file: 'artifacts',
        target: sf,
        reason: `Expected static file artifacts/${sf} does not exist`,
      });
    } else {
      const stat = fs.statSync(fullPath);
      if (stat.size === 0) {
        result.errors.push({
          file: `artifacts/${sf}`,
          target: sf,
          reason: `Static file artifacts/${sf} is empty (0 bytes)`,
        });
      }
    }
  }

  // 5. Sitemap link validation
  const sitemapPath = path.join(artifactsDir, 'sitemap.xml');
  if (fs.existsSync(sitemapPath)) {
    const sitemapContent = fs.readFileSync(sitemapPath, 'utf8');
    const locRegex = /<loc>([^<]+)<\/loc>/g;
    let match: RegExpExecArray | null;
    while ((match = locRegex.exec(sitemapContent)) !== null) {
      result.totalLinksChecked++;
      const loc = match[1];
      try {
        const u = new URL(loc);
        let pathname = u.pathname;
        if (pathname === '/' || pathname === '') {
          pathname = '/index.html';
        } else if (pathname.endsWith('/')) {
          pathname += 'index.html';
        }
        const diskPath = path.join(artifactsDir, pathname.slice(1));
        if (!fs.existsSync(diskPath)) {
          result.errors.push({
            file: 'artifacts/sitemap.xml',
            target: loc,
            reason: `Sitemap URL ${loc} does not map to a real file at ${path.relative(rootDir, diskPath).replace(/\\/g, '/')}`,
          });
        }
      } catch (e: any) {
        result.errors.push({
          file: 'artifacts/sitemap.xml',
          target: loc,
          reason: `Invalid sitemap URL syntax: ${e.message}`,
        });
      }
    }
  }

  // 6. Robots.txt validation
  const robotsPath = path.join(artifactsDir, 'robots.txt');
  if (fs.existsSync(robotsPath)) {
    const robotsContent = fs.readFileSync(robotsPath, 'utf8');
    const sitemapLine = robotsContent.split('\n').find(l => l.toLowerCase().startsWith('sitemap:'));
    if (!sitemapLine) {
      result.warnings.push({
        file: 'artifacts/robots.txt',
        target: 'Sitemap directive',
        reason: 'robots.txt does not declare a Sitemap directive',
      });
    }
  }

  // 7. llms.txt validation
  const llmsPath = path.join(artifactsDir, 'llms.txt');
  if (fs.existsSync(llmsPath)) {
    const llmsContent = fs.readFileSync(llmsPath, 'utf8');
    // Check markdown links in llms.txt e.g. [Title](URL)
    const mdLinkRegex = /\[([^\]]+)\]\(([^)]+)\)/g;
    let match: RegExpExecArray | null;
    while ((match = mdLinkRegex.exec(llmsContent)) !== null) {
      const linkTarget = match[2];
      result.totalLinksChecked++;
      if (linkTarget.startsWith('http://') || linkTarget.startsWith('https://')) {
        // External or absolute canonical url
        // If it starts with canonical url https://rust-ui-conformance.vercel.app/, verify local file
        const canonicalBase = 'https://rust-ui-conformance.vercel.app/';
        if (linkTarget.startsWith(canonicalBase)) {
          let subPath = linkTarget.slice(canonicalBase.length);
          if (!subPath || subPath === '/') {
            subPath = 'index.html';
          } else if (subPath.endsWith('/')) {
            subPath += 'index.html';
          }
          const diskPath = path.join(artifactsDir, subPath);
          if (!fs.existsSync(diskPath)) {
            result.errors.push({
              file: 'artifacts/llms.txt',
              target: linkTarget,
              reason: `llms.txt canonical URL maps to missing file: ${subPath}`,
            });
          }
        }
      } else if (!linkTarget.startsWith('#')) {
        // Relative path
        const diskPath = path.resolve(artifactsDir, linkTarget);
        if (!fs.existsSync(diskPath)) {
          result.errors.push({
            file: 'artifacts/llms.txt',
            target: linkTarget,
            reason: `llms.txt relative link does not exist: ${linkTarget}`,
          });
        }
      }
    }
  }

  return result;
}

// If executed directly
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  console.log('Running Link & Asset Audit...');
  const res = runAudit();
  console.log(`HTML files scanned: ${res.totalHtmlFiles}`);
  console.log(`Links & references checked: ${res.totalLinksChecked}`);
  console.log(`Anchors checked: ${res.totalAnchorsChecked}`);
  console.log(`Assets checked: ${res.totalAssetsChecked}`);
  console.log(`Errors found: ${res.errors.length}`);
  console.log(`Warnings found: ${res.warnings.length}`);

  if (res.errors.length > 0) {
    console.error('\nERRORS:');
    for (const err of res.errors) {
      console.error(`- [${err.file}] -> "${err.target}": ${err.reason}`);
    }
    process.exit(1);
  } else {
    console.log('\n[PASS] All links, anchors, and assets verified successfully!');
  }
}
