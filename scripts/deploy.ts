// Publishes the built app (dist/) to the gh-pages branch of your GitHub repository.
// GitHub Pages then serves it at https://<your-user>.github.io/<repo>/
// Run after "npm run build":  npm run deploy
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const git = (args: string[], cwd = process.cwd()) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();

if (!existsSync('dist/index.html') || !existsSync('dist/data/foods.sqlite.gz')) {
  console.error('dist/ is missing or has no food database. Run "npm run data" (first time) and "npm run build" first.');
  process.exit(1);
}
let remote = '';
try { remote = git(['remote', 'get-url', 'origin']); } catch {}
if (!remote) {
  console.error('No GitHub remote yet. See README, "Put it online", step 2 (git remote add origin ...).');
  process.exit(1);
}

const tmp = mkdtempSync(join(tmpdir(), 'fuel-log-pages-'));
try {
  cpSync('dist', tmp, { recursive: true });
  writeFileSync(join(tmp, '.nojekyll'), ''); // serve files as-is
  git(['init', '-q', '-b', 'gh-pages'], tmp);
  const name = git(['config', 'user.name']), email = git(['config', 'user.email']);
  git(['-c', `user.name=${name}`, '-c', `user.email=${email}`, 'add', '-A'], tmp);
  git(['-c', `user.name=${name}`, '-c', `user.email=${email}`, 'commit', '-q', '-m', `Deploy ${new Date().toISOString()}`], tmp);
  console.log('Uploading to the gh-pages branch (the food database is ~25 MB, this can take a minute)…');
  execFileSync('git', ['push', '--force', remote, 'gh-pages'], { cwd: tmp, stdio: 'inherit' });
  console.log('Done. In GitHub: Settings → Pages → Branch: gh-pages / (root). The site updates within a few minutes.');
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
