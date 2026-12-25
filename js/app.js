import {air, fly, at, mpbr, zeroAt} from './ballistics.js';
import {P} from './presets.js';
import {LIM, N, newId, merge} from './loads.js';

const $=i=>document.getElementById(i);
const nf=(x,d=0)=>(x<0&&+Math.abs(x).toFixed(d)?'−':'')+Math.abs(x).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const Z=[[4,'Coyote, 4 in'],[6,'Deer, 6 in'],[8,'Deer, 8 in']];
$('zones').innerHTML=Z.map(([v,t])=>`<button type="button" data-z="${v}">${t}</button>`).join('');

const LS={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}};
let mine=LS.get('mpbr.loads',[]),sel='p0',shot=null,gone=null;
if(!Array.isArray(mine))mine=[];

const find=id=>mine.find(l=>l.id===id)||P.find(l=>l.id===id);
const read=()=>({model:$('g7').checked?'G7':'G1',...Object.fromEntries(N.map(k=>[k,$(k).value.trim()===''?NaN:Number($(k).value)]))});
function put(l){for(const k of N)$(k).value=l[k]??'';$(l.model==='G7'?'g7':'g1').checked=true}
function menu(){
  const o=l=>{const e=new Option(l.name,l.id);return e},s=$('load');s.replaceChildren();
  if(mine.length){const g=document.createElement('optgroup');g.label='My saved loads';mine.slice().sort((a,b)=>a.name.localeCompare(b.name)).forEach(l=>g.append(o(l)));s.append(g)}
  const g=document.createElement('optgroup');g.label='Starting points, speeds estimated';P.forEach(l=>g.append(o(l)));s.append(g);
  if(!find(sel))sel='p0';s.value=sel;
}

