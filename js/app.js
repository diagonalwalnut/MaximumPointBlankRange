import {air, fly, at, mpbr, zeroAt} from './ballistics.js';
import {seed} from './presets.js';
import {LIM, DIA, inRange, diameter, fits, cartridgesFor, byId, bulletLabel, cartridgeLabel, newId, solverLoad, clean, merge, fromFlatLoads} from './library.js';

const $=i=>document.getElementById(i);
const nf=(x,d=0)=>(x<0&&+Math.abs(x).toFixed(d)?'−':'')+Math.abs(x).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const Z=[[4,'Coyote, 4 in'],[6,'Deer, 6 in'],[8,'Deer, 8 in']];
$('zones').innerHTML=Z.map(([v,t])=>`<button type="button" data-z="${v}">${t}</button>`).join('');

const LS={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}};
// Set only inside the Android app; see android/app/src/main/java.
const native=window.AndroidApp;
let shot=null,before=null;

// What is on the device: the library, the air, and which rifle and cartridge are in use.
const seen=LS.get('mpbr.lib',null),old=seen?null:LS.get('mpbr.last',null)?.vals;
let lib=clean(seen??seed()),use={rifle:null,cart:{},alt:750,temp:50,...seen?.use};
if(!use.cart||typeof use.cart!=='object')use.cart={};
if(old)for(const k of ['alt','temp'])if(old[k]!==''&&inRange(k,Number(old[k])))use[k]=Number(old[k]);
for(const [k,v] of [['alt',750],['temp',50]])if(!inRange(k,use[k]))use[k]=v;
const save=()=>LS.set('mpbr.lib',{version:2,...lib,use});
if(!seen){const m=fromFlatLoads(lib,LS.get('mpbr.loads',[]));lib=m.lib;if(m.last){use.rifle=m.last.rifle;use.cart[m.last.rifle]=m.last.cartridge}}

const rifle=()=>byId(lib.rifles,use.rifle)??lib.rifles[0]??null;
const cartridge=()=>{const r=rifle(),cs=cartridgesFor(lib,r);return byId(cs,use.cart[r?.id])??cs[0]??null};
// The boxes on the main screen, and the record each one writes to.
const LIVE={mv:cartridge,sight:rifle,zone:rifle,si:rifle,alt:()=>use,temp:()=>use},N=Object.keys(LIVE);
const number=id=>$(id).value.trim()===''?NaN:Number($(id).value);
const limits=k=>{const[a,b,t]=LIM[k],d=x=>(String(x).split('.')[1]||'').length;return`${t} should be between ${nf(a,d(a))} and ${nf(b,d(b))}.`};
const byLabel=(a,b)=>a[1].localeCompare(b[1],'en',{numeric:true});
function group(s,label,pairs){if(!pairs.length)return;const g=document.createElement('optgroup');g.label=label;pairs.forEach(([v,t])=>g.append(new Option(t,v)));s.append(g)}
function options(id,list){$(id).replaceChildren(...[...new Set(list.filter(Boolean))].sort().map(v=>new Option(v,v)))}

// Fill the screen from the records in use.
function show(){
  const r=rifle(),c=cartridge(),cs=cartridgesFor(lib,r);
  $('rifle').replaceChildren(...lib.rifles.map(r=>[r.id,r.name.toLowerCase().includes(r.chambering.toLowerCase())||r.chambering.toLowerCase().startsWith(r.name.toLowerCase())?r.name:`${r.name}, ${r.chambering}`]).sort(byLabel).map(([v,t])=>new Option(t,v)));
  $('rifle').disabled=!r;if(r)$('rifle').value=r.id;else $('rifle').append(new Option('No rifles yet',''));
  $('cart').replaceChildren();
  for(const [kind,label] of [['factory','Factory'],['hand','Hand loads']])group($('cart'),label,cs.filter(c=>c.kind===kind).map(c=>[c.id,cartridgeLabel(lib,c)]).sort(byLabel));
  $('cart').disabled=!c;if(c)$('cart').value=c.id;else $('cart').append(new Option('No cartridges yet',''));
  $('rname').textContent=r?r.name:'Add a rifle to start';
  $('rinfo').textContent=r?[r.chambering!==r.name&&r.chambering,r.barrel?`${r.barrel} in barrel`:''].filter(Boolean).join(', '):'';
  $('cname').textContent=c?cartridgeLabel(lib,c):'No cartridge yet';
  const b=c&&byId(lib.bullets,c.bulletId);
  const spec=c?[['Type',c.kind==='factory'?'Factory':'Hand load'],r.chambering!==c.chambering&&['Chambering',c.chambering],['Bullet',`${bulletLabel(b)}, ${b.model} ${b.bc}`],
    ...c.kind==='factory'?[c.product&&['Product',c.product]]:[['Powder',[c.charge?c.charge+' gr':'',c.powder].filter(Boolean).join(' ')||'Not filled in'],['Brass',c.brass||'Not filled in'],['Primer',c.primer||'Not filled in']]].filter(Boolean):[];
  $('cinfo').replaceChildren(...spec.flatMap(([t,d])=>{const a=document.createElement('dt'),b=document.createElement('dd');a.textContent=t;b.textContent=d;return[a,b]}));
  $('redit').hidden=$('rlive').hidden=!r;$('cadd').hidden=!r;$('cedit').hidden=$('ccopy').hidden=$('clive').hidden=!c;
  for(const k of N){const o=LIVE[k]();$(k).value=o?.[k]??'';$(k).disabled=!o}
  calc();
}

