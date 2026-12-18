
'use strict';
const prefix = 'my-shift-calendar:'+self.registration.scope+':';
const cacheName = prefix+'v12';
const shell = ['./','./index.html','./themes.js?v=11','./model.js?v=10','./app.js?v=12','./dialogs.js?v=10','./style.css?v=11',
  './manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png'];
const urls = new Set(shell.map(path=>new URL(path,self.registration.scope).href));
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName)
    .then(cache=>cache.addAll(shell.map(path=>new Request(path,{cache:'reload'}))))
    .then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys()
    .then(keys=>Promise.all(keys.filter(key=>key.startsWith(prefix)&&key!==cacheName).map(key=>caches.delete(key))))
    .then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  if (event.request.method!=='GET' || !event.request.url.startsWith(self.registration.scope)) return;
  if(event.request.mode==='navigate') {
    event.respondWith(caches.open(cacheName).then(cache=>cache.match('./index.html')).then(response=>response||fetch(event.request)));
  } else if (urls.has(event.request.url)) {
    event.respondWith(caches.open(cacheName).then(cache=>cache.match(event.request)).then(response=>response||fetch(event.request)));
  }
});
