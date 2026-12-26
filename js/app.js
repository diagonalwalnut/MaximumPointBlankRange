import {air, fly, at, zeroAt} from './ballistics.js';
import {flySlope, trajectory, drift, driftOut, angleOf, tempFit} from './shot.js';
import {LIM, N, DAY, MAYBE, AMMO, RIFLE, TEXT, inRange, newId, today, setVelocity, useVelocity, shotStats, parseShots, taken, freeName} from './loads.js';
import {DIA, CLICKS, LOOSE, norm, diameter, fits, cleanRifle, cleanBullet, cleanAll, matches, numbers, applyBullet, from14, open as openBackup, merge} from './library.js';
import {getWeather, compass} from './weather.js';
import {UPDATE_URL, calName, good, combine, coefficient, label, search} from './bullets.js';
import {store, native} from './store.js';

const $=i=>document.getElementById(i);
const nf=(x,d=0)=>(x<0&&+Math.abs(x).toFixed(d)?'−':'')+Math.abs(x).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
// Text from saved files and downloaded lists only ever goes into the page as text.
function el(tag,props,...kids){const e=Object.assign(document.createElement(tag),props);e.append(...kids.filter(k=>k!=null&&k!==false));return e}
const button=(text,onclick,props)=>el('button',{type:'button',textContent:text,onclick,...props});
const Z=[[4,'4 in'],[6,'6 in'],[8,'8 in']];
$('zones').append(...Z.map(([v,t])=>button(t,null,{value:v})));

let rifles=[],mine=[],own=[],loose={...LOOSE};          // saved
let rid=null,sel=null,shot=null,weather=null,rawSpeed=false; // on screen
let shipped={version:0,bullets:[]},library=shipped,factory=[];

const saved=id=>mine.find(l=>l.id===id);
const rifle=()=>rifles.find(r=>r.id===rid)??null;
// Sight height, sight-in distance and scope: the rifle's, or the shared ones when no rifle is picked.
const setup=()=>rifle()??loose;
const num=id=>$(id).value.trim()===''?NaN:Number($(id).value);
const blank=id=>$(id).value.trim()===''&&!$(id).validity.badInput;
const orNull=id=>blank(id)?null:num(id);
const read=()=>({model:$('g7').checked?'G7':'G1',...Object.fromEntries(N.map(k=>[k,num(k)]))});
const readDay=()=>({alt:num('alt'),temp:num('temp'),pressure:orNull('pressure'),humidity:orNull('humidity'),wind:orNull('wind')??0,gust:orNull('gust'),clock:Number($('clock').value)||null,slope:orNull('slope')??0});
// The zero in use: null for the best one. A new distance counts as zeroed today; a saved one keeps its own day.
function readZero(l,day){
  if($('z-best').checked)return null;
  const yd=num('zero');if(l.zero?.yd===yd)return l.zero;
  const z={yd,alt:day.alt,temp:day.temp,date:today()};
  for(const k of ['pressure','humidity'])if(day[k]!=null)z[k]=day[k];
  return z;
}
function putZero(z){$(z?'z-mine':'z-best').checked=true;$('zero').value=z?.yd??''}
function put(l){
  for(const k of AMMO)$(k).value=l[k]??'';
  for(const k of RIFLE)$(k).value=setup()[k];
  $('click').value=setup().click;
  $(l.model==='G7'?'g7':'g1').checked=true;putZero(l.zero);rawSpeed=false;
}
const rangeError=k=>{const[a,b,t]=LIM[k];return `${t} should be between ${nf(a,a%1?2:0)} and ${nf(b,b%1?1:0)}.`};
const outOf=(k,v)=>!inRange(k,v);
const byName=()=>mine.slice().sort((a,b)=>a.name.localeCompare(b.name));
const ammoFor=r=>r?byName().filter(l=>fits(r,l)):byName();
function group(s,name,items){if(!items.length)return;const g=el('optgroup',{label:name});g.append(...items.map(l=>new Option(l.name,l.id)));s.append(g)}
// The calculator needs saved ammo. With none it asks for some instead of showing numbers.
function menu(){
  if(rid&&!rifle())rid=null;
  $('rifle').replaceChildren(...rifles.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(r=>new Option(!r.chambering||norm(r.name).includes(norm(r.chambering))?r.name:`${r.name}, ${r.chambering}`,r.id)),new Option('No rifle, all ammo',''));
  $('rifle').value=rid??'';$('pickrifle').hidden=!rifles.length;
  const can=ammoFor(rifle()),s=$('load');
  if(!can.some(l=>l.id===sel)){sel=(can.find(l=>l.id===rifle()?.last)??can[0])?.id??null;if(sel)put(saved(sel))}
  const loosely=l=>rifle()?.chambering&&!l.chambering;
  s.replaceChildren();
  for(const [kind,name] of [['Factory','Factory'],['Handload','Handloads'],[undefined,'Other ammo']])group(s,name,can.filter(l=>!loosely(l)&&l.kind===kind));
  group(s,'Cartridge not set',can.filter(loosely));
  s.disabled=!sel;if(sel)s.value=sel;else{shot=null;$('bar').hidden=true;s.append(new Option('None',''))}
  $('pick').hidden=!sel&&!rifles.length;
  $('calc').classList.toggle('none',!sel);$('top').classList.toggle('none',!sel);$('top').classList.toggle('bare',!sel&&!!rid);
}

