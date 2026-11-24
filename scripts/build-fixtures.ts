import * as fs from 'node:fs';
import * as path from 'node:path';
import { spawnSync } from 'node:child_process';

const FIXTURES = [
  { name: 'leptos', dir: path.resolve(process.cwd(), 'fixtures/leptos') },
  { name: 'dioxus', dir: path.resolve(process.cwd(), 'fixtures/dioxus') },
  { name: 'yew', dir: path.resolve(process.cwd(), 'fixtures/yew') },
];

function findTrunkCommand(): string | null {
  for (const cmd of ['trunk', 'trunk-ng']) {
    try {
      const res = spawnSync(cmd, ['--version'], { encoding: 'utf-8', shell: false });
      if (res.status === 0) {
        return cmd;
      }
    } catch {
      // Continue search
    }
  }
  return null;
}

export function exportFixtureAssets(): void {
  const artifactsBase = path.resolve(process.cwd(), 'artifacts', 'fixtures');

  for (const fixture of FIXTURES) {
    const srcDist = path.join(fixture.dir, 'dist');
    const targetDir = path.join(artifactsBase, fixture.name);

    if (!fs.existsSync(srcDist)) {
      console.warn(`[build-fixtures] Warning: ${fixture.name} dist directory not found at ${srcDist}`);
      continue;
    }

    fs.rmSync(targetDir, { recursive: true, force: true });
    fs.mkdirSync(targetDir, { recursive: true });

    // Copy all compiled web assets recursively (index.html, *.js, *.wasm, snippets/, etc.)
    fs.cpSync(srcDist, targetDir, { recursive: true });

    // Convert absolute root paths (/conformance-fixture- and /snippets/) to relative and normalize slashes for static hosting compatibility
    const targetHtml = path.join(targetDir, 'index.html');
    if (fs.existsSync(targetHtml)) {
      let html = fs.readFileSync(targetHtml, 'utf-8');
      html = html.replace(/snippets\\[^"'\s>]+/g, (m) => m.replace(/\\/g, '/'));
      html = html.replace(/(['"])\/(conformance-fixture-[^'"]+)(['"])/g, '$1./$2$3');
      html = html.replace(/(['"])\/(snippets\/[^'"]+)(['"])/g, '$1./$2$3');
      fs.writeFileSync(targetHtml, html, 'utf-8');
    }

    // Verify key artifacts exist
    const hasIndexHtml = fs.existsSync(path.join(targetDir, 'index.html'));
    const files = fs.readdirSync(targetDir);
    const hasWasm = files.some((f) => f.endsWith('.wasm'));
    const hasJs = files.some((f) => f.endsWith('.js') || f.endsWith('.mjs'));

    if (hasIndexHtml && hasWasm && hasJs) {
      console.log(
        `[build-fixtures] Exported ${fixture.name} assets to ${targetDir} (index.html, .js, .wasm verified).`
      );
    } else {
      console.warn(
        `[build-fixtures] Warning: ${fixture.name} export to ${targetDir} missing expected files (hasHtml=${hasIndexHtml}, hasWasm=${hasWasm}, hasJs=${hasJs}).`
      );
    }
  }
}

export function buildFixtures(): void {
  const trunkCmd = findTrunkCommand();

  if (!trunkCmd) {
    console.warn('[build-fixtures] trunk / trunk-ng not found in PATH.');
    const allDistExist = FIXTURES.every((f) =>
      fs.existsSync(path.join(f.dir, 'dist', 'index.html'))
    );

    if (allDistExist) {
      console.log('[build-fixtures] Found existing pre-built dist bundles for all fixtures. Using pre-built assets.');
      exportFixtureAssets();
      return;
    }

    console.error(
      '[build-fixtures] Error: Cannot build fixtures without trunk or pre-built dist directories.\n' +
        'Please install trunk: cargo install trunk\n' +
        'Or ensure fixtures/*/dist directories exist.'
    );
    process.exit(1);
  }

  console.log(`[build-fixtures] Using build tool: ${trunkCmd}`);

  for (const fixture of FIXTURES) {
    console.log(`[build-fixtures] Building ${fixture.name} fixture in ${fixture.dir}...`);
    try {
      const res = spawnSync(trunkCmd, ['build'], {
        cwd: fixture.dir,
        stdio: 'inherit',
        shell: false,
      });
      if (res.status !== 0) {
        throw new Error(`Command exited with status ${res.status}`);
      }
      console.log(`[build-fixtures] Successfully built ${fixture.name}.`);
    } catch (err) {
      console.error(`[build-fixtures] Failed to build ${fixture.name}:`, err);
      process.exit(1);
    }
  }

  console.log('[build-fixtures] All fixtures compiled successfully.');
  exportFixtureAssets();
}

buildFixtures();
