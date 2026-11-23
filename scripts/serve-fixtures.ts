import * as http from 'node:http';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const MIME_TYPES: Record<string, string> = {
  '.wasm': 'application/wasm',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

export interface FixtureServerConfig {
  name: string;
  port: number;
  distDir: string;
}

export const FIXTURE_CONFIGS: FixtureServerConfig[] = [
  {
    name: 'artifacts',
    port: 8080,
    distDir: path.resolve(process.cwd(), 'artifacts'),
  },
  {
    name: 'leptos',
    port: 8081,
    distDir: path.resolve(process.cwd(), 'fixtures/leptos/dist'),
  },
  {
    name: 'dioxus',
    port: 8082,
    distDir: path.resolve(process.cwd(), 'fixtures/dioxus/dist'),
  },
  {
    name: 'yew',
    port: 8083,
    distDir: path.resolve(process.cwd(), 'fixtures/yew/dist'),
  },
];

export function createFixtureServer(config: FixtureServerConfig): http.Server {
  return http.createServer((req, res) => {
    // Health check endpoint
    if (req.url === '/health' || req.url === '/_health') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('OK');
      return;
    }

    const rawUrl = req.url ?? '/';
    const cleanPath = rawUrl.split('?')[0].split('#')[0];
    const safePath = path.normalize(cleanPath).replace(/^(\.\.[\/\\])+/, '');

    let targetFile = path.join(config.distDir, safePath);

    if (fs.existsSync(targetFile) && fs.statSync(targetFile).isDirectory()) {
      targetFile = path.join(targetFile, 'index.html');
    }

    // SPA fallback: If requested route (e.g. /conformance) is not an asset file, serve index.html
    const ext = path.extname(targetFile).toLowerCase();
    if (!fs.existsSync(targetFile)) {
      if (!ext || ext === '.html') {
        targetFile = path.join(config.distDir, 'index.html');
      }
    }

    if (!fs.existsSync(targetFile)) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end(`Not Found: ${cleanPath}`);
      return;
    }

    try {
      const content = fs.readFileSync(targetFile);
      const fileExt = path.extname(targetFile).toLowerCase();
      const contentType = MIME_TYPES[fileExt] ?? 'application/octet-stream';

      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': content.length,
        'Access-Control-Allow-Origin': '*',
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      });
      res.end(content);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end(`Server Error: ${(err as Error).message}`);
    }
  });
}

export async function startFixtureServers(): Promise<http.Server[]> {
  const servers: http.Server[] = [];

  for (const config of FIXTURE_CONFIGS) {
    if (!fs.existsSync(config.distDir)) {
      console.warn(
        `[serve-fixtures] Warning: ${config.name} dist dir not found at ${config.distDir}. Pre-build with "npm run build:fixtures".`
      );
    }

    const server = createFixtureServer(config);

    // Gracefully handle client errors and websocket upgrade attempts from Dioxus
    server.on('clientError', (_err, socket) => {
      socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    });
    server.on('upgrade', (_req, socket) => {
      socket.destroy();
    });

    let listening = false;
    const maxRetries = 5;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await new Promise<void>((resolve, reject) => {
          const onError = (err: unknown) => {
            server.removeListener('listening', onListening);
            reject(err);
          };
          const onListening = () => {
            server.removeListener('error', onError);
            resolve();
          };
          server.once('error', onError);
          server.once('listening', onListening);
          server.listen(config.port, '127.0.0.1');
        });
        listening = true;
        console.log(
          `[serve-fixtures] ${config.name.toUpperCase()} fixture listening on http://127.0.0.1:${config.port}`
        );
        break;
      } catch (err: unknown) {
        const error = err as { code?: string };
        if (error.code === 'EADDRINUSE' && attempt < maxRetries) {
          console.warn(
            `[serve-fixtures] Port ${config.port} busy, retrying in 500ms (${attempt}/${maxRetries})...`
          );
          await new Promise((r) => setTimeout(r, 500));
        } else {
          throw err;
        }
      }
    }

    if (listening) {
      servers.push(server);
    }
  }

  return servers;
}

// Direct invocation CLI runner
const isMainModule =
  process.argv[1] &&
  (process.argv[1] === fileURLToPath(import.meta.url) ||
    process.argv[1].endsWith('serve-fixtures.ts') ||
    process.argv[1].endsWith('serve-fixtures.js'));

if (isMainModule) {
  startFixtureServers()
    .then((servers) => {
      console.log('[serve-fixtures] All Rust WASM fixture servers ready.');

      const cleanup = () => {
        console.log('\n[serve-fixtures] Shutting down servers...');
        for (const s of servers) {
          s.close();
        }
        process.exit(0);
      };

      process.on('SIGINT', cleanup);
      process.on('SIGTERM', cleanup);
    })
    .catch((err) => {
      console.error('[serve-fixtures] Failed to start fixture servers:', err);
      process.exit(1);
    });
}
