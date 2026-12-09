(() => {
'use strict';
const palettes = {
  'day-rose': {
    name:'Розовый свет', group:'light',
    colors:{paper:'#f7f3f4',card:'#ffffff',field:'#f1ebed',ink:'#282024',muted:'#75686d',line:'#e3d9dd',accent:'#bf3157',work:'#f7dce4',extra:'#f7e2c8',off:'#d8eee5',leave:'#dce8fa',sick:'#eadff5',absence:'#f0e2d9',transfer:'#d8ebee',moved:'#e8e4e6'}
  },
  'day-mint': {
    name:'Мятное утро', group:'light',
    colors:{paper:'#eef6f2',card:'#ffffff',field:'#e7f0ec',ink:'#182820',muted:'#5a7065',line:'#d2e2d9',accent:'#28755b',work:'#f4ded8',extra:'#f6e8c9',off:'#d2ecdf',leave:'#dce9f8',sick:'#e7dff4',absence:'#efe2d7',transfer:'#d2eaec',moved:'#e1e9e4'}
  },
  'day-lavender': {
    name:'Лавандовый день', group:'light',
    colors:{paper:'#f3f1f9',card:'#ffffff',field:'#eceaf3',ink:'#252238',muted:'#69647c',line:'#ddd9e9',accent:'#6654a5',work:'#efdeeb',extra:'#f5e5d3',off:'#d9ece3',leave:'#dce8f8',sick:'#e8def5',absence:'#f0e3db',transfer:'#d9ebef',moved:'#e8e5ef'}
  },
  'night-rose': {
    name:'Ночная роза', group:'dark',
    colors:{paper:'#151314',card:'#211e1f',field:'#2a2527',ink:'#f6edef',muted:'#c1b5b8',line:'#42383c',accent:'#ffc1ca',work:'#542630',extra:'#5a381e',off:'#28403b',leave:'#273a55',sick:'#3f3155',absence:'#47352e',transfer:'#263e56',moved:'#29252a'}
  },
  'night-ocean': {
    name:'Ночной океан', group:'dark',
    colors:{paper:'#10171e',card:'#18232d',field:'#22313d',ink:'#edf6fb',muted:'#a5bbc9',line:'#304653',accent:'#75d3e3',work:'#56313f',extra:'#534024',off:'#21473f',leave:'#24445b',sick:'#42375c',absence:'#4c3a33',transfer:'#1d5064',moved:'#293642'}
  },
  'night-forest': {
    name:'Лесная ночь', group:'dark',
    colors:{paper:'#111814',card:'#1b241e',field:'#263128',ink:'#eff5ee',muted:'#adbcaf',line:'#39483c',accent:'#a9d88b',work:'#54343a',extra:'#59421f',off:'#274b36',leave:'#2b4350',sick:'#433650',absence:'#4a3b31',transfer:'#234953',moved:'#2b352d'}
  },
  custom: {
    name:'Моя тема', group:'custom',
    colors:{paper:'#151314',card:'#211e1f',field:'#2a2527',ink:'#f6edef',muted:'#c1b5b8',line:'#42383c',accent:'#ffc1ca',work:'#542630',extra:'#5a381e',off:'#28403b',leave:'#273a55',sick:'#3f3155',absence:'#47352e',transfer:'#263e56',moved:'#29252a'}
  }
};
const keys=Object.keys(palettes.custom.colors);
const isColor=value=>typeof value==='string' && /^#[0-9a-f]{6}$/i.test(value);
function initial() {
  return {mode:'fixed',fixedTheme:'night-rose',dayTheme:'day-rose',nightTheme:'night-rose',overrides:{}};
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
globalThis.CalendarThemes={palettes,keys,initial,validAppearance,activeId,resolved,apply};
})();
