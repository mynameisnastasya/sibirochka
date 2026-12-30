'use strict';
(() => {
  // При ошибке загрузки любого из файлов остаётся статический прайс и телефон.
  if (typeof menu === 'undefined' || typeof Bakery === 'undefined' || !window.HTMLDialogElement) return;
  const {products, variants} = Bakery.catalog(menu);
  if (!products.length) return;
  const pies = products.filter(p => p.group === 'pie');
  const {money, weight, limit} = Bakery;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const html = str => String(str).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const icon = name => `<svg class="line" aria-hidden="true"><use href="#${name}"/></svg>`;
  const imageFor = item => 'media/'+item.id+'.webp';
  const approx = n => '≈ '+money(n);
  const bagKey = 'sib-list-1';
  const panel = $('#panel'), body = $('#panelBody'), grid = $('#products');
  let basket = new Map();
  try { basket = Bakery.restore(localStorage.getItem(bagKey), variants); } catch {}
  let group = 'all', featuredIndex = 0, requestedDay = '', requestedTime = '';
  let lastRemoved, returnFocus, refreshDialog, sharedLinkOpening = false;
  const preferred = new Map(), cards = new Map();
  const currentSize = product => variants.get(preferred.get(product.id) || product.id);
  const lines = () => Array.from(basket, ([id,n]) => ({item:variants.get(id), n}));
  function announce(text) {
    const el = panel.open ? $('#dialogStatus') : $('#status');
    el.textContent = text;
  }
  function motion(node, name) {
    if (!node.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const frames = {
      in: [{opacity:.4, transform:'translateY(5px)'}, {opacity:1,transform:'translateY(0)'}],
      pop: [{transform:'scale(1)'},{transform:'scale(1.14)'},{transform:'scale(1)'}],
      turn: [{rotate:'0deg'},{rotate:'10deg'},{rotate:'0deg'}]
    };
    node.animate(frames[name], {duration:name === 'turn'?470:260, easing:'cubic-bezier(.18,.8,.28,1)'});
  }
  function syncBag(save = true) {
    const total = Bakery.sum(lines());
    const bag = $('#openBag');
    $('#count').textContent = total.count;
    $('#bagLabel').textContent = total.count ? approx(total.rubles) : 'Корзина';
    bag.classList.toggle('full', !!total.count);
    bag.setAttribute('aria-label', total.count ? `Открыть корзину, ${total.count} шт., примерно ${money(total.rubles)}` : 'Открыть корзину, пока пусто');
    if (save) try {
      if (total.count) localStorage.setItem(bagKey,JSON.stringify(Object.fromEntries(basket)));
      else localStorage.removeItem(bagKey);
    } catch { /* Локальная корзина продолжает работать в этой вкладке. */ }
    cards.forEach((card,product) => syncCard(product,card));
  }
  function fits(picks) {
    return picks.every(({item,n}) => (basket.get(item.id)||0) + n <= limit);
  }
  function add(picks, close = true) {
    if (!fits(picks)) { announce('Максимум 99 штук каждого размера.'); return; }
    lastRemoved = null;
    for (const {item,n} of picks) basket.set(item.id, (basket.get(item.id)||0)+n);
    syncBag();
    const total = Bakery.sum(lines());
    if (close && panel.open) panel.close();
    announce(`Добавлено ${Bakery.sum(picks).count} шт. Всего в корзине ${total.count} шт. примерно на ${money(total.rubles)}.`);
    motion($('#openBag'),'pop');
    const badge = $('.inBag',cards.get(picks[0].item.product));
    if (badge) motion(badge,'pop');
  }
  function nav(open) {
    $('#navToggle').setAttribute('aria-expanded',String(open));
    $('#nav').classList.toggle('show',open);
  }
  $('#navToggle').onclick = () => {
    const show = !$('#nav').classList.contains('show');
    nav(show);
    if (show && document.activeElement === $('#navToggle')) $('#nav a').focus({preventScroll:true});
  };
  document.addEventListener('click', e => { if (!e.target.closest('#navToggle')) nav(false); });
  document.addEventListener('focusin', e => { if (!e.target.closest('#nav, #navToggle')) nav(false); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && $('#nav').classList.contains('show')) {
      nav(false); $('#navToggle').focus();
    }
  });
  function display(kind, content) {
    nav(false);
    if (!panel.open) returnFocus = document.activeElement;
    refreshDialog = null;
    panel.className = kind;
    body.innerHTML = content;
    $('#dialogStatus').textContent = '';
    if (!panel.open) panel.showModal();
    $('#dismiss').focus({preventScroll:true});
    body.scrollTop = 0;
    panel.scrollTop = 0;
  }
  $('#dismiss').onclick = () => panel.close();
  panel.addEventListener('close', () => {
    refreshDialog = null;
    if (sharedLinkOpening) {
      sharedLinkOpening = false;
      if (/^#(menu-|portions)/.test(location.hash)) setHash(hashes[group]);
    }
    if (returnFocus?.isConnected && document.activeElement === document.body) returnFocus.focus({preventScroll:true});
  });
  let downOutside = false;
  function isOutside(e) {
    const b = panel.getBoundingClientRect();
    return e.target === panel && (e.clientX<b.left || e.clientY<b.top || e.clientX>b.right || e.clientY>b.bottom);
  }
  panel.onpointerdown = e => { downOutside = isOutside(e); };
  panel.onclick = e => { if (downOutside && isOutside(e)) panel.close(); };
  function stepper(title, value) {
    return `<div class="stepper">
      <button class="less" aria-label="Уменьшить количество — ${html(title)}">${icon('minus')}</button>
      <output>${value}</output>
      <button class="moreQty" aria-label="Увеличить количество — ${html(title)}">${icon('plus')}</button>
    </div>`;
  }
  function sizes(product, hints = false) {
    if (product.sizes.length === 1) return `<div class="mass">${weight(product.grams)} · 1 шт.</div>`;
    return `<div class="sizes" role="group" aria-label="Вес — ${html(product.name)}">${product.sizes.map(v =>
      `<button data-variant="${v.id}">${weight(v.grams)}${hints?`<small>${approx(v.price)}</small>`:''}</button>`
    ).join('')}</div>`;
  }
  function activeSize(parent, variant) {
    $$('[data-variant]',parent).forEach(b => b.setAttribute('aria-pressed',String(b.dataset.variant === variant.id)));
  }
  function syncCard(product,card) {
    const v = currentSize(product);
    const count = product.sizes.reduce((s,option) => s+(basket.get(option.id)||0),0);
    const full = (basket.get(v.id)||0) >= limit;
    activeSize(card,v);
    const badge = $('.inBag',card);
    badge.hidden = !count;
    $('span',badge).textContent = count;
    badge.setAttribute('aria-label',`${product.name} в корзине, ${count} шт. Открыть корзину`);
    const buy = $('.add',card);
    $('.price',buy).textContent = approx(v.price);
    buy.disabled = full;
    buy.setAttribute('aria-label', full ? 'Уже 99 шт. в корзине' : `В корзину — ${product.name}, ${weight(v.grams)}, примерно ${money(v.price)}`);
  }
  function buildCards() {
    for (const product of products) {
      const card = document.createElement('article');
      card.className = 'product';
      card.dataset.product = product.id;
      card.innerHTML = `<h3><button class="name" aria-haspopup="dialog">
        <span class="photo"><img loading="lazy" width="621" height="621" alt="" src="${imageFor(product)}"></span>
        <span>${html(product.name)}</span></button></h3>
        <button class="inBag" aria-haspopup="dialog" hidden>${icon('bag')}<span></span></button>
        ${sizes(product)}
        <button class="add"><span class="price"></span><span class="plus">${icon('plus')}</span></button>`;
      $('.name',card).onclick = () => detail(product);
      $('.add',card).onclick = () => add([{item:currentSize(product),n:1}]);
      $('.inBag',card).onclick = openCart;
      $$('[data-variant]',card).forEach(b => b.onclick = () => {
        preferred.set(product.id,b.dataset.variant);
        syncCard(product,card);
        motion($('.price',card),'in');
        announce(product.name+', '+weight(currentSize(product).grams)+', '+approx(currentSize(product).price));
      });
      cards.set(product,card);
      syncCard(product,card);
    }
    grid.replaceChildren(...cards.values());
  }
  function filter(category,animate = true) {
    group = category !== 'all' && !products.some(p => p.group === category) ? 'all' : category;
    $$('[data-filter]').forEach(b => {
      b.hidden = b.dataset.filter !== 'all' && !products.some(p => p.group === b.dataset.filter);
      b.setAttribute('aria-pressed',String(b.dataset.filter === group));
    });
    let shown = 0;
    for (const [product,card] of cards) {
      card.hidden = group !== 'all' && product.group !== group;
      if (!card.hidden) {
        if (animate) motion(card,'in');
        shown++;
      }
    }
    $('#catalogMessage').textContent = 'Показано позиций — '+shown;
    $('#calculate').hidden = !pies.length || !['all','pie'].includes(group);
    $('#calculateMore').hidden = !pies.length;
  }
  function feature(i, animate = true) {
    const items = pies.length ? pies : products;
    featuredIndex = (i+items.length)%items.length;
    const product = items[featuredIndex];
    const img = $('#heroImage');
    if (img.getAttribute('src') !== imageFor(product)) {
      img.onload = () => {
        if (!img.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        img.animate([{opacity:.58, scale:1.05},{opacity:1, scale:1}],{duration:390,easing:'ease-out'});
      };
      img.src = imageFor(product);
    }
    img.alt = product.alt+'. Иллюстрация.';
    $('#featuredTitle').textContent = product.short || product.name;
    $('#featuredPrice').textContent = product.sizes.map(v => approx(v.price)+' за '+weight(v.grams)).join('  ·  ');
    $('#featured').onclick = () => detail(product);
    $('.arrows').hidden = items.length < 2;
    if (animate) {
      motion($('#featured'),'in');
      motion($('.seal'),'turn');
    }
  }
  $('#prevPie').onclick = () => feature(featuredIndex-1);
  $('#nextPie').onclick = () => feature(featuredIndex+1);
  $('#showcase').onkeydown = e => {
    if (['ArrowLeft','ArrowRight'].includes(e.key)) {
      e.preventDefault();
      feature(featuredIndex + (e.key === 'ArrowLeft' ? -1 : 1));
    }
  };
  let swipe;
  $('#showcase').addEventListener('touchstart', e => {
    swipe = e.touches.length === 1 && !e.target.closest('button') ? e.touches[0] : null;
  },{passive:true});
  $('#showcase').addEventListener('touchend', e => {
    if (!swipe) return;
    const dx = e.changedTouches[0].clientX - swipe.clientX;
    const dy = e.changedTouches[0].clientY - swipe.clientY;
    if (Math.abs(dx)>50 && Math.abs(dx)>Math.abs(dy)*1.6) feature(featuredIndex+(dx>0?-1:1));
    swipe = null;
  },{passive:true});


  // Карточка и ссылка на выбранный размер. Личная корзина в URL не попадает.
  async function copyText(text, fallback) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch {
      const details = fallback.closest('details');
      if (details) details.open = true;
      fallback.hidden = false;
      fallback.value = text;
      fallback.focus();
      fallback.select();
      fallback.setSelectionRange(0,text.length);
      return false;
    }
  }
  function detail(product, chosen = currentSize(product)) {
    let n = 1, item = chosen;
    display('detail-modal',`
      <div class="detail-content">
        <img alt="${html(product.alt)}. Иллюстрация." class="detail" src="${imageFor(product)}">
        <div class="inner">
          <div class="detail-title"><h2 id="dialogTitle">${html(product.name)}</h2>
            <button class="circle" id="share" aria-label="Скопировать ссылку на эту выпечку" title="Скопировать ссылку">${icon('chain')}</button>
          </div>
          <p id="linkFeedback" role="status"></p>
          <input id="linkFallback" type="text" aria-label="Ссылка на выбранный размер" readonly hidden>
          <p class="description">${html(product.about)}</p>
          ${sizes(product,true)}
          <p class="portion-info"></p>
          <p class="note">Вес и цена примерные. Наличие, состав и сумму уточните в пекарне.</p>
        </div>
      </div>
      <div class="foot buttons">${stepper(product.name,1)}<button class="btn" id="addDetail"></button></div>`);
    const button = $('#addDetail');
    function sync() {
      const room = limit-(basket.get(item.id)||0);
      n = Math.max(1, Math.min(room,n));
      activeSize(body,item);
      $('output',body).textContent = n;
      $('.less',body).disabled = n <= 1;
      $('.moreQty',body).disabled = n >= room;
      button.disabled = !room;
      button.textContent = room ? 'В корзину · '+approx(item.price*n) : 'Уже 99 шт.';
      const servings = item.grams/250;
      const portion = product.group === 'pie' && Number.isInteger(servings)
        ? 'Около '+servings+' порц. по 250 г · ' : '';
      $('.portion-info').textContent = portion + approx(item.price*100/item.grams)+' за 100 г';
    }
    $('.less',body).onclick = () => { n--; sync(); };
    $('.moreQty',body).onclick = () => { n++; sync(); };
    $$('[data-variant]',body).forEach(b => b.onclick = () => {
      item = variants.get(b.dataset.variant);
      $('#linkFeedback').textContent = '';
      $('#linkFallback').hidden = true;
      sync();
      announce(weight(item.grams)+', '+approx(n*item.price));
    });
    button.onclick = () => {
      preferred.set(product.id,item.id);
      add([{item,n}]);
    };
    $('#share').onclick = async () => {
      const url = new URL(location.href);
      url.search = '';
      url.hash = 'menu-'+item.id;
      const feedback = $('#linkFeedback');
      const ok = await copyText(url.href,$('#linkFallback'));
      feedback.textContent = ok ? 'Ссылка на этот размер скопирована.' : 'Скопируйте выделенную ссылку.';
    };
    sync();
    refreshDialog = sync;
  }

  // Сколько взять. Корзина меняется только после явного добавления всего набора.
  function calculate() {
    if (!pies.length) return;
    let people = 4, grams = 250, plan;
    display('planner',`<div class="plan-body inner">
      <span class="eyebrow">Пирог на компанию</span>
      <h2 id="dialogTitle">Сколько взять?</h2>
      <div class="person-row"><strong>Человек за столом</strong>${stepper('число гостей',people)}</div>
      <div class="sizes meal" role="group" aria-label="Примерный вес на человека">
        <button data-portion="250">К ужину<small>по 250 г</small></button>
        <button data-portion="150">К чаю<small>по 150 г</small></button>
      </div>
      <label class="flavor">Начинка<select id="flavor">
        ${pies.map((p,i) => `<option value="${i}" ${i === featuredIndex ? 'selected':''}>${html(p.short || p.name)}</option>`).join('')}
      </select></label>
      <div class="recommendation">
        <img id="planImage" alt="" width="104" height="104">
        <div aria-live="polite" aria-atomic="true"><b id="planMass"></b><div id="planList"></div><p id="planPer"></p></div>
      </div>
      <p class="note" id="planHint"></p>
    </div><div class="foot"><button class="btn" id="addPlan"></button></div>`);
    const select = $('#flavor');
    function update() {
      const product = pies[Number(select.value)];
      const image = $('#planImage');
      if (image.getAttribute('src') !== imageFor(product)) {
        image.src = imageFor(product);
        motion(image,'in');
      }
      plan = Bakery.portions(product,people,grams);
      $('output',body).textContent = people;
      $('.less',body).disabled = people === 1;
      $('.moreQty',body).disabled = people === 16;
      $$('[data-portion]',body).forEach(b => b.setAttribute('aria-pressed',String(+b.dataset.portion === grams)));
      $('#planMass').textContent = weight(plan.grams)+' · '+approx(plan.rubles);
      $('#planList').textContent = plan.lines.map(({item,n}) => n+' × '+weight(item.grams)).join(' + ');
      $('#planPer').textContent = approx(Math.round(plan.rubles/people))+' на человека';
      const extra = plan.grams - plan.target;
      $('#planHint').textContent = (extra?'Нужно около '+weight(plan.target)+'. Округлили до целых пирогов с запасом '+weight(extra)+'. ':'')+
        'Цены и вес примерные. Размеры и наличие подтвердит пекарня.';
      const room = fits(plan.lines);
      $('#addPlan').textContent = room ? 'В корзину · '+approx(plan.rubles) : 'Не больше 99 шт. каждого размера';
      $('#addPlan').disabled = !room;
    }
    $('.less',body).onclick = () => { if (people>1) people--; update(); };
    $('.moreQty',body).onclick = () => { if (people<16) people++; update(); };
    $$('[data-portion]',body).forEach(b => b.onclick = () => { grams = Number(b.dataset.portion); update(); });
    select.onchange = update;
    $('#addPlan').onclick = () => {
      if (plan.lines.length === 1) {
        const item = plan.lines[0].item;
        preferred.set(item.product.id,item.id);
      }
      add(plan.lines,false);
      openCart();
    };
    update();
    refreshDialog = update;
  }
  $('#calculate').onclick = $('#calculateMore').onclick = calculate;

  function editItem(id, n, trigger) {
    const old = basket.get(id);
    if (n < 1) {
      lastRemoved = {id,n:old};
      basket.delete(id);
    } else {
      basket.set(id,Math.min(limit,n));
    }
    syncBag();
    openCart({focusId:id, trigger:n<1 ? 'undo' : trigger});
  }
  function cartItem({item,n}) {
    const p = item.product;
    const title = p.name+', '+weight(item.grams);
    return `<li class="cartItem" data-item="${item.id}">
      <img width="68" height="68" src="${imageFor(p)}" alt="">
      <div class="itemData">
        <div class="itemTitle"><b>${html(p.name)}</b><button class="remove" aria-label="Удалить из корзины — ${html(title)}">${icon('bin')}</button></div>
        <div class="itemCost">${weight(item.grams)} · ${approx(item.price)} за шт.</div>
        <div class="itemActions">${stepper(title,n)}<strong>${approx(n*item.price)}</strong></div>
      </div>
    </li>`;
  }
  function schedule() {
    return `<div class="schedule">
      <div class="pick-top"><h3>Когда заберёте?</h3><button class="link" id="clearTime">Сбросить</button></div>
      <div class="quick" role="group" aria-label="День самовывоза">
        <button id="today">Сегодня</button><button id="tomorrow">Завтра</button>
      </div>
      <div class="fields">
        <label>Дата<span class="dateField">
          <input id="day" type="date" value="${requestedDay}" aria-describedby="feedback timeNote">
          <span class="fieldFace" aria-hidden="true"><span id="dayLabel"></span>${icon('calendar')}</span>
        </span></label>
        <label>Время<span class="dateField">
          <input id="when" type="time" min="09:00" max="21:00" value="${requestedTime}" aria-describedby="feedback timeNote">
          <span class="fieldFace" aria-hidden="true"><span id="whenLabel"></span>${icon('clock')}</span>
        </span></label>
      </div>
      <p id="timeNote" class="note">С 9:00 до 21:00 по Кемерову. Можно оставить поля пустыми и договориться при звонке.</p>
      <p id="feedback" role="status"></p>
    </div>`;
  }
  function setupSchedule() {
    const day = $('#day'), time = $('#when'), copy = $('#copy'), memo = $('#memo');
    const feedback = $('#feedback'), c = $('#copyResult');
    function refresh() {
      if (!day.isConnected) return;
      const now = Bakery.localTime();
      const closed = now.time >= '21:00';
      day.min = closed ? Bakery.nextDay(now.day) : now.day;
      $('#today').disabled = closed;
      $('#today').setAttribute('aria-pressed',String(day.value === now.day));
      $('#tomorrow').setAttribute('aria-pressed',String(day.value === Bakery.nextDay(now.day)));
      $('#clearTime').hidden = !day.value && !time.value && !day.validity.badInput && !time.validity.badInput;
      requestedDay = day.value;
      requestedTime = time.value;
      $('#dayLabel').textContent = day.value ? day.value.split('-').reverse().join('.') : 'Выбрать';
      $('#whenLabel').textContent = time.value || 'Выбрать';
      const error = day.validity.badInput || time.validity.badInput ? 'Заполните поле целиком или сбросьте дату и время.'
        : Bakery.scheduleError(requestedDay,requestedTime,now);
      feedback.textContent = error;
      day.setAttribute('aria-invalid',String(!!error && (day.validity.badInput || !day.value || !!Bakery.scheduleError(day.value,'',now))));
      time.setAttribute('aria-invalid',String(!!error && day.getAttribute('aria-invalid') === 'false'));
      copy.disabled = !!error;
      $('#showMemo').hidden = !!error;
      memo.value = error ? '' : Bakery.memo(lines(),requestedDay,requestedTime);
    }
    for (const field of [day,time]) {
      field.addEventListener('click', e => {
        if (e.isTrusted && e.detail && field.showPicker) {
          try { field.showPicker(); } catch {}
        }
      });
    }
    day.oninput = day.onchange = time.oninput = time.onchange = () => { c.textContent = ''; refresh(); };
    $('#today').onclick = () => { day.value = Bakery.localTime().day; day.oninput(); };
    $('#tomorrow').onclick = () => { day.value = Bakery.nextDay(Bakery.localTime().day); day.oninput(); };
    $('#clearTime').onclick = () => { day.value = time.value = ''; day.oninput(); $('#day').focus({preventScroll:true}); };
    $('#showMemo').ontoggle = () => {
      refresh();
      if ($('#showMemo').open && $('#showMemo').contains(document.activeElement)) memo.scrollIntoView({block:'nearest'});
    };
    copy.onclick = async () => {
      refresh();
      if (!memo.value) return;
      const ok = await copyText(memo.value,memo);
      c.textContent = ok ? 'Список скопирован. Подтвердите заказ по телефону.' : 'Текст выделен. Скопируйте его вручную.';
    };
    refreshDialog = refresh;
    refresh();
  }
  function openCart({focusId,trigger} = {}) {
    const alreadyOpen = panel.open && panel.classList.contains('cart');
    const scroll = alreadyOpen ? $('.cartScroll').scrollTop : 0;
    const showMemo = alreadyOpen && $('#showMemo')?.open;
    const list = lines(), total = Bakery.sum(list);
    const removed = lastRemoved && variants.get(lastRemoved.id);
    const undo = removed ? `<div class="undo"><span>Убрали из корзины<br><b>${html(removed.product.name)}, ${weight(removed.grams)} × ${lastRemoved.n}</b></span><button class="link" id="undo">Вернуть</button></div>` : '';
    const browse = `<button class="link" id="browse">${total.count?'Добавить ещё':'К витрине'} ${icon('next')}</button>`;
    display('cart',`
      <div class="cartHeader"><h2 id="dialogTitle">Корзина</h2></div>
      <div class="cartScroll">
        ${total.count ? `<p class="intro">Это список для звонка. Заказ примет продавец по телефону.</p>
          ${undo}
          <ul class="bagList">${list.map(cartItem).join('')}</ul>
          ${browse}${schedule()}
          <details id="showMemo" ${showMemo?'open':''}><summary>Список для звонка</summary>
            <textarea readonly aria-label="Список для звонка" id="memo" rows="${Math.min(14,5+total.count*2)}"></textarea>
          </details>
        ` : `${undo}<div class="empty"><svg aria-hidden="true"><use href="#pie"/></svg>
          <h3>Пока пусто</h3><p>Выберите пирог или что-нибудь к чаю.</p>${browse}</div>`}
      </div>
      ${total.count?`<div class="foot checkout">
        <div class="total"><span>Примерно · ${weight(total.grams)}</span><strong>${money(total.rubles)}</strong></div>
        <p id="copyResult" role="status"></p>
        <div class="checkoutBtns">
          <a class="btn" href="tel:+79511688516" aria-label="Позвонить в пекарню по номеру +7 951 168-85-16">${icon('call')} +7 951 168-85-16</a>
          <button class="btn outline" id="copy" aria-label="Скопировать список">${icon('pages')} <span>Скопировать</span></button>
        </div>
      </div>`:''}`);
    if (total.count) {
      $$('.cartItem',body).forEach(row => {
        const id = row.dataset.item, n = basket.get(id);
        const less = $('.less',row), more = $('.moreQty',row);
        if (n === 1) less.setAttribute('aria-label','Убрать одну позицию — '+variants.get(id).product.name+', '+weight(variants.get(id).grams));
        less.onclick = () => editItem(id,n-1,'less');
        more.disabled = n >= limit;
        more.onclick = () => editItem(id,n+1,'moreQty');
        $('.remove',row).onclick = () => editItem(id,0,'undo');
      });
      setupSchedule();
    }
    if (removed) $('#undo').onclick = () => {
      const {id,n} = lastRemoved;
      lastRemoved = null;
      editItem(id, (basket.get(id)||0)+n, 'less');
    };
    $('#browse').onclick = () => {
      panel.close();
      goToCatalog(!total.count ? 'all' : group);
    };
    if (alreadyOpen) {
      $('.cartScroll').scrollTop = trigger === 'undo' ? 0 : scroll;
      const target = trigger === 'undo' ? $('#undo') : $(`[data-item="${focusId}"] .${trigger}`);
      if (target && !target.disabled) {
        target.focus({preventScroll:true});
        const bounds = $('.cartScroll').getBoundingClientRect(), rect = target.getBoundingClientRect();
        if (rect.top<bounds.top || rect.bottom>bounds.bottom) target.scrollIntoView({block:'nearest'});
      }
      announce(total.count ? `В корзине ${total.count} шт. на сумму около ${money(total.rubles)}` : 'В корзине пусто');
    }
  }
  $('#openBag').onclick = () => openCart();
  window.addEventListener('storage', e => {
    if (e.key !== bagKey && e.key !== null) return;
    basket = Bakery.restore(e.newValue,variants);
    lastRemoved = null;
    syncBag(false);
    if (panel.open && panel.classList.contains('cart')) openCart();
    else if (panel.open) refreshDialog?.();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && panel.open) refreshDialog?.(); });
  window.addEventListener('focus', () => { if (panel.open) refreshDialog?.(); });

  const hashes = {all:'catalog', pie:'pies', sweet:'sweet', daily:'daily'};
  function setHash(value) {
    if (location.hash === '#'+value) return;
    try { history.replaceState(null, '', '#'+value); } catch {}
  }
  function goToCatalog(category, changeHash = true, smooth = true) {
    filter(category, smooth);
    if (changeHash) setHash(hashes[group]);
    $('#catalog').scrollIntoView({behavior:smooth?'auto':'instant'});
    const active = $('.filters [aria-pressed="true"]');
    if (active) active.focus({preventScroll:true});
  }
  function route() {
    const hash = location.hash.slice(1);
    const category = Object.keys(hashes).find(k => hashes[k] === hash);
    if (category) goToCatalog(category,false,false);
    if (hash.startsWith('menu-')) {
      const option = variants.get(hash.slice(5));
      goToCatalog('all',false,false);
      if (option) {
        preferred.set(option.product.id,option.id);
        const card = cards.get(option.product);
        syncCard(option.product,card);
        $('.name',card).focus({preventScroll:true});
        card.scrollIntoView({block:'center',behavior:'instant'});
        sharedLinkOpening = true;
        detail(option.product,option);
      }
    }
    if (hash === 'portions' && pies.length) {
      goToCatalog('pie',false,false);
      sharedLinkOpening = true;
      calculate();
    }
  }
  $$('[data-filter]').forEach(b => b.onclick = () => {
    filter(b.dataset.filter);
    setHash(hashes[group]);
  });
  $$('#choose,#all,#backMenu,#nav a[href="#catalog"],.skip').forEach(a => a.onclick = e => {
    if (e.ctrlKey || e.shiftKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    goToCatalog(a.id === 'choose' ? 'pie' : 'all');
  });
  window.addEventListener('hashchange',route);
  buildCards();
  syncBag(false);
  filter('all',false);
  feature(0,false);
  document.documentElement.classList.add('ready');
  route();
})();
