// Rifles, bullets and cartridges, and how they fit together.
//   A rifle shoots every cartridge in its chambering.
//   A cartridge holds one bullet by id, so one bullet can be in many cartridges.
import {seed} from './presets.js';

// The range each number may take.
const LIM={mv:[400,5000,'Muzzle velocity'],wt:[5,1000,'Bullet weight'],bc:[.03,1.5,'Ballistic coefficient'],dia:[.1,1,'Bullet diameter'],charge:[.1,500,'Powder charge'],barrel:[2,40,'Barrel length'],zone:[.5,30,'Vital zone'],sight:[0,6,'Sight height'],si:[10,1000,'Sight-in distance'],alt:[-1000,15000,'Altitude'],temp:[-60,130,'Temperature']};
const inRange=(k,v)=>typeof v==='number'&&v>=LIM[k][0]&&v<=LIM[k][1];

// Common chamberings and the bullet diameter each takes, in inches.
const DIA={'.17 HMR':.172,'.204 Ruger':.204,'.22 LR':.223,'.22 WMR':.224,'.223 Rem':.224,'5.56 NATO':.224,'.224 Valkyrie':.224,'.22-250 Rem':.224,'.22 Creedmoor':.224,'.243 Win':.243,'6mm ARC':.243,'6mm Creedmoor':.243,'.25-06 Rem':.257,'25 Creedmoor':.257,'.257 Weatherby':.257,'6.5 Grendel':.264,'6.5 Creedmoor':.264,'6.5 PRC':.264,'6.5x55 Swedish':.264,'.260 Rem':.264,'.270 Win':.277,'.270 WSM':.277,'6.8 SPC':.277,'6.8 Western':.277,'7mm-08 Rem':.284,'.280 Rem':.284,'.280 Ackley':.284,'7mm Rem Mag':.284,'7mm PRC':.284,'28 Nosler':.284,'300 Blackout':.308,'.30-30 Win':.308,'.308 Win':.308,'.30-06':.308,'.300 WSM':.308,'.300 Win Mag':.308,'.300 PRC':.308,'.300 Weatherby':.308,'7.62x39':.310,'.303 British':.311,'.338 Federal':.338,'.338 Win Mag':.338,'.338 Lapua':.338,'.350 Legend':.355,'.35 Rem':.358,'.375 H&H':.375,'.450 Bushmaster':.452,'.45-70 Govt':.458,'.458 SOCOM':.458};
const UNSORTED='Unsorted';

// ".223 Remington" and "223 Rem" are the same chambering.
const norm=s=>String(s).toLowerCase().replace(/remington/g,'rem').replace(/winchester/g,'win').replace(/magnum/g,'mag').replace(/government/g,'govt').replace(/\bblk\b/g,'blackout').replace(/springfield|nato|\baac\b/g,'').replace(/[^a-z0-9]/g,'');
const known=Object.fromEntries(Object.entries(DIA).map(([k,v])=>[norm(k),v]));
const diameter=chambering=>known[norm(chambering)]??null;
// A 5.56 chamber also takes .223. The reverse is not safe, so it is not offered.
const fits=(rifle,c)=>{const a=norm(rifle.chambering),b=norm(c.chambering);return a===b||(a==='556'&&b==='223rem')};
const cartridgesFor=(lib,rifle)=>rifle?lib.cartridges.filter(c=>fits(rifle,c)):[];
const byId=(list,id)=>list.find(x=>x.id===id);

const bulletLabel=b=>`${b.wt} gr ${b.name}`;
function cartridgeLabel(lib,c){
  if(c.name)return c.name;
  const b=byId(lib.bullets,c.bulletId),how=c.kind==='factory'?c.product&&!b.name.toLowerCase().startsWith(c.product.toLowerCase())?c.product:'':[c.charge?c.charge+' gr':'',c.powder].filter(Boolean).join(' ');
  return bulletLabel(b)+(how?', '+how:'');
}
const newId=k=>k+'-'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);

// Everything the solver needs, gathered from the linked records.
function solverLoad(lib,rifle,c,air){
  const b=byId(lib.bullets,c.bulletId);
  return{model:b.model,bc:b.bc,wt:b.wt,mv:c.mv,sight:rifle.sight,zone:rifle.zone,si:rifle.si,alt:air.alt,temp:air.temp};
}