function calc(){
  const r0=rifle(),c=cartridge(),v=Object.fromEntries(N.map(k=>[k,number(k)])),bad=N.filter(k=>LIVE[k]()&&!inRange(k,v[k]));
  N.forEach(k=>$(k).setAttribute('aria-invalid',bad.includes(k)));
  $('err').hidden=!bad.length;if(bad.length)$('err').textContent=limits(bad[0]);
  document.querySelectorAll('#zones button').forEach(b=>{b.setAttribute('aria-pressed',+b.dataset.z===v.zone);b.disabled=!r0});
  const est=c?.est&&v.mv===c.est.mv;
  $('est').hidden=!est;if(est)$('est').textContent=`${nf(c.est.mv)} fps is an estimate. Type in what your chronograph shows. ${c.est.why}`;
  $('sightest').hidden=!(r0?.sightEst!=null&&v.sight===r0.sightEst);
  if(bad.length||!c){
    const say=bad.length?'Fix the marked box':r0?'Add a cartridge for this rifle':'Add a rifle';
    shot=null;$('lead').textContent=say+' to see';$('big').textContent='–';$('fig').replaceChildren();$('tb').replaceChildren();$('chart').replaceChildren();$('read').textContent='';$('bar').textContent=say;return;
  }
  const L=solverLoad(lib,r0,c,use);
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
const ro=new ResizeObserver(draw);ro.observe($('chart'));
const io=new IntersectionObserver(([e])=>{$('bar').hidden=e.isIntersecting||e.boundingClientRect.top>0});io.observe($('big'));

const say=t=>{$('note').textContent=t};
function commit(text){ // after any change to the library
  const ok=save();show();
  if(ok)navigator.storage?.persist?.().catch(()=>{});
  say(ok?text:'This device would not save that. It will be gone when you close the app.');
}
const settle=()=>{before=null;$('undo').hidden=true};
$('rifle').addEventListener('change',e=>{use.rifle=e.target.value;save();show()});
$('cart').addEventListener('change',e=>{const r=rifle();use.rifle=r.id;use.cart[r.id]=e.target.value;save();show()});
function live(k){
  const v=number(k),o=LIVE[k]();
  if(o&&inRange(k,v)&&o[k]!==v){o[k]=v;settle();say(save()?'':'This device would not save that. It will be gone when you close the app.')}
  calc();
}
N.forEach(k=>$(k).addEventListener('input',()=>live(k)));
$('form').addEventListener('submit',e=>e.preventDefault());
$('zones').addEventListener('click',e=>{const z=e.target.dataset.z;if(z){$('zone').value=z;live('zone')}});

// Deleting keeps a copy of the library until the next change.
function remove(kind,id,text){
  before=JSON.stringify({lib,use});lib[kind]=lib[kind].filter(x=>x.id!==id);commit(text);$('undo').hidden=false;
}
$('undo').addEventListener('click',()=>{if(!before)return;({lib,use}=JSON.parse(before));settle();commit('It is back.')});

// Shared by both dialogs.
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>b.closest('dialog').close()));
function complain(box,id,text){
  $(box).closest('form').querySelectorAll('[aria-invalid=true]').forEach(x=>x.removeAttribute('aria-invalid'));
  $(box).hidden=!text;$(box).textContent=text||'';if(id){$(id).setAttribute('aria-invalid',true);$(id).focus()}
  return false;
}
// Check number boxes: [box id, limit name, may be blank].
function check(box,list){
  for(const[id,k,blank]of list){
    if(blank&&$(id).value.trim()===''&&!$(id).validity.badInput)continue;
    if(!inRange(k,number(id)))return complain(box,id,limits(k));
  }
  return true;
}
const text=id=>$(id).value.trim(),orNull=id=>$(id).value.trim()===''?null:Number($(id).value);