function calc(){
  const L=read(),bad=N.filter(k=>!(L[k]>=LIM[k][0]&&L[k]<=LIM[k][1]));
  N.forEach(k=>$(k).setAttribute('aria-invalid',bad.includes(k)));
  $('err').hidden=!bad.length;
  if(bad.length){const[a,b,t]=LIM[bad[0]];$('err').textContent=`${t} should be between ${nf(a,a%1?2:0)} and ${nf(b,b%1?1:0)}.`}
  $('bchint').textContent=L.model==='G7'&&L.bc>.45?'That is high for a G7 number. Is it G1?':L.model==='G1'&&L.bc>.8?'That is very high for a G1 number.':'Match the number to its type.';
  document.querySelectorAll('#zones button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.z===L.zone));
  const p=P.find(l=>l.id===sel),est=p&&L.mv===p.mv;
  $('est').hidden=!est;if(est)$('est').textContent=`${nf(p.mv)} fps is an estimate. Type in what your chronograph shows. ${p.why}`;
  $('sightest').hidden=!(p&&L.sight===p.sight);
  $('del').hidden=!mine.some(l=>l.id===sel);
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
const ro=new ResizeObserver(draw);ro.observe($('chart'));
const io=new IntersectionObserver(([e])=>{$('bar').hidden=e.isIntersecting||e.boundingClientRect.top>0});io.observe($('big'));

const state=()=>({sel,name:$('name').value,model:read().model,vals:Object.fromEntries(N.map(k=>[k,$(k).value]))});
const keep=()=>LS.set('mpbr.last',state());
function choose(id){sel=id;const l=find(id)||P[0];put(l);$('name').value=mine.some(m=>m.id===id)?l.name:'';$('note').textContent=where();menu();calc();keep()}
const where=()=>'Saved loads stay on this device.';
$('load').addEventListener('change',e=>choose(e.target.value));
$('form').addEventListener('input',()=>{calc();keep()});
$('zones').addEventListener('click',e=>{const z=e.target.dataset.z;if(z){$('zone').value=z;calc();keep()}});

function store(done){
  const ok=LS.set('mpbr.loads',mine);menu();calc();keep();
  if(ok)navigator.storage?.persist?.().catch(()=>{});
  $('note').textContent=ok?`${done} ${where()}`:'This device would not save it. Copy the range card instead.';
}
$('form').addEventListener('submit',e=>{
  e.preventDefault();if(!shot){$('note').textContent='Fix the marked box first.';return}
  const p=find(sel),name=$('name').value.trim()||`${p.name.replace(/ \(mine\)$/,'')} (mine)`;
  let l=mine.find(m=>m.name.toLowerCase()===name.toLowerCase());
  if(!l){l={id:newId()};mine.push(l)}
  Object.assign(l,read(),{name});sel=l.id;$('name').value=name;$('undo').hidden=true;
  store(`Saved ${name}.`);
});
$('del').addEventListener('click',()=>{
  const l=mine.find(m=>m.id===sel);if(!l)return;
  gone={...l};mine=mine.filter(m=>m!==l);LS.set('mpbr.loads',mine);choose('p0');$('undo').hidden=false;$('note').textContent=`Deleted ${l.name}.`;
});
$('undo').addEventListener('click',()=>{
  if(!gone)return;const l={...gone,id:gone.id+'u'};gone=null;mine.push(l);$('undo').hidden=true;choose(l.id);store(`${l.name} is back.`);
});
$('copy').addEventListener('click',()=>{
  if(!shot)return;const{L,r}=shot,nm=$('name').value.trim()||find(sel).name;
  const txt=[nm,`${L.wt} gr at ${L.mv} fps, ${L.model} ${L.bc}, sight ${L.sight} in, ${L.alt} ft, ${L.temp}°F`,`Hold dead on to ${shot.max} yd on a ${L.zone} in zone`,`Zero ${Math.round(r.far)} yd, ${shot.hi(shot.hs)} at ${L.si} yd`,'','Yards  Path in  MOA  fps  ft-lb',...rows().map(c=>c.slice(0,5).join('  '))].join('\n');
  navigator.clipboard.writeText(txt).then(()=>$('copied').textContent='Copied. Paste it in a note or a text.').catch(()=>$('copied').textContent='This browser blocked copying. Press and hold the table to select it.');
});

// Backup files: plain JSON, merged on restore. A restore never overwrites a load already here.
$('backup').addEventListener('click',async()=>{
  if(!mine.length){$('note').textContent='No saved loads to back up yet.';return}
  const file=new File([JSON.stringify({app:'mpbr',version:1,loads:mine},null,2)],'point-blank-loads.json',{type:'application/json'});
  if(navigator.canShare?.({files:[file]})){
    try{await navigator.share({files:[file]});return}catch(e){if(e.name==='AbortError')return}
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1e4);
  $('note').textContent=`Backed up ${mine.length} ${mine.length===1?'load':'loads'}.`;
});
$('restore').addEventListener('click',()=>$('file').click());
$('file').addEventListener('change',async()=>{
  const f=$('file').files[0];$('file').value='';if(!f)return;
  let got;try{got=JSON.parse(await f.text()).loads}catch{}
  if(!Array.isArray(got)){$('note').textContent='That is not a loads backup file.';return}
  const {add,same,bad}=merge(mine,got);
  mine.push(...add);
  const said=[`Restored ${add.length} ${add.length===1?'load':'loads'}.`];
  if(same)said.push(`${same} already here.`);
  if(bad)said.push(`${bad} skipped, not a usable load.`);
  store(said.join(' '));
});

// Published 200 yard zero tables, 1.5 inch sights.
const ASM={rho:.0751,c:1120.27},STD=air(0,59);
$('ckb').innerHTML=[['Hornady 6.5 CM 143 ELD-X','G7',.314,2700,STD,-7.9,-44.5],['Hornady 6.5 CM 129 SST','G1',.485,2950,ASM,-6.8,-39.7],['Barnes 6.5 CM 127 LRX','G1',.468,2850,STD,-7.5,-43.5],['Hornady .243 90 ELD-X','G7',.206,3150,STD,-6.1,-36.6],['Hornady .22 CM 80 ELD-X','G7',.244,3285,STD,-5.3,-31.1],['Hornady .223 55 V-MAX','G1',.255,3240,ASM,-7,-45.8],['Federal .30-06 165 Trophy Bonded Tip','G1',.45,2800,ASM,-7.9,-45.8]]
.map(([n,model,bc,mv,a,h3,h5])=>{const L={model,bc,mv,air:a,sight:1.5},h=fly(L,zeroAt(L,200),500).h;return`<tr><td>${n}</td><td>${nf(h3,1)}</td><td>${nf(h[300],1)}</td><td>${nf(h5,1)}</td><td>${nf(h[500],1)}</td></tr>`}).join('');

const last=LS.get('mpbr.last',null);
choose(last&&find(last.sel)?last.sel:'p0');
if(last?.vals){for(const k of N)if(last.vals[k]!=null)$(k).value=last.vals[k];$(last.model==='G7'?'g7':'g1').checked=true;$('name').value=last.name||'';calc();keep()}

if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
