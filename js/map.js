// The Map screen: mark where you are and where the target is, and get the scope settings.
import * as L from '../vendor/leaflet.js';
import {sight, clockFrom, pair, coords, elevation, tiles, spot, placeOk, cleanPlace} from './geo.js';
import {scope} from './shot.js';
import {compass} from './weather.js';
import {inRange, newId} from './loads.js';
import {store, native} from './store.js';

const $=i=>document.getElementById(i);
const el=(tag,props,...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids.filter(k=>k!=null&&k!==false));return e};
const nf=(x,d=0)=>x.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const SERVICE='https://basemap.nationalmap.gov/arcgis/rest/services/';
const BASES={topo:'USGSTopo',photo:'USGSImageryTopo'};
const tileUrl=(base,t)=>`${SERVICE}${BASES[base]}/MapServer/tile/${t.z}/${t.y}/${t.x}`;
const TILES='tiles-v1';
const stored=async url=>{try{return await (await caches.open(TILES)).match(url)}catch{return undefined}};
// Shows a picture kept with a saved place when there is one, and otherwise fetches it.
const Layer=L.TileLayer.extend({
  createTile(at,done){
    const img=document.createElement('img'),url=this.getTileUrl(at);
    img.alt='';
    stored(url).then(async hit=>{
      const own=hit?URL.createObjectURL(await hit.blob()):null;
      img.onload=()=>{if(own)URL.revokeObjectURL(own);done(null,img)};
      img.onerror=e=>done(e,img);
      img.src=own??url;
    });
    return img;
  }
});

let app,map,layers,line,state={you:null,target:null,base:'topo'},places=[],marks={},looking={},typedYd=null;
const save=()=>store.set('mpbr.map',state);
const say=text=>{$('mapnote').textContent=text};
const next=()=>document.querySelector('input[name=mwhich]:checked').value;
const choose=which=>{$(which==='you'?'myou':'mtarget').checked=true};

const pin=which=>L.divIcon({className:'pin '+which,html:`<span>${which==='you'?'You':'Target'}</span>`,iconSize:[48,48],iconAnchor:[24,24]});
function draw(){
  if(!map)return;
  for(const which of ['you','target']){
    const p=state[which];
    if(!p){marks[which]?.remove();delete marks[which];continue}
    if(!marks[which]){
      marks[which]=L.marker(p,{icon:pin(which),draggable:true,title:which==='you'?'Your spot':'Target'}).addTo(map);
      marks[which].on('dragend',()=>{const q=marks[which].getLatLng().wrap();setSpot(which,{lat:q.lat,lon:q.lng})});
    }
    marks[which].setLatLng([p.lat,p.lon]);
  }
  line.setLatLngs(state.you&&state.target?[[state.you.lat,state.you.lon],[state.target.lat,state.target.lon]]:[]);
}

async function lookUp(which){
  const p=state[which],mine=looking[which]=p;
  if(!p||Number.isFinite(p.elev))return;
  let ft=null,failed=false;
  try{ft=await elevation(p)}catch{failed=true}
  if(looking[which]!==mine||state[which]!==p)return;
  if(ft==null)say(failed?'Could not look up the elevation. Type it in, or the shot is worked out as level.':'No elevation for that spot. Type it in, or the shot is worked out as level.');
  else{p.elev=ft;save();results()}
}
function setSpot(which,p){
  state[which]=p;typedYd=null;say('');
  draw();save();results();lookUp(which);
}

