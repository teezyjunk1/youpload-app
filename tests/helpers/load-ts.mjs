// Loads a TypeScript module from the repo for unit tests: esbuild bundles it to
// a temp ESM file so tests exercise the real code instead of a copy.
import { build } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(here, '../..');
export const SHARED_SRC = path.join(REPO_ROOT, 'shared');

/**
 * `@app/*` points at the host app; unit tests stub it with an empty CommonJS
 * module so named imports resolve to undefined unless a test supplies `stubs`.
 */
export async function loadTs(relativePath, { stubs = {} } = {}) {
  const entry = path.join(REPO_ROOT, relativePath);
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'youpload-unit-'));
  const outfile = path.join(outDir, 'module.mjs');
  await build({
    entryPoints: [entry],
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    target: 'es2022',
    outfile,
    logLevel: 'silent',
    plugins: [{
      name: 'stub-app',
      setup(b) {
        b.onResolve({ filter: /^@youpload\/shared(\/.*)?$/ }, (args) => ({
          path: path.join(SHARED_SRC, args.path.replace(/^@youpload\/shared\/?/, '')) + '.ts',
        }));
        b.onResolve({ filter: /^@app\// }, (args) => ({ path: args.path, namespace: 'app-stub' }));
        b.onLoad({ filter: /.*/, namespace: 'app-stub' }, (args) => ({
          contents: stubs[args.path] ?? 'module.exports = {};',
          loader: 'js',
        }));
      },
    }],
  });
  try {
    return await import(pathToFileURL(outfile).href);
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
}
