import {air, fly, at, mpbr, zeroAt} from './ballistics.js';
import {P} from './presets.js';
import {LIM, N, DAY, AMMO, TEXT, ok, clean, newId, today, setVelocity, useVelocity, shotStats, parseShots, taken, freeName, merge} from './loads.js';
import {UPDATE_URL, calName, good, combine, coefficient, label, search} from './bullets.js';
import {store, native} from './store.js';

const $=i=>document.getElementById(i);
const nf=(x,d=0)=>(x<0&&+Math.abs(x).toFixed(d)?'−':'')+Math.abs(x).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
// Text from saved files and downloaded lists only ever goes into the page as text.
function el(tag,props,...kids){const e=Object.assign(document.createElement(tag),props);e.append(...kids.filter(k=>k!=null&&k!==false));return e}
const button=(text,onclick,props)=>el('button',{type:'button',textContent:text,onclick,...props});
const Z=[[4,'Coyote, 4 in'],[6,'Deer, 6 in'],[8,'Deer, 8 in']];
$('zones').append(...Z.map(([v,t])=>button(t,null,{value:v})));

let mine=[],own=[],sel='p0',shot=null,shipped={version:0,bullets:[]},library=shipped;

const saved=id=>mine.find(l=>l.id===id);
const find=id=>saved(id)||P.find(l=>l.id===id);
const num=id=>$(id).value.trim()===''?NaN:Number($(id).value);
const read=()=>({model:$('g7').checked?'G7':'G1',...Object.fromEntries(N.map(k=>[k,num(k)]))});
function put(l){for(const k of AMMO)$(k).value=l[k]??'';$(l.model==='G7'?'g7':'g1').checked=true}
const rangeError=k=>{const[a,b,t]=LIM[k];return `${t} should be between ${nf(a,a%1?2:0)} and ${nf(b,b%1?1:0)}.`};
const byName=()=>mine.slice().sort((a,b)=>a.name.localeCompare(b.name));
function menu(){
  const o=l=>new Option(l.name,l.id),s=$('load');s.replaceChildren();
  if(mine.length)s.append(el('optgroup',{label:'My ammo'},...byName().map(o)));
  s.append(el('optgroup',{label:'Starting points, speeds estimated'},...P.map(o)));
  if(!find(sel))sel='p0';s.value=sel;
}