// Rifle dialog.
let editing=null;
function openRifle(r){
  editing=r;complain('rerr');
  $('rdt').textContent=r?'Edit rifle':'Add a rifle';
  $('r-chambering').value=r?.chambering??'';$('r-name').value=r?.name??'';$('r-barrel').value=r?.barrel??'';$('r-sight').value=r?.sight??1.5;
  $('rdel').hidden=!r;$('rdlg').showModal();
}
$('radd').addEventListener('click',()=>openRifle(null));$('redit').addEventListener('click',()=>openRifle(rifle()));
$('rform').addEventListener('submit',e=>{
  e.preventDefault();
  if(!/[a-z0-9]/i.test(text('r-chambering')))return complain('rerr','r-chambering','Fill in the chambering, such as .308 Win.');
  if(!check('rerr',[['r-barrel','barrel',true],['r-sight','sight']]))return;
  const chambering=text('r-chambering'),old=editing?.chambering;
  const o={name:text('r-name')||chambering,chambering,barrel:orNull('r-barrel'),sight:number('r-sight')};
  let r=editing;if(r)Object.assign(r,o);else lib.rifles.push(r={id:newId('r'),...o,zone:6,si:100,sightEst:1.5});
  use.rifle=r.id;settle();$('rdlg').close();
  const left=old?lib.cartridges.filter(c=>fits({chambering:old},c)&&!lib.rifles.some(r=>fits(r,c))).length:0;
  commit(`Saved ${r.name}.`+(left?` ${left} ${old} ${left===1?'cartridge is':'cartridges are'} kept, but no rifle here shows ${left===1?'it':'them'} now.`:''));
});
$('rdel').addEventListener('click',()=>{const r=editing;$('rdlg').close();remove('rifles',r.id,`Deleted ${r.name}. Its cartridges are kept for any rifle in ${r.chambering}.`)});

