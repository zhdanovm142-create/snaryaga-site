import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { fileURLToPath } from 'node:url';
const { PRODUCTS } = await import(fileURLToPath(new URL('../../../src/data/products.ts',import.meta.url)));
const pack='Рюкзак «Тень-20»';
const cors={'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'content-type, accept'};
const dialog = (page,name=pack) => page.getByRole('dialog',{name:`Детали: ${name}`,exact:true});
const open = async (page,name=pack) => {
  await page.getByRole('button',{name:`Подробнее о ${name}`,exact:true}).first().click();
  await expect(dialog(page,name)).toBeVisible();
};
const inViewport = async (locator,page) => {
  // isVisible does not wait for a drawer's transform animation to finish.
  // Retry geometry, without clicking or scrolling the control into view.
  await expect.poll(async()=>{
    const box=await locator.boundingBox(); const size=page.viewportSize();
    return !!box&&box.x>=-1&&box.y>=-1&&box.x+box.width<=size.width+1&&box.y+box.height<=size.height+1;
  },{message:'Control stays inside the viewport after animation settles'}).toBe(true);
};

test.beforeEach(async ({page})=>{
  // No test may send a real lead or other state-changing network request.
  await page.route('**/*',route=>['GET','HEAD','OPTIONS'].includes(route.request().method())?route.continue():route.abort('blockedbyclient'));
  await page.goto('/');
  await expect(page.getByRole('button',{name:`Подробнее о ${pack}`,exact:true})).toBeVisible();
  const reject=page.getByRole('button',{name:'Отклонить',exact:true});
  await reject.waitFor({state:'visible',timeout:5000}).catch(()=>{});
  if(await reject.isVisible()) await reject.click();
  await page.evaluate(()=>document.fonts.ready);
});

test('header controls fit viewport without clipping',async({page})=>{
  const outside=await page.locator('#sn-nav').locator('a,button').evaluateAll(elements=>elements.filter(e=>{
    const b=e.getBoundingClientRect(); return b.width>0 && b.height>0 && (b.left < -1 || b.right > innerWidth+1 || b.bottom > innerHeight);
  }).map(e=>({label:e.getAttribute('aria-label')||e.textContent.trim(),rect:e.getBoundingClientRect().toJSON()})));
  expect(outside).toEqual([]);
});

test('all catalog products open with working main and alternate images',async({page})=>{
  for(const product of PRODUCTS){
    await open(page,product.name); const modal=dialog(page,product.name);
    await expect(modal.getByRole('heading',{name:product.name,exact:true})).toBeVisible();
    for(const view of ['Вид 1','Вид 2']){
      await modal.getByRole('button',{name:view,exact:true}).click();
      await expect.poll(()=>modal.locator('img').first().evaluate(img=>img.complete&&img.naturalWidth>0)).toBe(true);
    }
    await modal.getByRole('button',{name:'Закрыть',exact:true}).click();
    await expect(modal).toHaveCount(0);
  }
});

test('modal geometry stays constant around scroll threshold 400px',async({page},info)=>{
  await open(page);
  const samples=[];
  for(const position of [0,380,399,401,420,520,900,0]){
    const values=await dialog(page).evaluate(async(e,position)=>{
      const scroller=e.firstElementChild; scroller.scrollTo({top:position,behavior:'instant'});
      const frames=[];
      for(let i=0;i<12;i++){
        await new Promise(requestAnimationFrame);
        const grid=scroller.lastElementChild.firstElementChild;
        frames.push({scroll:scroller.scrollTop,width:grid.getBoundingClientRect().width,height:grid.getBoundingClientRect().height});
      }
      return frames;
    },position);
    samples.push(...values.map(v=>({requested:position,...v})));
  }
  await info.attach('scroll-geometry.json',{body:JSON.stringify(samples,null,2),contentType:'application/json'});
  const widths=samples.map(s=>s.width);
  expect(Math.max(...widths)-Math.min(...widths),'Scroll controls must not resize the product grid').toBeLessThanOrEqual(1);
  const stable=samples.filter(s=>s.requested===420).slice(-8).map(s=>s.width);
  expect(Math.max(...stable)-Math.min(...stable),'No repeated width oscillation after scrolling stops').toBeLessThanOrEqual(1);
});

test('close control remains reachable after scrolling details',async({page})=>{
  await open(page);
  await dialog(page).evaluate(e=>e.firstElementChild.scrollTo({top:800,behavior:'instant'}));
  await inViewport(dialog(page).getByRole('button',{name:'Закрыть',exact:true}),page);
});

test('selecting another product starts its details at the top',async({page})=>{
  await open(page);
  const next=dialog(page).getByRole('button',{name:/^Открыть Рюкзак/}).first();
  const nextName=(await next.getAttribute('aria-label')).replace(/^Открыть /,'');
  await next.click();
  const nextDialog=dialog(page,nextName);
  await expect(nextDialog).toBeVisible();
  await expect.poll(()=>nextDialog.evaluate(e=>e.firstElementChild.scrollTop)).toBeLessThanOrEqual(1);
  await inViewport(nextDialog.getByRole('heading',{name:nextName,exact:true}),page);
});

test('search filters products and can show an empty result',async({page})=>{
  const search=page.getByRole('searchbox',{name:'Поиск товаров',exact:true});
  await search.fill('Тень-20');
  await expect(page.locator('#products article')).toHaveCount(1);
  await expect(page.locator('#products article h3')).toHaveText(pack);
  await search.fill('несуществующий-аудит-963c0');
  await expect(page.locator('#products article')).toHaveCount(0);
  await search.clear();
  await expect(page.locator('#products article')).toHaveCount(PRODUCTS.length);
});

test('cart receives the selected product',async({page})=>{
  await page.getByRole('button',{name:`Добавить ${pack} в корзину`,exact:true}).click();
  await page.getByRole('button',{name:/^Корзина(?:,|$)/}).filter({visible:true}).first().click();
  const cart=page.getByRole('dialog',{name:'Корзина',exact:true});
  await inViewport(cart.getByRole('button',{name:'Закрыть',exact:true}),page);
  await expect(cart.getByText(pack,{exact:true})).toBeVisible();
});

test('category filter and sorting change the catalog',async({page})=>{
  const catalog=page.locator('#products');
  await catalog.getByRole('button',{name:'Костюмы «Бугор»',exact:true}).click();
  await expect(catalog.locator('article')).toHaveCount(4);
  await catalog.locator('#sort-select').selectOption('name');
  const names=await catalog.locator('article h3').allTextContents();
  expect(names).toEqual([...names].sort((a,b)=>a.localeCompare(b,'ru')));
});

test('favorite persists after reload',async({page})=>{
  const card=page.locator('#products article').filter({has:page.getByRole('heading',{name:pack,exact:true})});
  await card.getByRole('button',{name:'Добавить в избранное',exact:true}).click();
  await page.reload();
  await expect(card.getByRole('button',{name:'Убрать из избранного',exact:true})).toHaveAttribute('aria-pressed','true');
});

test('suit order requires a size and preserves it in the request',async({page})=>{
  const name='Костюм «Малый Бугор»';
  await open(page,name); const modal=dialog(page,name);
  await expect(modal.getByRole('button',{name:'Заказать',exact:true})).toBeDisabled();
  await modal.getByRole('radio',{name:'L',exact:true}).click();
  await modal.getByRole('button',{name:'Заказать · L',exact:true}).click();
  await expect(page.getByRole('dialog',{name:`Запрос на ${name} (размер L)`,exact:true})).toBeVisible();
});

test('landscape keeps the request controls inside the viewport',async({page})=>{
  await page.setViewportSize({width:844,height:390});
  await open(page);await dialog(page).getByRole('button',{name:'Заказать',exact:true}).click();
  const order=page.getByRole('dialog',{name:`Запрос на ${pack}`,exact:true});
  await inViewport(order.getByRole('button',{name:'Закрыть',exact:true}),page);
  await inViewport(order.locator('button[type="submit"]'),page);
});

test('modal contains keyboard focus and Escape closes it',async({page})=>{
  await open(page);
  await expect.poll(()=>dialog(page).evaluate(e=>e.contains(document.activeElement))).toBe(true);
  for(let i=0;i<15;i++){
    await page.keyboard.press('Tab');
    expect(await dialog(page).evaluate(e=>e.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape'); await expect(dialog(page)).toHaveCount(0);
});

test('home and product dialog have no serious or critical accessibility violations',async({page},info)=>{
  for(const state of ['home','product']){
    if(state==='product') await open(page);
    const results=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
    await info.attach(`axe-${state}.json`,{body:JSON.stringify(results,null,2),contentType:'application/json'});
    expect.soft(results.violations.filter(v=>['serious','critical'].includes(v.impact)),state).toEqual([]);
  }
});

test('order form handles a mocked provider failure without a false success',async({page})=>{
  let calls=0;
  await page.route('https://formsubmit.co/**',async route=>{
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
    calls++; await route.fulfill({status:500,headers:cors,contentType:'application/json',body:JSON.stringify({success:false})});
  });
  await open(page); await dialog(page).getByRole('button',{name:'Заказать',exact:true}).click();
  const order=page.getByRole('dialog',{name:`Запрос на ${pack}`,exact:true});
  await expect(order).toBeVisible();
  await order.locator('input').nth(0).fill('Тест аудита');
  await order.locator('input').nth(1).fill('audit@example.invalid');
  await order.locator('button[type="submit"]').click();
  await expect(order.getByText(/Не удалось отправить/)).toBeVisible();
  expect(calls).toBe(1); await expect(order).toBeVisible();
});

test('order form handles a mocked success and sends the selected product',async({page})=>{
  let body=null;
  await page.route('https://formsubmit.co/**',async route=>{
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
    body=route.request().postDataJSON();
    await route.fulfill({status:200,headers:cors,contentType:'application/json',body:JSON.stringify({success:true})});
  });
  await open(page); await dialog(page).getByRole('button',{name:'Заказать',exact:true}).click();
  const order=page.getByRole('dialog',{name:`Запрос на ${pack}`,exact:true});
  await order.locator('input').nth(0).fill('Тест аудита');
  await order.locator('input').nth(1).fill('audit@example.invalid');
  await order.locator('button[type="submit"]').click();
  await expect(order).toHaveCount(0); expect(body?.product).toBe(pack);
});

test('contact form rejects invalid data without sending it',async({page})=>{
  const contact=page.locator('#contact');
  await contact.getByRole('button',{name:'Отправить заявку',exact:true}).click();
  await expect(contact.getByText('Введите корректный номер телефона',{exact:true})).toBeVisible();
});

test('contact form sends the chosen category to a mocked provider',async({page})=>{
  let body=null;
  await page.route('https://formsubmit.co/**',async route=>{
    if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
    body=route.request().postDataJSON();
    await route.fulfill({status:200,headers:cors,contentType:'application/json',body:JSON.stringify({success:true})});
  });
  const contact=page.locator('#contact');
  await contact.locator('input').nth(0).fill('Тест аудита');
  await contact.locator('input').nth(1).fill('79990000000');
  await contact.getByRole('combobox').selectOption({label:'Чулки ИК'});
  await contact.getByRole('button',{name:'Отправить заявку',exact:true}).click();
  await expect(contact.locator('input').nth(0)).toHaveValue('');
  expect(body?.product).toBe('Чулки ИК');
});

test('capture catalog and contact evidence; screenshots are not approved baselines',async({page},info)=>{
  await page.getByRole('searchbox',{name:'Поиск товаров',exact:true}).scrollIntoViewIfNeeded();
  await info.attach('catalog.png',{body:await page.screenshot(),contentType:'image/png'});
  await page.goto('/contact/');
  await expect(page.getByRole('heading',{level:1})).toBeVisible();
  await info.attach('contact.png',{body:await page.screenshot(),contentType:'image/png'});
});
