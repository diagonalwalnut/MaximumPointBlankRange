import {air, fly, at, zeroAt} from './ballistics.js';
import {powderSlope, solve, drift, across, dial} from './shot.js';
import {parsePlace, weather, NoWeather} from './weather.js';
import {LIM, N, DAY, AMMO, EXTRA, ZERO, rifleOk, keepRifle, inRange, TEXT, ok, clean, newId, today, setVelocity, useVelocity, shotStats, parseShots, taken, freeName, merge} from './loads.js';
import {UPDATE_URL, calName, good, combine, coefficient, label, search, factoryLabel, searchFactory} from './bullets.js';
import {store, native} from './store.js';
import {mapScreen, mapShown, savedPlaces, restorePlaces} from './map.js';

const $=i=>document.getElementById(i);
const nf=(x,d=0)=>(x<0&&+Math.abs(x).toFixed(d)?'−':'')+Math.abs(x).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
// Text from saved files and downloaded lists only ever goes into the page as text.
function el(tag,props,...kids){const e=Object.assign(document.createElement(tag),props);e.append(...kids.filter(k=>k!=null&&k!==false));return e}
const button=(text,onclick,props)=>el('button',{type:'button',textContent:text,onclick,...props});
const Z=[[4,'4 in'],[6,'6 in'],[8,'8 in']];
$('zones').append(...Z.map(([v,t])=>button(t,null,{value:v})));

let factory=[],mine=[],own=[],rifles=[],wx=null,sel=null,shot=null,shipped={version:0,bullets:[]},library=shipped;

const saved=id=>mine.find(l=>l.id===id);
const num=id=>$(id).value.trim()===''?NaN:Number($(id).value);
// Optional boxes are left out when blank.
const filled=keys=>Object.fromEntries(keys.map(k=>[k,num(k)]).filter(([,v])=>!Number.isNaN(v)));
const read=()=>({model:$('g7').checked?'G7':'G1',...Object.fromEntries(N.map(k=>[k,num(k)])),...filled(EXTRA),...($('zmine').checked?filled(ZERO):{}),powderTemp:$('powderTemp').checked});
function put(l){
  for(const k of [...AMMO,...ZERO])$(k).value=l[k]??'';
  $(l.model==='G7'?'g7':'g1').checked=true;
  zeroMode(l.zero!=null);$('powderTemp').checked=!!l.powderTemp;
}
function zeroMode(mine){$(mine?'zmine':'zbest').checked=true;$('mine').hidden=!mine}
const changed=()=>{
  const l=saved(sel);if(!l)return false;
  const L=read();
  return l.model!==L.model||AMMO.some(k=>l[k]!==L[k])||ZERO.some(k=>l[k]!==L[k])||!!l.powderTemp!==L.powderTemp;
};
const clock=()=>Number($('clock').value)||null;
const rangeError=k=>{const[a,b,t]=LIM[k];return `${t} should be between ${nf(a,a%1?2:0)} and ${nf(b,b%1?1:0)}.`};
const byName=()=>mine.slice().sort((a,b)=>a.name.localeCompare(b.name));
// The calculator needs saved ammo. With none it asks for some instead of showing numbers.
function menu(){
  const s=$('load');s.replaceChildren(...byName().map(l=>new Option(l.name,l.id)));
  if(!saved(sel)){sel=byName()[0]?.id??null;if(sel)put(saved(sel))}
  if(sel)s.value=sel;else{shot=null;$('bar').hidden=true}
  $('calc').classList.toggle('none',!sel);$('top').classList.toggle('none',!sel);
}