// Cartridge dialog, with the bullet editor inside it.
let bulletOpen=false;
const NEW='new';
function openCartridge(c,copy){
  editing=copy?null:c;const r=rifle(),d=c??{chambering:r.chambering,kind:'factory',mv:''};
  complain('cerr');editEst=c?.est??null;
  $('cdt').textContent=copy?'Duplicate cartridge':c?'Edit cartridge':'Add a cartridge';
  $(d.kind==='factory'?'c-factory':'c-hand').checked=true;
  for(const k of ['chambering','product','powder','charge','brass','primer','mv','name'])$('c-'+k).value=d[k]??'';
  if(copy)$('c-name').value='';
  options('products',lib.cartridges.map(c=>c.product));options('powders',lib.cartridges.map(c=>c.powder));options('brasses',lib.cartridges.map(c=>c.brass));options('primers',lib.cartridges.map(c=>c.primer));
  bulletMenu(c?.bulletId??'');pickBullet(false);kind();
  $('cdel').hidden=!editing;$('cdlg').showModal();
}
let editEst=null;
const kind=()=>{const f=$('c-factory').checked;$('c-fbox').hidden=!f;$('c-hbox').hidden=f};
$('c-factory').addEventListener('change',kind);$('c-hand').addEventListener('change',kind);
function bulletMenu(want){
  const s=$('c-bullet'),dia=diameter(text('c-chambering')),pair=b=>[b.id,bulletLabel(b)+(dia==null&&b.dia?`, ${b.dia.toFixed(3).slice(1)}`:'')];
  const fit=lib.bullets.filter(b=>dia==null||b.dia===dia||b.dia==null),rest=lib.bullets.filter(b=>!fit.includes(b));
  s.replaceChildren(new Option('Choose a bullet',''),new Option('New bullet…',NEW));
  group(s,dia==null?'Your bullets':`Fits ${text('c-chambering')}`,fit.map(pair).sort(byLabel));
  group(s,'Other diameters',rest.map(b=>[b.id,`${bulletLabel(b)}, ${b.dia.toFixed(3).slice(1)}`]).sort(byLabel));
  s.value=want;
}
function pickBullet(open){
  const id=$('c-bullet').value,b=byId(lib.bullets,id);bulletOpen=id===NEW||(open&&!!b);
  $('b-box').hidden=!bulletOpen;$('b-edit').hidden=!b||bulletOpen;
  const dia=diameter(text('c-chambering'));
  $('b-hint').textContent=b?[`${b.model} ${b.bc}`,b.dia&&dia&&b.dia!==dia?`This bullet is ${b.dia} in. ${text('c-chambering')} takes ${dia} in.`:''].filter(Boolean).join('. '):'';
  if(!bulletOpen)return;
  $('b-title').textContent=b?'Edit bullet':'New bullet';
  $('b-name').value=b?.name??'';$('b-wt').value=b?.wt??'';$('b-dia').value=b?b.dia??'':dia??'';$('b-bc').value=b?.bc??'';$(b?.model==='G7'?'b-g7':'b-g1').checked=true;
  const n=b?lib.cartridges.filter(c=>c.bulletId===b.id&&c!==editing).length:0;
  $('b-used').textContent=n?`${n} other ${n===1?'cartridge uses':'cartridges use'} this bullet and will change too.`:'';
  $('bdel').hidden=!b||n>0||editing?.bulletId===b.id;
  bcHint();
}
function bcHint(){const g7=$('b-g7').checked,bc=number('b-bc');$('bchint').textContent=g7&&bc>.45?'That is high for a G7 number. Is it G1?':!g7&&bc>.8?'That is very high for a G1 number.':'Match the number to its type.'}
['b-bc','b-g1','b-g7'].forEach(i=>$(i).addEventListener('input',bcHint));
$('bdel').addEventListener('click',()=>{ // only offered when no cartridge uses it
  lib.bullets=lib.bullets.filter(b=>b.id!==$('c-bullet').value);settle();save();bulletMenu('');pickBullet(false);$('c-bullet').focus();
});
$('c-bullet').addEventListener('change',()=>pickBullet(false));
$('b-edit').addEventListener('click',()=>{pickBullet(true);$('b-name').focus()});
$('c-chambering').addEventListener('change',()=>{const had=$('c-bullet').value;bulletMenu(had);if(!bulletOpen)pickBullet(false);else if(had===NEW)$('b-dia').value=diameter(text('c-chambering'))??''});
$('cadd').addEventListener('click',()=>openCartridge(null));$('cedit').addEventListener('click',()=>openCartridge(cartridge()));$('ccopy').addEventListener('click',()=>openCartridge(cartridge(),true));
$('cform').addEventListener('submit',e=>{
  e.preventDefault();
  if(!/[a-z0-9]/i.test(text('c-chambering')))return complain('cerr','c-chambering','Fill in the chambering, such as .308 Win.');
  let id=$('c-bullet').value;if(!id)return complain('cerr','c-bullet','Choose a bullet, or add a new one.');
  if(bulletOpen){
    if(!text('b-name'))return complain('cerr','b-name','Fill in the bullet’s maker and name.');
    if(!check('cerr',[['b-wt','wt'],['b-dia','dia',true],['b-bc','bc']]))return;
  }
  const factory=$('c-factory').checked;
  if(!check('cerr',[...factory?[]:[['c-charge','charge',true]],['c-mv','mv']]))return;
  if(bulletOpen){
    const o={name:text('b-name'),dia:orNull('b-dia'),wt:number('b-wt'),model:$('b-g7').checked?'G7':'G1',bc:number('b-bc')};
    if(id===NEW)lib.bullets.push({id:id=newId('b'),...o});else Object.assign(byId(lib.bullets,id),o);
  }
  const o={name:text('c-name'),chambering:text('c-chambering'),bulletId:id,kind:factory?'factory':'hand',product:text('c-product'),powder:text('c-powder'),charge:inRange('charge',orNull('c-charge'))?orNull('c-charge'):null,brass:text('c-brass'),primer:text('c-primer'),mv:number('c-mv')};
  o.est=editEst&&editEst.mv===o.mv?editEst:null;
  let c=editing;if(c)Object.assign(c,o);else lib.cartridges.push(c={id:newId('c'),...o});
  const r=[rifle(),...lib.rifles].find(r=>fits(r,c));
  if(r){use.rifle=r.id;use.cart[r.id]=c.id}
  settle();$('cdlg').close();
  commit(`Saved ${cartridgeLabel(lib,c)}.`+(r?'':` Add a rifle in ${c.chambering} to use it.`));
});
$('cdel').addEventListener('click',()=>{const c=editing;$('cdlg').close();remove('cartridges',c.id,`Deleted ${cartridgeLabel(lib,c)}.`)});
options('chamberings',Object.keys(DIA));