const fmt=(x,d=1)=>nf(x,d).replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'');
const day2=d=>d?when(d):'an unknown day';
// Whether the boxes differ from what is saved.
function changed(){
  const l=saved(sel);if(!l)return false;const L=read();
  return l.model!==L.model||AMMO.some(k=>l[k]!==L[k])||RIFLE.some(k=>setup()[k]!==L[k])||(l.zero?.yd??null)!==($('z-best').checked?null:num('zero'));
}
// Muzzle velocity for a temperature, once there are measured results at two or more.
function speedAt(l,mv){
  const fit=l.src==='measured'&&l.tempF!=null&&mv===l.mv?tempFit([l,...l.history]):null;
  return{fit,at:t=>fit&&!rawSpeed?mv+fit.slope*(t-l.tempF):mv};
}
function calc(){
  const mineNow=saved(sel);if(!mineNow)return;
  const L=read(),day=readDay(),zero=readZero(mineNow,day);
  const bad=N.filter(k=>outOf(k,L[k])&&!DAY.includes(k)),badDay=[...DAY,...MAYBE,'slope'].filter(k=>(DAY.includes(k)||!blank(k))&&outOf(k,num(k)));
  if(zero&&outOf('zero',zero.yd))bad.push('zero');
  [...N,...MAYBE,'slope','zero'].forEach(k=>$(k).setAttribute('aria-invalid',bad.includes(k)||badDay.includes(k)));
  $('err').hidden=!bad.length;if(bad.length)$('err').textContent=rangeError(bad[0]);
  $('dayerr').hidden=!badDay.length;if(badDay.length)$('dayerr').textContent=rangeError(badDay[0]);
  $('bchint').textContent=L.model==='G7'&&L.bc>.45?'That is high for a G7 number. Is it G1?':L.model==='G1'&&L.bc>.8?'That is very high for a G1 number.':'Match the number to its type.';
  document.querySelectorAll('#zones button').forEach(b=>b.setAttribute('aria-pressed',+b.value===L.zone));
  const l=mineNow,r0=rifle();
  $('recipe').textContent=[l.chambering,l.kind,l.product,l.bulletName,[l.charge,l.powder].filter(Boolean).join(' '),l.brass&&`${l.brass} brass`,l.primer&&`${l.primer} primer`].filter(Boolean).join(' · ');
  $('est').hidden=l.src==='measured';
  $('est').textContent=l.src==='box'?`This is the box speed${l.box?`, from a ${l.box}`:''}. A shorter barrel is usually slower. When you have chronograph numbers, tap Update velocity.`:'This velocity is an estimate. When you have chronograph numbers, tap Update velocity.';
  $('whose').textContent=r0?`Saved with ${r0.name}.`:'Measure yours. Add a rifle to save one for each.';
  $('dirty').hidden=!changed();
  $('myzero').hidden=!!$('z-best').checked;
  $('rezero').hidden=!(zero&&l.zero===zero);
  if(bad.length||badDay.length){blankOut('Fix the marked box');$('zeronote').textContent='';return}
  const speed=speedAt(l,L.mv),mv=speed.at(day.temp),load={...L,mv};
  const T=trajectory(load,day,{zero:zero&&{...zero,mv:speed.at(zero.temp)},slope:day.slope}),r=T.r;
  powderNote(speed.fit,L.mv,mv,day.temp);
  if(r.max==null){blankOut('This zero misses the zone');$('zeronote').textContent='From this zero the path never settles inside the zone. Try a different zero or a bigger zone.';return}
  const dist=inRange('dist',num('dist'))?num('dist'):0;
  const end=Math.max(500,Math.ceil((r.low??r.max)*1.25),Math.ceil(L.si)+1,Math.ceil(dist)+1),full=flySlope(T.L,r.angle,end,null,day.slope);
  shot={L:T.L,r,full,day,zero,max:Math.floor(r.max)};
  const e=yd=>L.wt*at(full.v,yd)**2/450437,flat=day.slope?flySlope(T.L,r.angle,end,null,0):full,hs=at(flat.h,L.si),reach=L.si<flat.h.length-1;
  const hi=h=>Math.abs(h)<.05?'dead on':`${nf(Math.abs(h),1)} in ${h>0?'high':'low'}`;
  const side=x=>Math.abs(x)<.05?'none':`${nf(Math.abs(x),1)} ${x>0?'R':'L'}`;
  const blow=(yd,mph=day.wind)=>drift(full,mv,yd,mph,day.clock);
  Object.assign(shot,{e,hi,hs,side,blow:day.wind&&day.clock?blow:null});
  $('lead').textContent=r.enter>1?`Hold dead on from ${Math.ceil(r.enter)} yards out to`:'Hold dead on out to';
  $('big').innerHTML=`${nf(shot.max)}<small>yards</small>`;
  const zy=zero?zero.yd:r.far??T.level.far,other=[r.near,r.far].filter(x=>x!=null&&Math.abs(x-zy)>1.5)[zero?0:0];
  const F=[[`Sight in at ${nf(L.si)} yd`,reach?hi(hs):'out of reach'],[zero?'Your zero':'Zero distance',nf(zero?zy:T.level.far)+' yd'],['Also crosses your aim at',other==null?'nowhere else':nf(other)+' yd'],['Highest point',`${nf(r.top,1)} in at ${r.peakAt} yd`],[`Speed at ${shot.max} yd`,nf(at(full.v,r.max))+' fps'],[`Energy at ${shot.max} yd`,nf(e(r.max))+' ft-lb']];
  $('fig').innerHTML=F.map(([t,d])=>`<div><dt>${t}</dt><dd>${d}</dd></div>`).join('');
  $('bar').innerHTML=`<b>${shot.max} yd</b> &nbsp;zero ${nf(zero?zy:T.level.far)}, ${reach?hi(hs)+' at '+nf(L.si):''}`;
  $('read').textContent='Touch the chart to read any distance.';
  const over=r.over!=null?` The path goes over the top of the zone at ${Math.floor(r.over)} yards, by up to ${nf(r.top-L.zone/2,1)} in.`:r.graze>=.05?` At its highest the path is ${nf(r.graze,1)} in above the zone.`:'';
  $('zeronote').textContent=zero?`Set ${zero===l.zero?`on ${day2(zero.date)}`:'today'} at ${nf(zero.temp)}°F and ${nf(zero.alt)} ft. The app works out how that zero behaves in today’s conditions.${day.slope?'':over}`:'The zero that gives the most range. Once you sight in, pick My zero so it stays put when the weather changes.';
  notes(T,over);table();draw();dial();
}
function blankOut(why){
  shot=null;$('lead').textContent=why==='Fix the marked box'?'Fix the marked box to see':why;$('big').textContent='–';
  for(const id of ['fig','tb','chart','dial'])$(id).replaceChildren();
  $('windnote').hidden=$('slopenote').hidden=$('powder').hidden=true;$('read').textContent=$('dialnote').textContent='';$('bar').textContent=why;
}
function powderNote(fit,was,mv,temp){
  $('powder').hidden=!fit;if(!fit)return;
  const out=temp<fit.lo||temp>fit.hi?` You measured from ${nf(fit.lo)} to ${nf(fit.hi)}°F, so this is a guess outside that.`:'';
  $('powder').replaceChildren(rawSpeed?`Using ${nf(was)} fps as measured, not adjusted for temperature. `:`Velocity adjusted from ${nf(was)} to ${nf(mv)} fps for ${nf(temp)}°F, from your ${fit.n} results (${nf(fit.slope,1)} fps per degree).${out} `,
    button(rawSpeed?'Adjust for temperature':'Don’t adjust',()=>{rawSpeed=!rawSpeed;calc()}));
}
function notes(T,over){
  const{r,L,day,blow,max}=shot,w=$('windnote'),s=$('slopenote'),way=x=>x>0?'right':'left';
  w.hidden=!day.wind&&!day.gust;
  if(!w.hidden){
    if(!day.clock)w.textContent='Pick where the wind comes from to see the drift.';
    else{
      const mph=day.wind||day.gust,d=drift(shot.full,L.mv,max,mph,day.clock),g=day.gust>day.wind&&day.wind?Math.abs(drift(shot.full,L.mv,max,day.gust,day.clock)):0,out=driftOut(shot.full,L.mv,L.zone,Math.max(day.gust??0,day.wind),day.clock);
      w.textContent=Math.abs(d)<.05?'That wind blows along the shot, so there is almost no sideways drift.':`At ${max} yards, about ${nf(Math.abs(d),1)} in to the ${way(d)}${g?`, or ${nf(g,1)} in with the gusts`:''}. An estimate.${out!=null&&out<=max?` From ${out} yards on, the wind alone can carry the shot out of the zone.`:''}`;
    }
  }
  s.hidden=!day.slope;
  if(day.slope){
    const y=Math.floor(T.level.max),up=at(flySlope(T.L,r.angle,y+1,null,day.slope).h,y)-at(fly(T.L,r.angle,y+1).h,y);
    s.textContent=`On this slope, hold dead on to ${max} yards, against ${y} on the level. The bullet strikes ${nf(up,1)} in higher at ${y} yards.${over}`;
  }
}
function dial(){
  if(!shot)return;
  const d=num('dist'),fine=inRange('dist',d),{full,L,e,blow}=shot;
  $('dist').setAttribute('aria-invalid',!blank('dist')&&!fine);$('dial').replaceChildren();
  $('dialnote').textContent=blank('dist')?'For past your point blank range, or any distance.':!fine?rangeError('dist'):d>=full.h.length-1?'Too far for this load to work out.':'Measured from the zero above. Check it at the range before you rely on it.';
  if(!fine||d>=full.h.length-1)return;
  const[unit,size]=CLICKS[setup().click],turn=(inches,pos,neg)=>{const a=angleOf(inches,d,unit),n=Math.round(Math.abs(a)/size);return n?[`${nf(Math.abs(a),1)} ${unit} ${a>0?pos:neg}`,`${n} ${n===1?'click':'clicks'}`]:['none','0 clicks']};
  const up=turn(-at(full.h,d),'up','down'),side=blow?turn(-blow(d),'right','left'):null;
  const F=[['Elevation',up[0]],['Elevation clicks',up[1]],...side?[['Wind',side[0]],['Wind clicks',side[1]]]:[],['Speed',nf(at(full.v,d))+' fps'],['Energy',nf(e(d))+' ft-lb']];
  $('dial').append(...F.map(([t,v])=>el('div',{},el('dt',{textContent:t}),el('dd',{textContent:v}))));
}
function rows(){
  const{r,full,max}=shot,step=r.max<150?10:25,last=Math.min(full.h.length-1,r.max<150?Math.ceil((r.max+60)/10)*10:Math.max(500,Math.ceil((r.max+100)/25)*25)),o=[];
  for(let y=step;y<=last;y+=step){const h=full.h[y];if(h==null)break;const z=Math.abs(h)<.05?0:h,m=-h/(y*.0104719755);o.push([y,(z>0?'+':'')+nf(z,1),nf(Math.abs(m)<.05?0:m,1),nf(full.v[y]),nf(shot.e(y)),y>r.max,shot.blow&&shot.side(shot.blow(y))])}
  return o;
}
function table(){
  let past=false;const wind=!!shot.blow;$('thw').hidden=!wind;
  $('tb').innerHTML=rows().map(c=>{let m='';if(c[5]&&!past){past=true;m=`<tr class="mark"><td colspan="${wind?6:5}">Past ${shot.max} yards, ${shot.r.over!=null?'the path leaves the zone':'aim higher or dial'}</td></tr>`}
    return m+`<tr${c[5]?' class="past"':''}>${[...c.slice(0,5),...wind?[c[6]]:[]].map(x=>`<td>${x}</td>`).join('')}</tr>`}).join('');
}
let sx=null;
function draw(){
  if(!shot)return;
  const s=$('chart'),W=s.clientWidth,H=s.clientHeight;if(!W)return;
  const{L,r,full}=shot,R=L.zone/2,X1=(r.low??r.max)*1.16,lo=Math.min(-R*2.1,-L.sight*1.15),hiY=Math.max(R*1.55,r.top+R*.55),l=8,rt=8,t=6,b=24;
  const x=y=>l+(W-l-rt)*y/X1,y=h=>t+(H-t-b)*(hiY-h)/(hiY-lo);sx=yd=>x(yd);sx.inv=p=>(p-l)/(W-l-rt)*X1;sx.y=y;
  const seg=(a,z)=>{const p=[];for(let i=a;i<z;i+=Math.max(1,X1/160))p.push([i,at(full.h,i)]);p.push([z,at(full.h,z)]);return p.filter(q=>q[1]>=lo).map(q=>x(q[0]).toFixed(1)+','+y(q[1]).toFixed(1)).join(' ')};
  const st=X1<130?20:X1<260?50:X1<700?100:200;let g='';
  for(let i=0;i<=X1;i+=st)g+=`<path d="M${x(i)} ${H-b}v5" stroke="var(--on)"/><text x="${x(i)}" y="${H-5}" text-anchor="${i?'middle':'start'}">${i}${i?'':' yd'}</text>`;
  const dot=(d,h)=>d==null?'':`<circle cx="${x(d)}" cy="${y(h)}" r="5" fill="var(--on)" stroke="var(--hot)" stroke-width="2"/>`;
  s.innerHTML=`<rect x="0" y="${y(R)}" width="${W}" height="${y(-R)-y(R)}" fill="#fff" fill-opacity=".42"/>
  <path d="M0 ${H-b}H${W}" stroke="var(--on)"/>${g}
  <path d="M0 ${y(0)}H${W}" stroke="var(--on)" stroke-dasharray="3 5"/>
  <path d="M${x(r.max)} ${y(r.over!=null?R:-R)}V${H-b}" stroke="var(--on)" stroke-width="1.5"/>
  <polyline points="${seg(r.max,Math.min(X1,full.h.length-1))}" fill="none" stroke="var(--on)" stroke-width="2" stroke-dasharray="2 5"/>
  <polyline points="${seg(0,r.max)}" fill="none" stroke="var(--on)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
  ${dot(r.near,0)}${dot(r.far,0)}${dot(r.max,r.over!=null?R:-R)}
  <text x="${x(r.peakAt)}" y="${y(r.top)-8}" text-anchor="middle">${fmt(r.top,shot.zero?1:2)} in high at ${r.peakAt} yd</text>
  ${r.near==null||(r.far!=null&&x(r.far)-x(r.near)<130)?'':`<text x="${x(r.near)+4}" y="${y(0)+19}">${Math.round(r.near)} yd</text>`}
  ${r.far==null?'':`<text x="${x(r.far)-6}" y="${y(0)+19}" text-anchor="end">${shot.day.slope?'':'zero '}${Math.round(r.far)} yd</text>`}
  ${r.over!=null?`<text x="${x(r.max)+6}" y="${H-b-8}">over the top at ${shot.max} yd</text>`:`<text x="${x(r.max)-8}" y="${y(-R)+20}" text-anchor="end">${fmt(R,2)} in low at ${shot.max} yd</text>`}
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

// What was on screen, so the app reopens where you left it. A slope is for one shot, so it isn't kept.
const KEEP=[...N,...MAYBE,'clock','dist','zero'];
const keep=()=>store.set('mpbr.last',{sel,rid,model:read().model,mine:$('z-mine').checked,weather,vals:Object.fromEntries(KEEP.map(k=>[k,$(k).value]))});
// Remember which ammo goes with which rifle.
function pair(){
  const l=saved(sel);if(!l)return;
  if(rid){l.rifleId=rid;rifle().last=sel}else delete l.rifleId;
  persist();
}
function choose(id,rifleId=rid){rid=rifleId;sel=id;put(saved(id));$('note').textContent='';menu();calc();keep();pair()}
// Something typed but not saved: ask before leaving it.
async function leave(){
  if(!sel||!changed())return true;
  const a=await ask(`Save your changes to ${saved(sel).name}?`,[['Save',1,true],['Don’t save',2],['Go back',0]]);
  if(a===1)return savechanges();
  if(a===2){put(saved(sel));calc();keep()}
  return a===2;
}
$('load').addEventListener('change',async e=>{const id=e.target.value;if(await leave())choose(id);else menu()});
$('rifle').addEventListener('change',async e=>{
  const id=e.target.value||null;
  if(!await leave()){menu();return}
  rid=id;const can=ammoFor(rifle()),l=can.find(l=>l.id===rifle()?.last)??can.find(l=>l.id===sel)??can[0];
  if(l)choose(l.id);else{sel=null;menu();keep()}
});
$('form').addEventListener('input',e=>{
  if(e.target.id==='z-mine'&&blank('zero'))$('zero').value=saved(sel)?.zero?.yd??(shot?Math.round(shot.r.far??100):100);
  calc();keep();
});
$('dayform').addEventListener('input',()=>{calc();keep()});
$('dialform').addEventListener('input',e=>{if(e.target.id==='click'){setup().click=$('click').value;persist()}calc();keep()});
for(const f of ['form','dayform','dialform'])$(f).addEventListener('submit',e=>e.preventDefault());
$('zones').addEventListener('click',e=>{const z=e.target.value;if(z){$('zone').value=z;calc();keep()}});
$('rezero').onclick=()=>{
  const l=saved(sel),d=readDay();if(!shot)return;
  const zero={yd:l.zero.yd,alt:d.alt,temp:d.temp,date:today()};for(const k of ['pressure','humidity'])if(d[k]!=null)zero[k]=d[k];
  mine=mine.map(m=>m.id===l.id?{...m,zero}:m);commit('Saved your zero with today’s conditions.');
};
for(const id of ['click','r-click'])$(id).replaceChildren(...Object.keys(CLICKS).map(k=>new Option(k,k)));
$('clock').replaceChildren(new Option('Pick one',''),...[...Array(12)].map((_,i)=>new Option({12:'12 (the target)',3:'3 (your right)',6:'6 (behind you)',9:'9 (your left)'}[i+1]??`${i+1} o’clock`,i+1)));
$('cartridges').replaceChildren(...Object.keys(DIA).map(k=>new Option(k,k)));

/* Screens */
function show(screen){
  for(const id of ['calc','ammo','learn']){
    $(id).hidden=id!==screen;
    if(id===screen)$('tab-'+id).setAttribute('aria-current','page');else $('tab-'+id).removeAttribute('aria-current');
  }
  $('top').classList.toggle('plain',screen!=='calc');
  if(screen!=='calc')$('bar').hidden=true;
  if(screen==='ammo')list();
  if(screen==='calc')calc();
  scrollTo(0,0);
}
for(const id of ['calc','ammo','learn'])$('tab-'+id).onclick=()=>show(id);
// Closing a dialog with something typed in it asks first.
const typedIn=d=>JSON.stringify([...d.querySelectorAll('input:not([type=search]),select:not(#cal),textarea')].map(x=>x.type==='checkbox'||x.type==='radio'?x.checked:x.value));
const opened=new WeakMap();
function openDialog(d){d.showModal();d.scrollTop=0;opened.set(d,typedIn(d))}
async function tryClose(d){
  if(d.id==='ask'){d.close();return}
  if(opened.get(d)===typedIn(d)||await ask('Close without saving what you typed?',[['Keep editing',0,true],['Close',1]]))d.close();
}
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>tryClose(b.closest('dialog')));
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('cancel',e=>{if(e.target===d&&d.id!=='ask'){e.preventDefault();tryClose(d)}}));
// A question with buttons. Resolves to the chosen value, or 0 when dismissed.
function ask(text,buttons){
  const d=$('ask');$('asktext').textContent=text;
  return new Promise(done=>{
    let answer=0;
    $('askbuttons').replaceChildren(...buttons.map(([t,v,main])=>button(t,()=>{answer=v;d.close()},main?{className:'main'}:{})));
    d.addEventListener('close',()=>done(answer),{once:true});d.showModal();
  });
}

/* Saving */
const say=text=>{$('note').textContent=$('ammonote').textContent=text};
// Everything saved goes in one place, so rifles, ammo and bullets can't get out of step.
const persist=()=>store.set('mpbr.data',{version:3,rifles,ammo:mine,bullets:own,loose});
async function commit(done){
  const fine=await persist();
  if(fine)navigator.storage?.persist?.().catch(()=>{});
  menu();list();calc();keep();
  say(fine?done:'This device would not save it. Copy the range card instead.');
}

/* Undo for anything that removes or replaces something saved */
let undo=null,toastTimer;
function toast(text,back){
  undo=back;$('toasttext').textContent=text;$('toast').hidden=false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,8000);
}
$('undo').onclick=()=>{if(!undo)return;const f=undo;undo=null;$('toast').hidden=true;f()};
const backAmmo=l=>()=>{const back={...l,name:freeName(mine,l.name,l.id)};mine.push(back);commit(`${back.name} is back.`)};
function remove(l){
  mine=mine.filter(m=>m.id!==l.id);
  commit('');toast(`Deleted ${l.name}.`,backAmmo(l));
}
function removeRifle(r){
  rifles=rifles.filter(x=>x.id!==r.id);
  commit('');toast(`Deleted ${r.name}. Its ammo is kept.`,()=>{rifles.push({...r,name:freeName(rifles,r.name,r.id)});commit(`${r.name} is back.`)});
}
function removeBullet(b){
  own=own.filter(x=>x.id!==b.id);
  commit('');toast(`Deleted ${b.name}. Ammo that uses it keeps its numbers.`,()=>{own.push(b);commit(`${b.name} is back.`)});
}

/* My ammo list */
const when=d=>d?new Date(d+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'';
const how=v=>`${v.src==='box'?'box speed':v.src}${v.tempF!=null?` at ${nf(v.tempF)}°F`:''}${v.date?' '+when(v.date):''}`;
const signature=()=>JSON.stringify([rifles.map(r=>({...r,last:0})),mine.map(l=>({...l,rifleId:0})),own]);
let backedUp=null;
function list(){
  const card=(use,title,lines,buttons)=>el('li',{},button('',use,{className:'use'}),el('div',{className:'row'},...buttons));
  const fill=(ul,items)=>{$(ul).replaceChildren(...items.map(i=>card(...i)));items.forEach(([,t,lines],i)=>$(ul).children[i].firstChild.append(el('b',{textContent:t}),...lines.filter(Boolean).map(x=>el('span',{textContent:x}))))};
  fill('rlist',rifles.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(r=>{const n=ammoFor(r).length;return[async()=>{if(!await leave())return;rid=r.id;sel=null;menu();if(sel)pair();keep();show('calc')},r.name,[[r.chambering||'Cartridge not set, so it shows all ammo',r.barrel&&`${r.barrel} in barrel`].filter(Boolean).join(' · '),`Sight height ${r.sight} in · ${n} ammo`],[button('Edit',()=>openRifle(r)),button('Delete',()=>removeRifle(r))]]}));
  if(!rifles.length)$('rlist').append(el('li',{textContent:'No rifles yet. Adding one is optional. It keeps a sight height and shows only the ammo that fits.'}));
  const uses=b=>mine.filter(l=>l.bulletId===b.id).length;
  fill('blist',own.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(b=>[()=>openBullet(b),`${b.weight_gr} gr ${b.name}`,[`${b.bc.g7?`G7 ${b.bc.g7}`:`G1 ${b.bc.g1}`} · used in ${uses(b)} ammo`],[button('Edit',()=>openBullet(b)),button('Delete',()=>removeBullet(b))]]));
  if(!own.length)$('blist').append(el('li',{textContent:'None yet.'}));
  $('list').replaceChildren(...byName().map(l=>el('li',{},
    button('',()=>use(l),{className:'use'}),
    el('div',{className:'row'},
      button('Update velocity',()=>openVelocity(l.id),{className:'main'}),
      button('Edit',()=>openEditor(l,l.id)),
      button('Copy',()=>openEditor({...l,name:l.autoName?'':`${l.name} copy`,history:[]})),
      button('Delete',()=>remove(l)))
  )));
  byName().forEach((l,i)=>$('list').children[i].firstChild.append(
    el('b',{textContent:l.name}),
    el('span',{textContent:`${nf(l.mv)} fps, ${how(l)}`}),
    el('span',{textContent:[l.chambering,`${l.wt} gr, ${l.model} ${l.bc}`,l.kind].filter(Boolean).join(' · ')})
  ));
  if(!mine.length)$('list').append(el('li',{textContent:'Nothing saved yet. Add ammo to get started.'}));
  $('backupdue').hidden=!(mine.length||rifles.length)||backedUp===signature();
}
// Open ammo in the calculator with the rifle it was last used with, or one that fits.
async function use(l){
  if(!await leave())return;
  const r=rifles.find(r=>r.id===l.rifleId&&fits(r,l))??(l.rifleId||!l.chambering?null:[rifle(),...rifles].find(r=>r&&fits(r,l)))??null;
  choose(l.id,r?.id??null);show('calc');
}
$('add').onclick=$('first').onclick=()=>openEditor({});
$('addfor').onclick=()=>openEditor({chambering:rifle()?.chambering});

/* Add and edit */
const DEFAULTS={zone:6};
const FIELDS=['wt','bc','mv','zone'],NOTES=Object.keys(TEXT).filter(k=>k!=='box');
// What was picked in the search: a library bullet, one of your own, or a factory load.
let editing=null,bullet=null,mineB=null,boxed=null,autoBc=false,draft=null;
const bulletById=id=>library.bullets.find(b=>b.id===id);

function openEditor(from,id){
  editing=id??null;draft=from;autoBc=false;
  bullet=bulletById(from.bulletId)??null;mineB=own.find(b=>b.id===from.bulletId)??null;
  boxed=from.src==='box'?{mv:from.mv,box:from.box}:null;$('boxnote').hidden=true;
  $('etitle').textContent=id?'Edit ammo':'Add ammo';
  for(const k of FIELDS)$('e-'+k).value=from[k]??DEFAULTS[k]??'';
  for(const k of NOTES)$('e-'+k).value=from[k]??'';
  $(from.model==='G7'?'e-g7':'e-g1').checked=true;
  $('e-name').value=from.autoName?'':from.name??'';
  $('e-measured').checked=from.src==='measured';
  $('more').open=['powder','charge','primer','brass','oal','notes'].some(k=>from[k]);
  $('q').value='';$('eerr').hidden=$('dupe').hidden=$('approx').hidden=true;$('esave').hidden=false;
  const cals=[...new Set(library.bullets.map(b=>b.diameter_in))].sort((a,b)=>a-b);
  $('cal').replaceChildren(new Option('Any',''),...cals.map(d=>new Option(calName(d),d)));
  byKind();byCartridge();picked();hits();shared();openDialog($('editor'));
}
function byKind(){
  const k=$('e-kind').value;$('factorybox').hidden=k!=='Factory';$('handbox').hidden=k==='Factory';
  if(k==='Handload')$('more').open=true;
}
// Typing the cartridge narrows the search to its caliber.
function byCartridge(){
  const d=diameter($('e-chambering').value);if(d&&[...$('cal').options].some(o=>Number(o.value)===d))$('cal').value=d;
}
$('e-kind').addEventListener('change',byKind);
$('e-chambering').addEventListener('input',()=>{byCartridge();hits()});
// Say so when a correction here reaches other ammo.
function shared(){
  const l={wt:num('e-wt'),bc:num('e-bc'),model:$('e-g7').checked?'G7':'G1'},n=mineB?mine.filter(m=>m.bulletId===mineB.id&&m.id!==editing).length:0;
  const on=n>0&&l.wt===mineB.weight_gr&&!matches(mineB,l);
  $('sharednote').hidden=!on;if(on)$('sharednote').textContent=`${n} other ammo ${n===1?'uses':'use'} this bullet and will change too.`;
}
$('eform').addEventListener('input',shared);
function picked(){
  const b=bullet?label(bullet):mineB?`${mineB.weight_gr} gr ${mineB.name}`:'';
  $('picked').hidden=!b&&!boxed?.name;$('picked').textContent=b?`Chosen: ${b}`:boxed?.name?`Chosen: ${boxed.name}`:'';
  $('ownname').hidden=!!(b||boxed?.name);
}
function pick(b){
  bullet=b.mine||b.fac?null:b;mineB=b.mine?own.find(o=>o.id===b.id):null;boxed=null;autoBc=!!bullet;$('approx').hidden=$('boxnote').hidden=true;$('e-bulletName').value='';
  if(b.fac){
    const f=b.fac;boxed={mv:f.mv,box:`${f.barrel} in test barrel`,name:f.name};
    $('e-wt').value=f.wt;$('e-bc').value=f.bc;$('e-mv').value=f.mv;$(f.model==='G7'?'e-g7':'e-g1').checked=true;
    $('e-measured').checked=false;$('e-kind').value='Factory';$('e-product').value=f.name;$('e-chambering').value=f.cartridge;byKind();byCartridge();
    $('boxnote').hidden=false;
    $('boxnote').textContent=`${nf(f.mv)} fps is the box speed, from a ${f.barrel} inch test barrel. A shorter barrel is usually slower.${f.by?` Measured by others: ${f.by.map(([i,v])=>`${nf(v)} fps from ${i} in`).join(', ')}.`:''}`;
  }else{
    if(!draft.product&&$('e-kind').value==='Factory')$('e-product').value='';
    $('e-wt').value=b.weight_gr;
    if(mineB){const n=numbers(mineB);$('e-bc').value=n.bc;$(n.model==='G7'?'e-g7':'e-g1').checked=true}else fillBc();
  }
  $('q').value='';picked();hits();shared();
}
function fillBc(){
  if(!bullet||!autoBc)return;
  const c=coefficient(bullet,num('e-mv'));
  $('e-bc').value=c.bc;$(c.model==='G7'?'e-g7':'e-g1').checked=true;
  $('approx').hidden=!c.approx;
}
function hits(){
  const q=$('q').value.trim(),d=Number($('cal').value)||null;
  const c=norm($('e-chambering').value),words=q.toLowerCase().split(/\s+/).map(norm).filter(Boolean);
  const facHits=q||c?factory.filter(f=>(c?fits({chambering:c},f):!d||f.dia===d)&&words.every(w=>norm(`${f.cartridge} ${f.name} ${f.wt}gr`).includes(w))).map(f=>({fac:f})):[];
  const mineHits=search(own.map(b=>({...b,mine:true})),q,null).filter(b=>!d||!b.diameter_in||b.diameter_in===d);
  const found=q||d?search(library.bullets,q,d):[];
  const all=[...facHits,...mineHits,...found];
  $('hits').replaceChildren(...all.slice(0,40).map(b=>el('li',{},
    button('',()=>pick(b),{className:'hit'})
  )));
  all.slice(0,40).forEach((b,i)=>$('hits').children[i].firstChild.append(
    b.fac?b.fac.name:b.mine?`${b.weight_gr} gr ${b.name}`:label(b),
    el('small',{textContent:b.fac?`Factory ammo · ${b.fac.cartridge} · ${nf(b.fac.mv)} fps`:`${b.mine?'My bullet':calName(b.diameter_in)} · ${b.bc.g7?`G7 ${b.bc.g7}`:`G1 ${b.bc.g1}`}`})
  ));
  $('hitnote').textContent=all.length>40?`${all.length} match. Type more to narrow it.`:(q||d)&&!all.length?'No match. Type the numbers below, with the speed from the box for factory ammo.':'Not listed? Type the numbers below, with the speed from the box for factory ammo.';
}
$('q').addEventListener('input',hits);$('cal').addEventListener('change',hits);
$('q').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('q').blur()}});
$('e-mv').addEventListener('input',fillBc);
for(const id of ['e-bc','e-g1','e-g7'])$(id).addEventListener('input',()=>{autoBc=false;$('approx').hidden=true});
$('eform').addEventListener('input',()=>{$('dupe').hidden=true;$('esave').hidden=false});

function entry(){
  const vals=Object.fromEntries(FIELDS.map(k=>[k,num('e-'+k)]));
  const bad=FIELDS.find(k=>!(vals[k]>=LIM[k][0]&&vals[k]<=LIM[k][1]));
  if(bad){$('eerr').textContent=rangeError(bad);$('eerr').hidden=false;$('e-'+bad).focus();return null}
  $('eerr').hidden=true;
  const l={model:$('e-g7').checked?'G7':'G1',...vals};
  for(const k of NOTES){const v=$('e-'+k).value.trim();if(v)l[k]=v}
  if(bullet){l.bulletName=label(bullet);l.bulletId=bullet.id}
  if(mineB){l.bulletName=mineB.name;l.bulletId=mineB.id}
  return l;
}
async function save(choice){
  const l=entry();if(!l)return;
  const old=editing&&saved(editing),id=editing??newId();
  const typed=$('e-name').value.trim(),src=$('e-measured').checked?'measured':boxed?.mv===l.mv?'box':'estimated';
  if(src==='box'&&boxed.box)l.box=boxed.box;
  let name=typed||`${(l.kind==='Factory'&&l.product)||l.bulletName||`${l.wt} gr ${l.model} ${l.bc}`}, ${nf(l.mv)} fps`;
  const other=taken(mine,name,id);
  if(other&&typed&&choice!=='both'&&choice!=='replace'){
    $('dupetext').textContent=`You already have ammo named ${other.name}.`;$('dupe').hidden=false;$('esave').hidden=true;$('dupe').scrollIntoView({block:'nearest'});return;
  }
  if(other&&choice!=='replace')name=freeName(mine,name,id);
  // A changed velocity goes through the history. So does anything carried over from a copy.
  let base=old??{id,history:draft.history??[],mv:l.mv,src,date:today(),...draft.shots&&{shots:draft.shots},...draft.tempF!=null&&{tempF:draft.tempF},...draft.zero&&{zero:draft.zero}};
  if(base.mv!==l.mv)base=setVelocity(base,{mv:l.mv,src,date:today()});
  else if(base.src!==src)base={...base,src,date:today()};
  const next={...base,...l,id,name,autoName:!typed};
  if(typed)delete next.autoName;
  for(const k of [...NOTES,'bulletId','box'])if(!(k in l))delete next[k];
  let also=0;
  if(other&&choice==='replace')mine=mine.filter(m=>m.id!==other.id);
  mine=old?mine.map(m=>m.id===id?next:m):[...mine,next];
  // A bullet typed in by name is remembered, so it only has to be typed once. One you already have is corrected
  // everywhere it is used, unless the weight changed: that is a different bullet.
  const typedName=!bullet&&!mineB&&l.bulletName&&!(l.bulletId??next.bulletId)?l.bulletName:null;
  const b=mineB?own.find(o=>o.id===mineB.id):typedName&&own.find(o=>o.name.toLowerCase()===typedName.toLowerCase()&&o.weight_gr===l.wt);
  const bc={[l.model.toLowerCase()]:l.bc};
  if(b&&b.weight_gr===l.wt){
    const right={...b,bc};own=own.map(o=>o.id===b.id?right:o);
    if(!matches(b,l))also=mine.filter(m=>m.bulletId===b.id&&m.id!==id).length;
    mine=applyBullet(mine.map(m=>m.id===id?{...m,bulletId:b.id}:m),right);
  }else if(b||typedName){
    const made={id:newId(),name:b?.name??typedName,weight_gr:l.wt,bc},d=b?.diameter_in??diameter(l.chambering);if(d)made.diameter_in=d;
    own=[...own,made];mine=mine.map(m=>m.id===id?{...m,bulletId:made.id,bulletName:made.name}:m);
  }
  $('editor').close();
  if(!old||sel===id){
    sel=id;const l=saved(id);
    if(!rifle()||!fits(rifle(),l))rid=(rifles.find(r=>l.chambering&&r.chambering&&fits(r,l))??null)?.id??null;
    put(l);
  }
  await commit(`Saved ${name}.${also?` ${also} other ammo with that bullet changed too.`:''}`);
  if(!old)pair();
  if(other&&choice==='replace')toast(`Replaced ${other.name}.`,backAmmo(other));
}
$('eform').addEventListener('submit',e=>{e.preventDefault();save()});
$('keepboth').onclick=()=>save('both');
$('replace').onclick=()=>save('replace');

/* Buttons on the Calculator */
$('saveas').onclick=()=>{
  const from=saved(sel);
  const now=read(),zero=readZero(from,readDay());
  openEditor({...from,...now,zero:zero&&inRange('zero',zero.yd)?zero:undefined,name:'',autoName:false,history:[],shots:undefined,src:now.mv===from.mv?from.src:'estimated'});
};
$('edit').onclick=()=>openEditor(saved(sel),sel);
$('velocity').onclick=()=>openVelocity(sel);
$('revert').onclick=()=>{put(saved(sel));calc();keep()};
$('savechanges').onclick=()=>savechanges();
function savechanges(){
  const l=saved(sel),now=read(),zero=readZero(l,readDay());
  if(!l||AMMO.concat(RIFLE).some(k=>outOf(k,now[k]))||(zero&&(outOf('zero',zero.yd)||outOf('alt',zero.alt)||outOf('temp',zero.temp)))){say('Fix the marked box first.');return false}
  let next=now.mv===l.mv?l:setVelocity(l,{mv:now.mv,src:'estimated',date:today()});
  next={...next,model:now.model,...Object.fromEntries(AMMO.map(k=>[k,now[k]]))};
  if(zero)next.zero=zero;else delete next.zero;
  if(now.mv!==l.mv)delete next.box;
  // Once the numbers no longer match the bullet, stop treating them as its own.
  if(now.wt!==l.wt||now.bc!==l.bc||now.model!==l.model)delete next.bulletId;
  for(const k of RIFLE)setup()[k]=now[k];
  mine=mine.map(m=>m.id===l.id?next:m);commit(`Saved ${next.name}.`);
  return true;
}

/* Rifles */
let rifleNow=null;
function openRifle(r){
  rifleNow=r;$('rtitle').textContent=r?'Edit rifle':'Add rifle';$('rerr').hidden=true;
  const s=r??loose;
  $('r-chambering').value=r?.chambering??'';$('r-name').value=r?.name??'';$('r-barrel').value=r?.barrel??'';
  $('r-sight').value=s.sight;$('r-si').value=s.si;$('r-click').value=s.click;
  openDialog($('rdlg'));
}
$('radd').onclick=()=>openRifle(null);
const fail=(box,id,text)=>{$(box).textContent=text;$(box).hidden=false;$(id).focus()};
$('rform').addEventListener('submit',e=>{
  e.preventDefault();
  const chambering=$('r-chambering').value.trim(),name=$('r-name').value.trim()||chambering;
  if(!name)return fail('rerr','r-chambering','Fill in the cartridge or a name.');
  for(const[id,k]of[['r-sight','sight'],['r-si','si'],['r-barrel','barrel']])if(!(k==='barrel'&&blank(id))&&outOf(k,num(id)))return fail('rerr',id,rangeError(k));
  const id=rifleNow?.id??newId(),r=cleanRifle({...rifleNow,id,name:freeName(rifles,name,id),chambering,sight:num('r-sight'),si:num('r-si'),click:$('r-click').value,barrel:orNull('r-barrel')});
  rifles=rifleNow?rifles.map(x=>x.id===id?r:x):[...rifles,r];
  $('rdlg').close();
  // The boxes on the Calculator follow the rifle in use. A new rifle comes into use if nothing unsaved is on screen.
  const l=saved(sel);
  if(!rifleNow&&!changed())rid=id;
  if(rid===id){if(l&&fits(r,l))put(l);else sel=null}
  commit(`Saved ${r.name}.`);
});

/* Your own bullets */
let bulletNow=null;
function openBullet(b){
  bulletNow=b;const n=numbers(b),uses=mine.filter(l=>l.bulletId===b.id).length;$('berr').hidden=true;
  $('bused').hidden=!uses;$('bused').textContent=`${uses} ammo ${uses===1?'uses':'use'} this bullet and will change too.`;
  $('b-name').value=b.name;$('b-wt').value=n.wt;$('b-dia').value=b.diameter_in??'';$('b-bc').value=n.bc;$(n.model==='G7'?'b-g7':'b-g1').checked=true;
  openDialog($('bdlg'));
}
$('bform').addEventListener('submit',e=>{
  e.preventDefault();
  if(blank('b-name'))return fail('berr','b-name','Fill in a name.');
  for(const[id,k]of[['b-wt','wt'],['b-dia','dia'],['b-bc','bc']])if(!(k==='dia'&&blank(id))&&outOf(k,num(id)))return fail('berr',id,rangeError(k));
  const b=cleanBullet({id:bulletNow.id,name:$('b-name').value,weight_gr:num('b-wt'),diameter_in:orNull('b-dia'),bc:{[$('b-g7').checked?'g7':'g1']:num('b-bc')}});
  own=own.map(o=>o.id===b.id?b:o);mine=applyBullet(mine,b);
  $('bdlg').close();if(saved(sel)?.bulletId===b.id)put(saved(sel));
  commit(`Saved ${b.name}.`);
});

/* Weather */
const ago=t=>{const m=Math.max(0,Math.round((Date.now()-t)/6e4));return m<90?`${m} minutes ago`:m<36*60?`${Math.round(m/60)} hours ago`:`${Math.round(m/1440)} days ago`};
function weatherNote(){
  const w=weather;if(!w)return;
  $('wxnote').textContent=`${w.place?`Near ${w.place}. `:''}Measured ${ago(w.time)} at ${w.station}, ${w.miles} miles away${w.wind==null?', with no wind reading':w.wind?`: wind ${compass(w.from)?`from the ${compass(w.from)} `:''}at ${w.wind} mph${w.gust?`, gusts ${w.gust}`:''}`:', with no wind'}. That is not the wind along your shot.${Date.now()-w.time>4*36e5?' This is old, so get it again.':''}`;
}
async function fetchAt(lat,lon){
  $('wxbusy').textContent='Getting the weather…';$('wxerr').hidden=true;
  try{
    const w=await getWeather(lat,lon);if(!$('wx').open)return;
    const set=(k,v)=>{$(k).value=v!=null&&inRange(k,v)?v:''};
    if(w.alt!=null&&inRange('alt',w.alt))$('alt').value=w.alt;
    $('temp').value=w.tempF;for(const k of ['pressure','humidity','wind','gust'])set(k,w[k]);
    $('clock').value='';weather=w;weatherNote();opened.set($('wx'),typedIn($('wx')));$('wx').close();calc();keep();
  }catch(e){
    $('wxerr').hidden=false;$('wxerr').textContent=e.outside?'Weather is only available in the US. You can type the conditions in.':navigator.onLine===false?'No signal. You can type the conditions in.':'The weather service did not answer. Try again, or type the conditions in.';
  }finally{$('wxbusy').textContent=''}
}
const wxFail=t=>{$('wxbusy').textContent='';$('wxerr').textContent=t;$('wxerr').hidden=false};
$('weather').onclick=()=>{$('wxerr').hidden=true;$('wxbusy').textContent='';$('wxaddress').hidden=!native()?.lookup;openDialog($('wx'))};
$('wxhere').onclick=async()=>{
  $('wxerr').hidden=true;$('wxbusy').textContent='Finding where you are…';
  try{
    const p=native()?await native().locate():await new Promise((yes,no)=>navigator.geolocation.getCurrentPosition(p=>yes({lat:p.coords.latitude,lon:p.coords.longitude}),no,{timeout:20000,maximumAge:6e5}));
    await fetchAt(p.lat,p.lon);
  }catch{wxFail('Could not get your location. Use one of the other ways below.')}
};
$('wxlook').onclick=async()=>{
  const q=$('wx-place').value.trim();if(!q)return;$('wxerr').hidden=true;$('wxbusy').textContent='Looking it up…';
  try{const p=await native().lookup(q);await fetchAt(p.lat,p.lon)}catch{wxFail('Could not find that place. Check the spelling and your signal, or type the latitude and longitude.')}
};
$('wxgo').onclick=()=>{
  for(const[id,k]of[['wx-lat','lat'],['wx-lon','lon']])if(outOf(k,num(id)))return wxFail(rangeError(k));
  fetchAt(num('wx-lat'),num('wx-lon'));
};
$('wxform').addEventListener('submit',e=>e.preventDefault());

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
      el('span',{className:'meta',textContent:how(v)+(s?`, ${s.n} shots, spread ${nf(s.es)}, SD ${nf(s.sd,1)}`:'')}),
      el('div',{className:'row'},button('Use this again',()=>apply(followBc(saved(id),useVelocity(saved(id),i))))));
  }));
  if(!l.history?.length)$('history').append(el('li',{textContent:'Old velocities show here after you save a new one.'}));
  openDialog($('vel'));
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
  const badTemp=!blank('v-temp')&&outOf('tempF',num('v-temp'));
  if(fine&&badTemp){$('verr').hidden=false;$('verr').textContent=rangeError('tempF')}
  $('compare').hidden=!fine||badTemp;
  if(!fine||badTemp)return null;
  const day={alt:num('alt'),temp:num('temp')},s0=setup();
  if(DAY.some(k=>outOf(k,day[k]))){day.alt=0;day.temp=59}
  const next=withVelocity(l,{mv:t.mv,shots:t.shots,src:$('v-measured').checked?'measured':'estimated',date:today(),...!blank('v-temp')&&{tempF:num('v-temp')}});
  delete next.box;
  const cols=[l,next].map(x=>{const{L,r}=trajectory({...x,sight:s0.sight},day),h=at(fly(L,r.angle,Math.ceil(s0.si)+1).h,s0.si);return[nf(x.mv),`${nf(r.far)} yd`,`${nf(Math.floor(r.max))} yd`,Math.abs(h)<.05?'dead on':`${nf(Math.abs(h),1)} in ${h>0?'high':'low'}`]});
  $('compare').tBodies[0].innerHTML=['Velocity, fps','Best zero','Hold dead on to',`Height at ${nf(s0.si)} yd`].map((t,i)=>`<tr><td>${t}</td><td>${cols[0][i]}</td><td>${cols[1][i]}</td></tr>`).join('');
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
  if(!shot)return;const{L,r,day,zero,blow}=shot,nm=[rifle()?.name,saved(sel).name].filter(Boolean).join(': ');
  const txt=[nm,`${L.wt} gr at ${Math.round(L.mv)} fps, ${L.model} ${L.bc}, sight ${L.sight} in, ${L.alt} ft, ${L.temp}°F`,`Hold dead on to ${shot.max} yd on a ${L.zone} in zone`,`Zero ${Math.round(zero?zero.yd:r.far)} yd, ${shot.hi(shot.hs)} at ${L.si} yd`,...blow?[`Wind ${day.wind} mph from ${day.clock} o’clock`]:[],...day.slope?[`Slope ${day.slope}°`]:[],'',`Yards  Path in  MOA  fps  ft-lb${blow?'  Wind in':''}`,...rows().map(c=>[...c.slice(0,5),...blow?[c[6]]:[]].join('  '))].join('\n');
  try{
    await (native()?native().copy(txt):navigator.clipboard.writeText(txt));
    $('copied').textContent='Copied. Paste it in a note or a text.';
  }catch{$('copied').textContent='Copying was blocked. Press and hold the table to select it.'}
});

/* Backup files: plain JSON, merged on restore. A restore never changes anything already here. */
$('backup').addEventListener('click',async()=>{
  if(!mine.length&&!own.length&&!rifles.length){say('Nothing to back up yet.');return}
  const name=`point-blank-ammo-${today()}.json`,text=JSON.stringify({app:'mpbr',version:3,rifles,ammo:mine,bullets:own,loose},null,2);
  try{
    if(native())await native().shareFile(name,text);
    else{const a=el('a',{href:URL.createObjectURL(new Blob([text],{type:'application/json'})),download:name});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e4)}
  }catch(e){say(/cancel|abort/i.test(e?.message??'')?'No backup made.':'The backup did not work. Try again.');return}
  backedUp=signature();await store.set('mpbr.backup',backedUp);list();say('Backup made.');
});
$('restore').addEventListener('click',()=>$('file').click());
$('file').addEventListener('change',async()=>{
  const f=$('file').files[0];$('file').value='';if(!f)return;
  let got;try{got=JSON.parse(await f.text())}catch{}
  const back=openBackup(got,mine.length||rifles.length?loose:null);
  if(!back){say('That is not a backup file from this app.');return}
  const m=merge({rifles,ammo:mine,bullets:own,loose},back);
  rifles=m.rifles;mine=m.ammo;own=m.bullets;loose=m.loose;relink();
  const said=[`Restored ${m.added}.`];
  if(m.same)said.push(`${m.same} already here.`);
  if(back.bad)said.push(`${back.bad} skipped, not usable.`);
  commit(said.join(' '));
});

/* Bullet library: the copy in the app, then anything newer from online. */
function libinfo(){
  $('libinfo').textContent=`${nf(library.bullets.length)} bullets${factory.length?` and ${factory.length} factory loads`:''}. Bullets dated ${new Date(library.version*1000).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}. They work with no signal.`;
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
// 1.4 lost the link between ammo and its library bullet on restart. Its name is enough to find it again.
function relink(){
  const names=new Map(library.bullets.map(b=>[label(b),b.id]));let n=0;
  for(const l of mine)if(!l.bulletId&&names.has(l.bulletName)&&bulletById(names.get(l.bulletName)).weight_gr===l.wt){l.bulletId=names.get(l.bulletName);n++}
  return n;
}
async function start(){
  // The first start after 1.4 brings its ammo over. The old copy stays where it was.
  const stored=await store.get('mpbr.data',null),all=stored?cleanAll(stored):from14(await store.get('mpbr.loads',[]),await store.get('mpbr.bullets',[]));
  ({rifles,ammo:mine,bullets:own,loose}=all);
  if(!stored&&mine.length)await persist();
  backedUp=await store.get('mpbr.backup',null);
  const last=await store.get('mpbr.last',null);
  $('alt').value=0;$('temp').value=59;
  // Today's conditions come back either way. The rest only for ammo that is still saved.
  for(const k of [...DAY,...MAYBE,'clock','dist'])if(last?.vals?.[k]!=null)$(k).value=last.vals[k];
  weather=last?.weather??null;weatherNote();
  if(saved(last?.sel)){
    sel=last.sel;
    const r=rifles.find(r=>r.id===(last.rid===undefined?saved(sel).rifleId:last.rid));rid=r&&fits(r,saved(sel))?r.id:null;
    put(saved(sel));
    if(last.vals){for(const k of [...AMMO,...RIFLE])if(last.vals[k]!=null)$(k).value=last.vals[k];$(last.model==='G7'?'g7':'g1').checked=true;if(last.mine!==undefined){$(last.mine?'z-mine':'z-best').checked=true;$('zero').value=last.vals.zero??''}}
  }
  menu();calc();
  native()?.onBack(()=>{
    const open=document.querySelector('dialog[open]');
    if(open){tryClose([...document.querySelectorAll('dialog[open]')].find(d=>d.id==='ask')??open);return true}
    if($('calc').hidden){show('calc');return true}
    return false;
  });
  try{shipped=await (await fetch('data/bullets.json')).json()}catch{}
  library=combine(shipped,await store.get('mpbr.library',null));
  try{factory=(await (await fetch('data/factory.json')).json()).loads}catch{}
  $('faccredit').hidden=!factory.length;
  libinfo();if(relink())persist();
  if(navigator.onLine&&Date.now()-await store.get('mpbr.checked',0)>864e5)update(false);
}
start();

if(!native()&&'serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
