'use strict';
const one = s => document.querySelector(s);
const panel = one('#panel'), body = one('#panelBody'), products = one('#products');
const basket = new Map();
const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Novokuznetsk'}).format(new Date());
let requestedDay = '', requestedTime = '', toastTimer;
try {
  const previous = JSON.parse(localStorage.getItem('sib-list-1') || '{}');
  for (const product of menu) {
    const n = previous[product.id];
    if (Number.isInteger(n) && n > 0 && n <= 99) basket.set(product.id,n);
  }
} catch {}
const productBy = id => menu.find(p=>p.id===id);
function updateCount(){
  const count = [...basket.values()].reduce((a,b)=>a+b,0);
  one('#count').textContent=count;
  one('#openBag').setAttribute('aria-label','Открыть корзину, товаров '+count);
  try {localStorage.setItem('sib-list-1',JSON.stringify(Object.fromEntries(basket)))} catch {}
}
function toast(text){
  clearTimeout(toastTimer);
  one('#status').textContent=text;
  one('#status').classList.add('on');
  toastTimer=setTimeout(()=>one('#status').classList.remove('on'),2200);
}
function put(id,n){
  const qty=Math.min((basket.get(id)||0)+n,99);
  if(qty<=0) basket.delete(id); else basket.set(id,qty);
  updateCount();
}
function price(item){
  return [item.grams ? item.grams+' г' : '', item.price ? item.price+' ₽' : ''].filter(Boolean).join(' · ');
}
function showProducts(group){
  document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===group)));
  products.replaceChildren();
  menu.filter(p=>group==='all'||group===p.group).forEach(p=>{
    const a=document.createElement('article');
    a.className='product';
    a.innerHTML='<div class="photo"><img loading="lazy" width="621" height="621" alt="" src="media/'+p.id+'.webp"></div>'+
      '<div class="row"><h3><button class="name">'+p.name+'</button></h3><button class="add" aria-label="В корзину — '+p.name+'">+</button></div>'+
      (price(p)?'<strong>'+price(p)+'</strong>':'');
    a.querySelector('.name').onclick=()=>detail(p);
    a.querySelector('.add').onclick=()=>{
      if(basket.get(p.id)===99) return toast('Уже 99 шт. в корзине');
      put(p.id,1);toast('В корзине · '+p.name+' × '+basket.get(p.id));
    };
    products.append(a);
  });
}
function toggleNav(on){
  one('#navToggle').setAttribute('aria-expanded',String(on));
  one('#nav').classList.toggle('show',on);
}
function display(html,cart=false){
  toggleNav(false);
  panel.classList.toggle('cart',cart);
  body.innerHTML=html;
  if(!panel.open) panel.showModal();
  panel.scrollTop=0;
}
function stepper(n){
  return '<div class="stepper"><button class="less" aria-label="Уменьшить количество">−</button><output>'+n+'</output><button class="moreQty" aria-label="Увеличить количество">+</button></div>';
}
function detail(p){
  let n=1;
  display('<img alt="" class="detail" src="media/'+p.id+'.webp"><div class="inner"><h2 id="dialogTitle">'+p.name+
    '</h2><p>'+p.about+'</p><strong>'+(price(p)||'Цена и вес по телефону')+'</strong><p class="note">Изображение для примера. Состав и наличие уточните до заказа.</p><div class="buttons">'+stepper(n)+'<button class="btn" id="addDetail">В корзину</button></div></div>');
  const left=99-(basket.get(p.id)||0);
  function sync(){
    one('output').textContent=n;
    one('.less').disabled=n===1; one('.moreQty').disabled=n>=left;
    if(!left) {one('#addDetail').textContent='Уже 99 шт.';one('#addDetail').disabled=true}
  }
  one('.less').onclick=()=>{if(n>1)n--;sync()};
  one('.moreQty').onclick=()=>{if(n<left)n++;sync()};
  one('#addDetail').onclick=()=>{put(p.id,n);panel.close();toast('Добавлено · '+p.name+' × '+n)};
  sync();
}
function listText(){
  const lines=['Здравствуйте! Можно заказать на самовывоз на Октябрьском, 9?'];
  for(const [id,n] of basket) lines.push(productBy(id).name+' — '+n+' шт.');
  if(requestedDay) lines.push('Желаемая дата — '+requestedDay.split('-').reverse().join('.'));
  if(requestedTime) lines.push('Желаемое время — '+requestedTime+' (Кемерово)');
  lines.push('Подскажите, пожалуйста, вес, стоимость и когда можно забрать.');
  return lines.join('\n');
}
function cart(){
  if(!basket.size) {
    requestedDay=requestedTime='';
    display('<div class="inner"><h2 id="dialogTitle">Корзина</h2><p>Пока пусто. Выберите пирог или что-нибудь к чаю.</p><button class="btn" id="browse">К витрине</button></div>',true);
  } else {
    const items=[...basket].map(([id,n])=>'<div class="cartItem" data-item="'+id+'"><img src="media/'+id+'.webp" alt=""><strong>'+productBy(id).name+'</strong>'+stepper(n)+'</div>').join('');
    const sum=[...basket].every(([id])=>productBy(id).price) ? '<p><b>Итого '+[...basket].reduce((t,[id,n])=>t+productBy(id).price*n,0)+' ₽</b></p>':'';
    display('<div class="inner"><h2 id="dialogTitle">Корзина</h2><p>Это список для звонка. Заказ и сумму подтвердит продавец по телефону.</p>'+items+sum+
      '<div class="fields"><label>Желаемая дата<input id="day" type="date" min="'+today()+'" value="'+requestedDay+'"></label><label>Время<input type="time" id="when" value="'+requestedTime+'"></label></div>'+
      '<p class="note">По кемеровскому времени. Можно оставить пустым и договориться при звонке.</p><div id="feedback" role="status"></div>'+
      '<a class="btn" href="tel:+79511688516"><svg class="line" aria-hidden="true"><use href="#call"/></svg>+7 951 168-85-16</a><button class="btn outline" id="copy">Скопировать список</button>'+
      '<button class="link" id="browse">Добавить ещё</button><details><summary>Текст для заказа</summary><textarea id="memo" aria-label="Список для заказа" readonly></textarea></details></div>',true);
    document.querySelectorAll('.cartItem').forEach(row=>{
      const id=row.dataset.item;
      const change=delta=>{
        const offset=panel.scrollTop;
        put(id,delta);cart();panel.scrollTop=offset;
        const next=one('[data-item="'+id+'"] '+(delta>0?'.moreQty':'.less'));
        if(next)next.focus({preventScroll:true});
      };
      const minus=row.querySelector('.less'), plus=row.querySelector('.moreQty');
      minus.setAttribute('aria-label',(basket.get(id)===1?'Убрать из корзины':'Уменьшить количество')+' — '+productBy(id).name);
      if(basket.get(id)===1)minus.textContent='×';
      plus.setAttribute('aria-label','Увеличить количество — '+productBy(id).name);
      plus.disabled=basket.get(id)===99;
      minus.onclick=()=>change(-1);plus.onclick=()=>change(1);
    });
    const day=one('#day'), when=one('#when'), fb=one('#feedback'), memo=one('#memo');
    const refresh=()=>{
      const now=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Novokuznetsk',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());
      const invalid=day.value<today()&&!!day.value||day.value===today()&&!!when.value&&when.value<=now||!day.validity.valid||!when.validity.valid;
      requestedDay=day.value;requestedTime=when.value;
      fb.textContent=invalid?'Выберите будущую дату и время или очистите поля.':'';
      one('#copy').disabled=invalid;
      memo.value=invalid?'':listText();
    };
    day.oninput=when.oninput=refresh;refresh();
    one('#copy').onclick=async()=>{
      refresh();if(!memo.value)return;
      try{await navigator.clipboard.writeText(memo.value);fb.textContent='Список скопирован. Позвоните для подтверждения.'}
      catch{memo.closest('details').open=true;memo.focus();memo.select();fb.textContent='Выделили текст ниже. Скопируйте его вручную.'}
    };
  }
  one('#browse').onclick=()=>{panel.close();one('#catalog').scrollIntoView()};
}
one('#dismiss').onclick=()=>panel.close();
panel.onclick=e=>{if(e.target===panel){const b=panel.getBoundingClientRect();if(e.clientX<b.left||e.clientY<b.top||e.clientX>b.right||e.clientY>b.bottom)panel.close()}};
one('#openBag').onclick=cart;
one('#navToggle').onclick=()=>toggleNav(!one('#nav').classList.contains('show'));
document.addEventListener('click',e=>{if(!e.target.closest('#navToggle'))toggleNav(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape')toggleNav(false)});
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>showProducts(b.dataset.filter));
one('#choose').onclick=()=>showProducts('pie');
one('#all').onclick=()=>showProducts('all');
one('#nav a').onclick=()=>showProducts('all');
updateCount();
showProducts('all');
