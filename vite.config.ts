import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Writes dist/sw.js after each build, with the list of every built file to
 * save for offline use and a version hash of their contents. A new catalog or
 * new code gives a new version, which phones pick up on their next visit.
 */
function serviceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'next-track-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const name of readdirSync(dir)) {
          const full = join(dir, name);
          if (statSync(full).isDirectory()) walk(full);
          else files.push(relative(outDir, full).split(sep).join('/'));
        }
      };
      walk(outDir);
      const precache = files
        .filter((f) => f !== 'sw.js' && !f.endsWith('.txt') && !f.split('/').some((part) => part.startsWith('.')))
        .sort();
      const hash = createHash('sha256');
      for (const f of precache) hash.update(f).update(readFileSync(join(outDir, f)));
      const version = hash.digest('hex').slice(0, 12);
      const source = readFileSync('src/pwa/service-worker.js', 'utf8')
        .replace("'__VERSION__'", JSON.stringify(version))
        .replace('__PRECACHE__', JSON.stringify(['./', ...precache], null, 2));
      writeFileSync(join(outDir, 'sw.js'), source);
      console.log(`sw.js: ${precache.length} files saved for offline use, version ${version}`);
    },
  };
}

/**
 * Browser rules for the published page (Content Security Policy): only run
 * code, load files and send requests from this site. If a bad script ever got
 * into the page, the browser would refuse to run it or let it send data out.
 * Inline styles are allowed because key colours are set on each element.
 * Added at build time only, so the dev server's live reload keeps working.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function securityPolicy(): Plugin {
  return {
    name: 'next-track-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
        injectTo: 'head-prepend',
      },
    ],
  };
}

// GitHub Pages serves the app from /<repo-name>/, so assets need that base path.
export default defineConfig({
  base: '/dj_recommendations_app/',
  plugins: [securityPolicy(), serviceWorker()],
});
