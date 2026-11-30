'use strict';

// Collection statistics: built-in NS/NS2 catalog plus user-maintained entries.
// Never count sold copies as owned. A title's NS and NS2 releases are distinct.
const gameGenres = ['赛车竞速','格斗','战棋策略','动作冒险','角色扮演','动作角色扮演','平台跳跃','射击','模拟经营','生存建造','体育运动','体感健身','多人派对','益智解谜','卡牌构筑','随机地牢','银河恶魔城','音乐节奏','即时战略','回合制策略','视觉小说','恐怖生存','沙盒创造','桌游棋牌','休闲治愈','其他','未分类'];
function titleKey(name) {
  return String(name || '').normalize('NFKC').toLowerCase()
    .replace(/马里奥/g,'马力欧').replace(/异度之刃/g,'异度神剑').replace(/决定版/g,'终极版')
    .replace(/喷射战士/g,'斯普拉遁').replace(/咚奇刚/g,'森喜刚').replace(/歧路旅人/g,'八方旅人')
    .replace(/鬼屋/g,'路易吉洋馆').replace(/马力欧赛车/g,'马力欧卡丁车')
    .replace(/(?:nintendo)?switch2edition$|(?:ns[12]|switch[12])$/g,'')
    .replace(/[\s\p{P}\p{S}]/gu,'')
    .replace(/^马力欧卡丁车8$/,'马力欧卡丁车8豪华版')
    .replace(/^动森$/,'集合啦动物森友会').replace(/^马力欧奥德赛$/,'超级马力欧奥德赛')
    .replace(/^异度神剑1$/,'异度神剑终极版');
}
function seriesName(name) {
  const key=titleKey(name);
  const aliases={'马力欧卡丁车':'马力欧卡丁车','马力欧派对':'马力欧派对','异度神剑':'异度神剑','斯普拉遁':'斯普拉遁','路易吉洋馆':'路易吉洋馆','森喜刚':'森喜刚'};
  return Object.prototype.hasOwnProperty.call(aliases,key) ? aliases[key] : String(name || '').trim();
}
function statPlatform(item) {return item.platform === 'ns2' ? 'ns2' : 'ns1';}
function statKey(name,platform) {return statPlatform({platform})+'|'+titleKey(name);}
function catalogMatch(item) {
  const name=titleKey(item.name);
  if(!name) return null;
  return catalog.find(x=>titleKey(x[0])===name && statPlatform({platform:x[3]})===statPlatform(item)) ||
    catalog.find(x=>titleKey(x[0])===name) || null;
}
function statSeries(item) {return seriesName(item.series || catalogMatch(item)?.[1] || '');}
function inferGenre(item) {
  const match=catalogMatch(item);
  const name=titleKey(match?.[0] || item.name);
  const series=statSeries(item);
  const rules=[
    ['赛车竞速',/马力欧卡丁车|飞天骑士|极限竞速|赛车|mariokart/],
    ['多人派对',/马力欧派对|胡闹厨房|overcooked/],
    ['格斗',/明星大乱斗|街头霸王|拳皇|铁拳|罪恶装备/],
    ['战棋策略',/火焰之纹章|三角战略|皇家骑士团|战场女武神/],
    ['模拟经营',/动物森友会|星露谷|牧场物语|pokopia|波克比亚|双点/],
    ['体感健身',/健身环|有氧拳击|fitness/],
    ['体育运动',/switch运动|easports|马力欧网球|马力欧高尔夫|足球|篮球/],
    ['卡牌构筑',/杀戮尖塔|小丑牌|月圆之夜|slaythespire|balatro/],
    ['随机地牢',/哈迪斯|死亡细胞|以撒|挺进地牢|hades/],
    ['银河恶魔城',/空洞骑士|密特罗德生存恐惧|奥日/],
    ['视觉小说',/逆转裁判|大逆转裁判|命运石之门|弹丸论破|十三机兵/],
    ['射击',/斯普拉遁|毁灭战士|无主之地|密特罗德究极/],
    ['益智解谜',/俄罗斯方块|奇诺比奥队长|脑锻炼|puyo/],
    ['音乐节奏',/太鼓之达人|太鼓达人|节奏海拉鲁/],
    ['即时战略',/皮克敏/],
    ['回合制策略',/文明[0-9vi]*|文明帝国|陷阵之志/],
    ['沙盒创造',/我的世界|创世小玩家|minecraft/],
    ['生存建造',/泰拉瑞亚|饥荒|方舟生存/],
    ['恐怖生存',/生化危机|零濡鸦|寂静岭/],
    ['桌游棋牌',/世界游戏大全|大富翁|麻将/],
    ['休闲治愈',/潜水员戴夫/],
    ['动作角色扮演',/怪物猎人崛起|怪物猎人荒野|巫师3|上古卷轴|暗黑破坏神|艾尔登法环/],
    ['角色扮演',/异度神剑|宝可梦|勇者斗恶龙|八方旅人|女神异闻录|怪物猎人物语|纸片马力欧/],
    ['平台跳跃',/超级马力欧|星之卡比|蔚蓝|森喜刚/],
    ['动作冒险',/塞尔达|路易吉洋馆|猎天使魔女|双人成行/]
  ];
  return rules.find(([,re])=>re.test(name)||re.test(titleKey(series)))?.[0] || '未分类';
}
function genreOf(item) {return gameGenres.includes(item.genre) ? item.genre : inferGenre(item);}
function seriesEntries(name, records, extras={}) {
  const canonical=seriesName(name);
  const result=new Map();
  const add=(title,platform,owned=false,itemId='')=>{
    if(!String(title||'').trim()) return;
    const key=statKey(title,platform), old=result.get(key);
    if(!old) result.set(key,{name:title,platform:statPlatform({platform}),owned,itemId});
    else if(owned&&!old.owned) result.set(key,{...old,owned:true,itemId});
  };
  for(const entry of catalog) if(seriesName(entry[1])===canonical) add(entry[0],entry[3]);
  for(const [key,list] of Object.entries(extras||{})) if(seriesName(key)===canonical && Array.isArray(list)) {
    for(const entry of list) if(entry && typeof entry.name==='string') add(entry.name,entry.platform);
  }
  for(const item of records) if(statSeries(item)===canonical) add(item.name,item.platform,!item.status||item.status==='owned',item.id);
  return [...result.values()].sort((a,b)=>a.platform.localeCompare(b.platform)||a.name.localeCompare(b.name,'zh-CN'));
}
function salesTotals(items) {
  let gain=0,loss=0,unknown=0;
  for(const item of items) {
    if(!Number.isInteger(item.price)||!Number.isInteger(item.salePrice)){unknown++;continue;}
    const delta=item.salePrice-(Number.isInteger(item.saleShipping)?item.saleShipping:0)-item.price;
    if(delta>0) gain+=delta; else if(delta<0) loss+=-delta;
  }
  return {gain,loss,net:gain-loss,unknown};
}
