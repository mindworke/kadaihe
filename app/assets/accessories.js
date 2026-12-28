'use strict';

const accessoryCategories = {
  console:'主机', controller:'手柄', protection:'保护', storage:'存储', organizer:'收纳', other:'其他'
};
const accessoryModels = ['Switch', 'Switch OLED', 'Switch Lite', 'Switch 2', '跨机型 / 通用', '其他'];
const libraryTitles = {games:'卡带柜',accessories:'主机和配件仓'};
const accessoryOrders = [['new','最近购入'],['old','最早购入'],['ascending','价格从低到高'],
  ['descending','价格从高到低'],['name','名称']];
let accessoryCategory = '';
let accessoryQuery = '';

function libraryTabs() {
  return '<div class="segments library-sections" role="group" aria-label="收藏库页面">' +
    Object.entries(libraryTitles).map(([value,label]) => {
      const active = value === state.preferences.librarySection;
      return button(label,'library-section',active ? 'active' : '',
        dataAttr('value',value) + ' aria-pressed="' + active + '"');
    }).join('') + '</div>';
}

function accessoryBy(id) { return state.accessories.find(item => item.id === id); }
function accessorySales(item) { return Array.isArray(item?.sales) ? item.sales : []; }
function accessorySaleEntries(item) {
  let sold = 0;
  return accessorySales(item).map(sale => {
    const previous = sold;
    sold += sale.quantity;
    const price = Number.isInteger(item.price) ?
      Math.round(item.price * sold / item.quantity) - Math.round(item.price * previous / item.quantity) : null;
    return {...item,...sale,accessoryId:item.id,category:item.category,price};
  });
}
function accessoryInventory(item, loans = state.loans) {
  const borrowed = loans.reduce((total,loan) => total + (loan.accessoryId === item.id && !loan.returned ? loan.quantity : 0),0);
  const sold = accessorySales(item).reduce((total,sale) => total + sale.quantity,0);
  return {borrowed,sold,available:Math.max(0,item.remaining - borrowed - sold)};
}

function accessoryMetrics() {
  const month = today().slice(0,7);
  const totals = state.accessories.reduce((totals, item) => ({
    count:totals.count + accessoryInventory(item).available,
    cost:totals.cost + (item.price ?? 0),
    added:totals.added + (item.date?.startsWith(month) ? item.quantity : 0),
    sold:totals.sold + accessorySales(item).reduce((sum,sale) => sum + saleProceeds(sale),0)
  }),{count:0,cost:0,added:0,sold:0});
  const lent = loanTotals(state.loans.filter(loan => loan.accessoryId),false).total;
  return {...totals,lent,net:totals.cost - lent - totals.sold};
}

function accessoryImage(item, className, description = '') {
  const src = imageUrl(item.cover);
  return '<span class="' + className + '">' +
    (src ? '<img src="' + e(src) + '" alt="' + e(description) + '" loading="lazy">' : icon('accessory',24)) + '</span>';
}

function compareAccessories(a,b,order) {
  const newest = String(b.date || '').localeCompare(String(a.date || ''));
  const recent = newest || (b.createdAt || 0) - (a.createdAt || 0);
  switch (order) {
    case 'old': return a.date && b.date ? -newest || recent : recent;
    case 'ascending': return (a.price ?? Infinity) - (b.price ?? Infinity) || recent;
    case 'descending': return (b.price ?? -Infinity) - (a.price ?? -Infinity) || recent;
    case 'name': return a.name.localeCompare(b.name,'zh-CN') || recent;
    default: return recent;
  }
}

