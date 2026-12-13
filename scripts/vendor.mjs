// Copia las librerías y recursos offline (OCR, fuentes) dentro de www/vendor
// para que la app funcione sin conexión. Se ejecuta con: npm run vendor
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { buildSync } from 'esbuild';

const nm = 'node_modules';
const out = 'www/vendor';
mkdirSync(join(out, 'tesseract', 'core'), { recursive: true });
mkdirSync(join(out, 'tesseract', 'lang'), { recursive: true });
rmSync(join(out, 'fonts'), { recursive: true, force: true });
mkdirSync(join(out, 'fonts'), { recursive: true });

const copies = [
  [`${nm}/tesseract.js/dist/tesseract.min.js`, `${out}/tesseract/tesseract.min.js`],
  [`${nm}/tesseract.js/dist/worker.min.js`, `${out}/tesseract/worker.min.js`],
  [`${nm}/tesseract.js-core/tesseract-core-lstm.wasm.js`, `${out}/tesseract/core/tesseract-core-lstm.wasm.js`],
  [`${nm}/tesseract.js-core/tesseract-core-simd-lstm.wasm.js`, `${out}/tesseract/core/tesseract-core-simd-lstm.wasm.js`],
  [`${nm}/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz`, `${out}/tesseract/lang/eng.traineddata.gz`],
];
copies.push([`${nm}/@fontsource/marcellus-sc/files/marcellus-sc-latin-400-normal.woff2`, `${out}/fonts/marcellus-sc.woff2`]);
for (const w of ['500', '600', '700']) {
  copies.push([`${nm}/@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-${w}-normal.woff2`, `${out}/fonts/barlow-sc-${w}.woff2`]);
}
for (const [src, dst] of copies) {
  cpSync(src, dst);
  console.log('✓', dst);
}

// Plugins nativos (guardar / compartir archivos) en un solo módulo ES
buildSync({ entryPoints: ['scripts/native-entry.js'], bundle: true, format: 'esm', minify: true, outfile: `${out}/native.js` });
console.log('✓', `${out}/native.js`);