const side=x=>Math.abs(x)<.05?'0':`${nf(Math.abs(x),1)} ${x>0?'R':'L'}`;
// Blank until there is a wind. Without a direction it is the whole wind, straight across.
function windage(yd,mph){
  const{L,full}=shot,c=clock();
  return drift(full,L.mv,yd,c?across(mph,c):mph);
}
function calc(){
  if(!saved(sel))return;
  const L=read(),need=[...N,...($('zmine').checked?['zero']:[])];
  const off=k=>{const v=num(k);return !(v>=LIM[k][0]&&v<=LIM[k][1])};
  const bad=[...need.filter(off),...[...EXTRA,...($('zmine').checked?['zeroAlt','zeroTemp']:[])].filter(k=>$(k).value.trim()!==''&&off(k))];
  [...N,...EXTRA,...ZERO].forEach(k=>$(k).setAttribute('aria-invalid',bad.includes(k)));
  $('err').hidden=!bad.length;
  if(bad.length)$('err').textContent=rangeError(bad[0]);
  $('bchint').textContent=L.model==='G7'&&L.bc>.45?'That is high for a G7 number. Is it G1?':L.model==='G1'&&L.bc>.8?'That is very high for a G1 number.':'Match the number to its type.';
  document.querySelectorAll('#zones button').forEach(b=>b.setAttribute('aria-pressed',+b.value===L.zone));
  const mineNow=saved(sel);
  $('est').hidden=mineNow.src==='measured';
  $('est').textContent=mineNow.src==='box'?`This is the box speed${mineNow.barrel?` from a ${mineNow.barrel} inch test barrel`:''}. Your rifle may be slower. When you have chronograph numbers, update the velocity in My ammo.`:'This velocity is an estimate. When you have chronograph numbers, update the velocity in My ammo.';
  $('dirty').hidden=!changed();
  powderNote(mineNow,L);
  wxNote();
  const fail=()=>{shot=null;$('lead').textContent='Fix the marked box to see';$('big').textContent='–';for(const id of ['fig','tb','chart','dout'])$(id).replaceChildren();$('warn').hidden=true;$('dnote').textContent='';$('bar').textContent='Fix the marked box'};
  if(bad.length)return fail();
  const s=solve(L,{...mineNow,powderTemp:L.powderTemp}),r=s.r;
  if(r.max==null||r.far==null){fail();$('lead').textContent='No result with these numbers';return}
  const end=Math.max(500,Math.ceil((r.low??r.max)*1.25),Math.ceil(L.si)+1),full=fly(s.L,r.angle,end);
  shot={L:s.L,r,full,max:Math.floor(r.max),wind:L.wind>0?L.wind:0};
  const e=yd=>L.wt*at(full.v,yd)**2/450437,hs=at(full.h,L.si),reach=L.si<full.h.length-1;
  const hi=h=>Math.abs(h)<.05?'dead on':`${nf(Math.abs(h),1)} in ${h>0?'high':'low'}`;
  Object.assign(shot,{e,hi,hs});
  $('lead').textContent=r.enter>1?`Hold dead on from ${Math.ceil(r.enter)} yards out to`:'Hold dead on out to';
  $('big').innerHTML=`${nf(shot.max)}<small>yards</small>`;
  const half=L.zone/2,F=[[`Sight in at ${nf(L.si)} yd`,reach?hi(hs):'out of reach'],['Zero distance',nf(r.far)+' yd'],['Also crosses your aim at',r.near==null?'–':nf(r.near)+' yd'],['Highest point',`${nf(r.top,1)} in at ${r.peakAt} yd`],[`Speed at ${shot.max} yd`,nf(at(full.v,r.max))+' fps'],[`Energy at ${shot.max} yd`,nf(e(r.max))+' ft-lb']];
  const push=shot.wind?windage(r.max,shot.wind):0;
  if(shot.wind)F.push([`Wind drift at ${shot.max} yd`,clock()?`${nf(Math.abs(push),1)} in ${Math.abs(push)<.05?'':push>0?'right':'left'}`:`${nf(Math.abs(push),1)} in if straight across`]);
  $('fig').innerHTML=F.map(([t,d])=>`<div><dt>${t}</dt><dd>${d}</dd></div>`).join('');
  $('bar').innerHTML=`<b>${shot.max} yd</b> &nbsp;zero ${nf(r.far)}, ${reach?hi(hs)+' at '+nf(L.si):''}`;
  const warn=[];
  if(r.over!=null)warn.push(`Past ${shot.max} yards the path runs above the zone, up to ${nf(r.top,1)} in high at ${r.peakAt} yd${r.low?`, and drops out of the bottom at ${nf(r.low)} yd`:''}. Aim a little low in that stretch.`);
  const gust=L.gust>shot.wind?L.gust:0;
  if(shot.wind&&Math.abs(push)>half)warn.push(`This wind moves the path ${nf(Math.abs(push),1)} in sideways at ${shot.max} yd, past the edge of the zone. Hold into the wind or shoot closer.`);
  else if(gust&&Math.abs(windage(r.max,gust))>half)warn.push(`A ${nf(gust)} mph gust would move the path ${nf(Math.abs(windage(r.max,gust)),1)} in at ${shot.max} yd, past the edge of the zone.`);
  if(shot.wind&&!clock())warn.push('Set where the wind comes from to see which way it pushes.');
  $('warn').hidden=!warn.length;$('warn').textContent=warn.join(' ');
  $('read').textContent='Touch the chart to read any distance.';
  table();draw();dialNow();
}
function powderNote(load,L){
  const p=powderSlope(load),ready=!p.why&&load.shotTemp!=null;
  $('powder').hidden=![load,...(load.history??[])].some(v=>v.shotTemp!=null);
  $('powderTemp').disabled=!ready;
  if(!ready){$('powdernote').textContent=p.why==='odd'?'Your results differ by more than powder temperature explains, so no adjustment is made.':`Needs measured velocities at temperatures at least 10°F apart${p.why?'':', including the one in use'}.`;return}
  const per=`${nf(Math.abs(p.slope*10),0)} fps ${p.slope<0?'slower':'faster'} for each 10°F warmer`;
  let text=`Your results: ${per}, measured from ${nf(p.lo)} to ${nf(p.hi)}°F.`;
  if(L.powderTemp&&inRange('temp',L.temp)&&inRange('mv',L.mv)){
    const mv=Math.round(L.mv+p.slope*(L.temp-load.shotTemp));
    text+=` Using ${nf(mv)} fps at ${nf(L.temp)}°F.${L.temp<p.lo||L.temp>p.hi?' That is outside what you measured, so treat it as a guess.':''}`;
  }
  $('powdernote').textContent=text;
}
function rows(){
  const{r,full,max,wind}=shot,step=r.max<150?10:25,last=Math.min(full.h.length-1,r.max<150?Math.ceil((r.max+60)/10)*10:Math.max(500,Math.ceil((r.max+100)/25)*25)),o=[];
  for(let y=step;y<=last;y+=step){const h=full.h[y];if(h==null)break;const z=Math.abs(h)<.05?0:h,m=-h/(y*.0104719755);o.push({past:y>r.max,cells:[y,(z>0?'+':'')+nf(z,1),nf(Math.abs(m)<.05?0:m,1),...(wind?[side(windage(y,wind))]:[]),nf(full.v[y]),nf(shot.e(y))]})}
  return o;
}
const heads=()=>['Yards','Path, in','MOA',...(shot.wind?[clock()?'Drift, in':'Cross drift, in']:[]),'Speed, fps','Energy, ft-lb'];
function table(){
  let past=false;
  const h=heads();
  $('th').innerHTML=h.map(t=>`<th>${t}</th>`).join('');
  $('tb').innerHTML=rows().map(c=>{let m='';if(c.past&&!past){past=true;m=`<tr class="mark"><td colspan="${h.length}">Past ${shot.max} yards, correct your aim or dial</td></tr>`}
    const cells=clock()||!shot.wind?c.cells:c.cells.map((x,i)=>i===3?x.replace(/ [LR]$/,''):x);
    return m+`<tr${c.past?' class="past"':''}>${cells.map(x=>`<td>${x}</td>`).join('')}</tr>`}).join('');
}
/* Dialing */
const CLICKS={MOA:[['¼ MOA',.25],['⅛ MOA',.125],['½ MOA',.5],['1 MOA',1]],MIL:[['0.1 MIL',.1],['0.05 MIL',.05],['0.2 MIL',.2]]};
function clickMenu(value){
  const list=CLICKS[$('dunit').value];
  $('dclick').replaceChildren(...list.map(([t,v])=>new Option(t,v)));
  if(list.some(([,v])=>v===value))$('dclick').value=value;
}
function dialNow(){
  $('dout').replaceChildren();$('dnote').textContent='';
  if(!shot||$('dyd').value==='')return;
  const yd=num('dyd'),{L,r,full,wind}=shot,unit=$('dunit').value,click=Number($('dclick').value);
  if(!(yd>=10&&yd<=1500)){$('dnote').textContent='Enter a distance from 10 to 1500 yards.';return}
  const long=yd<full.h.length-1?full:fly(L,r.angle,Math.ceil(yd)+1);
  if(!(yd<=long.h.length-1)){$('dnote').textContent='The projectile is too slow to work out that far.';return}
  const h=at(long.h,yd),up=dial(-h,yd,unit,click);
  const turn=(a,plus,minus)=>a.clicks?`${nf(Math.abs(a.angle),unit==='MIL'?2:1)} ${unit} ${a.angle>0?plus:minus}, ${a.clicks} ${a.clicks===1?'click':'clicks'}`:'none';
  const F=[['Elevation',turn(up,'up','down')]];
  if(wind){
    const c=clock(),d=drift(long,L.mv,yd,c?across(wind,c):wind),w=dial(-d,yd,unit,click);
    F.push(['Wind',c?turn(w,'right','left'):`${nf(Math.abs(w.angle),unit==='MIL'?2:1)} ${unit} into the wind, ${w.clicks} clicks, if straight across`]);
  }
  $('dout').append(...F.map(([t,d])=>el('div',{},el('dt',{textContent:t}),el('dd',{textContent:d}))));
  $('dnote').textContent=`Turn from your zero. At ${nf(yd)} yd: ${shot.hi(h)}, ${nf(at(long.v,yd))} fps.${yd<=shot.max?' Inside your point blank range, so you can hold dead on.':''}`;
}
const keepClick=()=>store.set('mpbr.click',{unit:$('dunit').value,click:Number($('dclick').value)});
$('dunit').addEventListener('change',()=>{clickMenu();keepClick();dialNow()});
$('dclick').addEventListener('change',()=>{keepClick();dialNow()});
$('dyd').addEventListener('input',dialNow);
let sx=null;
function draw(){
  if(!shot)return;
  const s=$('chart'),W=s.clientWidth,H=s.clientHeight;if(!W)return;
  const{L,r,full}=shot,R=L.zone/2,X1=(r.low??r.max)*1.16,lo=Math.min(-R*2.1,-L.sight*1.15),hiY=Math.max(R*1.55,r.top+R*.55),l=8,rt=8,t=6,b=24;
  const x=y=>l+(W-l-rt)*y/X1,y=h=>t+(H-t-b)*(hiY-h)/(hiY-lo);sx=yd=>x(yd);sx.inv=p=>(p-l)/(W-l-rt)*X1;sx.y=y;
  const seg=(a,z)=>{const p=[];for(let i=a;i<z;i+=Math.max(1,X1/160))p.push([i,at(full.h,i)]);p.push([z,at(full.h,z)]);return p.filter(q=>q[1]>=lo).map(q=>x(q[0]).toFixed(1)+','+y(q[1]).toFixed(1)).join(' ')};
  const st=X1<130?20:X1<260?50:X1<700?100:200;let g='';
  for(let i=0;i<=X1;i+=st)g+=`<path d="M${x(i)} ${H-b}v5" stroke="var(--on)"/><text x="${x(i)}" y="${H-5}" text-anchor="${i?'middle':'start'}">${i}${i?'':' yd'}</text>`;
  const dot=(d,h)=>`<circle cx="${x(d)}" cy="${y(h)}" r="5" fill="var(--on)" stroke="var(--hot)" stroke-width="2"/>`;
  s.innerHTML=`<rect x="0" y="${y(R)}" width="${W}" height="${y(-R)-y(R)}" fill="#fff" fill-opacity=".42"/>
  <path d="M0 ${H-b}H${W}" stroke="var(--on)"/>${g}
  <path d="M0 ${y(0)}H${W}" stroke="var(--on)" stroke-dasharray="3 5"/>
  <path d="M${x(r.max)} ${y(-R)}V${H-b}" stroke="var(--on)" stroke-width="1.5"/>
  <polyline points="${seg(r.max,Math.min(X1,full.h.length-1))}" fill="none" stroke="var(--on)" stroke-width="2" stroke-dasharray="2 5"/>
  <polyline points="${seg(0,r.max)}" fill="none" stroke="var(--on)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
  ${r.near==null?'':dot(r.near,0)}${dot(r.far,0)}${dot(r.max,r.over==null?-R:R)}
  <text x="${x(r.peakAt)}" y="${y(r.top)-8}" text-anchor="middle">${nf(r.top,1).replace(/\.0$/,'')} in high at ${r.peakAt} yd</text>
  ${r.near==null?'':`<text x="${x(r.near)+4}" y="${y(0)+19}">${Math.round(r.near)} yd</text>`}
  <text x="${x(r.far)-6}" y="${y(0)+19}" text-anchor="end">zero ${Math.round(r.far)} yd</text>
  <text x="${x(r.max)-8}" y="${y(-R)+20}" text-anchor="end">${r.over==null?`${nf(R,R%1?2:0).replace(/0$/,m=>R%1?'':m)} in low at ${shot.max} yd`:`hold to ${shot.max} yd`}</text>
  <g id="hair" visibility="hidden"><path d="M0 ${t}V${H-b}" stroke="var(--on)"/><circle r="6" fill="#fff" stroke="var(--on)" stroke-width="2.5"/></g>`;
}
function hover(ev){
  if(!shot||!sx)return;
  const d=Math.max(0,Math.min(Math.round(sx.inv(ev.clientX-$('chart').getBoundingClientRect().left)),shot.full.h.length-1,Math.floor((shot.r.low??shot.r.max)*1.16))),h=shot.full.h[d],g=$('hair');
  g.setAttribute('visibility','visible');g.setAttribute('transform',`translate(${sx(d)},0)`);g.lastElementChild.setAttribute('cy',sx.y(h));
  $('read').textContent=`At ${d} yd: ${shot.hi(h)}, ${nf(shot.full.v[d])} fps, ${nf(shot.e(d))} ft-lb`;
}
$('chart').addEventListener('pointermove',hover);$('chart').addEventListener('pointerdown',hover);
new ResizeObserver(draw).observe($('chart'));
new IntersectionObserver(([e])=>{$('bar').hidden=!sel||$('calc').hidden||e.isIntersecting||e.boundingClientRect.top>0}).observe($('big'));