function accessoryList() {
  const needle = lower(accessoryQuery);
  const order = state.preferences.accessorySort;
  const inWarehouse = state.accessories.map(item => ({item,inventory:accessoryInventory(item)}))
    .filter(({inventory}) => inventory.available || (!inventory.borrowed && !inventory.sold));
  const visible = inWarehouse.filter(({item}) =>
    (!accessoryCategory || item.category === accessoryCategory) &&
    (!needle || [item.name,item.model,item.spec,item.compatibility,item.location]
      .some(value => lower(value).includes(needle)))
  ).sort((a,b) => compareAccessories(a.item,b.item,order));
  if (!visible.length) {
    if (needle || accessoryCategory) return empty('search','没找到配件','试试其他名称或类别');
    if (state.accessories.length) return empty('accessory','暂时没有在手配件','借出的配件和已售记录可在流转收藏库查看。',
      button('添加配件','add-accessory','primary'));
    return empty('accessory','还没有主机或配件','把主机、手柄和买过的配件记在这里。',
      button('添加第一件','add-accessory','primary'));
  }
  return '<div class="accessory-list card-grid columns-' + state.preferences.accessoryLayout + '">' + visible.map(({item,inventory}) => {
    const label = [item.compatibility,item.model,item.spec].filter(Boolean).join(' · ');
    const counts = ['在手 ' + inventory.available + ' / ' + item.quantity + ' 件',
      inventory.borrowed && '借出 ' + inventory.borrowed,inventory.sold && '已售 ' + inventory.sold].filter(Boolean).join(' · ');
    return itemAction(accessoryImage(item,'accessory-thumb') + '<span class="accessory-copy"><strong>' +
      e(item.name) + '</strong><small>' + e(label || accessoryCategories[item.category]) +
      '</small><small>' + counts + '</small></span>' +
      '<span class="accessory-value"><strong>' + price(item.price) + '</strong>' + icon('right',15) + '</span>',
      'accessory-detail',item,'accessory-card panel');
  }).join('') + '</div>';
}

function accessoriesScreen() {
  const totals = accessoryMetrics();
  const metrics = [['配件购入',price(totals.cost)],['在手件数',totals.count + ' 件'],['本月新增','+' + totals.added]];
  const categories = [['','全部'],...Object.entries(accessoryCategories)];
  return header(libraryTitles.accessories,{actions:iconButton('settings','设置与备份','settings')}) +
    '<main class="view library-view"><div class="content">' + libraryTabs() +
    '<div class="metrics">' + metrics.map(([name,value]) =>
      '<div><span>' + name + '</span><strong>' + value + '</strong></div>').join('') + '</div>' +
    '<div class="accessory-toolbar"><label class="searchbox">' + icon('search') +
      '<input id="accessory-search" aria-label="搜索配件" value="' + e(accessoryQuery) +
      '" placeholder="搜索配件名、机型或规格"></label>' +
    button(icon('sort',18) + ' 排序','accessory-sort','secondary') + '</div>' +
    '<div class="accessory-categories" role="group" aria-label="配件分类">' + categories.map(([value,label]) =>
      button(label,'accessory-category','chip' + (value === accessoryCategory ? ' active' : ''),
        dataAttr('value',value) + ' aria-pressed="' + (value === accessoryCategory) + '"')).join('') + '</div>' +
    '<div id="accessory-items">' + accessoryList() + '</div></div></main>' +
    navigation(button(icon('plus',29),'add-accessory','fab','aria-label="添加配件"') + layoutSwitch('accessoryLayout'));
}

function openAccessoryEditor(item) {
  const inventory = item && accessoryInventory(item);
  const draft = item ? {...item,priceText:cashInput(item.price),quantityText:String(item.quantity),
    remainingText:item.remaining === item.quantity ? '' : String(inventory.available)} :
    {id:'',name:'',category:'',quantityText:'1',remainingText:'',priceText:'',date:today(),cover:''};
  showModal('accessory-edit',item ? '编辑配件' : '添加配件',{...draft,draftId:id()},modal);
}

function accessoryEditor(values) {
  const photoLabel = values.cover ? accessoryImage(values,'accessory-mini') + '更换照片' : '拍照或选图';
  const numberInput = {inputmode:'numeric',maximum:4};
  return '<div class="form-panel">' +
    modalField('名称', 'name', values.name,{placeholder:'例如 Switch 2 Pro 手柄'}) +
    selectField('分类','category',values.category,[['','请选择'],...Object.entries(accessoryCategories)]) +
    modalField('购入数量','quantityText',values.quantityText,{...numberInput,placeholder:'件数'}) +
    modalField('已付总价（元）','priceText',values.priceText,{inputmode:'decimal',placeholder:'选填 · 这一笔合计'}) +
    modalField('在手数量','remainingText',values.remainingText,{...numberInput,placeholder:'默认等于购入数量扣除已流转件数'}) +
    button('<span>配件照片</span><span class="row-right">' + photoLabel + icon('right',18) + '</span>',
      'accessory-photo','action-row field') + '</div>' +
    '<details class="panel accessory-extra"><summary>更多信息</summary>' +
    selectField('适用机型','compatibility',values.compatibility || '',[['','未填写'],...accessoryModels.map(model => [model,model])]) +
    modalField('型号 / 版本','model',values.model,{placeholder:'例如 Pro 手柄 2、OLED 白色'}) +
    modalField('规格','spec',values.spec,{placeholder:'例如 256 GB microSD Express、24 卡位'}) +
    modalField('购入日期','date',values.date,{type:'date'}) +
    modalField('购买渠道','channel',values.channel,{placeholder:'例如 京东、线下店'}) +
    modalField('收纳位置','location',values.location,{placeholder:'例如 客厅抽屉'}) +
    modalField('保修到期','warranty',values.warranty,{type:'date'}) +
    modalField('备注','note',values.note,{maximum:500}) + '</details>' +
    button('保存配件','save-accessory','primary full');
}

