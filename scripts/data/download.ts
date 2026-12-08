// Downloads every source in sources.ts into data/raw/.
// Files already downloaded are kept unless you pass --force (or --force=off to refresh one source).
// Usage: node scripts/data/download.ts [--force | --force=<id>] [--only=<id>]
import { createWriteStream, existsSync, mkdirSync, renameSync, statSync, writeFileSync, readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { join } from 'node:path';
import { SOURCES } from './sources.ts';

const RAW = join(import.meta.dirname, '..', '..', 'data', 'raw');
mkdirSync(RAW, { recursive: true });
const MANIFEST = join(RAW, 'manifest.json');

const args = process.argv.slice(2);
const forceAll = args.includes('--force');
const forceOne = args.find((a) => a.startsWith('--force='))?.split('=')[1];
const only = args.find((a) => a.startsWith('--only='))?.split('=')[1];

// Open Food Facts asks every app to identify itself. Generic name, no personal email (your choice).
const USER_AGENT = 'PersonalNutritionTracker/1.0 (personal, non-commercial use)';

const manifest: Record<string, unknown> = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {};

function mb(n: number) {
  return (n / 1024 / 1024).toFixed(1) + ' MB';
}

async function download(url: string, dest: string, attempts = 4) {
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'follow' });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const total = Number(res.headers.get('content-length') || 0);
      let got = 0;
      let lastLog = 0;
      const body = Readable.fromWeb(res.body as any);
      body.on('data', (c: Buffer) => {
        got += c.length;
        if (Date.now() - lastLog > 5000) {
          lastLog = Date.now();
          process.stdout.write(`   ${mb(got)}${total ? ' / ' + mb(total) : ''}\n`);
        }
      });
      const tmp = dest + '.part';
      await pipeline(body, createWriteStream(tmp));
      if (total && statSync(tmp).size !== total) throw new Error(`incomplete: ${statSync(tmp).size} of ${total} bytes`);
      renameSync(tmp, dest);
      return { bytes: statSync(dest).size, lastModified: res.headers.get('last-modified') };
    } catch (e) {
      console.warn(`   attempt ${i} failed: ${(e as Error).message}`);
      if (i === attempts) throw e;
      await new Promise((r) => setTimeout(r, 3000 * i));
    }
  }
  throw new Error('unreachable');
}

let failed = 0;
for (const s of SOURCES) {
  if (only && s.id !== only) continue;
  const dest = join(RAW, s.file);
  const force = forceAll || forceOne === s.id;
  if (existsSync(dest) && !force) {
    console.log(`✓ ${s.name}: already downloaded (${mb(statSync(dest).size)}). Use --force=${s.id} to refresh.`);
    continue;
  }
  console.log(`↓ ${s.name} (${s.version})\n   ${s.url}`);
  try {
    const info = await download(s.url, dest);
    manifest[s.id] = { url: s.url, version: s.version, retrieved: new Date().toISOString(), ...info };
    writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2));
    console.log(`✓ ${s.name}: ${mb(info.bytes)}`);
  } catch (e) {
    failed++;
    console.error(`✗ ${s.name}: ${(e as Error).message}\n   Check your internet connection and run the command again; finished files are kept.`);
  }
}
process.exit(failed ? 1 : 0);