/* Results */
// Wind direction from the weather report, turned to face the target. A clock picked by hand stays.
function faceWind(){
  const w=app.weather();
  if(w?.fromDeg==null||!state.you||!state.target||$('clock').value!=='')return;
  app.set('clock',String(clockFrom(w.fromDeg,sight(state.you,state.target).bearing)));
}
const fig=list=>list.map(([t,d])=>el('div',{},el('dt',{textContent:t}),el('dd',{textContent:d})));
function results(){
  if(!map)return;
  const{you,target}=state;
  for(const [which,id] of [['you','ayou'],['target','atarget']]){
    if(document.activeElement!==$(id))$(id).value=state[which]?coords(state[which]):'';
    const e=$(which==='you'?'eyou':'etarget');
    if(document.activeElement!==e)e.value=state[which]?.elev??'';
  }
  for(const id of ['wind','clock','dunit','dclick']){
    const own=$('m'+id);
    if(id==='dclick')own.replaceChildren(...[...$(id).options].map(o=>new Option(o.text,o.value)));
    if(id==='clock'&&!own.options.length)own.replaceChildren(...[...$(id).options].map(o=>new Option(o.text,o.value)));
    if(document.activeElement!==own)own.value=$(id).value;
  }
  $('msave').disabled=$('mcopy').disabled=!(you&&target);
  $('mresult').replaceChildren();$('mshot').textContent='';
  if(!you||!target){$('mline').textContent=!you?'Tap the map to mark your spot.':'Tap the map to mark the target.';return}
  const s=sight(you,target),yd=typedYd??s.yd;
  if(document.activeElement!==$('myd'))$('myd').value=Math.round(yd);
  const slope=Math.abs(s.slope)<.05?'level':`${nf(Math.abs(s.slope),1)}° ${s.slope>0?'uphill':'downhill'}`;
  $('mline').textContent=`${nf(yd)} yd to the ${compass(s.bearing)} (${nf(s.bearing)}°), ${s.level?'taken as level because an elevation is missing':slope}. ${typedYd==null?'Map distances are estimates.':'Using the distance you typed.'}`;
  const load=app.load();
  if(!load){$('mshot').textContent='Add ammo to get scope settings for this distance.';return}
  if(!(yd>=10&&yd<=1500)){$('mshot').textContent='Scope settings cover 10 to 1500 yards.';return}
  if(Math.abs(s.slope)>60){$('mshot').textContent='That slope is steeper than 60°, which the app does not work out.';return}
  const now={...app.read(),slope:s.slope,...(Number.isFinite(you.elev)?{alt:you.elev}:{})};
  if(['mv','wt','bc','zone','sight','si','alt','temp'].some(k=>!inRange(k,now[k]))){$('mshot').textContent='Fix the marked box on the Calculator first.';return}
  const unit=$('dunit').value,click=Number($('dclick').value),clock=Number($('clock').value)||null;
  const wind=inRange('wind',now.wind)?now.wind:0;
  const r=scope(now,load,yd,{unit,click,wind,clock});
  if(!r){$('mshot').textContent='The projectile is too slow to work out that far.';return}
  const turn=(a,plus,minus)=>a.clicks?`${nf(Math.abs(a.angle),unit==='MIL'?2:1)} ${unit} ${a.angle>0?plus:minus}, ${a.clicks} ${a.clicks===1?'click':'clicks'}`:'none';
  const F=[['Elevation',turn(r.up,'up','down')]];
  if(r.across)F.push(['Wind',clock?turn(r.across,'right','left'):`${nf(Math.abs(r.across.angle),unit==='MIL'?2:1)} ${unit} into the wind, ${r.across.clicks} clicks, if straight across`]);
  else F.push(['Wind','none entered']);
  F.push(['Point blank range today',`${nf(r.max)} yd`],['Speed at the target',`${nf(r.v)} fps`]);
  $('mresult').append(...fig(F));
  const where=Math.abs(r.h)<.05?'dead on':`${nf(Math.abs(r.h),1)} in ${r.h>0?'high':'low'}`;
  $('mshot').textContent=`${load.name}. Turn from your zero. With no correction the path is ${where} there.${yd<=r.max&&r.over==null?' The target is inside your point blank range, so you can hold dead on.':yd<=r.max?' The target is inside your point blank range, but the path runs above the zone partway.':' The target is past your point blank range.'}`;
}

