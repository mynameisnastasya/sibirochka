// Правила расчёта для витрины, корзины и списка на самовывоз.
'use strict';
const Bakery = (() => {
  const limit = 99;
  const zone = 'Asia/Novokuznetsk';
  const clock = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone, year:'numeric', month:'2-digit', day:'2-digit',
    hour:'2-digit', minute:'2-digit', hourCycle:'h23'
  });
  const dayFormat = new Intl.DateTimeFormat('ru-RU', {
    timeZone:'UTC', day:'numeric', month:'long', year:'numeric'
  });
  const amount = new Intl.NumberFormat('ru-RU', {useGrouping:true, maximumFractionDigits:2});
  const money = n => amount.format(n) + ' ₽';
  const kilos = new Intl.NumberFormat('ru-RU', {maximumFractionDigits:3});
  const weight = n => n >= 1000 ? kilos.format(n/1000)+' кг' : amount.format(n)+' г';
  const labelDate = iso => dayFormat.format(new Date(iso+'T00:00:00Z'));
  function localTime(instant = new Date()) {
    const parts = Object.fromEntries(clock.formatToParts(instant).map(p => [p.type,p.value]));
    return {day: parts.year+'-'+parts.month+'-'+parts.day, time: parts.hour+':'+parts.minute};
  }
  function nextDay(day) {
    const d = new Date(day+'T00:00:00Z');
    d.setUTCDate(d.getUTCDate()+1);
    return d.toISOString().slice(0,10);
  }
  function scheduleError(day, time, now = localTime()) {
    if (!day && time) return 'Выберите дату для этого времени.';
    if (!day) return '';
    const date = new Date(day+'T00:00:00Z');
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || !Number.isFinite(+date) || date.toISOString().slice(0,10) !== day)
      return 'Проверьте дату самовывоза.';
    if (day < now.day) return 'Этот день уже прошёл. Выберите новую дату.';
    if (day === now.day && now.time >= '21:00') return 'В Кемерове уже 21:00 или позже. Выберите другой день.';
    if (time && (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || time < '09:00' || time > '21:00'))
      return 'Укажите время с 9:00 до 21:00 по Кемерову.';
    if (day === now.day && time && time <= now.time) return 'В Кемерове уже '+now.time+'. Выберите более позднее время.';
    return '';
  }
  function catalog(menu) {
    const products = menu.filter(p => !p.hidden);
    const variants = new Map();
    for (const p of products) {
      const option = (id,grams,price) => {
        const v = {id,grams,price,product:p};
        variants.set(id,v);
        return v;
      };
      p.sizes = [option(p.id,p.grams,p.price)];
      if (p.smallGrams && p.smallPrice) p.sizes.unshift(option(p.id+'-small',p.smallGrams,p.smallPrice));
    }
    return {products, variants};
  }
  function restore(data,variants) {
    const basket = new Map();
    try {
      const value = JSON.parse(data || '{}');
      for (const [id,n] of Object.entries(value)) {
        if (variants.has(id) && Number.isInteger(n) && n > 0 && n <= limit) basket.set(id,n);
      }
    } catch { /* Повреждённое или недоступное хранилище не мешает покупателю. */ }
    return basket;
  }
  function sum(lines) {
    return lines.reduce((acc, {item,n}) => ({
      count:acc.count+n, grams:acc.grams+item.grams*n, rubles:acc.rubles+item.price*n
    }), {count:0, grams:0, rubles:0});
  }
  // Размеры в пекарне могут поменяться. Сначала минимизируем перевес,
  // затем стоимость. Предлагаем целые изделия одного выбранного вкуса.
  function portions(product, people, grams) {
    const target = people * grams;
    const sizes = product.sizes;
    const large = sizes[sizes.length-1];
    let best;
    for (let n=0; n<=Math.ceil(target/large.grams); n++) {
      const small = sizes.length>1 ? Math.ceil(Math.max(0,target-large.grams*n)/sizes[0].grams) : 0;
      const lines = [];
      if (n) lines.push({item:large,n});
      if (small) lines.push({item:sizes[0],n:small});
      const total = sum(lines);
      if (total.grams < target) continue;
      if (!best || total.grams < best.grams || (total.grams === best.grams && total.rubles < best.rubles))
        best = {...total,lines,target};
    }
    return best;
  }
  function memo(lines, day, time) {
    const total = sum(lines);
    const text = ['Здравствуйте! Можно заказать на самовывоз на Октябрьском, 9?'];
    for (const {item,n} of lines) {
      text.push('• '+item.product.name+', '+weight(item.grams)+' × '+n+' шт. — около '+money(item.price*n));
    }
    text.push('Всего примерно '+weight(total.grams)+' на '+money(total.rubles)+'.');
    if (day) text.push('Хочу забрать '+labelDate(day)+(time?' к '+time+' (Кемерово)':'')+'.');
    text.push('Подтвердите, пожалуйста, наличие, вес, итоговую цену и время готовности.');
    return text.join('\n');
  }
  return {catalog, sum, restore, portions, memo, money, weight, limit, localTime, nextDay, scheduleError};
})();
if (typeof module !== 'undefined') module.exports = Bakery;
