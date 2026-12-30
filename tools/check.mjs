import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import B from '../bakery.js';

const src = fileURLToPath(new URL('../menu.js',import.meta.url));
const data = JSON.parse(readFileSync(src,'utf8').split('const menu = ')[1].trim().replace(/;$/,''));
const {products, variants} = B.catalog(data);
let tests = 0;
for (const p of products.filter(product => product.group === 'pie')) {
  for (let guests=1; guests<=16; guests++) for (const portion of [150,250]) {
    const plan = B.portions(p,guests,portion);
    const target = guests*portion;
    assert.ok(plan.grams >= target && plan.grams < target+p.sizes[0].grams);
    assert.ok(plan.lines.every(line => Number.isInteger(line.n) && line.n>=1));
    const brute = [];
    for (let big=0; big<=Math.ceil(target/p.grams); big++) {
      for (let small=0; small<=(p.smallGrams ? Math.ceil(target/p.smallGrams) : 0); small++) {
        const grams = big*p.grams + small*(p.smallGrams||0);
        if (grams >= target) brute.push([grams,big*p.price + small*(p.smallPrice||0)]);
      }
    }
    brute.sort((a,b) => a[0]-b[0] || a[1]-b[1]);
    assert.deepEqual([plan.grams,plan.rubles],brute[0]);
    tests++;
  }
}
console.log('Подбор порций, проверено вариантов',tests);
const [id] = variants.keys();
const stored = B.restore(JSON.stringify({[id]:3,mistake:5}),variants);
assert.deepEqual([...stored],[[id,3]]);
for (const value of [null,0,-1,1.25,100,'2',{}]) {
  assert.equal(B.restore(JSON.stringify({[id]:value}),variants).size,0);
}
assert.equal(B.restore('!',variants).size,0);
assert.equal(B.restore('null',variants).size,0);
assert.equal(B.weight(1250),'1,25 кг');
const lines = [{item:variants.get(id),n:3}];
const total = B.sum(lines);
assert.equal(total.rubles,variants.get(id).price*3);
assert.ok(B.memo(lines,'2027-01-01','18:30').includes(B.money(total.rubles)));
assert.ok(B.memo(lines,'2027-01-01','18:30').includes('18:30'));
assert.ok(!B.memo(lines,'','').includes('Хочу забрать'));
console.log('Сохранённый список, вес, сумма, текст звонка — ОК');

const now = B.localTime(new Date('2026-12-31T13:58:00Z'));
assert.deepEqual(now,{day:'2026-12-31',time:'20:58'});
assert.deepEqual(B.localTime(new Date('2026-12-31T17:00:00Z')),{day:'2027-01-01',time:'00:00'});
const tomorrow = B.nextDay(now.day);
assert.equal(tomorrow,'2027-01-01');
assert.equal(B.nextDay('2028-02-28'),'2028-02-29');
assert.equal(B.nextDay('2028-02-29'),'2028-03-01');
for (const [d,t] of [[now.day,'20:59'],[now.day,'21:00'],[tomorrow,'09:00'],[tomorrow,''],['','']]) {
  assert.equal(B.scheduleError(d,t,now),'');
}
for (const [d,t] of [[now.day,'20:57'],[now.day,'20:58'],['','19:00'],[tomorrow,'21:01'],[tomorrow,'08:59'],[tomorrow,'12:60'],['2026-12-30',''],['2027-02-29','19:30']]) {
  assert.ok(B.scheduleError(d,t,now));
}
assert.ok(B.scheduleError(now.day,'',{day:now.day,time:'21:00'}));
console.log('Время Кемерова, смена года, високосный день и границы самовывоза — ОК');