/* Saved places */
function list(){
  $('mplaces').replaceChildren(...places.map(m=>el('li',{},
    el('b',{textContent:m.name}),
    el('span',{className:'meta',textContent:`${nf(m.yd??sight(m.you,m.target).yd)} yd · you ${coords(m.you)} · target ${coords(m.target)}`}),
    el('div',{className:'row'},
      el('button',{type:'button',textContent:'Open',className:'main',ariaLabel:`Open ${m.name}`,onclick:()=>open(m)}),
      el('button',{type:'button',textContent:'Copy coordinates',ariaLabel:`Copy coordinates of ${m.name}`,onclick:()=>copy(m)}),
      el('button',{type:'button',textContent:'Delete',ariaLabel:`Delete ${m.name}`,onclick:()=>drop(m)})))));
  if(!places.length)$('mplaces').append(el('li',{textContent:'No saved places yet.'}));
}
function open(m){
  state.you={...m.you};state.target={...m.target};typedYd=m.yd??null;
  $('mname').value=m.name;say(`Opened ${m.name}.`);
  draw();save();results();frame();lookUp('you');lookUp('target');
  $('mapbox').scrollIntoView();
}
async function copy(m){
  const text=`You: ${coords(m.you)}\nTarget: ${coords(m.target)}`;
  try{if(native())await native().copy(text);else await navigator.clipboard.writeText(text);say('Coordinates copied.')}
  catch{say(text)}
}
async function keepPictures(m){
  const cache=await caches.open(TILES);let got=0;
  const want=tiles([m.you,m.target]).flatMap(t=>Object.keys(BASES).map(b=>tileUrl(b,t)));
  for(let i=0;i<want.length;i+=6)await Promise.all(want.slice(i,i+6).map(async url=>{
    try{if(!await cache.match(url)){const res=await fetch(url,{signal:AbortSignal.timeout(20000)});if(!res.ok)return;await cache.put(url,res)}got++}catch{}
  }));
  return got===want.length&&got>0;
}
// Pictures no other saved place needs are removed with the place.
async function dropPictures(){
  try{
    const cache=await caches.open(TILES),need=new Set(places.flatMap(m=>tiles([m.you,m.target]).flatMap(t=>Object.keys(BASES).map(b=>tileUrl(b,t)))));
    for(const req of await cache.keys())if(!need.has(req.url))await cache.delete(req);
  }catch{}
}
async function drop(m){
  if(!confirm(`Delete ${m.name}?`))return;
  places=places.filter(p=>p!==m);await store.set('mpbr.places',places);list();say(`Deleted ${m.name}.`);dropPictures();app.changed();
}
async function add(){
  const{you,target}=state;if(!you||!target)return;
  const name=$('mname').value.trim();
  if(!name){say('Give the place a name first.');$('mname').focus();return}
  const same=places.find(p=>p.name.toLowerCase()===name.toLowerCase());
  if(same&&!confirm(`Replace the saved place named ${same.name}?`))return;
  const m={id:same?.id??newId(),...cleanPlace({name,you,target,yd:typedYd})};
  places=[...places.filter(p=>p!==same),m].sort((a,b)=>a.name.localeCompare(b.name));
  if(!await store.set('mpbr.places',places)){say('This device would not save it.');return}
  list();app.changed();say(`Saved ${name}. Keeping its map pictures…`);
  let kept=false;try{kept=await keepPictures(m)}catch{}
  say(kept?`Saved ${name}, with the map around it for use with no signal.`:`Saved ${name}. Its map pictures could not all be kept, so the map may be blank with no signal.`);
}

/* Set up */
function frame(){
  const pts=[state.you,state.target].filter(spot);
  if(pts.length===2)map.fitBounds(pts.map(p=>[p.lat,p.lon]),{padding:[50,50],maxZoom:16});
  else if(pts.length)map.setView([pts[0].lat,pts[0].lon],15);
}
function build(){
  map=L.map('mapbox',{worldCopyJump:true,minZoom:3,maxZoom:19}).setView([39.5,-98.35],4);
  map.attributionControl.setPrefix(false);
  layers=Object.fromEntries(Object.keys(BASES).map(b=>[b,new Layer(`${SERVICE}${BASES[b]}/MapServer/tile/{z}/{y}/{x}`,{maxNativeZoom:16,maxZoom:19,attribution:'Map: USGS The National Map'})]));
  layers[state.base].addTo(map);
  $(state.base==='photo'?'mphoto':'mtopo').checked=true;
  line=L.polyline([],{color:'#ff6b1a',weight:3}).addTo(map);
  map.on('click',e=>{const q=e.latlng.wrap(),which=next();setSpot(which,{lat:q.lat,lon:q.lng});if(which==='you'&&!state.target)choose('target')});
  draw();frame();
}
function found(p,note){
  map.setView([p.lat,p.lon],16);say(note);
}
function mySpot(at){
  const p={lat:at.latitude,lon:at.longitude};
  setSpot('you',p);choose('target');
  found(p,`Marked your spot${at.accuracy?`, good to about ${nf(at.accuracy/0.9144)} yd`:''}. Drag it if it is off, then tap the target.`);
}
const NO_LOCATION='No location. Allow it in Android’s settings, or tap your spot on the map.';

