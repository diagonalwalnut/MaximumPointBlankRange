// Keeps the whole app on the device so it opens with no signal.
// VERSION is a hash of the files below. After changing any of them run `npm run stamp`; `npm test` fails if you forget.
const VERSION='95212b84575e';
const FILES=[
  './','styles.css','manifest.webmanifest',
  'js/app.js','js/ballistics.js','js/bullets.js','js/loads.js','js/store.js','js/shot.js','js/weather.js','js/geo.js','js/map.js','vendor/leaflet.js','vendor/leaflet.css',
  'data/bullets.json','data/factory.json','data/LICENSE.md',
  'fonts/barlow-latin-400-normal.woff2','fonts/barlow-latin-500-normal.woff2','fonts/barlow-latin-600-normal.woff2','fonts/barlow-condensed-latin-700-normal.woff2',
  'icons/icon.svg','icons/icon-192.png','icons/icon-512.png','icons/apple-touch-icon.png'
];
const CACHE='mpbr-'+VERSION;

self.addEventListener('install',e=>e.waitUntil(
  caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())
));
self.addEventListener('activate',e=>e.waitUntil(
  caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('mpbr-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())
));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const want=e.request.mode==='navigate'?'./':e.request;
  e.respondWith(caches.open(CACHE).then(c=>c.match(want,{ignoreSearch:true})).then(r=>r||fetch(e.request)));
});