function accessoryDetails(item) {
  if (!item) return '<p class="muted inset">这件配件已移除。</p>';
  const inventory = accessoryInventory(item);
  const loans = state.loans.filter(loan => loan.accessoryId === item.id).reverse();
  const sales = [...accessorySales(item)].reverse();
  const optional = [['适用机型',item.compatibility],['型号 / 版本',item.model],['规格',item.spec],
    ['购入日期',item.date],['购买渠道',item.channel],['收纳位置',item.location],['保修到期',item.warranty],
    ['备注',item.note]];
  return (item.cover ? accessoryImage(item,'accessory-photo-preview',item.name + '的配件照片') : '') +
    '<div class="form-panel">' + row('分类',accessoryCategories[item.category]) + row('已付总价',price(item.price)) +
    row('购入数量',item.quantity + ' 件') + row('在手数量',inventory.available + ' 件') +
    (inventory.borrowed ? row('借出中',inventory.borrowed + ' 件') : '') +
    (inventory.sold ? row('已售',inventory.sold + ' 件') : '') +
    optional.filter(([,value]) => value).map(([label,value]) => row(label,value)).join('') + '</div>' +
    (inventory.available ? '<div class="detail-actions">' + itemAction('登记借出','lend-accessory',item,'secondary') +
      itemAction('登记售出','sell-accessory',item,'primary') + '</div>' : '') +
    (loans.length ? '<h3>借出记录</h3>' + loans.map(loan => loanTile(loan,Boolean(loan.returned),false)).join('') : '') +
    (sales.length ? '<h3>售出记录</h3>' + sales.map(sale => accessorySaleRecord(item,sale)).join('') : '') +
    itemAction('编辑配件','edit-accessory',item,'primary full') +
    itemAction('删除配件','delete-accessory',item,'secondary full');
}

function accessorySaleRecord(item, sale) {
  return '<section class="panel accessory-sale-record">' +
    row('售出日期',dateLabel(sale.saleDate)) + row('售出数量',sale.quantity + ' 件') +
    row('售出总价',price(sale.salePrice)) + row('运费',price(sale.saleShipping)) +
    row('平台服务费',price(saleServiceFee(sale))) +
    row('实际到手',Number.isInteger(sale.salePrice) ? price(saleProceeds(sale)) : '—') +
    button('编辑售出记录','edit-accessory-sale','text-btn',dataAttr('value',sale.id) + ' ' + dataAttr('id',item.id)) + '</section>';
}

function accessorySaleDetails(values) {
  const item = accessoryBy(values.accessoryId);
  const sale = item && accessorySaleEntries(item).find(entry => entry.id === values.saleId);
  if (!sale) return '<p class="muted inset">这笔售出记录已移除。</p>';
  const balance = saleBalance(sale);
  return (item.cover ? accessoryImage(item,'accessory-photo-preview',item.name + '的配件照片') : '') +
    row('分类',accessoryCategories[item.category]) + row('对应购入成本',price(sale.price)) +
    row('本次盈亏',balance.label,'sale-profit ' + balance.tone) + accessorySaleRecord(item,sale) +
    itemAction('查看配件详情','accessory-detail',item,'secondary full');
}

