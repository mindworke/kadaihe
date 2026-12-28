const assert = require('node:assert/strict');
const {mkdir,readFile} = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const {chromium} = require('playwright');
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.jpg':'image/jpeg','.png':'image/png'};
const testPhoto = '/photos/01234567-89ab-4cde-8012-3456789abcde.jpg';
let webAssetPaths;
const server = http.createServer(async (request, response) => {
  const file = request.url === '/' ? '/index.html'
    : request.url === testPhoto ? '/sample1.jpg' : request.url;
  try {
    // Android only serves explicitly allowed assets to the WebView.
    if (request.url !== testPhoto && !webAssetPaths.test(file.slice(1))) {
      response.writeHead(404, {'content-type':'text/plain','x-content-type-options':'nosniff'});
      response.end();
      return;
    }
    const data = await readFile(path.join(__dirname,'app/assets',file));
    response.writeHead(200, {'content-type':mime[path.extname(file)],'x-content-type-options':'nosniff'});
    response.end(data);
  } catch { response.writeHead(404); response.end(); }
});
(async () => {
  const activity = await readFile(path.join(__dirname,'app/java/cn/kadai/box/MainActivity.java'),'utf8');
  const javaAllowList = activity.match(/asset\.matches\(("(?:[^"\\]|\\.)*")\)/)?.[1];
  assert.ok(javaAllowList,'WebView asset access rules must be included in the browser test');
  webAssetPaths = new RegExp('^(?:' + JSON.parse(javaAllowList) + ')$');
  await mkdir(path.join(__dirname,'build'),{recursive:true});
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
  try {
    const page = await browser.newPage({viewport:{width:414,height:876},deviceScaleFactor:1,isMobile:true,hasTouch:true});
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror',error => errors.push(error.message));
    const action = (name,selector='') => page.locator('button[data-action="' + name + '"]' + selector).first().click();
    const modal = (name) => page.locator('[data-modal-field="' + name + '"]');
    const field = (name) => page.locator('[data-field="' + name + '"]');
    const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('kadaihe')));
    const tab = (name) => action('tab','[data-page="' + name + '"]');
    const pickGroup = (name,option) => action(name,'[data-value="' + option + '"]');
    const loanAmounts = () => page.locator('.loan-metrics strong').allTextContents();
    const assertFinance = async (total,average,breakdown) => {
      assert.equal(await page.locator('.stat-total strong').innerText(),total);
      assert.equal(await page.locator('.stat-total small').innerText(),'（单张均价：' + average + '）');
      assert.equal(await page.locator('.purchase-summary h2').innerText(),'购买总结');
      assert.deepEqual(await page.locator('.purchase-summary .info-row > span').allTextContents(),
        ['购买价格','借入价','借出回血','已售回血']);
      assert.deepEqual(await page.locator('.purchase-summary .info-row strong').allTextContents(),breakdown);
    };
    await page.goto('http://127.0.0.1:' + server.address().port);
    assert.deepEqual(errors,[],'WebView startup failed');
    assert.match(await page.locator('.empty').innerText(),/收藏库还是空的/);
    assert.deepEqual(await page.locator('.tabbar button span').allTextContents(),['收藏库','统计','心愿单','流转收藏库']);
    await action('demo');
    assert.equal(await page.locator('.cover-tile').count(),4);
    const coverRows = await page.locator('.cover-tile').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().top));
    assert.equal(coverRows[0],coverRows[1]);
    assert.equal(coverRows[1],coverRows[2]);
    assert.ok(coverRows[3] > coverRows[2]);
    assert.match(await page.locator('.metrics').innerText(),/¥820\.50/);
    assert.equal(await page.locator('.cover-tile').first().evaluate(tile => getComputedStyle(tile).backgroundColor),'rgb(255, 255, 255)');
    assert.equal(await page.locator('.cover-top .art').first().evaluate(art => getComputedStyle(art).backgroundColor),'rgb(255, 255, 255)');
    assert.equal(await page.locator('.platform-tag').count(),1);
    await page.screenshot({path:'build/ui-library.png'});
    await action('filter');
    for (const [key,value] of Object.entries({platform:'ns2',region:'国',condition:'裸卡',location:'客厅 A 盒',progress:'playing'})) {
      await modal(key).selectOption(value);
    }
    await action('apply-filter');
    assert.equal(await page.locator('.cover-tile').count(),1);
    assert.match(await page.locator('.cover-tile').innerText(),/山海旅人/);
    assert.equal(await page.locator('.cover-tile .condition').evaluate(tag => getComputedStyle(tag).backgroundColor),
      'rgba(46, 41, 37, 0.93)');
    await action('filter');
    await action('clear-filter');
    assert.equal(await page.locator('.cover-tile').count(),4);
    const shellRequest = page.waitForResponse(response => new URL(response.url()).pathname === '/cartridge-shells.png');
    await action('detail','[data-id="sample-item-1"]');
    assert.match(await page.locator('.hero').innerText(),/雾岛物语/);
    const shellResponse = await shellRequest;
    assert.equal(shellResponse.status(),200);
    assert.equal(shellResponse.headers()['content-type'],'image/png');
    const shell = page.locator('.standing-card');
    assert.equal(await shell.evaluate(card => getComputedStyle(card).backgroundPositionX),'6.33%');
    assert.equal(await shell.locator('.standing-card-code').innerText(),'LA-H-XXXXX-JPN');
    assert.deepEqual(await page.evaluate(() => [
      {name:'马里奥赛车 8 豪华版',platform:'ns1',region:'日'},
      {name:'马里奥赛车 世界',platform:'ns2',region:'日'},
      {name:'马里奥赛车 世界',platform:'ns2',region:'美'},
      {name:'马里奥赛车 8 豪华版 DLC 同捆',platform:'ns1',region:'日'},
      {name:'示例游戏',platform:'ns1',region:'港'}
    ].map(cartridgeStickerCode)),[
      'LA-H-AABPA-JPN','LB-AAAAA-JPN-0','LB-XXXXX-USA-0','LA-H-XXXXX-JPN','LA-H-XXXXX-XXX'
    ]);
    assert.ok(await shell.locator('img').evaluate(cover => cover.decode().then(() => {
      const style = getComputedStyle(cover);
      const label = getComputedStyle(cover.parentElement);
      const shellHeight = parseFloat(getComputedStyle(cover.parentElement.parentElement).height);
      return style.objectFit === 'cover' && style.objectPosition === '50% 50%' && style.width === label.width &&
        parseFloat(label.top) / shellHeight > 0.27 && parseFloat(label.bottom) / shellHeight > 0.25;
    })));
    await page.screenshot({path:'build/ui-detail.png'});
    await action('back');
    const paddedPhoto = '01234567-89ab-4cde-8012-3456789abcd0.jpg';
    const paddedImage = await page.evaluate(() => {
      const canvas = Object.assign(document.createElement('canvas'),{width:400,height:300});
      const context = canvas.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0,0,400,300);
      context.fillStyle = '#406c9c';
      context.fillRect(120,0,164,300);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await page.route('**/photos/' + paddedPhoto,route =>
      route.fulfill({contentType:'image/png',body:Buffer.from(paddedImage,'base64')}));
    for (const coverSource of ['/covers/switch2/test.png',undefined]) {
      await page.evaluate(({cover,coverSource}) => Object.assign(state.items.find(item => item.id === 'sample-item-4'),
        {cover,coverSource}),{cover:paddedPhoto,coverSource});
      await action('detail','[data-id="sample-item-4"]');
      assert.equal(await shell.evaluate(card => getComputedStyle(card).backgroundPositionX),'93.55%');
      assert.equal(await shell.locator('.standing-card-code').innerText(),'LB-XXXXX-CHN-0');
      await page.waitForFunction(() => document.querySelector('.standing-card-label img').style.getPropertyValue('--sticker-width'));
      const crop = await shell.locator('img').evaluate(cover => {
        const style = getComputedStyle(cover);
        const width = parseFloat(style.width);
        const left = -parseFloat(style.left) / width;
        const right = left + parseFloat(getComputedStyle(cover.parentElement).width) / width;
        return {left,right,vertical:style.objectPosition};
      });
      assert.ok(crop.left >= 0.30 && crop.left < 0.32 && crop.right > 0.69 && crop.right <= 0.71);
      assert.equal(crop.vertical,'50% 50%');
      await action('toggle-detail-cover');
      assert.equal(await page.locator('#full-cover').getAttribute('aria-hidden'),'false');
      assert.ok((await page.locator('#full-cover img').getAttribute('src')).endsWith(paddedPhoto));
      await action('toggle-detail-cover');
      await action('back');
    }
    const firstGenPhoto = '01234567-89ab-4cde-8012-3456789abcd1.jpg';
    const firstGenImage = await page.evaluate(() => {
      const canvas = Object.assign(document.createElement('canvas'),{width:400,height:300});
      const context = canvas.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0,0,400,300);
      context.fillStyle = '#406c9c';
      context.fillRect(100,0,190,300);
      context.fillStyle = '#d5d5d5';
      context.fillRect(290,0,10,300);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await page.route('**/photos/' + firstGenPhoto,route =>
      route.fulfill({contentType:'image/png',body:Buffer.from(firstGenImage,'base64')}));
    for (const coverSource of ['/covers/switch/test.png',undefined]) {
      await page.evaluate(({cover,coverSource}) => Object.assign(state.items.find(item => item.id === 'sample-item-1'),
        {cover,coverSource}),{cover:firstGenPhoto,coverSource});
      await action('detail','[data-id="sample-item-1"]');
      await page.waitForFunction(() => document.querySelector('.standing-card-label img').style.getPropertyValue('--sticker-width'));
      const right = await shell.locator('img').evaluate(cover => {
        const style = getComputedStyle(cover);
        return (parseFloat(getComputedStyle(cover.parentElement).width) - parseFloat(style.left)) / parseFloat(style.width);
      });
      assert.ok(right > 0.71 && right <= 0.725,'Switch sticker crop should exclude the light box edge, got ' + right);
      await action('back');
    }
    await page.evaluate(() => Object.assign(state.items.find(item => item.id === 'sample-item-1'),
      {cover:'sample1',coverSource:undefined}));
    for (const coverSource of ['/covers/switch2/test.png',undefined]) {
      await page.evaluate(({cover,coverSource}) => Object.assign(state.items.find(item => item.id === 'sample-item-4'),
        {cover,coverSource,condition:'数字版'}),{cover:paddedPhoto,coverSource});
      await action('detail','[data-id="sample-item-4"]');
      assert.equal(await shell.count(),0);
      assert.equal(await page.locator('.digital-edition').innerText(),'数字版');
      const artwork = page.locator('.digital-artwork img');
      await page.waitForFunction(() => document.querySelector('.digital-artwork img')?.style.getPropertyValue('--digital-cover-width'));
      const crop = await artwork.evaluate(cover => {
        const style = getComputedStyle(cover);
        const width = parseFloat(style.width), height = parseFloat(style.height);
        return {
          left: -parseFloat(style.left) / width,
          right: (cover.parentElement.clientWidth - parseFloat(style.left)) / width,
          top: -parseFloat(style.top) / height,
        };
      });
      assert.ok(crop.left >= 0.30 && crop.right <= 0.71,'Artwork should fill the slot without white side margins');
      if (coverSource) assert.ok(crop.top >= 0.15,'The Switch 2 library crop should remove the packaging masthead');
      await action('toggle-detail-cover');
      assert.equal(await page.locator('#full-cover').getAttribute('aria-hidden'),'false');
      assert.ok((await page.locator('#full-cover img').getAttribute('src')).endsWith(paddedPhoto));
      await action('toggle-detail-cover');
      await action('back');
    }
    await page.evaluate(() => Object.assign(state.items.find(item => item.id === 'sample-item-4'),{condition:'裸卡'}));
    await tab('stats');
    assert.match(await page.locator('.stats-content').innerText(),/每月购入/);
    assert.doesNotMatch(await page.locator('.stats-content').innerText(),/每年购入/);
    const monthLabels = await page.locator('.monthly-chart > div').evaluateAll(nodes => nodes.map(node => node.dataset.month));
    assert.deepEqual(monthLabels,[...monthLabels].sort());
    const recent = monthLabels.slice(-12).map(label => {
      const [year, month] = label.split('-').map(Number);
      return year * 12 + month;
    });
    assert.equal(recent.length,12);
    assert.ok(recent.every((month,index) => month === recent[0] + index));
    const monthCounts = await page.locator('.monthly-chart .column').allTextContents();
    assert.equal(monthCounts.reduce((sum, count) => sum + Number(count),0),4);
    assert.ok(monthCounts.includes('0'));
    await assertFinance('¥820.50','200元',['¥800','¥35.50','¥15','¥0']);
    assert.match(await page.locator('.series-row').first().innerText(),/NS 1 · NS2 1/);
    await page.screenshot({path:'build/ui-stats.png'});
    await tab('flow');
    assert.match(await page.locator('.loan-card').first().innerText(),/逾期 3 天/);
    assert.deepEqual(await page.locator('.loan-metrics span').allTextContents(),['借出回血','租金收入','运费']);
    assert.deepEqual(await loanAmounts(),['¥15','¥15','¥0']);
    assert.match(await page.locator('.loan-card').first().innerText(),/租金 ¥15/);
    assert.equal(await page.locator('.wish-card').count(),0);
    assert.deepEqual(await page.locator('.segments button').allTextContents(),['借入','借出','预售','已售']);
    await page.screenshot({path:'build/ui-flow.png'});
    await pickGroup('flow-mode','in');
    assert.match(await page.locator('.loan-card').innerText(),/月光咖啡馆.*借自 小林.*租金 ¥35\.50/s);
    assert.deepEqual(await page.locator('.loan-metrics span').allTextContents(),['借入花费','租金支出','运费']);
    assert.deepEqual(await loanAmounts(),['¥35.50','¥35.50','¥0']);
    await tab('wishes');
    assert.match(await page.locator('.wish-prices').innerText(),/¥30/);
    await page.screenshot({path:'build/ui-wishes.png'});
    await action('demo-off');
    await action('add');
    await action('scan');
    await modal('code').fill('1234567890123');
    await action('save-barcode');
    await field('name').fill('旷野');
    await action('select-title');
    await pickGroup('set-region','日');
    await field('priceText').fill('299.90');
    await field('location').fill('客厅 A 盒');
    await page.screenshot({path:'build/ui-entry.png'});
    await action('show-more');
    await pickGroup('set-condition','数字版');
    await action('save-item');
    const first = (await stored()).items[0];
    assert.equal(first.name,'塞尔达传说 旷野之息');
    assert.equal(first.price,29990);
    assert.equal(first.barcode,'1234567890123');
    assert.equal(first.condition,'数字版');
    assert.equal(await page.locator('.digital-edition').innerText(),'数字版');
    assert.equal(await shell.count(),0);
    assert.equal(await page.locator('.digital-artwork').count(),0,'Missing cover should leave only the digital title and tag');
    assert.equal(await page.evaluate(() => parseCollectionCsv(makeCollectionCsv(state)).cards[0].condition),'数字版');
    await action('back');
    await action('filter');
    await modal('condition').selectOption('数字版');
    await action('apply-filter');
    const digitalTag = page.locator('.cover-tile .condition');
    assert.equal(await digitalTag.innerText(),'数字版');
    const digitalColors = await digitalTag.evaluate(tag => {
      const {backgroundColor,color} = getComputedStyle(tag);
      return {backgroundColor,color};
    });
    assert.deepEqual(digitalColors,{backgroundColor:'rgb(24, 54, 93)',color:'rgb(255, 255, 255)'});
    await action('filter');
    await action('clear-filter');
    await action('detail');
    await action('edit');
    assert.equal(await page.locator('[data-action="set-condition"][data-value="数字版"]').getAttribute('aria-pressed'),'true');
    await pickGroup('set-condition','盒卡齐全');
    await action('save-item');
    await action('progress');
    await modal('progress').fill('65');
    await action('save-progress');
    assert.equal((await stored()).items[0].progress,65);
    await action('loan');
    assert.equal(await modal('feeRate').inputValue(),'0.6');
    await modal('person').fill('阿哲');
    await modal('rent').fill('20.25');
    await modal('shipping').fill('5.25');
    await action('save-loan');
    assert.equal((await stored()).loans.length,1);
    assert.equal((await stored()).loans[0].rent,2025);
    assert.equal((await stored()).loans[0].shipping,525);
    await action('back');
    await tab('flow');
    assert.match(await page.locator('.loan-card').first().innerText(),/剩余 7 天/);
    const outgoingDue = await page.evaluate(() => {
      const date = new Date();
      date.setDate(date.getDate() + 9);
      return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
    });
    await action('edit-loan');
    await modal('due').fill(outgoingDue);
    await modal('person').fill('小周');
    assert.equal(await modal('shipping').inputValue(),'5.25');
    await modal('shipping').fill('6.25');
    await action('save-loan');
    assert.equal((await stored()).loans[0].due,outgoingDue);
    assert.equal((await stored()).loans[0].shipping,625);
    assert.match(await page.locator('.loan-card').first().innerText(),/小周.*剩余 9 天/s);
    assert.deepEqual(await loanAmounts(),['¥13.88','¥20.25','¥6.25']);
    await page.screenshot({path:'build/ui-flow-lending.png'});
    await action('toggle-reminder');
    assert.equal((await stored()).reminders,true);
    await action('return');
    await action('save-return');
    assert.match((await stored()).loans[0].returned,/^\d{4}-\d\d-\d\d$/);
    assert.deepEqual(await loanAmounts(),['¥13.88','¥20.25','¥6.25']);
    assert.equal(await page.locator('.loan-summary-note').textContent(),'含已归还记录');
    await action('history');
    assert.match(await page.locator('.sheet').innerText(),/塞尔达传说 旷野之息.*租金 ¥20\.25/s);
    await action('close-modal');
    await tab('stats');
    await assertFinance('¥286.02','299.90元',['¥299.90','¥0','¥13.88','¥0']);
    await tab('flow');
    await pickGroup('flow-mode','in');
    await action('borrow');
    await modal('game').fill('卡丁车');
    await action('select-modal-title','[data-platform="ns2"]');
    assert.equal(await modal('game').inputValue(),'马里奥赛车 世界');
    assert.equal(await modal('platform').inputValue(),'ns2');
    await modal('person').fill('小周');
    await modal('rent').fill('37.555');
    await action('save-loan');
    assert.match(await page.locator('#toast').innerText(),/请输入正确的租金/);
    assert.equal((await stored()).loans.length,1);
    await modal('rent').fill('37.55');
    await modal('shipping').fill('8.455');
    await action('save-loan');
    assert.match(await page.locator('#toast').innerText(),/请输入正确的运费/);
    await modal('shipping').fill('8.45');
    const futureBorrow = await page.evaluate(() => ({start:today(10), earlyDue:today(9)}));
    await modal('start').fill(futureBorrow.start);
    await modal('due').fill(futureBorrow.earlyDue);
    await action('save-loan');
    assert.match(await page.locator('#toast').innerText(),/应还日期应在借用日期当天或之后/);
    assert.equal((await stored()).loans.length,1);
    await modal('due').fill(futureBorrow.start);
    await action('save-loan');
    assert.match(await page.locator('.loan-card').innerText(),/借自 小周 · Switch 2.*待借入.*租金 ¥37\.55/s);
    assert.equal(await page.locator('.loan-card [data-action="return"]').count(),0);
    const incoming = (await stored()).loans.find(loan => loan.direction === 'in');
    assert.equal(incoming.start,futureBorrow.start);
    assert.equal(incoming.due,futureBorrow.start);
    assert.equal(incoming.itemId,undefined);
    assert.equal(incoming.rent,3755);
    assert.equal(incoming.shipping,845);
    assert.equal((await stored()).items.length,1);
    await action('loan-contacts');
    await page.locator('.sheet [data-action="person-loans"]').click();
    assert.match(await page.locator('.sheet').innerText(),/小周的借还记录.*借入 · 1.*马里奥赛车 世界.*借出 · 1.*塞尔达传说/s);
    await action('close-modal');
    await action('close-modal');
    await tab('stats');
    await assertFinance('¥332.02','299.90元',['¥299.90','¥46','¥13.88','¥0']);
    await tab('flow');
    await action('edit-rent');
    assert.equal(await modal('rent').inputValue(),'37.55');
    await modal('rent').fill('30.50');
    await action('save-rent');
    assert.match(await page.locator('.loan-card').innerText(),/租金 ¥30\.50/);
    const edits = await page.evaluate(() => {
      function day(offset) {
        const date = new Date();
        date.setDate(date.getDate() + offset);
        return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
      }
      return {start:day(-3),due:day(8),returned:day(-1)};
    });
    await action('edit-borrow');
    await modal('start').fill(edits.start);
    await modal('due').fill(edits.due);
    await modal('person').fill('小王');
    assert.equal(await modal('shipping').inputValue(),'8.45');
    await modal('shipping').fill('10');
    await action('save-loan');
    const edited = (await stored()).loans.find(loan => loan.id === incoming.id);
    assert.equal((await stored()).loans.length,2);
    assert.equal(edited.person,'小王');
    assert.equal(edited.start,edits.start);
    assert.equal(edited.due,edits.due);
    assert.match(await page.locator('.loan-card').innerText(),new RegExp('应还 ' + edits.due));
    assert.deepEqual(await loanAmounts(),['¥40.50','¥30.50','¥10']);
    await page.screenshot({path:'build/ui-flow-borrowing.png'});
    await action('return');
    await action('save-return');
    await action('history');
    assert.match(await page.locator('.sheet').innerText(),/已归还对方.*租金 ¥30\.50/s);
    assert.doesNotMatch(await page.locator('.sheet').innerText(),/塞尔达/);
    await action('edit-borrow');
    await modal('returned').fill(edits.returned);
    await action('save-loan');
    assert.equal((await stored()).loans.find(loan => loan.id === incoming.id).returned,edits.returned);
    assert.match(await page.locator('.sheet').innerText(),/借入归还历史/);
    await action('edit-rent');
    await modal('rent').fill('45.55');
    await action('save-rent');
    assert.match(await page.locator('.sheet').innerText(),/借入归还历史.*租金 ¥45\.55/s);
    await action('close-modal');
    assert.deepEqual(await loanAmounts(),['¥55.55','¥45.55','¥10']);
    await tab('stats');
    await assertFinance('¥341.57','299.90元',['¥299.90','¥55.55','¥13.88','¥0']);
    await tab('wishes');
    assert.equal(await page.locator('.wish-total strong').innerText(),'¥0');
    await action('add-wish');
    await modal('target').fill('180');
    await modal('name').fill('双人');
    await action('select-modal-title','[data-name="双人成行"]');
    assert.equal(await modal('name').inputValue(),'双人成行');
    assert.equal(await modal('target').inputValue(),'180');
    await modal('reference').fill('220');
    await action('save-wish');
    assert.match(await page.locator('.wish-prices').innerText(),/¥40/);
    assert.equal(await page.locator('.wish-total strong').innerText(),'¥180');
    await action('edit-wish');
    await modal('target').fill('181.25');
    await modal('reference').fill('170');
    await action('save-wish');
    assert.match(await page.locator('.wish-prices').innerText(),/已达目标/);
    assert.equal(await page.locator('.wish-total strong').innerText(),'¥181.25');
    await action('buy-wish');
    assert.equal(await field('name').inputValue(),'双人成行');
    assert.equal(await field('priceText').inputValue(),'170');
    await action('back');
    assert.equal((await stored()).wishes.length,1);
    await action('buy-wish');
    await field('priceText').fill('165');
    await action('save-item');
    assert.equal((await stored()).wishes.length,0);
    assert.equal((await stored()).items.find(item => item.name === '双人成行').price,16500);
    await action('move-to-wish');
    assert.equal(await modal('target').inputValue(),'165');
    await action('save-wish');
    assert.equal((await stored()).items.find(item => item.name === '双人成行').status,'wished');
    assert.equal((await stored()).wishes[0].name,'双人成行');
    assert.equal(await page.locator('.wish-total strong').innerText(),'¥165');
    await tab('library');
    await action('add');
    await action('scan');
    await modal('code').fill('1234567890123');
    await action('save-barcode');
    assert.equal(await field('name').inputValue(),'塞尔达传说 旷野之息');
    assert.equal(await field('priceText').inputValue(),'');
    await action('back');
    await action('filter');
    await modal('region').selectOption('港');
    await action('apply-filter');
    assert.match(await page.locator('.empty').innerText(),/没找到卡带/);
    await action('filter');
    await modal('region').selectOption('日');
    await action('apply-filter');
    await action('detail');
    await action('sell');
    assert.equal(await modal('saleFeeRate').inputValue(),'0.6');
    await modal('priceText').fill('250');
    await action('save-sell');
    assert.equal((await stored()).items[0].status,'sold');
    await action('back');
    await tab('stats');
    await assertFinance('¥258.07','—',['¥464.90','¥55.55','¥13.88','¥248.50']);
    const saleMonthCounts = await page.locator('.monthly-chart .column').allTextContents();
    assert.equal(saleMonthCounts.reduce((sum,count) => sum + Number(count),0),2);
    await tab('flow');
    await pickGroup('flow-mode','sold');
    await action('detail');
    await action('sell');
    assert.equal(await modal('saleFeeRate').inputValue(),'0.6');
    await modal('priceText').fill('100');
    await modal('saleShipping').fill('5');
    await modal('saleFeeRate').fill('100.01');
    await action('save-sell');
    assert.match(await page.locator('#toast').innerText(),/平台服务费率须为/);
    await modal('saleFeeRate').fill('0.6%');
    assert.equal(await page.locator('#sale-fee-preview').innerText(),'¥0.60');
    await action('save-sell');
    assert.equal((await stored()).items[0].saleFeeRate,60);
    const sale = page.locator('.detail-content .panel').filter({has:page.getByRole('heading',{name:'售出记录'})});
    assert.match(await sale.innerText(),/平台服务费\s*¥0\.60（0\.6%）\s*实际到手\s*¥94\.40\s*本次盈亏\s*亏 205\.50 元/);
    const roundTrip = await page.evaluate(() => {
      const csv = makeCollectionCsv(state);
      const restored = parseCollectionCsv(csv).cards.find(card => card.status === 'sold');
      return {csv,rate:restored.saleFeeRate,net:saleProceeds(restored),
        rounded:saleServiceFee({salePrice:84,saleFeeRate:parseSaleFeeRate('０．６％')})};
    });
    assert.match(roundTrip.csv,/"平台服务费率（%）","平台服务费（元）"/);
    assert.match(roundTrip.csv,/"0.6","0.6",(?:"",){6}""\r\n/);
    assert.equal(roundTrip.rate,60);
    assert.equal(roundTrip.net,9440);
    assert.equal(roundTrip.rounded,1);
    await action('back');
    assert.equal(await page.locator('.sale-balance').innerText(),'亏 205.50 元');
    await tab('stats');
    await assertFinance('¥412.17','—',['¥464.90','¥55.55','¥13.88','¥94.40']);
    await tab('flow');
    await action('detail');
    await action('unsell');
    assert.equal((await stored()).items[0].status,'sold');
    await action('confirm-unsell');
    assert.equal((await stored()).items[0].status,'owned');
    assert.equal((await stored()).items[0].saleFeeRate,null);
    await page.reload();
    assert.equal(await page.locator('.segments button[aria-pressed="true"]').innerText(),'已售');
    await tab('library');
    assert.equal(await page.locator('.cover-tile').count(),1);
    assert.match(await page.locator('.metrics').innerText(),/总投入\s*¥506\.57\s*均价\s*¥299\.90/);
    await action('add');
    await pickGroup('set-platform','ns2');
    await field('name').fill('旷野');
    await page.locator('[data-action=select-title][data-platform=ns2]').click();
    await field('priceText').fill('400');
    await action('save-item');
    await action('back');
    await action('add');
    await pickGroup('set-platform','ns2');
    await field('name').fill('旷野');
    await page.locator('[data-action=select-title][data-platform=ns2]').click();
    await action('save-item');
    assert.match(await page.locator('.sheet').innerText(),/已录入同款卡带/);
    assert.equal((await stored()).items.length,3);
    await action('save-duplicate');
    assert.equal((await stored()).items.length,4);
    const lastCard = (await stored()).items.at(-1);
    await action('delete-item');
    await action('confirm-delete-item');
    assert.ok(!(await stored()).items.some(item => item.id === lastCard.id));
    await page.locator('#undo-removal button').click();
    assert.ok((await stored()).items.some(item => item.id === lastCard.id));
    assert.equal(await page.locator('#undo-removal').isVisible(),false);
    await tab('stats');
    assert.match(await page.locator('.series-row').first().innerText(),/NS 1 · NS2 1/);
    await assertFinance('¥906.57','349.95元',['¥864.90','¥55.55','¥13.88','¥0']);
    const currentMonth = new Date().getFullYear() + '-' + String(new Date().getMonth() + 1).padStart(2,'0');
    assert.equal(await page.locator('[data-month="' + currentMonth + '"] .column').innerText(),'4');
    assert.deepEqual(errors,[]);

    const legacy = await browser.newPage({viewport:{width:360,height:780},isMobile:true,hasTouch:true});
    legacy.setDefaultTimeout(6000);
    legacy.on('pageerror',error => errors.push(error.message));
    const cover = '01234567-89ab-4cde-8012-3456789abcde.jpg';
    await legacy.addInitScript(picture => {
      const previousVersion = {
        version:1,nextNumber:2,reminders:false,targets:{},
        items:[{id:'old-item',number:1,name:'旷野之息旧版收藏',region:'港',location:'A 盒',price:19900,cover:'',
          condition:'盒卡齐全',quality:'',date:'2025-12-20',channel:'',barcode:'',series:'塞尔达传说',
          note:'旧版备注',photos:[],status:'owned',progress:25}],
        loans:[{id:'old-loan',itemId:'old-item',game:'旷野之息旧版收藏',person:'小林',start:'2026-09-20',
          due:'2026-09-28',returned:''},
          {id:'old-borrow',direction:'in',game:'借来的卡带',platform:'ns2',person:'小周',start:'2026-09-21',
            due:'2026-09-29',returned:'2026-09-28'}],
        wishes:[{id:'old-wish',name:'探险卡带',region:'日',target:19000,reference:20000,cover:''}]
      };
      window.Kadai = {
        load() { return localStorage.getItem('kadaihe') || JSON.stringify(previousVersion); },
        save(data) { localStorage.setItem('kadaihe',data); return true; },
        exportCsv(data) { window.exportedCsv = data; },
        importCsv() { window.csvPickerOpened = true; },
        backup(exporting) { window.backupPickerOpened = exporting; },
        photo(slot,item) { setTimeout(() => window.nativeEvent('photo',JSON.stringify({slot,item,name:picture})),25); }
      };
    },cover);
    const legacyAction = (name,selector='') => legacy.locator('button[data-action="' + name + '"]' + selector).first().click();
    const legacyField = name => legacy.locator('[data-modal-field="' + name + '"]');
    const legacyTab = name => legacyAction('tab','[data-page="' + name + '"]');
    const legacyStored = () => legacy.evaluate(() => JSON.parse(localStorage.getItem('kadaihe')));
    await legacy.goto('http://127.0.0.1:' + server.address().port);
    assert.equal(await legacy.locator('.cover-tile').count(),1);
    await legacyTab('flow');
    assert.match(await legacy.locator('.loan-card').innerText(),/借给 小林 · Switch.*租金 未填写/s);
    await legacyAction('edit-rent');
    await legacyField('rent').fill('12.50');
    await legacyAction('save-rent');
    await legacyAction('edit-loan');
    assert.equal(await legacyField('shipping').inputValue(),'');
    await legacyField('shipping').fill('2');
    await legacyAction('save-loan');
    await legacyAction('flow-mode','[data-value="in"]');
    await legacyAction('history');
    assert.match(await legacy.locator('.sheet').innerText(),/租金 未填写/);
    await legacyAction('edit-borrow');
    await legacyField('game').fill('旧版收藏');
    await legacyAction('select-modal-title','[data-name="旷野之息旧版收藏"]');
    assert.equal(await legacyField('game').inputValue(),'旷野之息旧版收藏');
    assert.equal(await legacyField('returned').inputValue(),'2026-09-28');
    await legacyAction('borrow-cover');
    await legacyAction('pick-photo');
    await legacy.locator('.cover-preview').waitFor();
    await legacyAction('save-loan');
    assert.equal(await legacy.locator('.loan-art img').getAttribute('src'),'/photos/' + cover);
    assert.equal((await legacyStored()).loans.find(loan => loan.id === 'old-borrow').cover,cover);
    await legacyAction('edit-borrow');
    await legacyAction('borrow-cover');
    await legacyAction('clear-borrow-cover');
    await legacyAction('confirm-clear-borrow-cover');
    assert.equal(await legacy.locator('.cover-preview').count(),0);
    await legacyAction('close-modal');
    assert.equal((await legacyStored()).loans.find(loan => loan.id === 'old-borrow').cover,cover);
    await legacyAction('edit-rent');
    await legacyField('rent').fill('11.50');
    await legacyAction('save-rent');
    await legacyAction('close-modal');
    await legacyTab('stats');
    assert.match(await legacy.locator('.stat-total').innerText(),/¥200\s*（单张均价：199元）/);
    assert.equal(await legacy.locator('[data-month="2025-12"] .column').innerText(),'1');
    await legacyTab('wishes');
    await legacyAction('edit-wish');
    await legacyField('platform').selectOption('ns2');
    await legacyField('target').fill('188');
    await legacyAction('wish-cover');
    await legacyAction('close-modal');
    assert.equal(await legacyField('target').inputValue(),'188');
    await legacyAction('wish-cover');
    await legacyAction('pick-photo');
    await legacy.locator('.cover-preview').waitFor();
    assert.equal(await legacyField('platform').inputValue(),'ns2');
    await legacyAction('save-wish');
    assert.equal((await legacyStored()).wishes[0].cover,cover);
    await legacyAction('buy-wish');
    await legacy.locator('.selected-result img').waitFor();
    assert.equal(await legacy.locator('.selected-result img').getAttribute('src'),'/photos/' + cover);
    await legacyAction('save-item');
    const purchased = (await legacyStored()).items[1];
    assert.equal(purchased.cover,cover);
    assert.equal(purchased.platform,'ns2');
    assert.equal(purchased.price,20000);
    await legacyAction('move-to-wish');
    await legacyAction('save-wish');
    assert.equal((await legacyStored()).wishes[0].sourceItemId,purchased.id);
    await legacyAction('buy-wish');
    await legacyAction('save-item');
    const rebuilt = await legacyStored();
    assert.equal(rebuilt.items.length,2);
    assert.equal(rebuilt.items[1].id,purchased.id);
    assert.equal(rebuilt.items[1].cover,cover);
    assert.equal(rebuilt.items[0].note,'旧版备注');
    assert.equal(rebuilt.loans[0].id,'old-loan');
    assert.deepEqual(rebuilt.items[1].pastPurchases.map(event => event.price),[20000]);
    await legacyAction('back');
    await legacyAction('settings');
    await legacyAction('export');
    assert.match(await legacy.locator('.sheet').innerText(),/ZIP.*CSV/s);
    await legacyAction('export-csv');
    const csv = await legacy.evaluate(() => window.exportedCsv);
    assert.equal(csv.charCodeAt(0),0xfeff);
    assert.match(csv,/"历史购入".*"探险卡带"/);
    assert.match(csv,/"借入".*"11.5"/);
    assert.match(csv,/"运费"/);
    assert.match(csv,/"借出".*"12.5","2"/);
    await legacyAction('settings');
    await legacyAction('import-csv');
    assert.equal(await legacy.evaluate(() => window.csvPickerOpened),true);
    const incomingCsv = '\ufeff游戏名,平台,区域,入手价,入手日期,备注\r\n' +
      '旷野之息旧版收藏,Switch,港版,199,2025/12/20,同款\r\n' +
      '"新游戏,实体版",Switch 2,日版,"1,000.50",2026/1/8,"第一行\n""第二行"""\r\n' +
      '=1+1,Switch,美版,20,,\r\n' +
      '日期有误,Switch,港版,20,2026/02/30,\r\n';
    await legacy.evaluate(text => window.nativeEvent('csv-import',text),incomingCsv);
    assert.match(await legacy.locator('.sheet').innerText(),/可新增卡带\s*2 张.*同款卡带\s*1 张.*格式有误\s*1 行/s);
    await legacyAction('merge-csv');
    const withCsv = await legacyStored();
    assert.equal(withCsv.items.length,4);
    const csvCard = withCsv.items.find(item => item.name === '新游戏,实体版');
    assert.equal(csvCard.price,100050);
    assert.equal(csvCard.date,'2026-01-08');
    assert.equal(csvCard.note,'第一行\n"第二行"');
    await legacyAction('settings');
    await legacyAction('export');
    await legacyAction('export-csv');
    assert.match(await legacy.evaluate(() => window.exportedCsv),/"'=1\+1"/);
    await legacyAction('settings');
    await legacyAction('import');
    assert.equal(await legacy.evaluate(() => window.backupPickerOpened),false);
    const incomingBackup = {version:1,items:[
      {...withCsv.items[0],name:'备份中的旧副本'},
      {...csvCard,id:'backup-add',name:'从备份恢复的游戏'}
    ],wishes:[{id:'backup-wish',name:'从备份恢复的心愿'}],loans:[
      {id:'backup-borrow',direction:'in',game:'借来试玩',person:'小李',start:'2026-11-13',due:'2026-11-20',returned:''}
    ]};
    await legacy.evaluate(data => window.nativeEvent('import',JSON.stringify(data)),incomingBackup);
    assert.match(await legacy.locator('.sheet').innerText(),/将新增卡带记录\s*1 条.*将新增心愿记录\s*1 条.*将新增借还记录\s*1 条.*备份中的旧副本/s);
    await legacyAction('merge-backup');
    const restored = await legacyStored();
    assert.equal(restored.items.length,5);
    assert.equal(restored.items[0].name,'旷野之息旧版收藏');
    assert.equal(restored.wishes[0].id,'backup-wish');
    assert.equal(restored.loans.at(-1).id,'backup-borrow');
    assert.deepEqual(errors,[]);
    const prefsPage = await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true});
    prefsPage.setDefaultTimeout(6000);
    prefsPage.on('pageerror',error => errors.push(error.message));
    await prefsPage.addInitScript(() => {
      if (localStorage.getItem('kadaihe')) return;
      const items = [
        {id:'expensive',name:'山间列车',price:30000,date:'2026-11-18',status:'owned'},
        {id:'cheap',name:'星野邮局',price:10000,date:'2026-11-10',status:'owned',condition:'数字版',cover:'sample2'},
        {id:'no-price',name:'雾岛物语',price:null,date:'2026-10-10',status:'owned'}
      ];
      const wishes = [
        {id:'wish-1',name:'山海旅人',target:30000},
        {id:'wish-2',name:'月光咖啡馆',target:20000},
        {id:'wish-3',name:'雾岛物语',target:null}
      ];
      const loan = {start:'2026-11-15',due:'2026-11-23',person:'小林',returned:''};
      const loans = [
        {...loan,id:'outgoing',direction:'out',itemId:'expensive',game:'山间列车',rent:500,shipping:750},
        {...loan,id:'incoming',direction:'in',game:'双人成行',rent:1000,shipping:350},
        {...loan,id:'history',direction:'out',itemId:'cheap',game:'星野邮局',returned:'2026-11-18'}
      ];
      const accessories = [
        {id:'controller',name:'A 手柄',category:'controller',price:20000,date:'2026-11-20',quantity:1,remaining:1},
        {id:'card',name:'B 存储卡',category:'storage',price:8000,date:'2026-11-10',quantity:1,remaining:1},
        {id:'case',name:'C 保护壳',category:'protection',price:null,date:'2026-11-15',quantity:1,remaining:1},
        {id:'console',name:'D 主机',category:'console',price:200000,date:'',quantity:1,remaining:1}
      ];
      localStorage.setItem('kadaihe',JSON.stringify({version:1,items,wishes,loans,accessories}));
    });
    const prefAction = (name, selector='') => prefsPage.locator('button[data-action="' + name + '"]' + selector).first().click();
    const prefTab = name => prefAction('tab','[data-page="' + name + '"]');
    const prefChoice = (name,value) => prefAction(name,'[data-value="' + value + '"]');
    const prefState = () => prefsPage.evaluate(() => JSON.parse(localStorage.getItem('kadaihe')));
    await prefsPage.goto('http://127.0.0.1:' + server.address().port);
    assert.equal(await prefsPage.locator('h1').innerText(),'卡带柜');
    assert.deepEqual(await prefsPage.locator('.library-sections button').allTextContents(),['卡带柜','主机和配件仓']);
    assert.deepEqual(await prefsPage.locator('.collection-types button').allTextContents(),['所有','仅实体卡带','仅数字版']);
    assert.equal(await prefsPage.locator('.collection-types button[aria-pressed="true"]').innerText(),'所有');
    await prefChoice('collection-type','digital');
    assert.deepEqual(await prefsPage.locator('.cover-title').allTextContents(),['星野邮局']);
    assert.equal(await prefsPage.locator('.digital-tile-art img').count(),1);
    await prefAction('search-toggle');
    await prefsPage.locator('#library-search').fill('山间');
    assert.equal(await prefsPage.locator('.cover-tile').count(),0);
    await prefAction('search-toggle');
    await prefChoice('collection-type','physical');
    assert.deepEqual(await prefsPage.locator('.cover-title').allTextContents(),['山间列车','雾岛物语']);
    await prefChoice('collection-type','');
    await prefAction('sort');
    await prefChoice('apply-sort','physical-first');
    assert.deepEqual(await prefsPage.locator('.cover-title').allTextContents(),['山间列车','雾岛物语','星野邮局']);
    await prefAction('sort');
    await prefChoice('apply-sort','digital-first');
    await prefsPage.reload();
    assert.deepEqual(await prefsPage.locator('.cover-title').allTextContents(),['星野邮局','山间列车','雾岛物语']);
    await prefAction('sort');
    await prefChoice('apply-sort','ascending');
    assert.deepEqual(await prefsPage.locator('.cover-title').allTextContents(),['星野邮局','山间列车','雾岛物语']);
    await prefsPage.reload();
    assert.deepEqual(await prefsPage.locator('.cover-title').allTextContents(),['星野邮局','山间列车','雾岛物语']);
    await prefAction('sort');
    await prefChoice('apply-sort','descending');
    await prefsPage.reload();
    assert.deepEqual(await prefsPage.locator('.cover-title').allTextContents(),['山间列车','星野邮局','雾岛物语']);
    await prefChoice('library-section','accessories');
    assert.equal(await prefsPage.locator('h1').innerText(),'主机和配件仓');
    const accessoryNames = () => prefsPage.locator('.accessory-copy > strong').allTextContents();
    assert.deepEqual(await accessoryNames(),['A 手柄','C 保护壳','B 存储卡','D 主机']);
    const accessoryColumns = () => prefsPage.locator('.accessory-list').evaluate(list =>
      getComputedStyle(list).gridTemplateColumns.split(' ').length);
    const layoutButton = await prefsPage.locator('.layout-trigger').boundingBox();
    const navigationBar = await prefsPage.locator('.tabbar').boundingBox();
    assert.ok(layoutButton.x < 30 && navigationBar.y - layoutButton.y - layoutButton.height < 20 &&
      layoutButton.y + layoutButton.height <= navigationBar.y);
    assert.equal(await accessoryColumns(),1);
    for (const columns of [2,3]) {
      await prefAction('toggle-layout');
      await prefChoice('select-layout',String(columns));
      assert.equal(await accessoryColumns(),columns);
    }
    await prefsPage.reload();
    assert.equal(await accessoryColumns(),3);
    await prefsPage.screenshot({path:'build/ui-accessory-grid.png'});
    for (const [order,names] of [
      ['old',['B 存储卡','C 保护壳','A 手柄','D 主机']],
      ['name',['A 手柄','B 存储卡','C 保护壳','D 主机']],
      ['descending',['D 主机','A 手柄','B 存储卡','C 保护壳']],
      ['ascending',['B 存储卡','A 手柄','D 主机','C 保护壳']]
    ]) {
      await prefAction('accessory-sort');
      await prefChoice('apply-accessory-sort',order);
      assert.deepEqual(await accessoryNames(),names);
    }
    await prefsPage.reload();
    assert.deepEqual(await accessoryNames(),['B 存储卡','A 手柄','D 主机','C 保护壳']);
    await prefAction('accessory-sort');
    assert.equal(await prefsPage.locator('[data-action="apply-accessory-sort"][aria-pressed="true"]').getAttribute('data-value'),'ascending');
    await prefAction('close-modal','[aria-label="关闭"]');
    await prefChoice('library-section','games');
    assert.equal((await prefState()).preferences.collectionSort,'descending');
    assert.deepEqual(await prefsPage.locator('.cover-title').allTextContents(),['山间列车','星野邮局','雾岛物语']);
    await prefTab('wishes');
    assert.equal(await prefsPage.locator('.wish-total strong').innerText(),'¥500');
    await prefAction('wish-sort');
    await prefChoice('apply-wish-sort','ascending');
    assert.deepEqual(await prefsPage.locator('.wish-title strong').allTextContents(),['月光咖啡馆','山海旅人','雾岛物语']);
    await prefsPage.reload();
    await prefTab('wishes');
    assert.deepEqual(await prefsPage.locator('.wish-title strong').allTextContents(),['月光咖啡馆','山海旅人','雾岛物语']);
    await prefTab('flow');
    for (const value of ['in','sold','out']) {
      await prefChoice('flow-mode',value);
      await prefsPage.reload();
      assert.equal(await prefsPage.locator('.segments [aria-pressed="true"]').getAttribute('data-value'),value);
    }
    await prefTab('stats');
    assert.equal(await prefsPage.locator('.stat-total strong').innerText(),'¥416');
    assert.deepEqual(await prefsPage.locator('.purchase-summary .info-row strong').allTextContents(),['¥400','¥13.50','¥-2.50','¥0']);
    await prefTab('flow');
    assert.deepEqual(await prefsPage.locator('.loan-metrics strong').allTextContents(),['−¥2.50','¥5','¥7.50']);
    await prefAction('edit-loan');
    await prefAction('delete-loan');
    await prefAction('close-modal');
    assert.equal((await prefState()).loans.length,3);
    await prefAction('delete-loan');
    await prefAction('confirm-delete-loan');
    assert.ok(!(await prefState()).loans.some(loan => loan.id === 'outgoing'));
    assert.ok((await prefState()).items.some(item => item.id === 'expensive'));
    await prefAction('history');
    await prefAction('edit-loan');
    await prefAction('delete-loan');
    await prefAction('confirm-delete-loan');
    assert.match(await prefsPage.locator('.sheet').innerText(),/还没有归还记录/);
    await prefAction('close-modal');
    await prefChoice('flow-mode','in');
    await prefAction('edit-borrow');
    await prefAction('delete-loan');
    assert.match(await prefsPage.locator('.sheet').innerText(),/删除借入记录/);
    await prefAction('confirm-delete-loan');
    assert.deepEqual((await prefState()).loans,[]);
    assert.deepEqual(await prefsPage.locator('.loan-metrics strong').allTextContents(),['¥0','¥0','¥0']);
    await prefTab('stats');
    assert.equal(await prefsPage.locator('.stat-total strong').innerText(),'¥400');

    const accessoryField = key => prefsPage.locator('[data-modal-field="' + key + '"]');
    await prefTab('library');
    await prefChoice('library-section','accessories');
    await prefAction('add-accessory');
    await accessoryField('name').fill('多件手柄');
    await accessoryField('category').selectOption('controller');
    await accessoryField('quantityText').fill('3');
    await accessoryField('priceText').fill('300');
    await prefAction('save-accessory');
    const accessoryId = (await prefState()).accessories.find(item => item.name === '多件手柄').id;
    await prefAction('accessory-detail','[data-id="' + accessoryId + '"]');
    await prefAction('lend-accessory');
    assert.equal(await accessoryField('feeRate').inputValue(),'0.6');
    await accessoryField('quantityText').fill('2');
    await accessoryField('person').fill('小林');
    await accessoryField('rent').fill('100');
    await accessoryField('shipping').fill('8');
    assert.equal(await prefsPage.locator('#sale-fee-preview').innerText(),'¥0.60');
    await prefAction('save-loan');
    assert.equal(await prefsPage.locator('.segments button.active').innerText(),'借出');
    assert.match(await prefsPage.locator('.loan-card').innerText(),/多件手柄.*手柄 2 件.*手续费 ¥0\.60/s);
    await prefTab('library');
    const accessoryCard = prefsPage.locator('.accessory-card').filter({hasText:'多件手柄'});
    assert.match(await accessoryCard.innerText(),/在手 1 \/ 3 件 · 借出 2/);
    await accessoryCard.click();
    await prefAction('sell-accessory');
    assert.equal(await accessoryField('saleFeeRate').inputValue(),'0.6');
    await accessoryField('quantityText').fill('2');
    await accessoryField('priceText').fill('200');
    await accessoryField('saleShipping').fill('10');
    await prefAction('save-accessory-sale');
    assert.match(await prefsPage.locator('#toast').innerText(),/不能超过可用数量/);
    await accessoryField('quantityText').fill('1');
    assert.equal(await prefsPage.locator('#sale-fee-preview').innerText(),'¥1.20');
    await prefsPage.locator('#toast.visible').waitFor({state:'hidden'});
    await prefsPage.screenshot({path:'build/ui-accessory-sale.png'});
    await prefAction('save-accessory-sale');
    assert.equal(await prefsPage.locator('.segments button.active').innerText(),'已售');
    assert.match(await prefsPage.locator('.sold-metrics').innerText(),/¥88\.80/);
    await prefTab('stats');
    assert.equal(await prefsPage.locator('.stat-total strong').innerText(),'¥400');
    const accessorySummary = prefsPage.locator('.accessory-summary .info-row');
    assert.deepEqual(await accessorySummary.locator('span').allTextContents(),
      ['配件购入金额','配件在手','配件借出回血','配件售出回血','配件净投入','卡带与配件总投入']);
    assert.deepEqual(await accessorySummary.locator('strong').allTextContents(),
      ['¥2,580','4 件','¥91.40','¥188.80','¥2,299.80','¥2,699.80']);
    await prefsPage.screenshot({path:'build/ui-accessory-stats.png'});
    await prefTab('flow');
    const accessorySale = prefsPage.locator('[data-action="accessory-sale-detail"]').filter({hasText:'多件手柄'});
    assert.match(await accessorySale.innerText(),/手柄 · 1 件.*赚 88\.80 元/s);
    await accessorySale.click();
    assert.match(await prefsPage.locator('.sheet').innerText(),/对应购入成本\s*¥100.*实际到手\s*¥188\.80/s);
    await prefAction('edit-accessory-sale');
    await accessoryField('saleFeeRate').fill('0');
    await prefAction('save-accessory-sale');
    assert.match(await prefsPage.locator('.sheet').innerText(),/实际到手\s*¥190/);
    const savedTransfers = await prefsPage.evaluate(accessoryId => {
      const current = state;
      const csv = makeCollectionCsv(current);
      state = emptyState();
      try {
        const restored = backupPlan(shape(current)).next;
        return {csv, inventory:accessoryInventory(restored.accessories.find(item => item.id === accessoryId),restored.loans)};
      } finally { state = current; }
    },accessoryId);
    assert.deepEqual(savedTransfers.inventory,{borrowed:2,sold:1,available:0});
    assert.match(savedTransfers.csv,/"配件借出","多件手柄".*"0\.6","0\.6","","2"/);
    assert.match(savedTransfers.csv,/"配件售出","多件手柄".*"0","0","","1"/);
    await prefsPage.reload();
    assert.match(await accessorySale.innerText(),/赚 90 元/);
    await prefTab('library');
    assert.equal(await accessoryCard.count(),0);
    await prefTab('flow');
    await prefChoice('flow-mode','out');
    await prefAction('return');
    await prefAction('save-return');
    assert.equal(await prefsPage.locator('.loan-card').count(),0);
    await prefAction('history');
    assert.match(await prefsPage.locator('.sheet').innerText(),/多件手柄.*对方已归还/s);
    await prefAction('close-modal');
    await prefTab('library');
    assert.match(await accessoryCard.innerText(),/在手 2 \/ 3 件 · 已售 1/);
    await prefTab('flow');
    await prefChoice('flow-mode','sold');
    await accessorySale.click();
    await prefAction('edit-accessory-sale');
    await prefAction('delete-accessory-sale');
    await prefAction('confirm-delete-accessory-sale');
    assert.equal(await accessorySale.count(),0);
    await prefTab('stats');
    assert.deepEqual(await accessorySummary.locator('strong').allTextContents(),
      ['¥2,580','7 件','¥91.40','¥0','¥2,488.60','¥2,888.60']);
    await prefTab('library');
    assert.match(await accessoryCard.innerText(),/在手 3 \/ 3 件/);
    const consoleCard = prefsPage.locator('.accessory-card').filter({hasText:'D 主机'});
    await consoleCard.click();
    await prefAction('lend-accessory');
    await accessoryField('person').fill('小周');
    await prefAction('save-loan');
    assert.match(await prefsPage.locator('.loan-card').innerText(),/D 主机.*主机 1 件/s);
    await prefTab('library');
    assert.equal(await consoleCard.count(),0);
    await prefTab('flow');
    await prefAction('return');
    await prefAction('save-return');
    await prefTab('library');
    assert.match(await consoleCard.innerText(),/在手 1 \/ 1 件/);

    await prefTab('flow');
    await prefChoice('flow-mode','presale');
    const presaleButton = target => prefsPage.locator('[data-action="edit-presale"]').filter({hasText:target});
    const presaleAmounts = () => prefsPage.locator('.presale-metrics strong').allTextContents();
    const presaleProfitAmounts = () => prefsPage.locator('.presale-profit-metrics strong').allTextContents();
    assert.equal(await prefsPage.locator('[data-action="edit-presale"]').count(),2);
    assert.equal(await presaleButton('星野邮局').count(),0);
    assert.deepEqual(await presaleAmounts(),['¥0','0 张','2 张']);
    assert.deepEqual(await presaleProfitAmounts(),['—','—','—']);
    assert.match(await presaleButton('山间列车').innerText(),/购入价 ¥300/);
    assert.match(await presaleButton('雾岛物语').innerText(),/购入价 —/);
    await presaleButton('山间列车').click();
    assert.match(await prefsPage.locator('.sheet').innerText(),/购入价\s*¥300/);
    await accessoryField('priceText').fill('120.567');
    await prefAction('save-presale');
    assert.match(await prefsPage.locator('#toast').innerText(),/有效的预售价/);
    await accessoryField('priceText').fill('120.50');
    await accessoryField('shippingText').fill('-1');
    await prefAction('save-presale');
    assert.match(await prefsPage.locator('#toast').innerText(),/有效的预计运费/);
    await accessoryField('shippingText').fill('12.25');
    await accessoryField('platform').fill('闲鱼');
    await accessoryField('note').fill('带盒');
    await prefAction('save-presale');
    await presaleButton('雾岛物语').click();
    await accessoryField('priceText').fill('80');
    await accessoryField('platform').fill('线下交易');
    await prefAction('save-presale');
    assert.deepEqual(await presaleAmounts(),['¥200.50','2 张','0 张']);
    assert.deepEqual(await presaleProfitAmounts(),['¥0','−¥191.75','−¥191.75']);
    assert.match(await prefsPage.locator('.presale-note').textContent(),/1 张已估价卡带缺少购入价/);
    assert.match(await presaleButton('山间列车').innerText(),/预计运费 ¥12\.25.*预计亏 191\.75 元/s);
    await prefsPage.getByText('按出售平台查看',{exact:true}).click();
    assert.match(await prefsPage.locator('.flow-content details').innerText(),/闲鱼\s*¥120\.50.*线下交易\s*¥80/s);
    await prefsPage.locator('#toast.visible').waitFor({state:'hidden'});
    await prefsPage.locator('#presale-search').fill('闲鱼');
    assert.equal(await prefsPage.locator('[data-action="edit-presale"]').count(),1);
    assert.deepEqual(await presaleAmounts(),['¥200.50','2 张','0 张']);
    await prefsPage.reload();
    assert.equal(await prefsPage.locator('.segments button.active').innerText(),'预售');
    assert.deepEqual(await presaleAmounts(),['¥200.50','2 张','0 张']);
    const presaleBackup = await prefsPage.evaluate(() => {
      const current = state;
      const exported = parseCollectionCsv(makeCollectionCsv(current)).cards.find(item => item.name === '山间列车');
      const restored = shape(JSON.parse(JSON.stringify(current))).items.find(item => item.id === 'expensive');
      return [exported,restored].map(item => [item.presalePrice,item.presaleShipping,item.presalePlatform,item.presaleNote]);
    });
    assert.deepEqual(presaleBackup,[[12050,1225,'闲鱼','带盒'],[12050,1225,'闲鱼','带盒']]);
    await prefTab('stats');
    assert.equal(await prefsPage.locator('.stat-total strong').innerText(),'¥400');
    await prefTab('flow');
    await presaleButton('山间列车').click();
    assert.equal(await accessoryField('shippingText').inputValue(),'12.25');
    await prefAction('sell-presale');
    assert.equal(await accessoryField('priceText').inputValue(),'120.5');
    assert.equal(await accessoryField('salePlatform').inputValue(),'闲鱼');
    assert.equal(await accessoryField('saleShipping').inputValue(),'12.25');
    await accessoryField('saleShipping').fill('10');
    await prefAction('save-sell');
    assert.equal(await presaleButton('山间列车').count(),0);
    assert.deepEqual(await presaleAmounts(),['¥80','1 张','0 张']);
    assert.deepEqual(await presaleProfitAmounts(),['—','—','—']);
    await prefsPage.evaluate(() => {
      patchItem(itemBy('no-price'),{price:5000});
      patchItem(itemBy('expensive'),{status:'owned'});
      render();
    });
    assert.deepEqual(await presaleProfitAmounts(),['¥30','−¥191.75','−¥161.75']);
    await presaleButton('雾岛物语').click();
    await accessoryField('shippingText').fill('7.25');
    await prefAction('save-presale');
    assert.deepEqual(await presaleProfitAmounts(),['¥22.75','−¥191.75','−¥169']);
    assert.match(await presaleButton('雾岛物语').innerText(),/购入价 ¥50.*预计运费 ¥7\.25.*预计赚 22\.75 元/s);
    await prefsPage.locator('#toast.visible').waitFor({state:'hidden'});
    await prefsPage.screenshot({path:'build/ui-presale-profit.png'});
    await prefsPage.evaluate(() => { patchItem(itemBy('expensive'),{status:'sold'}); render(); });
    await prefChoice('flow-mode','sold');
    await prefAction('detail','[data-id="expensive"]');
    assert.match(await prefsPage.locator('.detail-content').innerText(),/出售平台\s*闲鱼/);
    assert.match(await prefsPage.locator('.detail-content').innerText(),/售出运费\s*¥10/);

    const titlePage = await browser.newPage({viewport:{width:320,height:750},isMobile:true,hasTouch:true});
    const longTitles = ['塞尔达传说 王国之泪 Nintendo Switch 2 Edition 收藏版',
      '雾岛物语', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.repeat(4), '山间列车'];
    titlePage.on('pageerror',error => errors.push(error.message));
    await titlePage.addInitScript(titles => {
      const items = titles.map((name,index) => ({
        id:'title-'+index,number:titles.length-index,name,cover:'sample'+(index+1),status:'owned',date:'2026-11-10'
      }));
      localStorage.setItem('kadaihe',JSON.stringify({version:1,items,loans:[],wishes:[]}));
    }, longTitles);
    await titlePage.goto('http://127.0.0.1:' + server.address().port);
    for (const width of [320,360,414]) {
      await titlePage.setViewportSize({width,height:840});
      const cards = await titlePage.locator('.cover-tile').evaluateAll(nodes => nodes.map(node => {
        const title = node.querySelector('.cover-title');
        const rect = title.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(title);
        const lines = [...range.getClientRects()];
        const card = node.getBoundingClientRect();
        return {top:card.top,bottom:card.bottom,name:title.textContent,lines:lines.length,
          fullyVisible:lines.every(line => line.left >= rect.left && line.right <= rect.right &&
            line.top >= rect.top && line.bottom <= rect.bottom)};
      }));
      assert.deepEqual(cards.map(card => card.name),longTitles);
      assert.ok(cards.every(card => card.fullyVisible), 'Title overflow at viewport width ' + width);
      assert.equal(cards[0].top,cards[1].top);
      assert.equal(cards[1].top,cards[2].top);
      assert.ok(cards[3].top > cards[2].top);
      assert.equal(cards[0].bottom,cards[2].bottom);
      assert.ok(cards[0].lines > 1 && cards[2].lines > 1);
    }
    await titlePage.screenshot({path:'build/ui-title-wrap.png'});

    const statsPage = await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true});
    statsPage.setDefaultTimeout(6000);
    statsPage.on('pageerror',error => errors.push(error.message));
    await statsPage.addInitScript(() => {
      if (localStorage.getItem('kadaihe')) return;
      localStorage.setItem('kadaihe',JSON.stringify({version:1,items:[
      {id:'kart',name:'马力欧卡丁车8 豪华版',series:'马力欧卡丁车',platform:'ns1',status:'owned'},
      {id:'kart-copy',name:'马里奥赛车8',platform:'ns1',status:'owned'},
      {id:'unknown',name:'独立游戏',platform:'ns1',status:'owned'},
      {id:'gain',name:'马力欧卡丁车 世界',platform:'ns2',status:'sold',price:6000,salePrice:10000,saleShipping:500,saleFeeRate:60},
      {id:'loss',name:'另一张卡带',status:'sold',price:29990,salePrice:10000,saleShipping:500,saleFeeRate:60},
      {id:'missing',name:'购入价缺失',status:'sold',salePrice:15000}
    ],targets:{'马力欧卡丁车':4},wishes:[{id:'wish',name:'超级马力欧 奥德赛'}],
      loans:[{id:'loan',game:'马力欧卡丁车 世界',direction:'in',person:'小林'}]}));
    });
    await statsPage.goto('http://127.0.0.1:' + server.address().port);
    const statsAction = (name,selector='') => statsPage.locator('button[data-action="' + name + '"]' + selector).first().click();
    await statsAction('search-toggle');
    await statsPage.locator('#library-search').fill('卡丁车');
    assert.match(await statsPage.locator('#library-items').innerText(),/马里奥赛车8 豪华版/);
    await statsAction('tab','[data-page="stats"]');
    assert.match(await statsPage.locator('.series-row').innerText(),/马里奥赛车.*NS 1 · NS2 0.*1 \/ 4/s);
    await statsAction('series-detail','[data-value="马里奥赛车"]');
    assert.deepEqual(await statsPage.locator('.stats-game-name').evaluateAll(nodes => nodes.map(node => node.firstChild.textContent).sort()),
      ['马里奥赛车 8 豪华版','马里奥赛车 8 豪华版 DLC 同捆','马里奥赛车 世界'].sort());
    assert.equal(await statsPage.locator('.series-owned.checked svg').count(),1);
    assert.equal(await statsPage.locator('.series-owned.checked').evaluate(node => getComputedStyle(node).color),'rgb(40, 100, 64)');
    assert.equal(await statsPage.locator('.stats-game-list li').filter({hasText:'马里奥赛车 世界'}).locator('.series-owned').textContent(),'未收藏');
    await statsAction('series-target');
    assert.equal(await statsPage.locator('[data-modal-field="target"]').inputValue(),'4');
    await statsPage.locator('[data-modal-field="target"]').fill('5');
    await statsAction('save-series');
    assert.match(await statsPage.locator('.series-row').innerText(),/1 \/ 5/);
    await statsAction('close-modal');
    await statsAction('genre-detail','[data-value="竞速"]');
    assert.equal(await statsPage.locator('.stats-game-link').count(),2);
    await statsAction('close-modal');
    await statsAction('genre-detail','[data-value="未分类"]');
    await statsAction('detail','[data-id="unknown"]');
    await statsAction('edit');
    await statsPage.locator('[data-field="genre"]').selectOption('策略');
    await statsAction('save-item');
    assert.match(await statsPage.locator('.identifiers').innerText(),/游戏分类.*策略/s);
    assert.equal(await statsPage.evaluate(() => parseCollectionCsv(makeCollectionCsv(state)).cards.find(card => card.name === '独立游戏').genre),'策略');
    await statsAction('back');
    assert.match(await statsPage.locator('.genre-distribution').innerText(),/策略\s*1 张/);
    await statsAction('tab','[data-page="wishes"]');
    assert.match(await statsPage.locator('.wish-card').innerText(),/超级马里奥 奥德赛/);
    await statsAction('tab','[data-page="flow"]');
    await statsAction('flow-mode','[data-value="in"]');
    assert.match(await statsPage.locator('.loan-card').innerText(),/马里奥赛车 世界/);
    await statsAction('flow-mode','[data-value="sold"]');
    assert.deepEqual(await statsPage.locator('.sold-metrics span').allTextContents(),['赚取','亏损','合计']);
    assert.deepEqual(await statsPage.locator('.sold-metrics strong').allTextContents(),['¥34.40','−¥205.50','−¥171.10']);
    assert.deepEqual(await statsPage.locator('.sold-metrics strong').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).color)),
      ['rgb(169, 46, 35)','rgb(40, 100, 64)','rgb(40, 100, 64)']);
    assert.match(await statsPage.locator('.sold-summary-note').textContent(),/1 条记录待补价格/);
    assert.match(await statsPage.locator('.cover-tile').filter({hasText:'马里奥赛车 世界'}).locator('.sale-balance.gain').innerText(),/赚 34\.40 元/);

    const displayedColumns = () => statsPage.locator('.card-grid').evaluate(grid =>
      getComputedStyle(grid).gridTemplateColumns.split(' ').length);
    const selectColumns = async columns => {
      await statsAction('toggle-layout');
      assert.deepEqual(await statsPage.locator('#layout-options button').allInnerTexts(),['单栏','双列','三列']);
      await statsAction('select-layout','[data-value="' + columns + '"]');
      assert.equal(await displayedColumns(),columns);
      assert.equal(await statsPage.locator('.layout-trigger').getAttribute('aria-expanded'),'false');
    };
    assert.equal(await displayedColumns(),3);
    await selectColumns(1);
    assert.match(await statsPage.locator('.cover-list-description').first().innerText(),/Switch 2.*赚 34\.40 元/s);
    await selectColumns(2);
    await statsAction('tab','[data-page="wishes"]');
    assert.equal(await displayedColumns(),1);
    await selectColumns(2);
    await selectColumns(3);
    assert.ok(await statsPage.getByRole('button',{name:'已购入'}).isVisible());
    assert.ok(await statsPage.getByRole('button',{name:'已借入'}).isVisible());
    await statsAction('tab','[data-page="library"]');
    assert.equal(await displayedColumns(),3);
    await selectColumns(2);
    await selectColumns(1);
    await statsAction('toggle-layout');
    await statsPage.keyboard.press('Escape');
    assert.equal(await statsPage.locator('.layout-trigger').getAttribute('aria-expanded'),'false');
    await statsPage.reload();
    assert.equal(await displayedColumns(),1);
    await statsAction('tab','[data-page="wishes"]');
    assert.equal(await displayedColumns(),3);
    await statsAction('tab','[data-page="flow"]');
    assert.equal(await displayedColumns(),2);
    await statsAction('flow-mode','[data-value="in"]');
    assert.equal(await statsPage.locator('.layout-trigger').count(),0);

    const digitalPage = await browser.newPage();
    digitalPage.setDefaultTimeout(6000);
    digitalPage.on('pageerror',error => errors.push(error.message));
    await digitalPage.addInitScript(photo => {
      window.coverDownloads = [];
      window.Kadai = {
        load: () => localStorage.getItem('kadaihe') || '{}',
        save(value) { localStorage.setItem('kadaihe',value); return true; },
        findCover() {},
        downloadCover(request,image) {
          window.coverDownloads.push(image);
          setTimeout(() => window.nativeEvent('cover-downloaded',JSON.stringify({request,name:photo})),0);
        },
      };
    },testPhoto.split('/').at(-1));
    await digitalPage.goto('http://127.0.0.1:' + server.address().port);
    const digitalAction = (action, selector='') => digitalPage.locator('[data-action="' + action + '"]' + selector).first().click();
    await digitalAction('add');
    await digitalAction('set-condition','[data-value="数字版"]');
    await digitalPage.locator('[data-field="name"]').fill('旷野之息');
    await digitalPage.waitForFunction(() => window.coverDownloads.length === 1);
    assert.match(await digitalPage.locator('.cover-status').innerText(),/已添加商店主视觉 · Switch$/);
    await digitalAction('set-platform','[data-value="ns2"]');
    await digitalPage.waitForFunction(() => window.coverDownloads.length === 2);
    assert.match(await digitalPage.locator('.cover-status').innerText(),/已添加商店主视觉 · Switch 2$/);
    assert.deepEqual(await digitalPage.evaluate(() => window.coverDownloads.map(path => path.split('/')[3])),['switch','switch2']);
    assert.equal(await digitalPage.evaluate(() => digitalCoverCandidates('马里奥赛车 8 豪华版 DLC 同捆','ns1').length),0);
    await digitalPage.evaluate(() => window.nativeEvent('photo',JSON.stringify({slot:'cover',item:form.id,name:'sample4'})));
    await digitalPage.locator('[data-field="name"]').fill('耀西不可思议的图鉴');
    assert.equal(await digitalPage.locator('.cover-preview').getAttribute('src'),'sample4.jpg');
    await digitalAction('save-item');
    assert.equal(await digitalPage.locator('.digital-artwork img').getAttribute('src'),'sample4.jpg');
    assert.equal(await digitalPage.evaluate(() => window.coverDownloads.length),2);

    assert.deepEqual(errors,[]);
    console.log('Passed existing app regressions, shipping and totals, loan deletion, CSV compatibility, wish sorting and reopen persistence.');
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode=1; });
