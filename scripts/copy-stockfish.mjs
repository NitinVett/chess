import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const srcDir = join(rootDir, 'node_modules', 'stockfish', 'bin');
const outDir = join(rootDir, 'public', 'stockfish');

const files = [
  'stockfish-18-lite-single.js',
  'stockfish-18-lite-single.wasm',
];

mkdirSync(outDir, { recursive: true });

for (const file of files) {
  const from = join(srcDir, file);
  const to = join(outDir, file);
  if (!existsSync(from)) {
    console.error(`[prepare:stockfish] Missing source asset: ${from}`);
    process.exit(1);
  }
  const needsCopy =
    !existsSync(to) || statSync(from).size !== statSync(to).size;
  if (needsCopy) {
    copyFileSync(from, to);
    console.log(`[prepare:stockfish] Copied ${file} -> public/stockfish/`);
  }
}