// Keep only well-formed records, with only the fields the app knows.
function clean(raw){
  const list=x=>Array.isArray(x)?x.filter(o=>o&&typeof o==='object'&&typeof o.id==='string'&&o.id):[],s=(v,n=80)=>typeof v==='string'?v.trim().slice(0,n):'',opt=(k,v)=>inRange(k,v)?v:null;
  const rifles=list(raw?.rifles).map(r=>({id:r.id,name:s(r.name),chambering:s(r.chambering),barrel:opt('barrel',r.barrel),sight:r.sight,zone:r.zone,si:r.si,sightEst:opt('sight',r.sightEst)}))
    .filter(r=>r.name&&norm(r.chambering)&&['sight','zone','si'].every(k=>inRange(k,r[k])));
  const bullets=list(raw?.bullets).map(b=>({id:b.id,name:s(b.name),dia:opt('dia',b.dia),wt:b.wt,model:b.model,bc:b.bc}))
    .filter(b=>b.name&&(b.model==='G1'||b.model==='G7')&&inRange('wt',b.wt)&&inRange('bc',b.bc));
  const cartridges=list(raw?.cartridges).map(c=>({id:c.id,name:s(c.name),chambering:s(c.chambering),bulletId:c.bulletId,kind:c.kind==='factory'?'factory':'hand',product:s(c.product),powder:s(c.powder),charge:opt('charge',c.charge),brass:s(c.brass),primer:s(c.primer),mv:c.mv,est:c.est&&inRange('mv',c.est.mv)?{mv:c.est.mv,why:s(c.est.why,300)}:null}))
    .filter(c=>norm(c.chambering)&&inRange('mv',c.mv)&&byId(bullets,c.bulletId));
  return{rifles,bullets,cartridges};
}

const KINDS=['rifles','bullets','cartridges'];
const same=(a,b)=>JSON.stringify({...a,id:0})===JSON.stringify({...b,id:0});
const untouched=(kind,o)=>{const s=byId(clean(seed())[kind],o.id);return!!s&&same(s,o)};

// Bring a backup into the library. Untouched starting points take the backup's version;
// anything else that differs is added beside what is here, never over it.
function merge(lib,raw){
  const got=clean(raw),out=clean(lib),moved={};
  let added=0,updated=0,already=0;
  const bad=KINDS.reduce((n,k)=>n+(Array.isArray(raw?.[k])?raw[k].length:0)-got[k].length,0);
  for(const kind of KINDS)for(const g of got[kind]){
    const o=kind==='cartridges'?{...g,bulletId:moved[g.bulletId]??g.bulletId}:{...g},here=byId(out[kind],o.id);
    if(here&&same(here,o)){already++;continue}
    if(here&&untouched(kind,here)){Object.assign(here,o);updated++;continue}
    const base=o.name;
    const twin=out[kind].find(x=>same({...x,name:''},{...o,name:''})&&(x.name===base||x.name===`${base} (restored)`.trim()));
    if(twin){moved[g.id]=twin.id;already++;continue}
    if(here){o.id=newId(kind[0]);moved[g.id]=o.id;if(base)o.name=`${base} (restored)`}
    out[kind].push(o);added++;
  }
  return{lib:out,added,updated,already,bad};
}

// Loads saved by the first version were flat: a name and all the numbers together.
function fromFlatLoads(lib,loads){
  const out=clean(lib),start=clean(seed());let added=0,already=0,bad=0,last=null;
  for(const l of Array.isArray(loads)?loads:[]){
    if(!l||typeof l.name!=='string'||!l.name.trim()||(l.model!=='G1'&&l.model!=='G7')||!['mv','wt','bc','zone','sight','si'].every(k=>inRange(k,l[k]))){bad++;continue}
    const name=l.name.trim(),alike=b=>b.model===l.model&&b.bc===l.bc&&b.wt===l.wt;
    const known=start.cartridges.find(c=>alike(byId(start.bullets,c.bulletId)));
    const chambering=Object.keys(DIA).sort((a,b)=>norm(b).length-norm(a).length).find(c=>norm(name).includes(norm(c)))??known?.chambering??UNSORTED;
    const dia=diameter(chambering);
    let b=out.bullets.find(b=>alike(b)&&(dia==null||b.dia===dia));
    if(b&&out.cartridges.some(c=>c.name===name&&c.mv===l.mv&&c.bulletId===b.id)){already++;continue}
    if(!b){b={id:newId('b'),name:name.replace(/ \(mine\)$/,'').slice(0,80),dia,wt:l.wt,model:l.model,bc:l.bc};out.bullets.push(b)}
    const c={id:newId('c'),name,chambering,bulletId:b.id,kind:known?.kind??'hand',product:known?.product??'',powder:'',charge:null,brass:'',primer:'',mv:l.mv,est:null};
    out.cartridges.push(c);added++;
    const able=out.rifles.filter(r=>fits(r,c)),mine={sight:l.sight,zone:l.zone,si:l.si};
    let r=able.find(r=>r.sight===l.sight);
    if(!r&&(r=able.find(r=>untouched('rifles',r))))Object.assign(r,mine);
    if(!r){r={id:newId('r'),name:chambering===UNSORTED?'Saved loads':able.length?`${chambering}, ${l.sight} in sight`:chambering,chambering,barrel:null,...mine,sightEst:null};out.rifles.push(r)}
    last={rifle:r.id,cartridge:c.id};
  }
  return{lib:out,added,already,bad,last};
}

export {LIM, DIA, UNSORTED, inRange, norm, diameter, fits, cartridgesFor, byId, bulletLabel, cartridgeLabel, newId, solverLoad, clean, merge, fromFlatLoads};