function saveAccessory(values) {
  const previous = accessoryBy(values.id);
  if (values.id && !previous) return notify('这件配件已移除');
  const inventory = previous && accessoryInventory(previous);
  const occupied = inventory ? inventory.borrowed + inventory.sold : 0;
  const name = values.name.trim();
  const amount = parsePrice(values.priceText);
  const quantityInput = values.quantityText.trim();
  const remainingInput = values.remainingText.trim();
  const quantity = Number(quantityInput);
  const remaining = remainingInput ? Number(remainingInput) + occupied : quantity;
  if (!name || name.length > 120) return notify('请填写配件名称');
  if (!Object.prototype.hasOwnProperty.call(accessoryCategories,values.category)) return notify('请选择配件分类');
  if (!/^\d{1,4}$/.test(quantityInput) || quantity < 1) return notify('购入数量须为 1 到 9999 的整数');
  if ((remainingInput && !/^\d{1,4}$/.test(remainingInput)) || remaining > quantity || remaining < occupied)
    return notify('在手、借出中和已售的合计不能超过购入数量');
  if (Number.isNaN(amount)) return notify('请输入正确的金额，最多两位小数');
  if (values.warranty && values.date && values.warranty < values.date) return notify('保修到期日早于购入日期');
  const item = {...previous,id:values.id || id(),name,category:values.category,quantity,remaining,price:amount,
    cover:values.cover || '',createdAt:values.createdAt || Date.now()};
  for (const key of ['compatibility','model','spec','date','channel','location','warranty','note'])
    item[key] = (values[key] || '').trim();
  const accessories = values.id ? state.accessories.map(entry => entry.id === item.id ? item : entry) :
    [item,...state.accessories];
  const loans = state.loans.map(loan => loan.accessoryId === item.id ? {...loan,game:name} : loan);
  if (commit({...state,accessories,loans})) {
    modal = null;
    if (!values.id) { accessoryCategory = ''; accessoryQuery = ''; }
    render(Boolean(values.id));
    notify(values.id ? '配件已更新' : '配件已添加');
  }
}

function accessoryQuantityField(label,values) {
  return modalField(label,'quantityText',values.quantityText,{inputmode:'numeric',maximum:4});
}

function accessoryQuantity(value, max) {
  const text = String(value || '').trim();
  const quantity = Number(text);
  return /^\d{1,4}$/.test(text) && quantity > 0 && quantity <= max ? quantity : null;
}

function openAccessorySale(item, sale) {
  if (!sale && !accessoryInventory(item).available) return notify('这件配件没有在手库存');
  showModal('accessory-sale',(sale ? '编辑售出 · ' : '售出 · ') + item.name,{
    accessoryId:item.id,saleId:sale?.id,quantityText:String(sale?.quantity || 1),
    priceText:cashInput(sale?.salePrice),saleShipping:cashInput(sale?.saleShipping),
    saleFeeRate:cashInput(sale ? sale.saleFeeRate : defaultFeeRate),date:sale?.saleDate || today()
  },modal);
}

function accessorySaleForm(values) {
  return '<div class="form-panel">' + accessoryQuantityField('售出数量',values) +
    modalField('售出总价','priceText',values.priceText,{inputmode:'decimal',maximum:10,placeholder:'这一笔合计'}) +
    modalField('运费','saleShipping',values.saleShipping,{inputmode:'decimal',maximum:10,placeholder:'我支付的金额（元），可选'}) +
    feeFields('saleFeeRate',values.saleFeeRate,values.priceText) + modalField('售出日期','date',values.date,{type:'date'}) + '</div>' +
    button(values.saleId ? '保存修改' : '确认登记售出','save-accessory-sale','primary full') +
    (values.saleId ? button('取消这笔售出','delete-accessory-sale','secondary full') : '');
}

function saveAccessorySale(values, remove = false) {
  const item = accessoryBy(values.accessoryId);
  const sales = accessorySales(item);
  const started = sales.find(sale => sale.id === values.saleId);
  if (!item || (values.saleId && !started)) return notify('找不到这笔配件记录');
  let updated = sales.filter(sale => sale.id !== values.saleId);
  if (!remove) {
    const quantity = accessoryQuantity(values.quantityText,accessoryInventory(item).available + (started?.quantity || 0));
    if (quantity === null) return notify('售出数量须为整数，且不能超过可用数量');
    const amounts = readSaleAmounts(values);
    if (!amounts) return;
    const sale = {id:started?.id || id(),quantity,...amounts,saleDate:values.date};
    updated = started ? sales.map(entry => entry.id === sale.id ? sale : entry) : [...sales,sale];
  }
  const newSale = !remove && !started;
  const preferences = newSale ? {...state.preferences,flowMode:'sold',resumeFlow:true} : state.preferences;
  const accessories = state.accessories.map(entry => entry.id === item.id ? {...entry,sales:updated} : entry);
  if (commit({...state,accessories,preferences})) {
    modal = remove ? modal.previous?.previous : modal.previous;
    if (remove && modal?.type === 'accessory-sale-detail') modal = modal.previous;
    if (newSale) { page = 'flow'; mode = 'sold'; modal = null; }
    render(!newSale);
    notify(remove ? '已取消售出' : started ? '售出记录已更新' : '已登记售出');
  }
}