function calc(){
  const L=read(),bad=N.filter(k=>!(L[k]>=LIM[k][0]&&L[k]<=LIM[k][1]));
  N.forEach(k=>$(k).setAttribute('aria-invalid',bad.includes(k)));
  $('err').hidden=!bad.length;
  if(bad.length)$('err').textContent=rangeError(bad[0]);
  $('bchint').textContent=L.model==='G7'&&L.bc>.45?'That is high for a G7 number. Is it G1?':L.model==='G1'&&L.bc>.8?'That is very high for a G1 number.':'Match the number to its type.';
  document.querySelectorAll('#zones button').forEach(b=>b.setAttribute('aria-pressed',+b.value===L.zone));
  const p=P.find(l=>l.id===sel),mineNow=saved(sel),est=p&&L.mv===p.mv;
  $('est').hidden=!(est||mineNow?.src==='estimated');
  if(est)$('est').textContent=`${nf(p.mv)} fps is an estimate. Type in what your chronograph shows. ${p.why}`;
  else if(mineNow)$('est').textContent='This velocity is an estimate. When you have chronograph numbers, tap Update velocity.';
  $('sightest').hidden=!(p&&L.sight===p.sight);
  $('velocity').hidden=$('edit').hidden=!mineNow;
  $('saveas').textContent=mineNow?'Save as new':'Save to My ammo';
  $('saveas').classList.toggle('main',!mineNow);
  $('dirty').hidden=!(mineNow&&(mineNow.model!==L.model||AMMO.some(k=>mineNow[k]!==L[k])));
  if(bad.length){shot=null;$('lead').textContent='Fix the marked box to see';$('big').textContent='–';$('fig').replaceChildren();$('tb').replaceChildren();$('chart').replaceChildren();$('bar').textContent='Fix the marked box';return}
  const r=mpbr(L),end=Math.max(500,Math.ceil(r.max*1.25),Math.ceil(L.si)+1),full=fly(L,r.angle,end);
  shot={L,r,full,max:Math.floor(r.max)};
  const e=yd=>L.wt*at(full.v,yd)**2/450437,hs=at(full.h,L.si),reach=L.si<full.h.length-1;
  const hi=h=>Math.abs(h)<.05?'dead on':`${nf(Math.abs(h),1)} in ${h>0?'high':'low'}`;
  Object.assign(shot,{e,hi,hs});
  $('lead').textContent=r.enter>1?`Hold dead on from ${Math.ceil(r.enter)} yards out to`:'Hold dead on out to';
  $('big').innerHTML=`${nf(shot.max)}<small>yards</small>`;
  const F=[[`Sight in at ${nf(L.si)} yd`,reach?hi(hs):'out of reach'],['Zero distance',nf(r.far)+' yd'],['Also crosses your aim at',nf(r.near)+' yd'],['Highest point',`${nf(L.zone/2,1)} in at ${r.peakAt} yd`],[`Speed at ${shot.max} yd`,nf(at(full.v,r.max))+' fps'],[`Energy at ${shot.max} yd`,nf(e(r.max))+' ft-lb']];
  $('fig').innerHTML=F.map(([t,d])=>`<div><dt>${t}</dt><dd>${d}</dd></div>`).join('');
  $('bar').innerHTML=`<b>${shot.max} yd</b> &nbsp;zero ${nf(r.far)}, ${reach?hi(hs)+' at '+nf(L.si):''}`;
  $('read').textContent='Touch the chart to read any distance.';
  table();draw();
}
function rows(){
  const{r,full,max}=shot,step=r.max<150?10:25,last=Math.min(full.h.length-1,r.max<150?Math.ceil((r.max+60)/10)*10:Math.max(500,Math.ceil((r.max+100)/25)*25)),o=[];
  for(let y=step;y<=last;y+=step){const h=full.h[y];if(h==null)break;const z=Math.abs(h)<.05?0:h,m=-h/(y*.0104719755);o.push([y,(z>0?'+':'')+nf(z,1),nf(Math.abs(m)<.05?0:m,1),nf(full.v[y]),nf(shot.e(y)),y>r.max])}
  return o;
}
function table(){
  let past=false;
  $('tb').innerHTML=rows().map(c=>{let m='';if(c[5]&&!past){past=true;m=`<tr class="mark"><td colspan="5">Past ${shot.max} yards, aim higher or dial</td></tr>`}
    return m+`<tr${c[5]?' class="past"':''}>${c.slice(0,5).map(x=>`<td>${x}</td>`).join('')}</tr>`}).join('');
}
let sx=null;
function draw(){
  if(!shot)return;
  const s=$('chart'),W=s.clientWidth,H=s.clientHeight;if(!W)return;
  const{L,r,full}=shot,R=L.zone/2,X1=r.max*1.16,lo=Math.min(-R*2.1,-L.sight*1.15),hiY=R*1.55,l=8,rt=8,t=6,b=24;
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
  ${dot(r.near,0)}${dot(r.far,0)}${dot(r.max,-R)}
  <text x="${x(r.peakAt)}" y="${y(R)-8}" text-anchor="middle">${nf(R,R%1?2:0).replace(/0$/,m=>R%1?'':m)} in high at ${r.peakAt} yd</text>
  <text x="${x(r.near)+4}" y="${y(0)+19}">${Math.round(r.near)} yd</text>
  <text x="${x(r.far)-6}" y="${y(0)+19}" text-anchor="end">zero ${Math.round(r.far)} yd</text>
  <text x="${x(r.max)-8}" y="${y(-R)+20}" text-anchor="end">${nf(R,R%1?2:0).replace(/0$/,m=>R%1?'':m)} in low at ${shot.max} yd</text>
  <g id="hair" visibility="hidden"><path d="M0 ${t}V${H-b}" stroke="var(--on)"/><circle r="6" fill="#fff" stroke="var(--on)" stroke-width="2.5"/></g>`;
}
function hover(ev){
  if(!shot||!sx)return;
  const d=Math.max(0,Math.min(Math.round(sx.inv(ev.clientX-$('chart').getBoundingClientRect().left)),shot.full.h.length-1,Math.floor(shot.r.max*1.16))),h=shot.full.h[d],g=$('hair');
  g.setAttribute('visibility','visible');g.setAttribute('transform',`translate(${sx(d)},0)`);g.lastElementChild.setAttribute('cy',sx.y(h));
  $('read').textContent=`At ${d} yd: ${shot.hi(h)}, ${nf(shot.full.v[d])} fps, ${nf(shot.e(d))} ft-lb`;
}
$('chart').addEventListener('pointermove',hover);$('chart').addEventListener('pointerdown',hover);
new ResizeObserver(draw).observe($('chart'));
new IntersectionObserver(([e])=>{$('bar').hidden=$('calc').hidden||e.isIntersecting||e.boundingClientRect.top>0}).observe($('big'));

// What was on screen, so the app reopens where you left it.
const keep=()=>store.set('mpbr.last',{sel,model:read().model,vals:Object.fromEntries(N.map(k=>[k,$(k).value]))});
function choose(id){sel=id;put(find(id)||P[0]);$('note').textContent='';menu();calc();keep()}
$('load').addEventListener('change',e=>choose(e.target.value));
$('form').addEventListener('input',()=>{calc();keep()});
$('form').addEventListener('submit',e=>e.preventDefault());
$('zones').addEventListener('click',e=>{const z=e.target.value;if(z){$('zone').value=z;calc();keep()}});

/* Screens */
function show(screen){
  const ammo=screen==='ammo';
  $('ammo').hidden=!ammo;$('calc').hidden=ammo;$('top').classList.toggle('plain',ammo);
  $('tab-calc').toggleAttribute('aria-current',!ammo);$('tab-ammo').toggleAttribute('aria-current',ammo);
  (ammo?$('tab-ammo'):$('tab-calc')).setAttribute('aria-current','page');
  if(ammo){$('bar').hidden=true;list()}else{calc()}
  scrollTo(0,0);
}
$('tab-calc').onclick=()=>show('calc');
$('tab-ammo').onclick=()=>show('ammo');
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());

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
  mine=mine.filter(m=>m.id!==l.id);if(sel===l.id)choose('p0');
  commit('');toast(`Deleted ${l.name}.`,l);
}

/* My ammo list */
const when=d=>d?new Date(d+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'';
const how=v=>`${v.src}${v.date?' '+when(v.date):''}`;
const signature=()=>JSON.stringify([mine,own]);
let backedUp=null;
function list(){
  $('list').replaceChildren(...byName().map(l=>el('li',{},
    button('',()=>{choose(l.id);show('calc')},{className:'use'}),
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
  if(!mine.length)$('list').append(el('li',{textContent:'Nothing saved yet. Add ammo here, or pick a starting point on the Calculator and save it.'}));
  $('backupdue').hidden=!mine.length||backedUp===signature();
}
$('add').onclick=()=>openEditor({});

/* Add and edit */
const DEFAULTS={zone:6,sight:1.5,si:100};
const FIELDS=['wt','bc','mv','sight','zone','si'],NOTES=Object.keys(TEXT);
let editing=null,bullet=null,autoBc=false,draft=null;
const bulletById=id=>library.bullets.find(b=>b.id===id);

function openEditor(from,id){
  editing=id??null;draft=from;autoBc=false;
  bullet=bulletById(from.bulletId)??null;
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
  picked();hits();$('editor').showModal();$('editor').scrollTop=0;
}
function picked(){
  const text=bullet?label(bullet):'';
  $('picked').hidden=!bullet;$('picked').textContent=bullet?`Chosen: ${text}`:'';
  $('ownname').hidden=!!bullet;
}
function pick(b){
  bullet=b.mine?null:b;autoBc=!b.mine;
  $('e-wt').value=b.weight_gr;
  if(b.mine){$('e-bc').value=b.bc.g7??b.bc.g1;$(b.bc.g7?'e-g7':'e-g1').checked=true;$('e-bulletName').value=b.name;$('approx').hidden=true}
  else{$('e-bulletName').value='';fillBc()}
  $('q').value='';picked();hits();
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
  $('hits').replaceChildren(...all.slice(0,40).map(b=>el('li',{},
    button('',()=>pick(b),{className:'hit'}),
    b.mine&&button('Remove',()=>{own=own.filter(o=>o.id!==b.id);store.set('mpbr.bullets',own);hits()},{ariaLabel:`Remove ${b.name} from my bullets`})
  )));
  all.slice(0,40).forEach((b,i)=>$('hits').children[i].firstChild.append(
    b.mine?`${b.weight_gr} gr ${b.name}`:label(b),
    el('small',{textContent:`${b.mine?'My bullet':calName(b.diameter_in)} · ${b.bc.g7?`G7 ${b.bc.g7}`:`G1 ${b.bc.g1}`}`})
  ));
  $('hitnote').textContent=all.length>40?`${all.length} match. Type more to narrow it.`:(q||d)&&!all.length?'No match. Type its weight and ballistic coefficient below.':'Not listed? Type its weight and ballistic coefficient below.';
}
$('q').addEventListener('input',hits);$('cal').addEventListener('change',hits);
$('q').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('q').blur()}});
$('e-mv').addEventListener('input',fillBc);
for(const id of ['e-bc','e-g1','e-g7'])$(id).addEventListener('input',()=>{autoBc=false;$('approx').hidden=true});
$('eform').addEventListener('input',()=>{$('dupe').hidden=true;$('esave').hidden=false});

function entry(){
  const vals=Object.fromEntries(FIELDS.map(k=>[k,num('e-'+k)]));
  const bad=['wt','bc','mv','sight','zone','si'].find(k=>!(vals[k]>=LIM[k][0]&&vals[k]<=LIM[k][1]));
  if(bad){$('eerr').textContent=rangeError(bad);$('eerr').hidden=false;$('e-'+bad).focus();return null}
  $('eerr').hidden=true;
  const l={model:$('e-g7').checked?'G7':'G1',...vals};
  for(const k of NOTES){const v=$('e-'+k).value.trim();if(v)l[k]=v}
  if(bullet){l.bulletName=label(bullet);l.bulletId=bullet.id}
  return l;
}
async function save(choice){
  const l=entry();if(!l)return;
  const old=editing&&saved(editing),id=editing??newId();
  const typed=$('e-name').value.trim(),src=$('e-measured').checked?'measured':'estimated';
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
  if(typed)delete next.autoName;
  for(const k of [...NOTES,'bulletId'])if(!(k in l))delete next[k];
  if(other&&choice==='replace')mine=mine.filter(m=>m.id!==other.id);
  mine=old?mine.map(m=>m.id===id?next:m):[...mine,next];
  // A bullet typed in by name is remembered, so it only has to be typed once.
  if(!bullet&&l.bulletName&&l.bulletName!==draft.bulletName){
    const b={id:newId(),name:l.bulletName,weight_gr:l.wt,bc:{[l.model.toLowerCase()]:l.bc}};
    own=[...own.filter(o=>o.name.toLowerCase()!==b.name.toLowerCase()||o.weight_gr!==b.weight_gr),b];
    await store.set('mpbr.bullets',own);
  }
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
  const now=read(),from=saved(sel),p=P.find(l=>l.id===sel);
  openEditor({...(from??{}),...now,name:'',history:[],src:from?.src??'estimated',bulletName:from?.bulletName??p?.name});
};
$('edit').onclick=()=>openEditor(saved(sel),sel);
$('velocity').onclick=()=>openVelocity(sel);
$('revert').onclick=()=>{put(saved(sel));calc();keep()};
$('savechanges').onclick=()=>{
  const l=saved(sel),now=read();if(!l||!shot){say('Fix the marked box first.');return}
  let next=now.mv===l.mv?l:setVelocity(l,{mv:now.mv,src:'estimated',date:today()});
  next={...next,model:now.model,...Object.fromEntries(AMMO.map(k=>[k,now[k]]))};
  // Once the numbers no longer match the library bullet, stop treating them as its own.
  if(now.wt!==l.wt||now.bc!==l.bc||now.model!==l.model)delete next.bulletId;
  mine=mine.map(m=>m.id===l.id?next:m);commit(`Saved ${l.name}.`);
};

/* Update velocity */
let target=null;
function openVelocity(id){
  target=id;const l=saved(id);
  $('vname').textContent=`${l.name}. Now ${nf(l.mv)} fps, ${how(l)}.`;
  $('v-mv').value=$('v-shots').value='';$('v-mv').disabled=false;$('v-measured').checked=true;
  $('v-stats').textContent='';$('verr').hidden=$('compare').hidden=true;
  $('history').replaceChildren(...(l.history??[]).map((v,i)=>{
    const s=v.shots&&shotStats(v.shots);
    return el('li',{},el('b',{textContent:`${nf(v.mv)} fps`}),
      el('span',{className:'meta',textContent:how(v)+(s?`, ${s.n} shots, spread ${nf(s.es)}, SD ${nf(s.sd,1)}`:'')}),
      el('div',{className:'row'},button('Use this again',()=>apply(followBc(saved(id),useVelocity(saved(id),i))))));
  }));
  if(!l.history?.length)$('history').append(el('li',{textContent:'Old velocities show here after you save a new one.'}));
  $('vel').showModal();$('vel').scrollTop=0;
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
  const day={alt:num('alt'),temp:num('temp')};
  if(DAY.some(k=>!(day[k]>=LIM[k][0]&&day[k]<=LIM[k][1]))){day.alt=750;day.temp=50}
  const next=withVelocity(l,{mv:t.mv,shots:t.shots,src:$('v-measured').checked?'measured':'estimated',date:today()});
  const cols=[l,next].map(x=>{const L={...x,...day},r=mpbr(L),h=at(fly(L,r.angle,Math.ceil(x.si)+1).h,x.si);return[nf(x.mv),`${nf(r.far)} yd`,`${nf(Math.floor(r.max))} yd`,Math.abs(h)<.05?'dead on':`${nf(Math.abs(h),1)} in ${h>0?'high':'low'}`]});
  $('compare').tBodies[0].innerHTML=['Velocity, fps','Best zero','Hold dead on to',`Height at ${nf(l.si)} yd`].map((t,i)=>`<tr><td>${t}</td><td>${cols[0][i]}</td><td>${cols[1][i]}</td></tr>`).join('');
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
  if(!shot)return;const{L,r}=shot,nm=find(sel).name;
  const txt=[nm,`${L.wt} gr at ${L.mv} fps, ${L.model} ${L.bc}, sight ${L.sight} in, ${L.alt} ft, ${L.temp}°F`,`Hold dead on to ${shot.max} yd on a ${L.zone} in zone`,`Zero ${Math.round(r.far)} yd, ${shot.hi(shot.hs)} at ${L.si} yd`,'','Yards  Path in  MOA  fps  ft-lb',...rows().map(c=>c.slice(0,5).join('  '))].join('\n');
  try{
    await (native()?native().copy(txt):navigator.clipboard.writeText(txt));
    $('copied').textContent='Copied. Paste it in a note or a text.';
  }catch{$('copied').textContent='Copying was blocked. Press and hold the table to select it.'}
});

/* Backup files: plain JSON, merged on restore. A restore never overwrites ammo already here. */
$('backup').addEventListener('click',async()=>{
  if(!mine.length&&!own.length){say('Nothing to back up yet.');return}
  const name=`point-blank-ammo-${today()}.json`,text=JSON.stringify({app:'mpbr',version:2,loads:mine,bullets:own},null,2);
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
  const said=[`Restored ${add.length}.`];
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
  backedUp=await store.get('mpbr.backup',null);
  const last=await store.get('mpbr.last',null);
  $('alt').value=750;$('temp').value=50;
  sel=last&&find(last.sel)?last.sel:'p0';put(find(sel));
  if(last?.vals){for(const k of N)if(last.vals[k]!=null)$(k).value=last.vals[k];$(last.model==='G7'?'g7':'g1').checked=true}
  menu();calc();
  native()?.onBack(()=>{
    const open=document.querySelector('dialog[open]');
    if(open){open.close();return true}
    if(!$('ammo').hidden){show('calc');return true}
    return false;
  });
  try{shipped=await (await fetch('data/bullets.json')).json()}catch{}
  library=combine(shipped,await store.get('mpbr.library',null));
  libinfo();
  if(navigator.onLine&&Date.now()-await store.get('mpbr.checked',0)>864e5)update(false);
}
start();

if(!native()&&'serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
