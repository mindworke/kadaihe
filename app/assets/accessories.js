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

function accessoryMetrics() {
  const month = today().slice(0,7);
  return state.accessories.reduce((totals, item) => ({
    count:totals.count + item.remaining,
    cost:totals.cost + (item.price ?? 0),
    added:totals.added + (item.date?.startsWith(month) ? item.quantity : 0)
  }),{count:0,cost:0,added:0});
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
  const visible = state.accessories.filter(item =>
    (!accessoryCategory || item.category === accessoryCategory) &&
    (!needle || [item.name,item.model,item.spec,item.compatibility,item.location]
      .some(value => lower(value).includes(needle)))
  ).sort((a,b) => compareAccessories(a,b,order));
  if (!visible.length) {
    if (needle || accessoryCategory) return empty('search','没找到配件','试试其他名称或类别');
    return empty('accessory','还没有主机或配件','把主机、手柄和买过的配件记在这里。',
      button('添加第一件','add-accessory','primary'));
  }
  return '<div class="accessory-list">' + visible.map(item => {
    const label = [item.compatibility,item.model,item.spec].filter(Boolean).join(' · ');
    return itemAction(accessoryImage(item,'accessory-thumb') + '<span class="accessory-copy"><strong>' +
      e(item.name) + '</strong><small>' + e(label || accessoryCategories[item.category]) +
      '</small><small>在手 ' + item.remaining + ' / ' + item.quantity + ' 件</small></span>' +
      '<span class="accessory-value"><strong>' + price(item.price) + '</strong>' + icon('right',15) + '</span>',
      'accessory-detail',item,'accessory-card panel');
  }).join('') + '</div>';
}

function accessoriesScreen() {
  const totals = accessoryMetrics();
  const metrics = [['配件投入',price(totals.cost)],['在手件数',totals.count + ' 件'],['本月新增','+' + totals.added]];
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
    button(icon('plus',29),'add-accessory','fab','aria-label="添加配件"') + navigation();
}

function openAccessoryEditor(item) {
  const draft = item ? {...item,priceText:cashInput(item.price),quantityText:String(item.quantity),
    remainingText:item.remaining === item.quantity ? '' : String(item.remaining)} :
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
    modalField('剩余数量','remainingText',values.remainingText,{...numberInput,placeholder:'默认等于购入数量'}) +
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
  const optional = [['适用机型',item.compatibility],['型号 / 版本',item.model],['规格',item.spec],
    ['购入日期',item.date],['购买渠道',item.channel],['收纳位置',item.location],['保修到期',item.warranty],
    ['备注',item.note]];
  return (item.cover ? accessoryImage(item,'accessory-photo-preview',item.name + '的配件照片') : '') +
    '<div class="form-panel">' + row('分类',accessoryCategories[item.category]) + row('已付总价',price(item.price)) +
    row('购入数量',item.quantity + ' 件') + row('剩余数量',item.remaining + ' 件') +
    optional.filter(([,value]) => value).map(([label,value]) => row(label,value)).join('') + '</div>' +
    itemAction('编辑配件','edit-accessory',item,'primary full') +
    itemAction('删除配件','delete-accessory',item,'secondary full');
}

function saveAccessory(values) {
  const name = values.name.trim();
  const amount = parsePrice(values.priceText);
  const quantityInput = values.quantityText.trim();
  const remainingInput = values.remainingText.trim();
  const quantity = Number(quantityInput);
  const remaining = remainingInput ? Number(remainingInput) : quantity;
  if (!name || name.length > 120) return notify('请填写配件名称');
  if (!Object.prototype.hasOwnProperty.call(accessoryCategories,values.category)) return notify('请选择配件分类');
  if (!/^\d{1,4}$/.test(quantityInput) || quantity < 1) return notify('购入数量须为 1 到 9999 的整数');
  if ((remainingInput && !/^\d{1,4}$/.test(remainingInput)) || remaining > quantity)
    return notify('剩余数量须为 0 到购入数量之间的整数');
  if (Number.isNaN(amount)) return notify('请输入正确的金额，最多两位小数');
  if (values.warranty && values.date && values.warranty < values.date) return notify('保修到期日早于购入日期');
  const item = {id:values.id || id(),name,category:values.category,quantity,remaining,price:amount,
    cover:values.cover || '',createdAt:values.createdAt || Date.now()};
  for (const key of ['compatibility','model','spec','date','channel','location','warranty','note'])
    item[key] = (values[key] || '').trim();
  const accessories = values.id ? state.accessories.map(entry => entry.id === item.id ? item : entry) :
    [item,...state.accessories];
  if (commit({...state,accessories})) {
    modal = null;
    if (!values.id) { accessoryCategory = ''; accessoryQuery = ''; }
    render(Boolean(values.id));
    notify(values.id ? '配件已更新' : '配件已添加');
  }
}
