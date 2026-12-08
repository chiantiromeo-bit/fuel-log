// Copies the OCR engine and its English/French language data from node_modules into public/vendor,
// so label reading works offline and nothing is loaded from a CDN. Runs before `dev` and `build`.
import { cpSync, mkdirSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const NM = join(ROOT, 'node_modules');
const OUT = join(ROOT, 'public', 'vendor', 'tesseract');
mkdirSync(join(OUT, 'core'), { recursive: true });
mkdirSync(join(OUT, 'lang'), { recursive: true });

const copy = (from: string, to: string) => {
  if (!existsSync(to) || statSync(to).size !== statSync(from).size) cpSync(from, to);
};
copy(join(NM, 'tesseract.js', 'dist', 'worker.min.js'), join(OUT, 'worker.min.js'));
for (const f of readdirSync(join(NM, 'tesseract.js-core'))) {
  if (/^tesseract-core.*lstm.*\.(js|wasm)$/.test(f)) copy(join(NM, 'tesseract.js-core', f), join(OUT, 'core', f));
}
for (const lang of ['eng', 'fra']) {
  copy(join(NM, '@tesseract.js-data', lang, '4.0.0', `${lang}.traineddata.gz`), join(OUT, 'lang', `${lang}.traineddata.gz`));
}
console.log('vendor files ready in public/vendor/tesseract');