// What was on screen, so the app reopens where you left it.
const HELD=[...N,...EXTRA,...ZERO,'clock'];
const keep=()=>store.set('mpbr.last',{sel,model:read().model,mine:$('zmine').checked,powderTemp:$('powderTemp').checked,vals:Object.fromEntries(HELD.map(k=>[k,$(k).value]))});
const redo=()=>{calc();keep()};
function choose(id){
  // Picking the ammo already on screen keeps whatever has been changed.
  if(id===sel)return true;
  if(changed()&&!confirm('You changed numbers for this ammo and haven’t saved them. Switch and lose the changes?')){$('load').value=sel;return false}
  sel=id;put(saved(id));$('note').textContent='';menu();redo();return true;
}
$('load').addEventListener('change',e=>choose(e.target.value));
$('form').addEventListener('input',e=>{
  if(e.target.name==='zmode'){
    zeroMode($('zmine').checked);
    // Start from today, since that is usually close to the day the sights were set.
    if($('zmine').checked)for(const[k,from]of [['zeroAlt','alt'],['zeroTemp','temp']])if($(k).value==='')$(k).value=$(from).value;
  }
  // A box changed by hand no longer matches the report it came from.
  if([...DAY,'press','hum','wind','gust'].includes(e.target.id))forgetWx();
  redo();
});
$('form').addEventListener('submit',e=>e.preventDefault());
$('zones').addEventListener('click',e=>{const z=e.target.value;if(z){$('zone').value=z;redo()}});

