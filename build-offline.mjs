import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { loadBank } from './js/bank.mjs';

const source = path => new URL(path, import.meta.url);
const text = path => readFile(source(path), 'utf8');
const dataUrl = (mime, bytes) => `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;
const scriptJson = value => JSON.stringify(value).replaceAll('<', '\\u003c');

const data = {};
const { questions, warnings } = await loadBank(async path => {
  const rows = JSON.parse(await text(`data/${path}`));
  data[path] = rows;
  return rows;
});
if (warnings || !questions.size) throw new Error('The question bank must load without warnings to build the offline file.');

const images = {};
const imageTypes = { '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
for (const { image } of questions.values()) {
  if (image && !Object.hasOwn(images, image)) {
    images[image] = dataUrl(imageTypes[extname(image).toLowerCase()], await readFile(source(image)));
  }
}

const imports = {};
for (const file of await readdir(source('js/'))) {
  if (!file.endsWith('.mjs')) continue;
  // Relative imports need a resolvable name inside a data URL module.
  const code = (await text(`js/${file}`)).replace(/(\bfrom\s+['"])\.\//g, '$1quiz/');
  imports[`quiz/${file}`] = dataUrl('text/javascript', code);
}

const [page, styles] = await Promise.all([text('index.html'), text('styles.css')]);
const stylesheet = '<link rel="stylesheet" href="./styles.css">';
const entry = '<script type="module" src="./js/app.mjs"></script>';
if (!page.includes(stylesheet) || !page.includes(entry)) throw new Error('The page entry points changed.');

const html = page.replace(stylesheet, () => `<style>\n${styles}\n</style>`)
  .replace(entry, () => [
    `<script type="application/json" id="offline-content">${scriptJson({ data, images })}</script>`,
    `<script type="importmap">${scriptJson({ imports })}</script>`,
    '<script type="module">import "quiz/app.mjs";</script>'
  ].join('\n'));

await mkdir(source('dist/'), { recursive: true });
await writeFile(source('dist/ta3al7lni-offline.html'), html);
console.log(`Created dist/ta3al7lni-offline.html with ${questions.size} questions and ${Object.keys(images).length} images.`);
