(() => {
'use strict';
const pad=n=>String(n).padStart(2,'0'),key=(y,m,d)=>`${y}-${pad(m+1)}-${pad(d)}`;
const split=k=>{let [y,m,d]=k.split('-').map(Number);return {y,m:m-1,d}}, day=k=>Math.round(Date.parse(k+'T00:00:00Z')/86400000);
const dateKey=dt=>key(dt.getFullYear(),dt.getMonth(),dt.getDate());
const presets = {'2/2':'РРВВ', '3/3':'РРРВВВ', '5/2':'РРРРРВВ'};
const types = {none:'Без типа',work:'Смена',extra:'Подработка',off:'Выходной',leave:'Отпуск',sick:'Больничный',absence:'Отгул'};
const kinds = {advance:'Аванс',salary:'Зарплата',other:'Другая выплата'};
const empty = () => ({version:1, settings:null, days:{}, payments:[], transfers:{},appearance:CalendarThemes.initial()});
const isShift = type => type === 'work' || type === 'extra';
const isPeriodType = type => type === 'leave' || type === 'sick';
const cycle = (mode, pattern) => mode === 'custom' ? pattern : presets[mode] ?? '';
const validDate = value => typeof value === 'string' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(day(value)) && new Date(day(value)*86400000).toISOString().slice(0,10) === value;
const period = value => typeof value === 'string' && validDate(value+'-01');
const amount = value => Number.isFinite(value) && value >= 0 && value <= 1e9;
const currency = value => typeof value === 'string' && /^[A-Z]{3}$/.test(value) &&
  (!Intl.supportedValuesOf || Intl.supportedValuesOf('currency').includes(value));
const payDay = value => value === null || (Number.isInteger(value) && value >= 1 && value <= 31);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const shortText = (value, max) => typeof value === 'string' && value.length <= max;
function validate(data) {
  if (!object(data) || data.version !== 1 || !object(data.days) || !Array.isArray(data.payments)) return false;
  if (Object.hasOwn(data,'appearance') && !CalendarThemes.validAppearance(data.appearance)) return false;
  if (Object.hasOwn(data,'transfers') && !object(data.transfers)) return false;
  const sources = new Set();
  for (const [date, transfer] of Object.entries(data.transfers ?? {})) {
    if (!validDate(date) || !object(transfer) || !validDate(transfer.from) || transfer.from === date ||
        sources.has(transfer.from) || !amount(transfer.amount) || typeof transfer.done !== 'boolean') return false;
    sources.add(transfer.from);
  }
  const s = data.settings;
  if (s !== null && (!object(s) || !['manual','custom',...Object.keys(presets)].includes(s.mode) ||
      !(s.mode === 'manual' ? s.anchor === null : validDate(s.anchor)) || !amount(s.rate) ||
      !currency(s.currency) || !payDay(s.advance) || !payDay(s.salary) ||
      (Object.hasOwn(s,'sickRate') && !amount(s.sickRate)) ||
      (s.mode === 'custom' && !(typeof s.pattern === 'string' && /^[РВ]{1,60}$/.test(s.pattern))))) return false;
  if (s && Object.hasOwn(s,'phase') && (!Number.isInteger(s.phase) || s.phase < 1 ||
      s.phase > (s.mode === 'manual' ? 1 : cycle(s.mode,s.pattern).length))) return false;
  const ids = new Set();
  return Object.entries(data.days).every(([date, r]) => validDate(date) && object(r) &&
    (r.type === null || Object.hasOwn(types,r.type)) &&
    (r.amount === null || amount(r.amount)) && typeof r.done === 'boolean' &&
    amount(r.income) && amount(r.expense) && shortText(r.note,2000)) &&
    data.payments.every(p => {
      if (!object(p) || !shortText(p.id,80) || !p.id || ids.has(p.id) || !validDate(p.date) || !period(p.period) ||
          !Object.hasOwn(kinds,p.kind) || !amount(p.amount) || p.amount <= 0 || !shortText(p.note,200)) return false;
      ids.add(p.id);
      return true;
    });
}
function scheduled(s,date) {
  if (!s || s.mode === 'manual' || date < s.anchor) return 'none';
  const pattern = cycle(s.mode,s.pattern);
  const offset = (s.phase ?? 1)-1;
  return pattern[(day(date)-day(s.anchor)+offset) % pattern.length] === 'Р' ? 'work' : 'off';
}
const monthLength = (y,m) => (Date.UTC(y,m+1,1)-Date.UTC(y,m,1))/86400000;
function defaultPay(settings,type) {
  if (type === 'sick') return settings?.sickRate ?? 0;
  return isShift(type) ? settings?.rate ?? 0 : 0;
}
function info(data,date) {
  const record = data.days[date];
  const planned = scheduled(data.settings,date);
  const type = record?.type ?? planned;
  const pay = record?.amount ?? defaultPay(data.settings,type);
  return { record, planned, type, pay };
}
function movedDates(data) {
  return new Map(Object.entries(data.transfers ?? {}).map(([date,transfer])=>[transfer.from,date]));
}
const cents = n => Math.round(n*100);
function stats(data,y,m,moved=movedDates(data)) {
  const out = {forecast:0, earned:0, paid:0, shifts:0, worked:0, extra:0, madeUp:0, leave:0, sick:0, absence:0, income:0, expense:0};
  const prefix = key(y,m,1).slice(0,7);
  for (let d=1; d<=monthLength(y,m); d++) {
    const date = key(y,m,d);
    const {record,type,pay} = info(data,date);
    if (!moved.has(date)) {
      if (isShift(type)) out.shifts++;
      if (isShift(type) && record?.done) out.worked++;
      if (['extra','leave','sick','absence'].includes(type)) out[type]++;
      out.forecast += cents(pay);
      if (record?.done) out.earned += cents(pay);
    }
    const transfer = data.transfers?.[date];
    if (transfer) {
      out.shifts++;
      out.madeUp++;
      out.forecast += cents(transfer.amount);
      if (transfer.done) {
        out.worked++;
        out.earned += cents(transfer.amount);
      }
    }
    out.income += cents(record?.income ?? 0);
    out.expense += cents(record?.expense ?? 0);
  }
  for (const p of data.payments) if (p.period === prefix) out.paid += cents(p.amount);
  out.balance = out.earned - out.paid;
  out.net = out.earned + out.income - out.expense;
  return out;
}
globalThis.CalendarModel = {presets,types,kinds,empty,key,split,day,dateKey,validDate,currency,validate,cycle,
  scheduled,monthLength,info,isShift,isPeriodType,defaultPay,movedDates,stats};
})();
