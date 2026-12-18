
(() => {
'use strict';
const M = CalendarModel;
const dialogs = CalendarDialogs;
const T = CalendarThemes;
const $ = id => document.getElementById(id);
const fields = id => $(id).elements;
const key = 'my-shift-calendar:v1:' + new URL('./',location.href).pathname;
const today = () => M.dateKey(new Date());
const monthName = new Intl.DateTimeFormat('ru-RU',{month:'long',timeZone:'UTC'});
const dayName = new Intl.DateTimeFormat('ru-RU',{dateStyle:'long',timeZone:'UTC'});
const dateLabel = date => dayName.format(new Date(date+'T00:00:00Z'));
const numberOrNull = input => input.value === '' ? null : input.valueAsNumber;
let data = M.empty();
let view = today().slice(0,7)+'-01';
let selected, paymentId, nextImport, setupStep, installPrompt, storageIssue;
const dayPayDrafts = new Map();
let screen = 'calendar';
function status(message,error=false) {
  $('status').textContent = message;
  $('status').classList.toggle('error',error);
  $('status').classList.toggle('show-status',error);
}
try {
  const raw = localStorage.getItem(key);
  if (raw !== null) {
    const saved = JSON.parse(raw);
    if (!M.validate(saved)) throw new Error('Invalid storage');
    data = saved;
  }
} catch {
  storageIssue = true;
  status('Не удалось прочитать локальные данные. Можно восстановить их из копии.',true);
}
data.appearance=T.migrate(data.appearance??T.initial());
T.apply(data.appearance);
function commit(next) {
  next.appearance ??= T.initial();
  if (!M.validate(next)) { alert('Проверьте введённые данные.'); return false; }
  try {
    localStorage.setItem(key,JSON.stringify(next));
  } catch {
    status('Не удалось сохранить данные. Проверьте доступ к хранилищу и повторите.',true);
    alert('Сохранение не удалось. Изменения в форме сохранены до её закрытия.');
    return false;
  }
  data = next;
  T.apply(data.appearance);
  currentTheme=T.activeId(data.appearance);
  storageIssue = false;
  status('Изменения сохранены в этом браузере.');
  render();
  return true;
}
function node(tag,content,className) {
  const element = document.createElement(tag);
  if (content !== undefined) element.textContent = content;
  if (className) element.className = className;
  return element;
}
function money(cents) {
  return new Intl.NumberFormat('ru-RU',{
    style:'currency',currency:data.settings?.currency ?? 'RUB', maximumFractionDigits:2
  }).format(cents/100);
}
const tags = {work:'С',extra:'П',off:'В',leave:'Отп',sick:'Б',absence:'Отг'};
const captions = {forecast:'Прогноз за месяц',earned:'Начислено по факту',paid:'Получено за месяц',
  balance:'Остаток к выплате',income:'Доп. доходы',expense:'Расходы',net:'Итог с учётом расходов'};
function plannedPayments(y,m) {
  const settings = data.settings;
  if (!settings) return [];
  return ['advance','salary'].filter(kind=>settings[kind]!==null).map(kind=>({
    kind,date:M.key(y,m,Math.min(settings[kind],M.monthLength(y,m)))
  })).sort((a,b)=>a.date.localeCompare(b.date));
}
function render() {
  const {y,m} = M.split(view);
  const prefix = view.slice(0,7);
  const settings = data.settings;
  $('welcome').hidden = !!settings;
  $('month').textContent = monthName.format(new Date(view+'T00:00:00Z'))+' '+y;
  $('schedule').textContent = settings ? ({manual:'Ручной график',custom:'Произвольный цикл'}[settings.mode] ?? 'График '+settings.mode) : 'График ещё не настроен';
  $('prev').disabled = prefix === '1000-01';
  $('next').disabled = prefix === '9999-12';
  const plans = plannedPayments(y,m);
  const list = data.payments.filter(p=>p.period===prefix).sort((a,b)=>b.date.localeCompare(a.date));
  const paymentDates = new Set(data.payments.map(p=>p.date));
  const moved = M.movedDates(data);
  const grid = document.createDocumentFragment();
  const offset = (new Date(Date.UTC(y,m,1)).getUTCDay()+6)%7;
  for (let i=0;i<offset;i++) grid.append(node('span'));
  for (let d=1;d<=M.monthLength(y,m);d++) {
    const date = M.key(y,m,d);
    const {record,type} = M.info(data,date);
    const movedTo = moved.get(date);
    const transfer = data.transfers?.[date];
    const color = transfer ? 'transfer' : movedTo ? 'moved' : type;
    const cell = node('button',undefined,'cell '+color+(date===today()?' today':''));
    cell.dataset.date = date;
    cell.append(node('span',d,'date-number'));
    const tagText = transfer ? 'Отр' : movedTo ? 'Пер' : tags[type];
    const doubled = transfer && M.isShift(type);
    if (tagText) cell.append(node('span',tagText+(doubled?' ×2':''),'tag'));
    if (date===today()) cell.setAttribute('aria-current','date');
    const accessibleMarks = [
      transfer && 'отработка за '+dateLabel(transfer.from),
      transfer && M.isShift(type) && 'две смены в этот день: '+M.types[type].toLowerCase()+' и отработка',
      !movedTo && type==='extra' && 'подработка',
      movedTo && 'смена перенесена на '+dateLabel(movedTo),
      transfer?.done || (!movedTo && record?.done) ? 'учтено в фактическом заработке' : null,
      record?.note && 'есть заметка',
      paymentDates.has(date) || plans.some(p=>p.date===date) ? 'дата выплаты' : null
    ];
    cell.setAttribute('aria-label',[dateLabel(date),movedTo ? null : M.types[type],...accessibleMarks].filter(Boolean).join(', '));
    cell.onclick = () => openDay(date);
    grid.append(cell);
  }
  $('grid').replaceChildren(grid);
  const totals = M.stats(data,y,m,moved);
  const dl = node('dl');
  for (const [id,label] of Object.entries(captions)) {
    const row = node('div');
    const title = id==='balance' && totals.balance<0 ? 'Получено сверх начислений' : label;
    row.append(node('dt',title),node('dd',money(id==='balance'?Math.abs(totals[id]):totals[id])));
    dl.append(row);
  }
  $('summary').replaceChildren(dl);
  $('counts').textContent = 'Смены: '+totals.worked+' из '+totals.shifts+' подтверждено · Подработки: '+totals.extra+' · Отработки: '+totals.madeUp;
  renderMonthGlance(totals,moved);
  renderInsights(totals,y,m,moved);
  const payments = $('payments');
  payments.replaceChildren();
  for (const plan of plans) payments.append(node('p',M.kinds[plan.kind]+' по плану · '+dateLabel(plan.date),'planned'));
  if (!list.length) payments.append(node('p','За этот месяц поступлений пока нет.','planned'));
  for (const p of list) {
    const button = node('button',undefined,'payment');
    const details = node('span',M.kinds[p.kind],'pay-text');
    details.append(node('small',dateLabel(p.date)+(p.note?' · '+p.note:'')));
    button.append(node('i',undefined,'dot '+p.kind),details,node('strong',money(Math.round(p.amount*100))),node('span','›','chev'));
    button.onclick = () => openPayment(p);
    payments.append(button);
  }
  if (list.length) {
    const total = list.reduce((sum,p)=>sum+Math.round(p.amount*100),0);
    const monthName = new Intl.DateTimeFormat('ru-RU',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(y,m,1)));
    const card = node('div',undefined,'payments-total');
    card.append(node('span','Всего выплат за '+monthName+':'),node('strong',money(total)));
    payments.append(card);
  }
}
function weeklyForecast(y,m,moved) {
  const out = [0,0,0,0];
  for (let d=1; d<=M.monthLength(y,m); d++) {
    const date = M.key(y,m,d), w = Math.min(3,Math.floor((d-1)/7));
    if (!moved.has(date)) out[w] += Math.round(M.info(data,date).pay*100);
    const transfer = data.transfers?.[date];
    if (transfer) out[w] += Math.round(transfer.amount*100);
  }
  return out;
}
function renderInsights(totals,y,m,moved) {
  const prevDate = new Date(Date.UTC(y,m-1,1));
  const prev = M.stats(data,prevDate.getUTCFullYear(),prevDate.getUTCMonth(),moved);
  const diff = totals.forecast-prev.forecast;
  const hero = node('div',undefined,'hero-card');
  hero.append(node('span','Прогноз заработка за месяц','glance-label'),node('strong',money(totals.forecast),'hero-value'));
  if (prev.forecast>0) {
    const pct = (diff/prev.forecast*100).toFixed(1).replace('.',',').replace('-','');
    hero.append(node('span',(diff>=0?'↑ +':'↓ −')+money(Math.abs(diff))+'  ·  '+pct+'% к прошлому месяцу',diff>=0?'delta up':'delta down'));
  }
  const weeks = weeklyForecast(y,m,moved), max = Math.max(...weeks,1), len = M.monthLength(y,m);
  const now = today(), here = now.slice(0,7)===M.key(y,m,1).slice(0,7) ? Math.min(3,Math.floor((Number(now.slice(8))-1)/7)) : weeks.indexOf(Math.max(...weeks));
  const labels = ['1–7','8–14','15–21','22–'+len];
  const chart = node('div',undefined,'week-chart');
  weeks.forEach((value,i)=>{
    const col = node('div',undefined,'week-col'+(i===here?' now':''));
    const bar = node('i'); bar.style.height = Math.max(4,Math.round(value/max*100))+'%';
    bar.title = money(value);
    col.append(bar,node('span',labels[i]));
    chart.append(col);
  });
  hero.append(chart);
  const avg = totals.shifts ? Math.round(totals.forecast/totals.shifts) : 0;
  const tiles = node('div',undefined,'tile-grid');
  for (const [title,value] of [['Смены',String(totals.shifts)],['Подтверждено',totals.worked+' из '+totals.shifts],['Средний доход за смену',money(avg)],['Начислено по факту',money(totals.earned)]]) {
    const tile = node('div',undefined,'mini-tile');
    tile.append(node('span',title,'glance-label'),node('strong',value));
    tiles.append(tile);
  }
  const share = totals.forecast+totals.income>0 ? Math.min(100,Math.round(totals.expense/(totals.forecast+totals.income)*100)) : 0;
  const exp = node('div',undefined,'expense-card');
  const ring = node('div',undefined,'ring'); ring.style.setProperty('--p',share+'%'); ring.append(node('span',share+'%'));
  const txt = node('div'); txt.append(node('span','Расходы за месяц','glance-label'),node('strong',money(totals.expense),'hero-sub'),node('span','Доп. доходы: '+money(totals.income),'glance-detail'));
  exp.append(txt,ring);
  const note = node('p','Прогноз рассчитан на основе текущего графика смен.','info-note');
  $('insights').replaceChildren(hero,tiles,exp,note);
}
function renderMonthGlance(totals,moved) {
  const next = findNextShift(moved);
  const nextTile = node('button',undefined,'next-shift-tile');
  nextTile.type = 'button';
  if (next) {
    const until = next.offset===0?'сегодня':next.offset===1?'завтра':'через '+next.offset+' дн.';
    const type = next.transfer?'Отработка':next.type==='extra'?'Подработка':'Рабочая смена';
    nextTile.append(node('span','Ближайшая смена · '+until,'glance-label'),
      node('strong',dateLabel(next.date),'glance-date'),
      node('span',type+' · '+money(Math.round(next.pay*100)),'glance-detail'));
  } else if (data.settings) {
    nextTile.append(node('span','Ближайшая смена','glance-label'),
      node('strong','Не запланирована','glance-date'),
      node('span','Проверь настройки графика или отметь смену вручную.','glance-detail'));
  } else {
    nextTile.append(node('span','Календарь ещё не настроен','glance-label'),
      node('strong','Добавь график','glance-date'),
      node('span','Ставка и цикл помогут рассчитать смены и заработок.','glance-detail'));
  }
  if (next) { nextTile.append(node('span','›','chev')); nextTile.onclick = () => openDay(next.date); } else nextTile.disabled = true;
  $('nextShift').replaceChildren(nextTile);
  $('nextShift').hidden=false;
  const compact=[
    ['Смены',String(totals.shifts),'в графике'],
    ['Начислено',money(totals.earned),'по факту'],
    ['Прогноз',money(totals.forecast),'за месяц']
  ];
  const cards=compact.map(([title,value,sub])=>{
    const card=node('div',undefined,'quick-stat');
    card.append(node('span',title,'glance-label'),node('strong',value),node('span',sub,'glance-detail'));
    return card;
  });
  $('quickStats').replaceChildren(...cards);
}
function findNextShift(moved) {
  const first=M.day(today());
  for(let offset=0;offset<366;offset++) {
    const date=new Date((first+offset)*86400000).toISOString().slice(0,10);
    if (moved.has(date)) continue;
    const {record,type,pay}=M.info(data,date);
    const transfer=data.transfers?.[date];
    if (transfer ? !transfer.done : M.isShift(type) && !record?.done) {
      return {date,offset,type,pay,transfer:Boolean(transfer)};
    }
  }
  return null;
}
function move(delta) {
  const {y,m} = M.split(view);
  const target = new Date(Date.UTC(y,m+delta,1)).toISOString().slice(0,10);
  if (M.validDate(target)) { view=target; render(); }
}
$('openSettings').onclick = () => $('settings').click();
$('prev').onclick = () => move(-1);
$('next').onclick = () => move(1);
$('today').onclick = () => { view=today().slice(0,7)+'-01'; render(); openScreen('calendar'); };
$('monthPicker').onclick = () => {
  $('monthInput').value=view.slice(0,7);
  dialogs.open($('monthDialog'));
};
$('jumpMonth').onclick = () => {
  const target=$('monthInput').value;
  if (!M.validDate(target+'-01')) { $('monthInput').reportValidity(); return; }
  view=target+'-01';
  render();
  openScreen('calendar',false);
  dialogs.close($('monthDialog'));
};
function openScreen(name, scroll = true) {
  const target = $(name+'Screen') ?? $('calendarScreen');
  name = target.dataset.screen;
  target.hidden = false;
  screen = name;
  for (const panel of document.querySelectorAll('section[data-screen]')) {
    if (panel !== target) panel.hidden = true;
  }
  for (const button of document.querySelectorAll('[data-open]')) {
    if (button.dataset.open === name) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  }
  $('period').hidden = name === 'more';
  $('brandTitle').textContent = {calendar:'Мой график',summary:'Итоги',payments:'Выплаты',more:'Ещё'}[name] ?? 'Мой график';
  $('brandIcon').innerHTML = document.querySelector('[data-open="'+name+'"] span').innerHTML;
  $('today').hidden = name === 'more';
  document.body.dataset.screen = name;
  if (name === 'more') populateThemeForm(data.appearance);
  else T.apply(data.appearance);
  if (scroll) window.scrollTo(0,0);
}
const colorLabels={
  paper:'Фон приложения',card:'Карточки',field:'Поля и элементы',
  ink:'Основной текст',muted:'Вторичный текст',line:'Границы',
  accent:'Акцентный цвет',work:'Рабочий день',extra:'Подработка',
  off:'Выходной',leave:'Отпуск',sick:'Больничный',
  absence:'Отгул',transfer:'Отработка',moved:'Перенесённая смена'
};
function fillThemeSelect(select,ids) {
  select.replaceChildren(...ids.map(id=>new Option(T.palettes[id].name,id)));
}
function themeFormAppearance() {
  const f=fields('themeForm');
  return {...data.appearance,mode:f.mode.value,fixedTheme:f.fixedTheme.value,
    dayTheme:f.dayTheme.value,nightTheme:f.nightTheme.value};
}
function themeEditorColors() {
  return Object.fromEntries([...$('themeColors').querySelectorAll('input[type="color"]')]
    .map(input=>[input.name,input.value]));
}
function populateThemeEditor(id) {
  const colors=T.resolved(data.appearance,id);
  for(const input of $('themeColors').querySelectorAll('input[type="color"]')) input.value=colors[input.name];
}
function updateThemePreview() {
  const f=fields('themeForm');
  $('fixedThemeField').hidden=f.mode.value!=='fixed';
  $('automaticThemeFields').hidden=f.mode.value!=='automatic';
  const appearance=themeFormAppearance();
  const active=T.activeId(appearance);
  const editingActive=f.editTheme.value===active;
  const editorColors=themeEditorColors();
  const colors=T.apply(appearance,active,editingActive?editorColors:null);
  const previewColors=editingActive?colors:{...T.resolved(appearance,f.editTheme.value),...editorColors};
  const previews=['accent','work','off','leave','sick','extra'].map(key=>{
    const swatch=node('span',undefined,'theme-swatch');
    swatch.title=colorLabels[key];
    swatch.setAttribute('aria-label',colorLabels[key]);
    swatch.style.backgroundColor=previewColors[key];
    return swatch;
  });
  $('themePreview').replaceChildren(...previews);
}
function populateThemeForm(appearance) {
  const f=fields('themeForm');
  if(!f.fixedTheme.options.length) fillThemeSelect(f.fixedTheme,Object.keys(T.palettes));
  if(!f.dayTheme.options.length) fillThemeSelect(f.dayTheme,Object.keys(T.palettes).filter(id=>T.palettes[id].group==='light'));
  if(!f.nightTheme.options.length) fillThemeSelect(f.nightTheme,Object.keys(T.palettes).filter(id=>T.palettes[id].group==='dark'));
  if(!f.editTheme.options.length) fillThemeSelect(f.editTheme,Object.keys(T.palettes));
  f.mode.value=appearance.mode;
  f.fixedTheme.value=appearance.fixedTheme;
  f.dayTheme.value=appearance.dayTheme;
  f.nightTheme.value=appearance.nightTheme;
  f.editTheme.value=appearance.mode==='fixed'?appearance.fixedTheme:T.activeId(appearance);
  populateThemeEditor(f.editTheme.value);
  updateThemePreview();
}
for(const key of T.keys) {
  const label=node('label',undefined,'theme-color-field');
  label.append(document.createTextNode(colorLabels[key]));
  const input=document.createElement('input');
  input.type='color';
  input.name=key;
  input.setAttribute('aria-label',colorLabels[key]);
  input.oninput=updateThemePreview;
  label.append(input);
  $('themeColors').append(label);
}
for(const select of document.querySelectorAll('#themeForm select')) select.addEventListener('change',()=>{
  if(select.name==='editTheme') populateThemeEditor(select.value);
  updateThemePreview();
});
$('resetTheme').onclick=()=>{
  const colors=T.palettes[fields('themeForm').editTheme.value].colors;
  for(const input of $('themeColors').querySelectorAll('input[type="color"]')) input.value=colors[input.name];
  updateThemePreview();
};
$('themeForm').onsubmit=event=>{
  event.preventDefault();
  const appearance=themeFormAppearance();
  const editId=fields('themeForm').editTheme.value;
  const colors=themeEditorColors();
  const base=T.palettes[editId].colors;
  const isDefault=T.keys.every(key=>colors[key].toLowerCase()===base[key].toLowerCase());
  appearance.overrides={...appearance.overrides};
  if(isDefault) delete appearance.overrides[editId];
  else appearance.overrides[editId]=colors;
  if(commit({...data,appearance})) {
    populateThemeForm(data.appearance);
    openScreen('more',false);
  }
};
let currentTheme=T.activeId(data.appearance);
setInterval(()=>{
  const next=T.activeId(data.appearance);
  if(next!==currentTheme) {
    currentTheme=next;
    T.apply(data.appearance);
    if(!document.getElementById('moreScreen').hidden) updateThemePreview();
  }
},60_000);
$('home').onclick = () => openScreen('calendar');
for (const button of document.querySelectorAll('[data-open]')) button.onclick = () => openScreen(button.dataset.open);
window.addEventListener('pageshow',()=>openScreen(screen,false));
document.addEventListener('visibilitychange',()=>{
  if (!document.hidden) {
    currentTheme=T.activeId(data.appearance);
    T.apply(data.appearance);
    if(screen==='more') updateThemePreview();
    openScreen(screen,false);
  }
});
$('toggleLegend').onclick=()=>{
  const legend = $('legend');
  legend.hidden = !legend.hidden;
  $('toggleLegend').setAttribute('aria-expanded',String(!legend.hidden));
};
for (const [type,label] of Object.entries({...M.types,transfer:'Отработка',moved:'Смена перенесена'}).filter(([type])=>type!=='none')) {
  const entry=node('span');
  const short = {transfer:'Отр',moved:'Пер'}[type] ?? tags[type];
  entry.append(node('i',undefined,type),document.createTextNode((short?short+' — ':'')+label));
  $('legend').append(entry);
}
$('legend').append(node('span','✓ Учтено в заработке'),node('span','• Заметка'),node('span','◇ Выплата'));
function showSetupStep(step, phase) {
  setupStep=step;
  $('step1').hidden=step!==1;
  $('step2').hidden=step!==2;
  const f=fields('setupForm');
  f.rate.disabled=f.sickRate.disabled=f.currency.disabled=f.advance.disabled=f.salary.disabled=step!==2;
  $('back').hidden=step===1;
  $('forward').textContent=step===1?'Далее':'Сохранить';
  $('setupTitle').textContent=step===1?'Настройка графика':'Ставка и выплаты';
  showScheduleFields(phase);
}
const cleanPattern = value => value.toUpperCase().replace(/[\s,;/-]/g,'');
function showScheduleFields(phase) {
  const f=fields('setupForm');
  $('anchorField').hidden=f.mode.value==='manual';
  $('customField').hidden=f.mode.value!=='custom';
  f.anchor.required=setupStep===1 && !$('anchorField').hidden;
  f.anchor.disabled=setupStep!==1 || $('anchorField').hidden;
  f.pattern.disabled=setupStep!==1 || $('customField').hidden;
  f.pattern.setCustomValidity('');
  const pattern=M.cycle(f.mode.value,cleanPattern(f.pattern.value));
  const validPattern=/^[РВ]{1,60}$/.test(pattern);
  const currentPhase=phase ?? Number(f.phase.value);
  $('phaseField').hidden=!validPattern;
  f.phase.disabled=setupStep!==1 || !validPattern;
  f.phase.replaceChildren(...(validPattern ? Array.from(pattern,(mark,i)=>
    new Option(`День ${i+1} · ${mark==='Р'?'смена':'выходной'}`,i+1)) : []));
  f.phase.value=String(currentPhase>0 && currentPhase<=pattern.length?currentPhase:1);
  $('phaseHelp').textContent=f.mode.value==='5/2'?
    'Если работаешь с понедельника по пятницу, понедельник — день 1, суббота — день 6.':
    'Если начал с середины цикла, выбери его день на дату начала учёта.';
}
function openSetup() {
  const s=data.settings;
  const f=fields('setupForm');
  f.mode.value=s?.mode ?? 'manual';
  f.anchor.value=s?.anchor ?? today();
  f.pattern.value=s?.pattern ?? '';
  f.rate.value=s?.rate ?? '';
  f.sickRate.value=s?.sickRate ?? '';
  f.currency.value=s?.currency ?? 'RUB';
  f.currency.setCustomValidity('');
  f.advance.value=s?.advance ?? '';
  f.salary.value=s?.salary ?? '';
  showSetupStep(1,s?.phase??1);
  dialogs.open($('setup'),{save:()=>submitSetup(true)});
}
$('start').onclick=$('settings').onclick=openSetup;
$('back').onclick=()=>showSetupStep(1);
fields('setupForm').mode.onchange=()=>showScheduleFields();
fields('setupForm').pattern.oninput=()=>showScheduleFields();
fields('setupForm').currency.oninput=e=>e.target.setCustomValidity('');
$('setupForm').onsubmit=e=>{
  e.preventDefault();
  submitSetup(false);
};
function submitSetup(complete) {
  const f=fields('setupForm');
  const mode=f.mode.value;
  const pattern=cleanPattern(f.pattern.value);
  if (setupStep===1) {
    if (mode==='custom' && !/^[РВ]{1,60}$/.test(pattern)) {
      f.pattern.setCustomValidity('Введите от 1 до 60 дней буквами Р и В.');
      f.pattern.reportValidity();
      return;
    }
    showSetupStep(2);
    if (!complete) { f.rate.focus(); return; }
    if (!$('setupForm').reportValidity()) return;
  }
  const currency=f.currency.value.toUpperCase();
  if (!M.currency(currency)) {
    f.currency.setCustomValidity('Введите действующий трёхбуквенный код валюты, например RUB.');
    f.currency.reportValidity();
    return;
  }
  if (data.settings && currency!==data.settings.currency &&
      (Object.keys(data.days).length || data.payments.length) &&
      !confirm('Все записанные суммы будут показаны в новой валюте без пересчёта. Продолжить?')) return;
  const settings={mode,anchor:mode==='manual'?null:f.anchor.value,pattern:mode==='custom'?pattern:'',
    phase:mode==='manual'?1:Number(f.phase.value),rate:numberOrNull(f.rate)??0,
    sickRate:numberOrNull(f.sickRate)??0,currency,advance:numberOrNull(f.advance),salary:numberOrNull(f.salary)};
  if (commit({...data,settings})) dialogs.close($('setup'));
}

function openDay(date) {
  selected=date;
  const {record,planned}=M.info(data,date);
  const movedTo = M.movedDates(data).get(date);
  const transfer = data.transfers?.[date];
  const f=fields('dayForm');
  dayPayDrafts.clear();
  f.type.value=record?.type??'auto';
  f.amount.value=record?.amount??'';
  f.done.checked=record?.done??false;
  f.income.value=record?.income||'';
  f.expense.value=record?.expense||'';
  f.note.value=record?.note??'';
  f.rangeStart.value=f.rangeStart.max=date;
  f.rangeEnd.value=f.rangeEnd.min=date;
  createDayChoices(planned);
  showDayChoices(false);
  $('dayTitle').textContent=dateLabel(date);
  $('baseFields').hidden=Boolean(movedTo);
  $('dayAmount').hidden=Boolean(movedTo);
  f.type.disabled=f.done.disabled=f.amount.disabled=Boolean(movedTo);
  $('movedNotice').hidden=!movedTo;
  $('movedNotice').textContent=movedTo?'Смена перенесена на '+dateLabel(movedTo):'';
  $('openTransfer').textContent=transfer?'Отработка за '+dateLabel(transfer.from):'Назначить отработку';
  $('dayDetails').open=Boolean(record?.income || record?.expense ||
    (!movedTo && !M.isPeriodType(f.type.value) && record?.amount!=null && !record.done));
  $('clearDay').hidden=!record || Boolean(movedTo);
  updateDayFields(Boolean(movedTo));
  dialogs.open($('dayDialog'));
}
function createDayChoices(planned) {
  const choices = Object.entries({auto:'По графику · '+M.types[planned],...M.types}).map(([type,label])=>{
    const button=node('button',undefined,'day-option');
    button.type='button';
    button.dataset.type=type;
    const swatch=node('span',undefined,'swatch '+(type==='auto'?planned:type));
    swatch.setAttribute('aria-hidden','true');
    button.append(swatch,node('span',label));
    button.onclick=()=>chooseDayType(type);
    return button;
  });
  $('dayChoices').replaceChildren(...choices);
}
function showDayChoices(open, focus=false) {
  $('dayChoices').hidden=!open;
  $('openTypes').setAttribute('aria-expanded',String(open));
  if (focus) {
    const target=open?$('dayChoices').querySelector('[aria-pressed="true"]'):$('openTypes');
    target?.focus({preventScroll:true});
  }
}
$('openTypes').onclick=()=>showDayChoices($('dayChoices').hidden,true);
$('dayDialog').addEventListener('keydown',event=>{
  if (event.key==='Escape' && !$('dayChoices').hidden) {
    event.preventDefault();
    showDayChoices(false,true);
  }
});
function chooseDayType(type) {
  const f=fields('dayForm');
  const previous=f.type.value;
  if (type!==previous && (M.isPeriodType(type) || M.isPeriodType(previous))) {
    dayPayDrafts.set(previous,{amount:f.amount.value,done:f.done.checked});
    const draft=dayPayDrafts.get(type);
    f.amount.value=draft?.amount??'';
    f.done.checked=draft?.done??false;
  }
  f.type.value=type;
  updateDayFields(false);
  showDayChoices(false,true);
}
function updateDayFields(moved) {
  const f=fields('dayForm');
  const type=f.type.value==='auto'?M.scheduled(data.settings,selected):f.type.value;
  const isPeriod=!moved && M.isPeriodType(type);
  for (const choice of $('dayChoices').children) {
    const active=choice.dataset.type===f.type.value;
    choice.setAttribute('aria-pressed',String(active));
    if(active) $('currentType').textContent=choice.lastElementChild.textContent;
  }
  $('rangeFields').hidden=!isPeriod;
  f.rangeStart.disabled=f.rangeEnd.disabled=!isPeriod;
  f.rangeStart.required=f.rangeEnd.required=isPeriod;
  f.rangeEnd.setCustomValidity('');
  if (isPeriod) $('rangeFields').append($('dayAmount'));
  else {
    $('dayDetailsTitle').after($('dayAmount'));
    f.rangeStart.value=f.rangeEnd.value=selected;
  }
  $('dayDetailsTitle').textContent=isPeriod?'Доп. доходы и расходы за открытый день':'Оплата, доходы и расходы';
  $('dayDoneHelp').textContent=isPeriod?'Отметь, если оплата подтверждена за все дни периода.':
    'Отметь, когда день отработан или оплата за него подтверждена. До этого сумма входит только в прогноз.';
  const rate=M.defaultPay(data.settings,type);
  f.amount.placeholder=rate?'По ставке · '+rate:'0';
  updateRangeHint();
}
function updateRangeHint() {
  const f=fields('dayForm');
  const start=f.rangeStart.value, end=f.rangeEnd.value;
  const valid=M.validDate(start) && M.validDate(end) && start<=selected && selected<=end;
  const count=valid?M.day(end)-M.day(start)+1:0;
  if (!count) {
    $('rangeHint').textContent='Период должен включать открытый день.';
    return count;
  }
  const inside=date=>start<=date && date<=end;
  const affected=Object.entries(data.transfers??{}).filter(([destination,transfer])=>
    inside(destination) || inside(transfer.from));
  const restored=affected.map(([,transfer])=>transfer.from).filter(date=>
    !inside(date) && M.scheduled(data.settings,date)==='work');
  const summary=affected.length?
    ' · Будут отменены отработки: '+affected.map(([destination,transfer])=>
      dateLabel(destination)+' за '+dateLabel(transfer.from)).join('; ')+
      (restored.length?' · Исходные даты '+restored.map(dateLabel).join(', ')+' вернутся как рабочие смены':''):
    '';
  $('rangeHint').textContent='Дней в периоде: '+count+'. Оплата указана за один день.'+summary;
  return count;
}
for (const input of [fields('dayForm').rangeStart,fields('dayForm').rangeEnd]) input.oninput=()=>{
  fields('dayForm').rangeEnd.setCustomValidity('');
  updateRangeHint();
};
function periodDays(f) {
  const count=updateRangeHint();
  const error=!count?'Период должен включать открытый день.':
    count>3660?'Период слишком большой. Выбери более короткий отрезок.':'';
  if (error) {
    f.rangeEnd.setCustomValidity(error);
    f.rangeEnd.reportValidity();
    return null;
  }
  const start=M.day(f.rangeStart.value);
  return Array.from({length:count},(_,i)=>new Date((start+i)*86400000).toISOString().slice(0,10));
}
function storeDay(record, dates=[selected], transfers=data.transfers??{}) {
  const days={...data.days};
  if (record) {
    for(const date of dates) {
      const before=days[date];
      days[date]=date===selected?record:{...record,note:before?.note??'',income:before?.income??0,expense:before?.expense??0};
    }
  } else delete days[selected];
  if (commit({...data,days,transfers})) dialogs.close($('dayDialog'));
}
$('dayForm').onsubmit=e=>{
  e.preventDefault();
  const f=e.target.elements;
  const moved = M.movedDates(data).has(selected);
  const old = data.days[selected];
  const type=moved ? old?.type??null : f.type.value==='auto'?null:f.type.value;
  const done=moved ? old?.done??false : f.done.checked;
  const selectedType=type??M.scheduled(data.settings,selected);
  const amount=moved ? old?.amount??null :
    numberOrNull(f.amount)??(done?M.defaultPay(data.settings,selectedType):null);
  const record={type:done&&!moved?selectedType:type,amount,done,income:numberOrNull(f.income)??0,expense:numberOrNull(f.expense)??0,note:f.note.value.trim()};
  if (!moved && M.isPeriodType(type)) {
    const dates=periodDays(f);
    if (!dates) return;
    const start=dates[0],end=dates.at(-1);
    const inside=date=>start<=date && date<=end;
    const affectedTransfers=Object.entries(data.transfers??{}).filter(([destination,transfer])=>
      inside(destination) || inside(transfer.from));
    const replaces=dates.some(date=>{
      const saved=data.days[date];
      return date!==selected && saved && (saved.done || saved.amount!==null || (saved.type!==null && saved.type!==type));
    });
    if (replaces && !confirm('В периоде есть дни с ручными правками графика или оплаты. Применить новые тип и оплату ко всему периоду, сохранив заметки, доходы и расходы?')) return;
    const transfers={...data.transfers};
    for(const [destination] of affectedTransfers) delete transfers[destination];
    storeDay(record,dates,transfers);
    return;
  }
  storeDay(type!==null || amount!==null || done || record.income || record.expense || record.note ? record : null);
};
$('clearDay').onclick=()=>{ if (!M.movedDates(data).has(selected)) storeDay(null); };
$('dayForm').addEventListener('invalid',event=>{
  if ($('dayDetails').contains(event.target)) $('dayDetails').open=true;
},true);

function transferSource(from) {
  const existing=data.transfers?.[selected];
  if (!M.validDate(from)) return {error:'Укажите дату исходной смены.'};
  if (from === selected) return {error:'Выберите другую дату.'};
  if (from === existing?.from) return {pay:existing.amount,done:existing.done};
  if (M.movedDates(data).has(from)) return {error:'Смена за эту дату уже перенесена.'};
  const source = M.info(data,from);
  if (source.type !== 'work') return {error:'На выбранную дату нужна обычная рабочая смена.'};
  return {pay:source.pay,done:source.record?.done??false};
}
function updateTransferPreview(resetDone=false) {
  const f=fields('transferForm');
  const source=transferSource(f.from.value);
  f.from.setCustomValidity(f.from.value ? source.error??'' : '');
  if (resetDone) f.done.checked=source.done??false;
  const hasDestinationShift=M.isShift(M.info(data,selected).type) && !M.movedDates(data).has(selected);
  $('transferPreview').textContent=source.error ??
    'Оплата '+money(Math.round(source.pay*100))+' · '+(hasDestinationShift?'смена добавится к уже записанной на этот день.':'смена перейдёт на эту дату.');
  return source;
}
$('openTransfer').onclick=()=>dialogs.dismiss($('dayDialog'),openTransfer);
function openTransfer() {
  const f=fields('transferForm');
  const transfer=data.transfers?.[selected];
  f.from.value=transfer?.from??'';
  $('transferTarget').textContent='День отработки · '+dateLabel(selected);
  $('removeTransfer').hidden=!transfer;
  updateTransferPreview(true);
  dialogs.open($('transferDialog'));
}
fields('transferForm').from.oninput=()=>updateTransferPreview(true);
$('transferForm').onsubmit=event=>{
  event.preventDefault();
  const f=event.target.elements;
  const source=updateTransferPreview();
  if (source.error) { f.from.reportValidity(); return; }
  const transfers={...data.transfers,[selected]:{from:f.from.value,amount:source.pay,done:f.done.checked}};
  if (commit({...data,transfers})) dialogs.close($('transferDialog'));
};
$('removeTransfer').onclick=()=>{
  const transfers={...data.transfers};
  delete transfers[selected];
  if (commit({...data,transfers})) dialogs.close($('transferDialog'));
};
function restoreDayFocus() {
  if (screen==='calendar') $('grid').querySelector('[data-date="'+selected+'"]')?.focus({preventScroll:true});
}
$('dayDialog').onclose=$('transferDialog').onclose=restoreDayFocus;
function openPayment(payment) {
  const f=fields('paymentForm');
  paymentId=payment?.id??null;
  f.date.value=payment?.date??today();
  f.period.value=payment?.period??view.slice(0,7);
  f.kind.value=payment?.kind??'advance';
  f.amount.value=payment?.amount??'';
  f.note.value=payment?.note??'';
  $('paymentTitle').textContent=payment?'Изменить выплату':'Добавить выплату';
  $('deletePayment').hidden=!payment;
  dialogs.open($('paymentDialog'));
}
$('addPayment').onclick=()=>openPayment();
$('paymentForm').onsubmit=e=>{
  e.preventDefault();
  const f=e.target.elements;
  const id=paymentId??(globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)+Math.random().toString(36));
  const payment={id,date:f.date.value,period:f.period.value,kind:f.kind.value,amount:f.amount.valueAsNumber,note:f.note.value.trim()};
  if (!M.validDate(payment.period+'-01')) { alert('Укажите месяц в формате ГГГГ-ММ.'); return; }
  const payments=[...data.payments.filter(p=>p.id!==id),payment];
  if (commit({...data,payments})) {
    view=payment.period+'-01';
    render();
    dialogs.close($('paymentDialog'));
  }
};
$('deletePayment').onclick=()=>{
  if (commit({...data,payments:data.payments.filter(p=>p.id!==paymentId)})) dialogs.close($('paymentDialog'));
};
$('stats').onclick=()=>{
  const {y}=M.split(view);
  $('statsTitle').textContent='Статистика за '+y+' год';
  const table=node('table');
  const thead=node('thead');
  const headers=node('tr');
  const columns=['shifts','worked','forecast','earned','paid','extra','madeUp','income','expense','leave','sick','absence'];
  for (const label of ['Месяц','Смены','Подтв.', 'Прогноз','Начислено','Получено','Подработки','Отработки','Доп. доход','Расход','Отпуск','Больничный','Отгул']) {
    const th=node('th',label);
    th.scope='col';
    headers.append(th);
  }
  thead.append(headers);
  table.append(thead);
  const body=node('tbody');
  const total=Object.fromEntries(columns.map(id=>[id,0]));
  function addRow(label,values,parent) {
    const row=node('tr');
    const heading=node('th',label);
    heading.scope='row';
    row.append(heading);
    for(const id of columns) row.append(node('td',['forecast','earned','paid','income','expense'].includes(id)?money(values[id]):values[id]));
    parent.append(row);
  }
  const moved=M.movedDates(data);
  for(let m=0;m<12;m++){
    const values=M.stats(data,y,m,moved);
    for(const id of columns) total[id]+=values[id];
    addRow(monthName.format(new Date(Date.UTC(y,m,1))),values,body);
  }
  const foot=node('tfoot');
  addRow('За год',total,foot);
  table.append(body,foot);
  const wrapper=node('div',undefined,'table-scroll');
  wrapper.tabIndex=0;
  wrapper.append(table);
  $('annual').replaceChildren(wrapper);
  dialogs.open($('statsDialog'));
};
function exportData() {
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const link=node('a');
  link.href=url;
  link.download='my-shift-calendar-'+today()+'.json';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('export').onclick=$('backupFirst').onclick=exportData;
$('import').onclick=()=>$('file').click();
$('file').onchange=async e=>{
  const input=e.target;
  const file=input.files[0];
  input.value='';
  if(!file)return;
  try {
    if(file.size>10*1024*1024) throw new Error('Too large');
    const candidate=JSON.parse(await file.text());
    if(!M.validate(candidate)) throw new Error('Invalid format');
    nextImport=candidate;
    $('importInfo').textContent='В копии записей дней: '+Object.keys(candidate.days).length+'. Выплат: '+candidate.payments.length+'.';
    dialogs.open($('importDialog'));
  } catch {
    status('Файл не удалось открыть. Выберите JSON-копию «Мой график» размером до 10 МБ.',true);
  }
};
$('restore').onclick=()=>{
  if (nextImport && commit(nextImport)) dialogs.close($('importDialog'));
};
$('importDialog').onclose=()=>{nextImport=null;};
window.addEventListener('storage',event=>{
  if(event.key!==key)return;
  try {
    const updated=event.newValue===null?M.empty():JSON.parse(event.newValue);
    if(M.validate(updated)){
      data=updated;
      data.appearance=T.migrate(data.appearance??T.initial());
      T.apply(data.appearance);
      currentTheme=T.activeId(data.appearance);
      render();
      populateThemeForm(data.appearance);
    }
  } catch {
    status('Не удалось прочитать изменения из другой вкладки.',true);
  }
});
window.addEventListener('beforeinstallprompt', e=>{
  e.preventDefault();
  installPrompt=e;
  $('install').hidden=false;
});
$('install').onclick=async ()=>{
  if(!installPrompt)return;
  const prompt=installPrompt;
  installPrompt=null;
  $('install').hidden=true;
  await prompt.prompt();
};
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js').catch(()=>{
    if(!storageIssue) status('Офлайн-режим пока недоступен. Обновите страницу при подключении к интернету.',true);
  });
}
populateThemeForm(data.appearance);
render();
$('startup').hidden=true;
})();