/* Weather */
function forgetWx(){if(wx){wx=null;store.set('mpbr.weather',null)}}
function wxNote(){
  if(!wx){$('wxnote').textContent='';return}
  const age=Math.max(0,Math.round((Date.now()-wx.time)/60000));
  const ago=age<90?`${age} minutes ago`:age<2880?`${Math.round(age/60)} hours ago`:`${Math.round(age/1440)} days ago`;
  $('wxnote').textContent=`From ${wx.station}, ${wx.miles} ${wx.miles===1?'mile':'miles'} away, ${ago}.${wx.from?` Station wind is from the ${wx.from}; set below where it comes from as you face the target.`:''}${wx.press==null?' No pressure reported.':''}${age>120?' This reading is old.':''}`;
}
function useWx(w){
  const put=(k,v)=>$(k).value=v==null?'':v;
  put('alt',w.alt);put('temp',w.temp);put('press',w.press);put('hum',w.hum);put('wind',w.wind);put('gust',w.gust);
  $('clock').value='';
  wx=w;store.set('mpbr.weather',w);redo();
}
$('clearwx').onclick=()=>{for(const k of ['press','hum','wind','gust','clock'])$(k).value='';forgetWx();redo()};
let asking=0;
async function fetchWx(find){
  const mine=++asking,status=t=>{if(mine===asking)$('wxstatus').textContent=t};
  status('Finding the place…');
  let place;
  try{place=await find()}catch(e){status(e.message);return}
  if(mine!==asking||!$('wx').open)return;
  status('Getting the weather…');
  try{
    const w=await weather(place);
    if(mine!==asking||!$('wx').open)return;
    useWx(w);$('wx').close();
  }catch(e){status(e instanceof NoWeather?e.message:'Could not get the weather. Check your signal, or type it in.')}
}
const phonePlace=()=>native()?native().location():new Promise((ok,no)=>navigator.geolocation?navigator.geolocation.getCurrentPosition(p=>ok({lat:p.coords.latitude,lon:p.coords.longitude}),no,{timeout:20000,maximumAge:600000}):no());
$('getwx').onclick=()=>{$('wxstatus').textContent='';$('wxbyname').hidden=!native();$('wx').showModal();$('wx').scrollTop=0};
$('wxphone').onclick=()=>fetchWx(async()=>{try{return await phonePlace()}catch{throw new Error('No location. Allow it in Android’s settings, or type a place instead.')}});
$('wxfind').onclick=()=>fetchWx(async()=>{
  const text=$('wxaddr').value.trim();if(!text)throw new Error('Type an address or a town.');
  let found;try{found=await native().address(text)}catch{throw new Error('The address lookup did not work. Try latitude and longitude.')}
  if(found?.lat==null)throw new Error('No place found by that name.');
  return found;
});
$('wxgo').onclick=()=>fetchWx(async()=>{
  const p=parsePlace($('wxlat').value,$('wxlon').value);
  if(!p)throw new Error('Latitude is -90 to 90 and longitude -180 to 180. West of Greenwich is negative.');
  return p;
});
$('wform').addEventListener('submit',e=>e.preventDefault());
$('wxaddr').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('wxfind').click()}});
$('wx').addEventListener('close',()=>asking++);

/* Screens */
function show(screen){
  for(const id of ['calc','ammo','map','learn','about']){
    $(id).hidden=id!==screen;
    if(id===screen)$('tab-'+id).setAttribute('aria-current','page');else $('tab-'+id).removeAttribute('aria-current');
  }
  $('top').classList.toggle('plain',screen!=='calc');
  if(screen!=='calc')$('bar').hidden=true;
  if(screen==='ammo')list();
  if(screen==='calc')calc();
  if(screen==='map')mapShown();
  scrollTo(0,0);
}
for(const id of ['calc','ammo','map','learn','about'])$('tab-'+id).onclick=()=>show(id);
// Closing a form with something typed in it asks first.
const starts=new Map();
const contents=d=>[...d.querySelectorAll('input,select,textarea')].filter(i=>i.id!=='q'&&i.id!=='cal').map(i=>i.type==='checkbox'||i.type==='radio'?i.checked:i.value).join('\n');
const opened=d=>starts.set(d,contents(d));
function shut(d){
  if(starts.has(d)&&starts.get(d)!==contents(d)&&!confirm('Close without saving what you typed?'))return;
  d.close();
}
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>shut(b.closest('dialog')));
for(const id of ['editor','vel'])$(id).addEventListener('cancel',e=>{e.preventDefault();shut($(id))});

/* Saving */
const say=text=>{$('note').textContent=$('ammonote').textContent=text};
async function commit(done){
  const fine=await store.set('mpbr.loads',mine);
  if(fine)navigator.storage?.persist?.().catch(()=>{});
  menu();list();calc();keep();
  say(fine?done:'This device would not save it. Copy the range card instead.');
}

/* Undo for anything that removes or replaces saved ammo */
let gone=null,toastTimer;
function toast(text,entry){
  gone=entry;$('toasttext').textContent=text;$('toast').hidden=false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,8000);
}
$('undo').onclick=()=>{
  if(!gone)return;const back={...gone,name:freeName(mine,gone.name,gone.id)};gone=null;mine.push(back);$('toast').hidden=true;
  commit(`${back.name} is back.`);
};
function remove(l){
  mine=mine.filter(m=>m.id!==l.id);
  commit('');toast(`Deleted ${l.name}.`,l);
}