export async function mapScreen(hooks){
  app=hooks;
  const kept=await store.get('mpbr.map',null);
  state={you:spot(kept?.you)?kept.you:null,target:spot(kept?.target)?kept.target:null,base:kept?.base==='photo'?'photo':'topo'};
  places=(await store.get('mpbr.places',[])).filter(placeOk);
  list();
  // The app has Android's own location button. A browser asks in its usual way.
  if(native()){$('mloc').hidden=false;$('mlocweb').hidden=true}
  $('mloc').addEventListener('location-position',e=>mySpot(e.detail.coords));
  $('mloc').addEventListener('location-error',()=>say(NO_LOCATION));
  $('mloc').addEventListener('location-grant',e=>{if(!e.detail.granted)say(NO_LOCATION)});
  $('mlocweb').onclick=()=>navigator.geolocation?.getCurrentPosition(p=>mySpot(p.coords),()=>say(NO_LOCATION),{enableHighAccuracy:true,timeout:20000});
  $('mfind').addEventListener('submit',async e=>{
    e.preventDefault();
    const text=$('mq').value.trim();if(!text)return;
    let p=pair(text);
    if(!p&&native()){say('Looking it up…');try{const r=await native().address(text);if(r?.lat!=null)p=r}catch{}}
    if(p)found(p,'Tap the map to mark the spot.');else say(native()?'No place found. Try latitude, longitude.':'Type latitude, longitude, such as 39.05, -94.6.');
  });
  for(const b of ['mtopo','mphoto'])$(b).addEventListener('change',()=>{layers[state.base].remove();state.base=$(b).value;layers[state.base].addTo(map);save()});
  for(const [which,id] of [['you','ayou'],['target','atarget']])$(id).addEventListener('change',()=>{
    const text=$(id).value.trim();
    if(!text){state[which]=null;typedYd=null;draw();save();results();return}
    const p=pair(text);
    if(!p){say('Type latitude, longitude, such as 39.05, -94.6. West of Greenwich is negative.');return}
    setSpot(which,p);frame();
  });
  for(const [which,id] of [['you','eyou'],['target','etarget']])$(id).addEventListener('change',()=>{
    const p=state[which];if(!p)return;
    const v=$(id).value.trim(),ft=Number(v);
    if(v===''){delete p.elev;save();results();lookUp(which);return}
    if(ft>-1500&&ft<21000){p.elev=ft;save();results()}else say('Elevation is in feet, from -1500 to 21000.');
  });
  $('myd').addEventListener('input',()=>{const v=Number($('myd').value);typedYd=$('myd').value===''?null:v;results()});
  for(const id of ['wind','clock','dunit','dclick'])$('m'+id).addEventListener('change',()=>{app.set(id,$('m'+id).value);results()});
  $('mwx').onclick=async()=>{
    if(!state.you){say('Mark your spot first.');return}
    say('Getting the weather…');
    try{await app.fetchWeather(state.you);faceWind();results();say('Weather filled in.')}
    catch(e){say(e.message)}
  };
  $('msave').onclick=add;
  $('mcopy').onclick=()=>copy(state);
}
// Called each time the screen is shown, since a hidden map has no size.
export function mapShown(){
  if(!map)build();else map.invalidateSize();
  faceWind();results();lookUp('you');lookUp('target');
}
export const savedPlaces=()=>places;
export async function restorePlaces(got){
  let n=0;
  for(const g of Array.isArray(got)?got:[]){
    if(!placeOk(g))continue;
    const m=cleanPlace(g);
    if(places.some(p=>p.name.toLowerCase()===m.name.toLowerCase()))continue;
    places.push({id:newId(),...m});n++;
  }
  places.sort((a,b)=>a.name.localeCompare(b.name));
  await store.set('mpbr.places',places);list();
  return n;
}
