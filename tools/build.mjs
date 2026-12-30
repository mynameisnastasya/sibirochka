// Для GitHub Pages достаточно статических файлов. Этот скрипт обновляет
// резервное меню без JS, проверяет цены и меняет версии локальных ресурсов.
import {readFileSync, writeFileSync, existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const read = path => readFileSync(path, 'utf8');
const version = path => createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 10);
const esc = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const money = n => n.toLocaleString('ru-RU') + ' ₽';
const grams = n => n % 1000 ? n + ' г' : n/1000 + ' кг';
const list = JSON.parse(read('menu.js').split('const menu = ')[1].trim().replace(/;$/, ''));
const ids = new Set();
for (const p of list) {
  assert(/^[a-z][a-z0-9_]*$/.test(p.id) && !ids.has(p.id), 'Нужен уникальный id');
  ids.add(p.id);
  if (p.hidden) continue;
  assert(existsSync('media/' + p.id + '.webp'), p.id + ' — нет изображения');
  assert(['pie','sweet','daily'].includes(p.group) && p.name && p.about && p.alt, p.id + ' — проверьте описание');
  const fields = ['price','grams'];
  if ('smallPrice' in p || 'smallGrams' in p) {
    fields.push('smallPrice','smallGrams');
    assert(p.smallGrams < p.grams && p.smallPrice < p.price, p.id + ' — проверьте размеры');
  }
  for (const field of fields) assert(Number.isSafeInteger(p[field]) && p[field] > 0 && p[field] < 100000, p.id + ' — проверьте ' + field);
}
const rows = list.filter(p => !p.hidden).map(p => {
  const sizes = [[p.grams,p.price]];
  if (p.smallGrams) sizes.unshift([p.smallGrams, p.smallPrice]);
  const text = sizes.map(([g,v]) => grams(g) + ' — ' + money(v)).join(' · ');
  return '          <li><b>' + esc(p.name) + '</b><span>' + text + '</span></li>';
});
assert(rows.length, 'Оставьте на витрине хотя бы одну позицию');
const html = read('index.html');
let out = html.replace(/<!-- menu:start -->[\s\S]*?<!-- menu:end -->/, ['<!-- menu:start -->',...rows,'          <!-- menu:end -->'].join('\n'));
assert(out.includes(rows[0]));
for (const asset of ['style.css','menu.js','bakery.js','app.js']) {
  const tag = new RegExp('"' + asset.replace('.', '\\.') + '(?:\\?v=[a-z0-9]+)?"', 'g');
  out = out.replace(tag, '"' + asset + '?v=' + version(asset) + '"');
  assert(out.includes(asset + '?v='), asset);
}
if (process.argv.includes('--check')) assert.equal(out, html, 'Выполните node tools/build.mjs');
else if (html !== out) writeFileSync('index.html', out);
console.log('Витрина проверена. Позиций ' + rows.length);