/* My ammo list */
const when=d=>d?new Date(d+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'';
const how=v=>`${v.src==='box'?'box speed':v.src}${v.date?' '+when(v.date):''}`;
const signature=()=>JSON.stringify(savedPlaces().length?[mine,own,rifles,savedPlaces()]:rifles.length?[mine,own,rifles]:[mine,own]);
let backedUp=null;
function list(){
  $('list').replaceChildren(...byName().map(l=>el('li',{},
    button('',()=>{if(choose(l.id))show('calc')},{className:'use'}),
    el('div',{className:'row'},
      button('Update velocity',()=>openVelocity(l.id),{className:'main'}),
      button('Edit',()=>openEditor(l,l.id)),
      button('Copy',()=>openEditor({...l,name:l.autoName?'':`${l.name} copy`,history:[]})),
      button('Delete',()=>remove(l)))
  )));
  byName().forEach((l,i)=>$('list').children[i].firstChild.append(
    el('b',{textContent:l.name}),
    el('span',{textContent:`${nf(l.mv)} fps, ${how(l)}`}),
    el('span',{textContent:[`${l.wt} gr, ${l.model} ${l.bc}`,l.rifle,l.kind].filter(Boolean).join(' · ')})
  ));
  if(!mine.length)$('list').append(el('li',{textContent:'Nothing saved yet. Add ammo to get started.'}));
  $('rifles').replaceChildren(...rifles.map(r=>el('li',{},el('b',{textContent:r.name}),
    el('span',{className:'meta',textContent:`Sight height ${r.sight} in, sight in at ${nf(r.si)} yd`}),
    el('div',{className:'row'},button('Remove',()=>{if(!confirm(`Remove ${r.name}? Your ammo is not changed.`))return;rifles=rifles.filter(o=>o!==r);store.set('mpbr.rifles',rifles);list()},{ariaLabel:`Remove ${r.name}`})))));
  if(!rifles.length)$('rifles').append(el('li',{textContent:'Name a rifle when you save ammo, and it shows here to pick next time.'}));
  $('backupdue').hidden=!mine.length&&!savedPlaces().length||backedUp===signature();
}
$('add').onclick=$('first').onclick=()=>openEditor({});

/* Add and edit */
const DEFAULTS={zone:6,sight:1.5,si:100};
const FIELDS=['wt','bc','mv','sight','zone','si'],NOTES=Object.keys(TEXT);
let factoryName=null,editing=null,bullet=null,autoBc=false,draft=null,box=null;
const bulletById=id=>library.bullets.find(b=>b.id===id);

function openEditor(from,id){
  editing=id??null;draft=from;autoBc=false;
  box=from.src==='box'?{mv:from.mv,barrel:from.barrel}:null;
  bullet=bulletById(from.bulletId)??null;
  factoryName=!bullet&&from.bulletName&&from.kind==='Factory'?from.bulletName:null;
  $('etitle').textContent=id?'Edit ammo':'Add ammo';
  for(const k of FIELDS)$('e-'+k).value=from[k]??DEFAULTS[k]??'';
  for(const k of NOTES)$('e-'+k).value=from[k]??'';
  $(from.model==='G7'?'e-g7':'e-g1').checked=true;
  $('e-name').value=from.autoName?'':from.name??'';
  $('e-measured').checked=from.src==='measured';
  $('e-zero').value=from.zero??'';
  $('savedrifle').hidden=!rifles.length;
  $('e-saved').replaceChildren(new Option('Choose one',''),...rifles.map(r=>new Option(r.name,r.name)));
  $('e-saved').value=rifles.some(r=>r.name===from.rifle)?from.rifle:'';
  $('more').open=['powder','charge','primer','brass','oal','notes'].some(k=>from[k]);
  $('q').value='';$('eerr').hidden=$('dupe').hidden=$('approx').hidden=true;$('esave').hidden=false;
  boxNote();
  const cals=[...new Set(library.bullets.map(b=>b.diameter_in))].sort((a,b)=>a-b);
  $('cal').replaceChildren(new Option('Any',''),...cals.map(d=>new Option(calName(d),d)));
  picked();hits();$('editor').showModal();$('editor').scrollTop=0;opened($('editor'));
}
$('e-saved').addEventListener('change',()=>{
  const r=rifles.find(r=>r.name===$('e-saved').value);if(!r)return;
  $('e-rifle').value=r.name;$('e-sight').value=r.sight;$('e-si').value=r.si;
});
function picked(){
  const text=bullet?label(bullet):factoryName??'';
  $('picked').hidden=!text;$('picked').textContent=text?`Chosen: ${text}`:'';
  $('ownname').hidden=!!text;
}
function pick(b){
  bullet=b.mine?null:b;autoBc=!b.mine;
  // Another bullet is another load, so a box speed no longer applies.
  if(box){box=null;$('e-mv').value=''}
  factoryName=null;boxNote();
  $('e-wt').value=b.weight_gr;
  if(b.mine){$('e-bc').value=b.bc.g7??b.bc.g1;$(b.bc.g7?'e-g7':'e-g1').checked=true;$('e-bulletName').value=b.name;$('approx').hidden=true}
  else{$('e-bulletName').value='';fillBc()}
  $('q').value='';picked();hits();
}
// A factory load brings its bullet and the speed printed on the box.
function pickFactory(f){
  bullet=null;autoBc=false;box={mv:f.mv,barrel:f.barrel_in};
  $('e-wt').value=f.weight_gr;$('e-bc').value=f.bc;$(f.model==='G7'?'e-g7':'e-g1').checked=true;$('e-mv').value=f.mv;
  $('e-measured').checked=false;$('e-kind').value='Factory';$('e-bulletName').value='';$('approx').hidden=true;
  factoryName=`${factoryLabel(f)}, ${f.cartridge}`;
  $('q').value='';picked();boxNote();hits();
}
function boxNote(){
  const on=box&&num('e-mv')===box.mv&&!$('e-measured').checked;
  $('boxnote').hidden=!on;
  if(on)$('boxnote').textContent=`Box speed${box.barrel?` from a ${box.barrel} inch test barrel. A shorter barrel is usually slower`:''}. Change it once you have measured yours.`;
}
function fillBc(){
  if(!bullet||!autoBc)return;
  const c=coefficient(bullet,num('e-mv'));
  $('e-bc').value=c.bc;$(c.model==='G7'?'e-g7':'e-g1').checked=true;
  $('approx').hidden=!c.approx;
}
function hits(){
  const q=$('q').value.trim(),d=Number($('cal').value)||null;
  const mineHits=search(own.map(b=>({...b,mine:true})),q,null);
  const found=q||d?search(library.bullets,q,d):[];
  const all=[...mineHits,...found];
  const boxed=q||d?searchFactory(factory,q,d):[];
  const loads=boxed.slice(0,20).map(f=>{const li=el('li',{},button('',()=>pickFactory(f),{className:'hit'}));li.firstChild.append(`${factoryLabel(f)}, factory load`,el('small',{textContent:`${f.cartridge} · box ${nf(f.mv)} fps${f.item?` · #${f.item}`:''}`}));return li});
  $('hits').replaceChildren(...all.slice(0,40).map(b=>el('li',{},
    button('',()=>pick(b),{className:'hit'}),
    b.mine&&button('Remove',()=>{own=own.filter(o=>o.id!==b.id);store.set('mpbr.bullets',own);hits()},{ariaLabel:`Remove ${b.name} from my bullets`})
  )));
  all.slice(0,40).forEach((b,i)=>$('hits').children[i].firstChild.append(
    b.mine?`${b.weight_gr} gr ${b.name}`:label(b),
    el('small',{textContent:`${b.mine?'My bullet':calName(b.diameter_in)} · ${b.bc.g7?`G7 ${b.bc.g7}`:`G1 ${b.bc.g1}`}`})
  ));
  $('hits').prepend(...loads);
  $('hitnote').textContent=all.length>40?`${all.length} match. Type more to narrow it.`:(q||d)&&!all.length&&!boxed.length?'No match. Type its weight and ballistic coefficient below.':'Not listed? Type its weight and ballistic coefficient below.';
}
$('q').addEventListener('input',hits);$('cal').addEventListener('change',hits);
$('q').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('q').blur()}});
$('e-mv').addEventListener('input',()=>{fillBc();boxNote()});
$('e-measured').addEventListener('change',boxNote);
for(const id of ['e-bc','e-g1','e-g7'])$(id).addEventListener('input',()=>{autoBc=false;$('approx').hidden=true});
$('eform').addEventListener('input',()=>{$('dupe').hidden=true;$('esave').hidden=false});

function entry(){
  const vals=Object.fromEntries(FIELDS.map(k=>[k,num('e-'+k)]));
  const bad=['wt','bc','mv','sight','zone','si'].find(k=>!(vals[k]>=LIM[k][0]&&vals[k]<=LIM[k][1]));
  if(bad){$('eerr').textContent=rangeError(bad);$('eerr').hidden=false;$('e-'+bad).focus();return null}
  const zero=num('e-zero');
  if($('e-zero').value!==''&&!inRange('zero',zero)){$('eerr').textContent=rangeError('zero');$('eerr').hidden=false;$('e-zero').focus();return null}
  $('eerr').hidden=true;
  const l={model:$('e-g7').checked?'G7':'G1',...vals};
  for(const k of NOTES){const v=$('e-'+k).value.trim();if(v)l[k]=v}
  if(!Number.isNaN(zero)){
    // The day it was zeroed: as recorded, or today's if this is new.
    l.zero=zero;
    for(const[k,day]of [['zeroAlt','alt'],['zeroTemp','temp']]){const v=draft[k]??num(day);if(inRange(k,v))l[k]=v}
  }
  if(bullet){l.bulletName=label(bullet);l.bulletId=bullet.id}
  else if(factoryName)l.bulletName=factoryName;
  return l;
}
async function save(choice){
  const l=entry();if(!l)return;
  const old=editing&&saved(editing),id=editing??newId();
  const typed=$('e-name').value.trim(),src=$('e-measured').checked?'measured':box&&l.mv===box.mv?'box':'estimated';
  let name=typed||`${l.bulletName??`${l.wt} gr ${l.model} ${l.bc}`}, ${nf(l.mv)} fps`;
  const other=taken(mine,name,id);
  if(other&&typed&&choice!=='both'&&choice!=='replace'){
    $('dupetext').textContent=`You already have ammo named ${other.name}.`;$('dupe').hidden=false;$('esave').hidden=true;$('dupe').scrollIntoView({block:'nearest'});return;
  }
  if(other&&choice!=='replace')name=freeName(mine,name,id);
  // A changed velocity goes through the history. So does anything carried over from a copy.
  let base=old??{id,history:draft.history??[],mv:l.mv,src,date:today(),shots:draft.shots};
  if(base.mv!==l.mv)base=setVelocity(base,{mv:l.mv,src,date:today()});
  else if(base.src!==src)base={...base,src,date:today()};
  const next={...base,...l,id,name,autoName:!typed};
  if(draft.powderTemp)next.powderTemp=true;
  if(box?.barrel)next.barrel=box.barrel;else delete next.barrel;
  if(l.zero==null)for(const k of ZERO)delete next[k];
  if(typed)delete next.autoName;
  for(const k of [...NOTES,'bulletId'])if(!(k in l))delete next[k];
  if(other&&choice==='replace')mine=mine.filter(m=>m.id!==other.id);
  mine=old?mine.map(m=>m.id===id?next:m):[...mine,next];
  // A bullet typed in by name is remembered, so it only has to be typed once.
  if(!bullet&&!factoryName&&l.bulletName&&l.bulletName!==draft.bulletName){
    const b={id:newId(),name:l.bulletName,weight_gr:l.wt,bc:{[l.model.toLowerCase()]:l.bc}};
    own=[...own.filter(o=>o.name.toLowerCase()!==b.name.toLowerCase()||o.weight_gr!==b.weight_gr),b];
    await store.set('mpbr.bullets',own);
  }
  if(l.rifle){rifles=keepRifle(rifles,{name:l.rifle,sight:l.sight,si:l.si});await store.set('mpbr.rifles',rifles)}
  $('editor').close();
  if(!old||sel===id){sel=id;put(next)}
  await commit(`Saved ${name}.`);
  if(other&&choice==='replace')toast(`Replaced ${other.name}.`,other);
}
$('eform').addEventListener('submit',e=>{e.preventDefault();save()});
$('keepboth').onclick=()=>save('both');
$('replace').onclick=()=>save('replace');

/* Buttons on the Calculator */
$('saveas').onclick=()=>{
  const from=saved(sel);
  const now=read();
  openEditor({...from,zero:undefined,zeroAlt:undefined,zeroTemp:undefined,...now,name:'',autoName:false,history:[],shots:undefined,shotTemp:now.mv===from.mv?from.shotTemp:undefined});
};
$('edit').onclick=()=>openEditor(saved(sel),sel);
$('velocity').onclick=()=>openVelocity(sel);
$('revert').onclick=()=>{put(saved(sel));redo()};
$('savechanges').onclick=()=>{
  const l=saved(sel),now=read();if(!l||!shot){say('Fix the marked box first.');return}
  let next=now.mv===l.mv?l:setVelocity(l,{mv:now.mv,src:'estimated',date:today()});
  next={...next,model:now.model,...Object.fromEntries(AMMO.map(k=>[k,now[k]])),powderTemp:now.powderTemp};
  for(const k of ZERO){if(now[k]!=null)next[k]=now[k];else delete next[k]}
  if(!next.powderTemp)delete next.powderTemp;
  // Once the numbers no longer match the library bullet, stop treating them as its own.
  if(now.wt!==l.wt||now.bc!==l.bc||now.model!==l.model)delete next.bulletId;
  mine=mine.map(m=>m.id===l.id?next:m);commit(`Saved ${l.name}.`);
};

/* Update velocity */
let target=null;
function openVelocity(id){
  target=id;const l=saved(id);
  $('vname').textContent=`${l.name}. Now ${nf(l.mv)} fps, ${how(l)}.`;
  $('v-mv').value=$('v-shots').value=$('v-temp').value='';$('v-mv').disabled=false;$('v-measured').checked=true;
  $('v-stats').textContent='';$('verr').hidden=$('compare').hidden=true;
  $('history').replaceChildren(...(l.history??[]).map((v,i)=>{
    const s=v.shots&&shotStats(v.shots);
    return el('li',{},el('b',{textContent:`${nf(v.mv)} fps`}),
      el('span',{className:'meta',textContent:how(v)+(v.shotTemp!=null?` at ${nf(v.shotTemp)}°F`:'')+(s?`, ${s.n} shots, spread ${nf(s.es)}, SD ${nf(s.sd,1)}`:'')}),
      el('div',{className:'row'},button('Use this again',()=>apply(followBc(saved(id),useVelocity(saved(id),i))))));
  }));
  if(!l.history?.length)$('history').append(el('li',{textContent:'Old velocities show here after you save a new one.'}));
  $('vel').showModal();$('vel').scrollTop=0;opened($('vel'));
}
// The velocity being typed: each shot wins over the single box.
function typed(){
  const shots=parseShots($('v-shots').value),s=shotStats(shots);
  if(s)return{mv:Math.round(s.avg),shots,stats:s};
  return{mv:num('v-mv')};
}
// A bullet with speed ranges changes its number with velocity, unless you have changed it yourself.
function followBc(l,next){
  const b=bulletById(l.bulletId);
  if(b?.g1_by_speed&&l.model==='G1'&&l.bc===coefficient(b,l.mv).bc)next.bc=coefficient(b,next.mv).bc;
  return next;
}
const withVelocity=(l,v)=>followBc(l,setVelocity(l,v));
function preview(){
  const t=typed(),l=saved(target),s=t.stats;
  $('v-stats').textContent=s?`Average ${nf(s.avg,1)} fps from ${s.n} ${s.n===1?'shot':'shots'}${s.n>1?`, extreme spread ${nf(s.es)}, standard deviation ${nf(s.sd,1)}`:''}.`:'';
  $('v-mv').disabled=!!s;
  const fine=t.mv>=LIM.mv[0]&&t.mv<=LIM.mv[1]&&(!t.shots||t.shots.every(x=>x>=LIM.mv[0]&&x<=LIM.mv[1]));
  const entered=$('v-mv').value!==''||$('v-shots').value.trim()!=='';
  $('verr').hidden=fine||!entered;$('verr').textContent=t.shots?`Each shot should be between ${nf(LIM.mv[0])} and ${nf(LIM.mv[1])} fps.`:rangeError('mv');
  $('compare').hidden=!fine;
  if(!fine)return null;
  const degrees=num('v-temp');
  if($('v-temp').value!==''&&!inRange('temp',degrees)){$('verr').hidden=false;$('verr').textContent=rangeError('temp');$('compare').hidden=true;return null}
  const day={...Object.fromEntries(DAY.map(k=>[k,num(k)])),...filled(EXTRA)};
  if(DAY.some(k=>!inRange(k,day[k]))){day.alt=0;day.temp=59}
  for(const k of EXTRA)if(k in day&&!inRange(k,day[k]))delete day[k];
  const next=withVelocity(l,{mv:t.mv,shots:t.shots,src:$('v-measured').checked?'measured':'estimated',date:today(),shotTemp:degrees});
  const cols=[l,next].map(x=>{const{L,r}=solve({...x,...day},x),h=at(fly(L,r.angle,Math.ceil(x.si)+1).h,x.si);return[nf(x.mv),r.far==null?'–':`${nf(r.far)} yd`,r.max==null?'–':`${nf(Math.floor(r.max))} yd`,Math.abs(h)<.05?'dead on':`${nf(Math.abs(h),1)} in ${h>0?'high':'low'}`]});
  $('compare').tBodies[0].innerHTML=['Velocity, fps','Zero','Hold dead on to',`Height at ${nf(l.si)} yd`].map((t,i)=>`<tr><td>${t}</td><td>${cols[0][i]}</td><td>${cols[1][i]}</td></tr>`).join('');
  return next;
}
async function apply(next){
  mine=mine.map(m=>m.id===next.id?next:m);
  $('vel').close();
  if(sel===next.id)put(next);
  await commit(`${next.name} is now ${nf(next.mv)} fps.`);
}
$('vform').addEventListener('input',preview);
$('vform').addEventListener('submit',e=>{
  e.preventDefault();const next=preview();
  if(!next){$('verr').hidden=false;return}
  apply(next);
});

/* Range card */
$('copy').addEventListener('click',async()=>{
  if(!shot)return;const{L,r}=shot,nm=saved(sel).name;
  const txt=[nm,`${L.wt} gr at ${L.mv} fps, ${L.model} ${L.bc}, sight ${L.sight} in, ${L.alt} ft, ${L.temp}°F${L.press!=null?`, ${L.press} inHg`:''}${L.hum!=null?`, ${L.hum}% humidity`:''}${L.slope?`, ${L.slope}° slope`:''}`,...(shot.wind?[`Wind ${shot.wind} mph ${clock()?`from ${clock()} o’clock`:'straight across'}`]:[]),`Hold dead on to ${shot.max} yd on a ${L.zone} in zone`,`Zero ${Math.round(r.far)} yd, ${shot.hi(shot.hs)} at ${L.si} yd`,'',`Yards  Path in  MOA${shot.wind?'  Drift in':''}  fps  ft-lb`,...rows().map(c=>c.cells.join('  '))].join('\n');
  try{
    await (native()?native().copy(txt):navigator.clipboard.writeText(txt));
    $('copied').textContent='Copied. Paste it in a note or a text.';
  }catch{$('copied').textContent='Copying was blocked. Press and hold the table to select it.'}
});

/* Backup files: plain JSON, merged on restore. A restore never overwrites ammo already here. */
$('backup').addEventListener('click',async()=>{
  if(!mine.length&&!own.length&&!rifles.length&&!savedPlaces().length){say('Nothing to back up yet.');return}
  const name=`point-blank-ammo-${today()}.json`,text=JSON.stringify({app:'mpbr',version:4,loads:mine,bullets:own,rifles,places:savedPlaces()},null,2);
  try{
    if(native())await native().shareFile(name,text);
    else{const a=el('a',{href:URL.createObjectURL(new Blob([text],{type:'application/json'})),download:name});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e4)}
  }catch(e){say(/cancel|abort/i.test(e?.message??'')?'No backup made.':'The backup did not work. Try again.');return}
  backedUp=signature();await store.set('mpbr.backup',backedUp);list();say('Backup made.');
});
const goodOwn=b=>!!b&&typeof b.name==='string'&&b.name.trim()!==''&&b.name.length<=80&&b.weight_gr>=LIM.wt[0]&&b.weight_gr<=LIM.wt[1]&&[b.bc?.g1,b.bc?.g7].some(x=>x>=LIM.bc[0]&&x<=LIM.bc[1]);
$('restore').addEventListener('click',()=>$('file').click());
$('file').addEventListener('change',async()=>{
  const f=$('file').files[0];$('file').value='';if(!f)return;
  let got;try{got=JSON.parse(await f.text())}catch{}
  if(!Array.isArray(got?.loads)){say('That is not a backup file from this app.');return}
  const {add,same,bad}=merge(mine,got.loads);
  mine.push(...add);
  for(const b of Array.isArray(got.bullets)?got.bullets:[])
    if(goodOwn(b)&&!own.some(o=>o.name===b.name&&o.weight_gr===b.weight_gr))own.push({id:newId(),name:b.name,weight_gr:b.weight_gr,bc:b.bc.g7?{g7:b.bc.g7}:{g1:b.bc.g1}});
  await store.set('mpbr.bullets',own);
  for(const r of Array.isArray(got.rifles)?got.rifles:[])
    if(rifleOk(r)&&!rifles.some(o=>o.name.toLowerCase()===r.name.trim().toLowerCase()))rifles=keepRifle(rifles,r);
  await store.set('mpbr.rifles',rifles);
  const spots=await restorePlaces(got.places);
  const said=[`Restored ${add.length}.`];
  if(spots)said.push(`${spots} saved ${spots===1?'place':'places'} added.`);
  if(same)said.push(`${same} already here.`);
  if(bad)said.push(`${bad} skipped, not usable.`);
  commit(said.join(' '));
});

/* Bullet library: the copy in the app, then anything newer from online. */
function libinfo(){
  $('libinfo').textContent=`${nf(library.bullets.length)} bullets, dated ${new Date(library.version*1000).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}. They work with no signal.`;
}
async function update(asked){
  if(asked)$('libnote').textContent='Checking…';
  try{
    const res=await fetch(UPDATE_URL,{cache:'no-store',signal:AbortSignal.timeout(15000)});
    if(!res.ok)throw new Error(res.status);
    const got=await res.json(),next=combine(shipped,got);
    await store.set('mpbr.checked',Date.now());
    if(next!==shipped&&next.version>library.version){
      library=next;await store.set('mpbr.library',got);libinfo();$('libnote').textContent='Updated. Your saved ammo is unchanged.';
    }else if(asked)$('libnote').textContent='You have the newest list.';
  }catch{if(asked)$('libnote').textContent='Could not check. The list in the app still works.'}
}
$('libcheck').onclick=()=>update(true);

/* Published 200 yard zero tables, 1.5 inch sights. */
const ASM={rho:.0751,c:1120.27},STD=air(0,59);
$('ckb').innerHTML=[['Hornady 6.5 CM 143 ELD-X','G7',.314,2700,STD,-7.9,-44.5],['Hornady 6.5 CM 129 SST','G1',.485,2950,ASM,-6.8,-39.7],['Barnes 6.5 CM 127 LRX','G1',.468,2850,STD,-7.5,-43.5],['Hornady .243 90 ELD-X','G7',.206,3150,STD,-6.1,-36.6],['Hornady .22 CM 80 ELD-X','G7',.244,3285,STD,-5.3,-31.1],['Hornady .223 55 V-MAX','G1',.255,3240,ASM,-7,-45.8],['Federal .30-06 165 Trophy Bonded Tip','G1',.45,2800,ASM,-7.9,-45.8]]
.map(([n,model,bc,mv,a,h3,h5])=>{const L={model,bc,mv,air:a,sight:1.5},h=fly(L,zeroAt(L,200),500).h;return`<tr><td>${n}</td><td>${nf(h3,1)}</td><td>${nf(h[300],1)}</td><td>${nf(h5,1)}</td><td>${nf(h[500],1)}</td></tr>`}).join('');

/* Start */
async function start(){
  const stored=await store.get('mpbr.loads',[]);
  mine=(Array.isArray(stored)?stored:[]).filter(ok).map(clean);
  own=(await store.get('mpbr.bullets',[])).filter(goodOwn);
  const kept=await store.get('mpbr.rifles',[]);
  rifles=(Array.isArray(kept)?kept:[]).filter(rifleOk);
  backedUp=await store.get('mpbr.backup',null);
  const click=await store.get('mpbr.click',null);
  if(CLICKS[click?.unit])$('dunit').value=click.unit;
  clickMenu(click?.click);
  wx=await store.get('mpbr.weather',null);
  const last=await store.get('mpbr.last',null);
  $('alt').value=0;$('temp').value=59;
  // Today's conditions come back, except the slope, which belongs to one shot. The rest only for ammo still saved.
  for(const k of [...DAY,'press','hum','wind','gust','clock'])if(last?.vals?.[k]!=null)$(k).value=last.vals[k];
  if(saved(last?.sel)){
    sel=last.sel;put(saved(sel));
    if(last.vals){
      for(const k of [...AMMO,...ZERO])if(last.vals[k]!=null)$(k).value=last.vals[k];
      $(last.model==='G7'?'g7':'g1').checked=true;
      if('mine' in last){zeroMode(last.mine);$('powderTemp').checked=last.powderTemp}
    }
  }
  menu();calc();
  await mapScreen({
    load:()=>saved(sel),read,weather:()=>wx,changed:()=>list(),
    // The Map screen changes the Calculator's own boxes, so the two always agree.
    set(id,value){
      $(id).value=value;
      if(id==='dunit'){clickMenu();keepClick()}else if(id==='dclick')keepClick();
      else if(id==='wind')forgetWx();
      redo();
    },
    async fetchWeather(place){
      try{useWx(await weather(place))}
      catch(e){throw new Error(e instanceof NoWeather?e.message:'Could not get the weather. Check your signal, or type it in on the Calculator.')}
    }
  });
  // Read from the installed app itself, so it always matches the build.
  native()?.info().then(i=>{$('version').textContent=`Version ${i.version} (build ${i.build})`;$('version').hidden=false}).catch(()=>{});
  native()?.onBack(()=>{
    const open=document.querySelector('dialog[open]');
    if(open){shut(open);return true}
    if($('calc').hidden){show('calc');return true}
    return false;
  });
  try{factory=(await (await fetch('data/factory.json')).json()).loads}catch{}
  try{shipped=await (await fetch('data/bullets.json')).json()}catch{}
  library=combine(shipped,await store.get('mpbr.library',null));
  libinfo();
  if(navigator.onLine&&Date.now()-await store.get('mpbr.checked',0)>864e5)update(false);
}
start();

if(!native()&&'serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
