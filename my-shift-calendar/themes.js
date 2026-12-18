(() => {
'use strict';
const palettes = {
  'day-rose': {
    name:'Розовый свет', group:'light',
    colors:{paper:'#f7f3f4',card:'#ffffff',field:'#f1ebed',ink:'#282024',muted:'#75686d',line:'#e3d9dd',accent:'#bf3157',work:'#f3afc2',extra:'#eec27d',off:'#8dd2b0',leave:'#91b6ed',sick:'#bb98e7',absence:'#d5a989',transfer:'#83cbd3',moved:'#bdb5be'}
  },
  'day-mint': {
    name:'Мятное утро', group:'light',
    colors:{paper:'#eef6f2',card:'#ffffff',field:'#e7f0ec',ink:'#182820',muted:'#5a7065',line:'#d2e2d9',accent:'#28755b',work:'#e99592',extra:'#e4b657',off:'#66bd8f',leave:'#7daee6',sick:'#ad8ade',absence:'#d5a383',transfer:'#71c4cf',moved:'#a4b7ac'}
  },
  'day-lavender': {
    name:'Лавандовый день', group:'light',
    colors:{paper:'#f3f1f9',card:'#ffffff',field:'#eceaf3',ink:'#252238',muted:'#69647c',line:'#ddd9e9',accent:'#6654a5',work:'#e49aca',extra:'#e6b96e',off:'#7fc9a7',leave:'#80afe8',sick:'#ac8bdd',absence:'#d9a887',transfer:'#70c6d2',moved:'#b6accb'}
  },
  'night-rose': {
    name:'Ночная роза', group:'dark',
    colors:{paper:'#151314',card:'#211e1f',field:'#2a2527',ink:'#f6edef',muted:'#c1b5b8',line:'#42383c',accent:'#ffc1ca',work:'#8a304b',extra:'#805018',off:'#176449',leave:'#2d5990',sick:'#654097',absence:'#805337',transfer:'#176477',moved:'#46414a'}
  },
  'night-ocean': {
    name:'Midnight Slate', group:'dark',
    colors:{paper:'#10141a',card:'#171d25',field:'#1c232c',ink:'#e8edf3',muted:'#98a5b5',line:'#29323d',accent:'#9aafc4',work:'#b56b67',extra:'#b59a69',off:'#8ba995',leave:'#7f9db8',sick:'#a18aa9',absence:'#a58d7b',transfer:'#78a5a8',moved:'#8c929a'}
  },
  'night-forest': {
    name:'Лесная ночь', group:'dark',
    colors:{paper:'#111814',card:'#1b241e',field:'#263128',ink:'#eff5ee',muted:'#adbcaf',line:'#39483c',accent:'#a9d88b',work:'#8a3e49',extra:'#86601b',off:'#176b3c',leave:'#2e5c70',sick:'#67408a',absence:'#765030',transfer:'#1e6571',moved:'#475047'}
  },
  custom: {
    name:'Моя тема', group:'custom',
    colors:{paper:'#151314',card:'#211e1f',field:'#2a2527',ink:'#f6edef',muted:'#c1b5b8',line:'#42383c',accent:'#ffc1ca',work:'#8a304b',extra:'#805018',off:'#176449',leave:'#2d5990',sick:'#654097',absence:'#805337',transfer:'#176477',moved:'#46414a'}
  }
};
const keys=Object.keys(palettes.custom.colors);
const legacyDayColors={
  'day-rose':{work:'#f7dce4',extra:'#f7e2c8',off:'#d8eee5',leave:'#dce8fa',sick:'#eadff5',absence:'#f0e2d9',transfer:'#d8ebee',moved:'#e8e4e6'},
  'day-mint':{work:'#f4ded8',extra:'#f6e8c9',off:'#d2ecdf',leave:'#dce9f8',sick:'#e7dff4',absence:'#efe2d7',transfer:'#d2eaec',moved:'#e1e9e4'},
  'day-lavender':{work:'#efdeeb',extra:'#f5e5d3',off:'#d9ece3',leave:'#dce8f8',sick:'#e8def5',absence:'#f0e3db',transfer:'#d9ebef',moved:'#e8e5ef'},
  'night-rose':{work:'#542630',extra:'#5a381e',off:'#28403b',leave:'#273a55',sick:'#3f3155',absence:'#47352e',transfer:'#263e56',moved:'#29252a'},
  'night-ocean':{work:'#56313f',extra:'#534024',off:'#21473f',leave:'#24445b',sick:'#42375c',absence:'#4c3a33',transfer:'#1d5064',moved:'#293642'},
  'night-forest':{work:'#54343a',extra:'#59421f',off:'#274b36',leave:'#2b4350',sick:'#433650',absence:'#4a3b31',transfer:'#234953',moved:'#2b352d'},
  custom:{work:'#542630',extra:'#5a381e',off:'#28403b',leave:'#273a55',sick:'#3f3155',absence:'#47352e',transfer:'#263e56',moved:'#29252a'}
};
const isColor=value=>typeof value==='string' && /^#[0-9a-f]{6}$/i.test(value);
function initial() {
  return {mode:'fixed',fixedTheme:'night-ocean',dayTheme:'day-rose',nightTheme:'night-ocean',overrides:{}};
}
function migrate(appearance) {
  const updated={...appearance,overrides:{...appearance.overrides}};
  for(const [id,colors] of Object.entries(updated.overrides)) {
    const previous=legacyDayColors[id];
    if(!previous) continue;
    const cleaned={...colors};
    for(const [key,value] of Object.entries(previous)) {
      if(cleaned[key]?.toLowerCase()===value) delete cleaned[key];
    }
    if(Object.keys(cleaned).length) updated.overrides[id]=cleaned;
    else delete updated.overrides[id];
  }
  return updated;
}
function validAppearance(value) {
  if (!value || typeof value!=='object' || Array.isArray(value) ||
      !['fixed','automatic'].includes(value.mode) ||
      !palettes[value.fixedTheme] ||
      !palettes[value.dayTheme] || palettes[value.dayTheme].group!=='light' ||
      !palettes[value.nightTheme] || palettes[value.nightTheme].group!=='dark' ||
      !value.overrides || typeof value.overrides!=='object' || Array.isArray(value.overrides)) return false;
  return Object.entries(value.overrides).every(([id,colors])=>
    palettes[id] && colors && typeof colors==='object' && !Array.isArray(colors) &&
    Object.entries(colors).every(([key,color])=>keys.includes(key) && isColor(color)));
}
function activeId(appearance,now=new Date()) {
  if (appearance.mode==='fixed') return appearance.fixedTheme;
  return now.getHours()>=7 && now.getHours()<19 ? appearance.dayTheme : appearance.nightTheme;
}
function resolved(appearance,id=activeId(appearance)) {
  return {...palettes[id].colors,...(appearance.overrides[id]??{})};
}
function contrast(color) {
  const channels=color.slice(1).match(/../g).map(value=>parseInt(value,16)/255).map(value=>
    value<=.04045?value/12.92:((value+.055)/1.055)**2.4);
  const luminance=.2126*channels[0]+.7152*channels[1]+.0722*channels[2];
  return luminance>.42?'#21181d':'#fff9fa';
}
function apply(appearance,id=activeId(appearance),draft=null) {
  const colors={...resolved(appearance,id),...(draft??{})};
  const root=document.documentElement;
  for (const [key,value] of Object.entries(colors)) root.style.setProperty('--'+key,value);
  for (const key of ['accent','work','extra','off','leave','sick','absence','transfer','moved']) {
    root.style.setProperty('--'+key+'-text',contrast(colors[key]));
  }
  const dark=palettes[id].group!=='light';
  root.style.colorScheme=dark?'dark':'light';
  document.getElementById('themeColor')?.setAttribute('content',colors.paper);
  return colors;
}
globalThis.CalendarThemes={palettes,keys,initial,migrate,validAppearance,activeId,resolved,apply};
})();