$('copy').addEventListener('click',()=>{
  if(!shot)return;const{L,r}=shot,c=cartridge(),made=c.kind==='factory'?c.product&&`Factory, ${c.product}`:[c.charge?c.charge+' gr':'',c.powder].filter(Boolean).join(' ')+(c.brass?`, ${c.brass} brass`:'')+(c.primer?`, ${c.primer} primer`:'');
  const txt=[`${rifle().name}: ${cartridgeLabel(lib,c)}`,...made?[made.replace(/^, /,'')]:[],`${bulletLabel(byId(lib.bullets,c.bulletId))} at ${L.mv} fps, ${L.model} ${L.bc}, sight ${L.sight} in, ${L.alt} ft, ${L.temp}°F`,`Hold dead on to ${shot.max} yd on a ${L.zone} in zone`,`Zero ${Math.round(r.far)} yd, ${shot.hi(shot.hs)} at ${L.si} yd`,'','Yards  Path in  MOA  fps  ft-lb',...rows().map(c=>c.slice(0,5).join('  '))].join('\n');
  (native?Promise.resolve(native.copy(txt)):navigator.clipboard.writeText(txt)).then(()=>$('copied').textContent='Copied. Paste it in a note or a text.').catch(()=>$('copied').textContent='This browser blocked copying. Press and hold the table to select it.');
});

// Backup files are plain JSON. See merge() for what a restore does with what is already here.
$('backup').addEventListener('click',async()=>{
  const name='point-blank-backup.json',data=JSON.stringify({app:'mpbr',version:2,...lib},null,2);
  if(native){native.save(name,data);return}
  const file=new File([data],name,{type:'application/json'});
  if(navigator.canShare?.({files:[file]})){
    try{await navigator.share({files:[file]});return}catch(e){if(e.name==='AbortError')return}
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e4);
  say(`Backed up ${lib.rifles.length} rifles, ${lib.cartridges.length} cartridges and ${lib.bullets.length} bullets.`);
});
$('restore').addEventListener('click',()=>$('file').click());
$('file').addEventListener('change',async()=>{
  const f=$('file').files[0];$('file').value='';if(!f)return;
  let got;try{got=JSON.parse(await f.text())}catch{}
  const m=Array.isArray(got?.loads)?fromFlatLoads(lib,got.loads):Array.isArray(got?.cartridges)?merge(lib,got):null;
  if(!m){say('That is not a backup file from this app.');return}
  lib=m.lib;settle();
  commit([`Restored: ${m.added} added${m.updated?`, ${m.updated} updated`:''}${m.already?`, ${m.already} already here`:''}.`,m.bad?`${m.bad} skipped because they were not usable.`:''].filter(Boolean).join(' '));
});

// Published 200 yard zero tables, 1.5 inch sights.
const ASM={rho:.0751,c:1120.27},STD=air(0,59);
$('ckb').innerHTML=[['Hornady 6.5 CM 143 ELD-X','G7',.314,2700,STD,-7.9,-44.5],['Hornady 6.5 CM 129 SST','G1',.485,2950,ASM,-6.8,-39.7],['Barnes 6.5 CM 127 LRX','G1',.468,2850,STD,-7.5,-43.5],['Hornady .243 90 ELD-X','G7',.206,3150,STD,-6.1,-36.6],['Hornady .22 CM 80 ELD-X','G7',.244,3285,STD,-5.3,-31.1],['Hornady .223 55 V-MAX','G1',.255,3240,ASM,-7,-45.8],['Federal .30-06 165 Trophy Bonded Tip','G1',.45,2800,ASM,-7.9,-45.8]]
.map(([n,model,bc,mv,a,h3,h5])=>{const L={model,bc,mv,air:a,sight:1.5},h=fly(L,zeroAt(L,200),500).h;return`<tr><td>${n}</td><td>${nf(h3,1)}</td><td>${nf(h[300],1)}</td><td>${nf(h5,1)}</td><td>${nf(h[500],1)}</td></tr>`}).join('');

show();save();

if(!native&&'serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
