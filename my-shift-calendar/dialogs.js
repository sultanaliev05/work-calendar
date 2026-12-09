(() => {
'use strict';
const states = new WeakMap();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function snapshot(form) {
  if (!form) return '';
  return JSON.stringify(Array.from(form.elements)
    .filter(field => field.name && field.matches('input, select, textarea'))
    .map(field => [field.name, field.value, field.checked, field.validity.badInput]));
}

function play(dialog, direction) {
  if (reducedMotion.matches || !dialog.animate) return null;
  const offset = matchMedia('(min-width: 620px)').matches ? '10px' : '32px';
  const frames = [{transform:'translateY('+offset+')',opacity:0}, {transform:'none',opacity:1}];
  return dialog.animate(direction === 'out' ? frames.reverse() : frames,
    {duration:direction === 'out' ? 150 : 190, easing:'ease-out', fill:'both'});
}

function open(dialog, options = {}) {
  if (dialog.open) return;
  const form = dialog.querySelector('form');
  const state = {form, baseline:snapshot(form), save:options.save ?? (() => form.requestSubmit())};
  states.set(dialog,state);
  dialog.showModal();
  const animation = play(dialog,'in');
  state.animation = animation;
  if (animation) animation.onfinish = () => animation.cancel();
}

function close(dialog, next) {
  const state = states.get(dialog);
  if (!dialog.open || state?.closing) return;
  if (state) {
    state.closing = true;
    state.animation?.cancel();
  }
  const afterClose = next ?? state?.afterSave;
  dialog.classList.add('closing');
  const finish = () => {
    dialog.close();
    dialog.classList.remove('closing');
    if (state?.prompt) {
      state.prompt.remove();
      state.form.hidden = false;
    }
    states.delete(dialog);
    if (afterClose) requestAnimationFrame(afterClose);
  };
  const animation = play(dialog,'out');
  if (!animation) { finish(); return; }
  const complete = () => {
    clearTimeout(timeout);
    animation.onfinish = null;
    finish();
    animation.cancel();
  };
  const timeout = setTimeout(complete,230);
  animation.onfinish = complete;
}

function dismiss(dialog, next) {
  if (!dialog.open) return;
  const state = states.get(dialog);
  if (state?.closing || state?.prompt) return;
  if (!state?.form || snapshot(state.form) === state.baseline) {
    close(dialog,next);
    return;
  }
  const template = document.getElementById('draftPrompt');
  const prompt = template.content.firstElementChild.cloneNode(true);
  const focused = document.activeElement;
  const scroll = dialog.scrollTop;
  state.prompt = prompt;
  state.form.hidden = true;
  dialog.append(prompt);
  const keepEditing = prompt.querySelector('[data-keep-editing]');
  keepEditing.focus();
  function resume(restoreFocus) {
    prompt.remove();
    state.prompt = null;
    state.form.hidden = false;
    dialog.scrollTop = scroll;
    if (restoreFocus) focused?.focus({preventScroll:true});
  }
  keepEditing.onclick = () => resume(true);
  prompt.querySelector('[data-discard-draft]').onclick = () => close(dialog,next);
  prompt.querySelector('[data-save-draft]').onclick = () => {
    resume(true);
    state.afterSave = next;
    if (!state.form.reportValidity()) {
      state.afterSave = null;
      return;
    }
    state.save();
    state.afterSave = null;
  };
}

for (const dialog of document.querySelectorAll('dialog')) {
  let downOutside = false;
  function outside(event) {
    if (event.target !== dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX >= rect.right ||
      event.clientY < rect.top || event.clientY >= rect.bottom;
  }
  dialog.addEventListener('pointerdown',event => { downOutside = outside(event); });
  for (const type of ['click','submit']) dialog.addEventListener(type,event => {
    if (!states.get(dialog)?.closing) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  },true);
  dialog.addEventListener('click',event => {
    if (downOutside && outside(event)) dismiss(dialog);
    downOutside = false;
    if (event.target.closest('[data-close]')) dismiss(dialog);
  });
  dialog.addEventListener('cancel',event => {
    event.preventDefault();
    const keepEditing = states.get(dialog)?.prompt?.querySelector('[data-keep-editing]');
    if (keepEditing) keepEditing.click();
    else dismiss(dialog);
  });
}

globalThis.CalendarDialogs = {open,close,dismiss};
})();
