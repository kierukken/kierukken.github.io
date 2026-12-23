// Packs saved research results into site/src/assets/label-lab.bin for the Label Lab (site/src/lab).
//   node build/makeLabData.mjs <folder with p.npy and posts.csv>
// Both files come from github.com/kierukken/group-conditional-confident-learning. The posts contain
// slurs, so only numbers are written out: no text and no post ids. Never copy posts.csv into this repo.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

/** Bit order of the group mask; site/src/lab/confidentLearning.ts reads it in the same order. */
const GROUPS = ['Caucasian', 'Refugee', 'Homosexual', 'Asian', 'Islam', 'Women', 'Arab', 'African', 'Hispanic', 'Jewish'];
const dir = process.argv[2];

const npy = fs.readFileSync(path.join(dir, 'p.npy'));
const headerLength = npy.readUInt16LE(8);
const header = npy.subarray(10, 10 + headerLength).toString();
if (!header.includes("'<f8'") || !header.includes("'fortran_order': False")) throw new Error(`Unexpected p.npy: ${header}`);
const p = (i) => npy.readDoubleLE(10 + headerLength + i * 8);

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') { field += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field.replace('\r', '')); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  return rows;
}
const [names, ...posts] = parseCsv(fs.readFileSync(path.join(dir, 'posts.csv'), 'utf8'));
const label = names.indexOf('label');
const groups = names.indexOf('groups');
const n = posts.length;
if (npy.length !== 10 + headerLength + n * 3 * 8) throw new Error('p.npy and posts.csv differ in length');

// Three columns of 16-bit numbers, high bytes then low bytes (compresses better): the probability of
// "offensive", of "normal" (that of "hate" is what remains), then label + group bits.
const columns = [
  (i) => Math.round(p(i * 3 + 1) * 65535),
  (i) => Math.round(p(i * 3 + 2) * 65535),
  (i) => Number(posts[i][label]) | (GROUPS.reduce((m, g, j) => m | (JSON.parse(posts[i][groups]).includes(g) ? 1 << j : 0), 0) << 2),
];
const out = Buffer.alloc(n * 6);
columns.forEach((value, c) => {
  for (let i = 0; i < n; i++) {
    const v = value(i);
    out[c * 2 * n + i] = v >> 8;
    out[(c * 2 + 1) * n + i] = v & 255;
  }
});
const file = new URL('../site/src/assets/label-lab.bin', import.meta.url);
fs.writeFileSync(file, zlib.gzipSync(out, { level: 9 }));
console.log(`${n} posts, ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
